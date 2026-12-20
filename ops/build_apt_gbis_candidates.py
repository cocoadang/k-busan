"""Read-only GBIS directed topology candidate audit. No application/runtime scoring hook."""
import argparse
import collections
import hashlib
import json
import math
import re
import xml.etree.ElementTree as ET
import zipfile
from pathlib import Path

NS = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"
GBIS = "https://www.gbis.go.kr/service/adm/banner/download.action?cmd=download&fName="
SPEED_SOURCE = "https://www.data.go.kr/data/15066795/fileData.do"
SPEED_REPORT = "https://www.ii.re.kr/storage/report/BB0000046251.pdf#page=143"
HUBS = {"강남": [37.497925, 127.027602], "여의도": [37.521606, 126.924163],
        "종로": [37.570161, 126.983176], "판교": [37.394359, 127.111155]}


def rows(path):
    with zipfile.ZipFile(path) as workbook:
        strings = ["".join(e.itertext()) for e in ET.fromstring(workbook.read("xl/sharedStrings.xml"))]
        for sheet in sorted(workbook.namelist()):
            if not re.fullmatch(r"xl/worksheets/sheet[1-9][0-9]*\.xml", sheet):
                continue
            for _, row in ET.iterparse(workbook.open(sheet), events=("end",)):
                if row.tag != NS + "row":
                    continue
                if row.get("r") != "1":
                    out = {}
                    for cell in row:
                        value = cell.find(NS + "v")
                        if value is not None:
                            out[re.match("[A-Z]+", cell.get("r")).group()] = (
                                strings[int(value.text)] if cell.get("t") == "s" else value.text)
                    yield out
                row.clear()


def km(a, b):
    a0, a1, b0, b1 = map(math.radians, (*a, *b))
    h = math.sin((a0-b0)/2)**2 + math.cos(a0)*math.cos(b0)*math.sin((a1-b1)/2)**2
    return 2 * 6371.0088 * math.asin(math.sqrt(min(1, h)))


def close(a, b, limit):
    # Cheap conservative prefilter before exact Haversine.
    return abs(a[0]-b[0]) <= limit/110 and abs(a[1]-b[1]) <= limit/86


def min_of_day(value):
    m = re.fullmatch(r"(\d{1,2}):(\d{2})", value or "")
    if not m:
        return None
    h, mins = map(int, m.groups())
    return h * 60 + mins if h < 24 and mins < 60 else None


def weekday_headway(value):
    m = re.fullmatch(r"(\d+)\s*분(?:\s*[~–-]\s*(\d+)\s*분)?", value or "")
    if not m:
        return None
    low, high = int(m[1]), int(m[2] or m[1])
    # Low-frequency service cannot be approximated from an aggregate headway.
    return (low, high) if 0 < low <= high <= 60 else None


def area(stop_id):
    prefix = int(stop_id[:3])
    return "서울" if 100 <= prefix <= 125 else "경기" if 200 <= prefix <= 299 else None


def verified_speed(path):
    if not path:
        return None
    d = json.loads(path.read_text())
    if (d.get("source") != SPEED_SOURCE or d.get("report") != SPEED_REPORT
            or d.get("statisticalYear") != 2023 or d.get("method") != "historical-regional-weekday-mean"
            or not re.fullmatch("[a-f0-9]{64}", d.get("rawSha256", ""))
            or d.get("dayType") != "weekday" or set(d.get("kmh", {})) != {"서울", "경기"}
            or not all(type(x) in (float, int) and 5 <= x <= 70 for x in d["kmh"].values())):
        raise ValueError("expected independently checked KOTSA regional weekday means, historical year and report hash")
    return d


def directions(sequences, routes, stops):
    for route, seq in sequences.items():
        info = routes.get(route)
        if not info:
            continue
        order = sorted(seq)
        ids = [s for _, s in order]
        turn = info.get("I")
        if ([n for n, _ in order] != list(range(1, len(order)+1)) or len(ids) < 2
                or ids[0] != info.get("G") or turn == ids[0] or ids.count(turn) != 1):
            continue
        turn_index = ids.index(turn)
        headway = weekday_headway(info.get("J"))
        if headway is None:
            continue
        for name, keys, window in (("out", ids[:turn_index+1], ("L", "M")),
                                   ("in", ids[turn_index:], ("N", "O"))):
            first, last = (min_of_day(info.get(k)) for k in window)
            if (len(keys) < 2 or first is None or last is None or last < first
                    or not all(k in stops and area(k) for k in keys)):
                continue
            yield route, info.get("D"), name, keys, headway, first, last


def trip_candidates(origins, stops, paths, rail, speed=None, depart=480, stop_names=None):
    # A straight-line proximity search is an explicitly modeled access leg, not a verified path.
    near_rail = {k for k,p in stops.items() if any(close(p,r,.25) and km(p,r) <= .25 for r in rail)}
    endpoint = {name: {k for k,p in stops.items() if close(p,h,.64) and km(p,h) <= .64} for name,h in HUBS.items()}
    endpoint["rail-feeder"] = near_rail
    stop_names = stop_names or {}
    # With no routable walking geometry, only station-named stops close to the mapped rail point enter this low-confidence trial.
    endpoint["modeled-rail-feeder"] = {key for key in near_rail
        if re.search(r"[가-힣0-9]+역(?:[.·( ]|$|[1-9]번|사거리|입구|광장|환승)", stop_names.get(key, ""))
        and any(close(stops[key], r, .10) and km(stops[key], r) <= .10 for r in rail)} if speed else set()
    index = {name: collections.defaultdict(list) for name in endpoint}
    for route, name, direction, stops_on_route, headway, first, last in paths:
        distance = [0.]
        time = [0.]
        for a,b in zip(stops_on_route, stops_on_route[1:]):
            gap = km(stops[a], stops[b])
            distance.append(distance[-1] + gap)
            if speed:
                time.append(time[-1] + 60 * gap / min(speed["kmh"][area(a)], speed["kmh"][area(b)]))
        for dest, arrival_stops in endpoint.items():
            after = [j for j,s in enumerate(stops_on_route) if s in arrival_stops]
            if not after:
                continue
            for i,source in enumerate(stops_on_route[:after[-1]]):
                # For repeated stops, only subsequent positions from this same direction are legal.
                for j in (n for n in after if n > i and stops_on_route[n] != source):
                    if distance[j] > distance[i]:
                        index[dest][source].append((route, name, direction, stops_on_route[j],
                                                   distance[j]-distance[i], headway, first, last,
                                                   time[j]-time[i] if speed else None,
                                                   time[i] if speed else None))
    transfer_nodes = {key: [(i,p,1.25*gap*60/4.5) for i,p in enumerate(rail)
                      if close(stops[key],p,.10) and (gap := km(stops[key],p)) <= .10]
                      for key in endpoint["modeled-rail-feeder"]}
    for origin in origins:
        point = origin["coordinates"]
        access = {k: 1.25*gap for k,p in stops.items() if close(point,p,.64) and (gap := km(point,p)) <= .64}
        result = {}
        for dest, choices in index.items():
            best = None
            feeders = {}
            for board, walk in access.items():
                for route, name, direction, drop, route_km, (lo, hi), first, last, ride, elapsed in choices.get(board, ()):
                    first_walk = walk / 4.5 * 60
                    finish_walk = (1.25 * km(stops[drop], HUBS[dest]) / 4.5 * 60
                                   if dest in HUBS else None)
                    model_wait = (lo+hi)/4
                    arrive_at_stop = depart + first_walk
                    if elapsed is not None and not first+elapsed <= arrive_at_stop <= last+elapsed-hi:
                        continue
                    if dest == "modeled-rail-feeder":
                        for k,p,transfer_walk in transfer_nodes.get(drop, ()):
                            key = (route, board, drop, k)
                            option = {"routeId":route,"route":name,"direction":direction,
                                      "boardStopId":board,"alightStopId":drop,"alightStopName":stop_names[drop],
                                      "railStationIndex":k,"railPoint":p,"transferBasis":"station-named-stop-to-rail-point-straight-line-model",
                                      "initialWalkMinutes":first_walk,"busWaitMinutes":model_wait,
                                      "busRideMinutes":ride,"transferWalkMinutes":transfer_walk}
                            cost = first_walk + model_wait + ride + transfer_walk
                            if key not in feeders or cost < feeders[key][0]:
                                feeders[key] = cost, option
                        continue
                    full = speed is not None and finish_walk is not None
                    candidate = {"basis": "weekday-regional-speed-direct-bus" if full else "topology-only",
                                 "routeId": route, "route": name, "direction": direction,
                                 "boardStopId": board, "alightStopId": drop,
                                 "straightStopChainKm": round(route_km, 4),
                                 "walkBasis": "straight-line-detour-not-a-pedestrian-route",
                                 "initialWalkMinutesModel": round(first_walk, 2),
                                 "terminusWeekdayHeadwayMinutes": [lo,hi]}
                    if full:
                        candidate.update(waitMinutesModel=round(model_wait, 2), rideMinutesModel=round(ride, 2),
                                         finalWalkMinutesModel=round(finish_walk, 2),
                                         minutes=round(first_walk+model_wait+ride+finish_walk, 2))
                    # Without verified timing, this is only a topology tie-breaker, not a fastest-trip claim.
                    order = (candidate.get("minutes", first_walk + route_km + (finish_walk or 0)), route, board, drop)
                    if best is None or order < best[0]:
                        best = order, candidate
            if feeders:
                # Preserve options across destinations; no repeat of a boarded line at the same stop/direction/station.
                result["modeledFeederOptions"] = [v[1] for v in sorted(feeders.values(),key=lambda v:v[0])[:12]]
            if best:
                result[dest] = best[1]
        yield origin["id"], result


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--gbis-dir", type=Path, required=True)
    p.add_argument("--directory", type=Path, action="append", required=True, help="Live directory JSON; may be repeated")
    p.add_argument("--rail-network", type=Path, required=True)
    p.add_argument("--weekday-kotsa-speed", type=Path, help="Reviewed KOTSA historical regional means JSON")
    args = p.parse_args()
    root = args.gbis_dir
    route_files = ["RouteInfo", "RouteStationInfo", "StationInfo"]
    files = {n: root/(n+".xlsx") for n in route_files}
    routes = {r["E"]: r for r in rows(files["RouteInfo"]) if r.get("E", "").isdigit()}
    stops = {}
    stop_names = {}
    for s in rows(files["StationInfo"]):
        if not s.get("I", "").isdigit():
            continue
        try:
            lat,lon = float(s["H"]),float(s["G"])
        except (KeyError,ValueError):
            continue
        if 33 <= lat <= 39 and 124 <= lon <= 132:
            stops[s["I"]] = (lat,lon)
            stop_names[s["I"]] = s.get("B","")
    sequences = collections.defaultdict(list)
    for s in rows(files["RouteStationInfo"]):
        if all(s.get(k, "").isdigit() for k in ("B","D","F")):
            sequences[s["B"]].append((int(s["D"]), s["F"]))
    rail_bytes = args.rail_network.read_bytes()
    rail_graph = json.loads(rail_bytes)
    rail = rail_graph["stations"]
    origins = [r for f in args.directory for r in json.loads(f.read_text())["directory"]
               if r.get("coordinates") and all(km(r["coordinates"],p) * 1.25 > 3 for p in rail)]
    if len({r["id"] for r in origins}) != len(origins):
        raise ValueError("duplicate uncovered origin")
    speed = verified_speed(args.weekday_kotsa_speed)
    paths = list(directions(sequences, routes, stops))
    result = dict(trip_candidates(origins, stops, paths, rail, speed, stop_names=stop_names))
    print(json.dumps({"status":"offline-candidates-not-ranking","morningWeekdayKst":"08:00",
                      "sources": {n:{"url":GBIS+"GGD_"+n+"_M.xlsx",
                                      "sha256":hashlib.sha256(f.read_bytes()).hexdigest()} for n,f in files.items()},
                      "speed":speed,"railEdition":rail_graph["updatedOn"],"railNetworkSha256":hashlib.sha256(rail_bytes).hexdigest(),"directedServicesWithHeadway":len(paths),"origins":result},
                     ensure_ascii=False))


if __name__ == "__main__":
    main()
