import importlib.util
import json
import sys
import unittest
from pathlib import Path

path = Path(__file__).with_name("build_apt_gbis_candidates.py")
spec = importlib.util.spec_from_file_location("apt_gbis_candidates", path)
bus = importlib.util.module_from_spec(spec)
sys.modules[spec.name] = bus
spec.loader.exec_module(bus)


class TestBusCandidates(unittest.TestCase):
    def setup_routes(self):
        a,b,c,d = ["200000001","200000002","100000003","200000004"]
        core = [37.497925,127.027602]
        stops = {a: [37.50, 127.009], b: [37.50, 127.016], c: core, d: [37.51, 127.013]}
        route = {"G":a, "I":c, "D":"100", "J":"12분~20분",
                 "L":"06:00", "M":"23:00", "N":"06:30", "O":"23:30"}
        seq = [(v+1,k) for v,k in enumerate((a,b,c,d))]
        return a,b,c,d,stops,route,seq

    def test_direction_turn_splits_and_withholds_gaps(self):
        a,b,c,d,stops,route,seq = self.setup_routes()
        paths = list(bus.directions({"R":seq},{"R":route},stops))
        self.assertEqual([p[3] for p in paths], [[a,b,c], [c,d]])
        self.assertEqual(list(bus.directions({"R":seq[1:]},{"R":route},stops)), [])
        self.assertEqual(list(bus.directions({"R":[*seq,(5,c)]},{"R":route},stops)), [])
        self.assertEqual(len(list(bus.directions({"R":seq},{"R":route},dict((k,v) for k,v in stops.items() if k!=a)))),1)
        self.assertEqual(list(bus.directions({"R":seq},{"R":{**route,"J":"90분"}},stops)), [])

    def test_unattested_transit_stays_topology_and_always_marks_walk_model(self):
        a,b,c,d,stops,route,seq = self.setup_routes()
        paths = list(bus.directions({"R":seq},{"R":route},stops))
        rows = dict(bus.trip_candidates([{"id":"A","coordinates":stops[b]}],stops,paths,[stops[c]]))
        direct = rows["A"]["강남"]
        self.assertEqual(direct["basis"],"topology-only")
        self.assertEqual(direct["boardStopId"],b)
        self.assertEqual(direct["alightStopId"],c)
        self.assertNotIn("minutes",direct)
        self.assertNotIn("minutes",rows["A"]["rail-feeder"])

    def test_speed_fixture_sums_walk_wait_ride_and_never_prices_a_feeder(self):
        a,b,c,d,stops,route,seq = self.setup_routes()
        paths = list(bus.directions({"R":seq},{"R":route},stops))
        fixture = {"kmh":{"서울":15,"경기":20}}
        rows = dict(bus.trip_candidates([{"id":"A","coordinates":stops[b]}],stops,paths,[stops[c]],fixture))
        direct = rows["A"]["강남"]
        self.assertEqual(direct["basis"],"weekday-regional-speed-direct-bus")
        self.assertEqual(direct["waitMinutesModel"],8)
        self.assertAlmostEqual(direct["minutes"],sum(direct[k] for k in ["initialWalkMinutesModel","waitMinutesModel","rideMinutesModel","finalWalkMinutesModel"]),places=1)
        self.assertNotIn("minutes",rows["A"]["rail-feeder"])
        outside = dict(bus.trip_candidates([{"id":"A","coordinates":stops[b]}],stops,paths,[stops[c]],fixture,depart=240))
        self.assertNotIn("강남",outside["A"])


if __name__ == "__main__":
    unittest.main()
