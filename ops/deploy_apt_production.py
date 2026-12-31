"""Verify a tagged Apt revision before promoting it, and verify production afterward."""

from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from itertools import combinations
import hashlib
import json
import math
import os
import re
import subprocess
import tempfile
import time
from pathlib import Path
from statistics import median
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit
from urllib.request import Request, urlopen

from apt_search_gap_smoke import verify_apt_search_gap_receipts
from official_egress import validate_official_egress

SERVICE = os.environ.get("CLOUD_RUN_SERVICE")
PROJECT = os.environ.get("GCP_PROJECT_ID")
REGION = os.environ.get("DEPLOY_REGION")
PRODUCTION = "https://apt.dsoom.com"
TRANSIENT_HTTP = {408, 429, 500, 502, 503, 504}


def require(condition, message):
    if not condition:
        raise RuntimeError(message)


def cloud(*args, capture=False):
    return subprocess.run(
        ["gcloud", "run", *args, "--project", PROJECT, "--region", REGION, "--quiet"],
        check=True, text=True, stdout=subprocess.PIPE if capture else subprocess.DEVNULL,
    ).stdout


def describe():
    return json.loads(cloud("services", "describe", SERVICE, "--format=json", capture=True))


def live_revision(service):
    targets = [item for item in service["status"]["traffic"] if item.get("percent", 0)]
    require(len(targets) == 1 and targets[0]["percent"] == 100,
            "Expected one revision serving all Apt production traffic")
    return targets[0]["revisionName"]


def check_main():
    head = subprocess.check_output(
        ["gh", "api", "repos/cocoadang/k-busan/git/ref/heads/main", "--jq", ".object.sha"],
        text=True,
    ).strip()
    require(head == os.environ["GITHUB_SHA"], "A newer main commit is ready for deployment")


def create_candidate(service, previous, candidate):
    import yaml

    export = yaml.safe_load(cloud("services", "describe", SERVICE, "--format=export", capture=True))
    active = json.loads(cloud("revisions", "describe", previous, "--format=json", capture=True))
    annotations = active["metadata"].get("annotations", {})
    validate_official_egress(annotations, REGION)
    runtime_annotations = {
        key: value for key, value in annotations.items()
        if key.startswith(("autoscaling.knative.dev/", "run.googleapis.com/vpc-", "run.googleapis.com/network-"))
        or key in {
            "run.googleapis.com/secrets", "run.googleapis.com/execution-environment",
            "run.googleapis.com/cpu-throttling", "run.googleapis.com/startup-cpu-boost",
            "run.googleapis.com/sessionAffinity", "run.googleapis.com/encryption-key",
        }
    }
    spec = active["spec"]
    runtime_class = spec.pop("runtimeClassName", None)
    require(runtime_class in (None, "run.googleapis.com/linux-base-image-update"),
            "Unexpected Apt runtime class")
    containers = spec["containers"]
    require(len(containers) == 1, "Expected a single Apt container")
    containers[0]["image"] = os.environ["IMAGE"]
    env = containers[0].setdefault("env", [])
    collection_flags = {"IMPORT_FLOOR_PLANS_ON_START", "IMPORT_FLOOR_PLANS_ON_POLL"}
    env[:] = [item for item in env if item["name"] not in collection_flags]
    env.extend({"name": name, "value": "false"} for name in sorted(collection_flags))
    env[:] = [item for item in env if item["name"] != "APT_CENTRAL_IMPORT"]
    env.append({"name": "APT_CENTRAL_IMPORT", "value": "20261230"})
    if "APT_PLAN_CDN_ORIGIN" in os.environ:
        env[:] = [item for item in env if item["name"] != "APT_PLAN_CDN_ORIGIN"]
        if cdn_origin := os.environ["APT_PLAN_CDN_ORIGIN"]:
            env.append({"name": "APT_PLAN_CDN_ORIGIN", "value": cdn_origin})
    export["spec"]["template"] = {
        "metadata": {"name": candidate, "annotations": runtime_annotations}, "spec": spec,
    }
    service_annotations = export["metadata"].get("annotations", {})
    for key in list(service_annotations):
        if key.startswith("run.googleapis.com/") and ("source" in key or "build" in key):
            del service_annotations[key]
    export["spec"]["traffic"] = [{"revisionName": previous, "percent": 100}]
    export["spec"]["traffic"].extend(
        {"revisionName": target["revisionName"], "tag": target["tag"]}
        for target in service["status"]["traffic"] if target.get("tag") and target["tag"] != "candidate"
    )
    export["spec"]["traffic"].append({"revisionName": candidate, "tag": "candidate"})
    require(live_revision(describe()) == previous, "Production traffic changed before candidate deployment")
    with tempfile.TemporaryDirectory(prefix="apt-deploy-") as directory:
        path = Path(directory) / "service.yaml"
        path.write_text(yaml.safe_dump(export, sort_keys=False), encoding="utf-8")
        cloud("services", "replace", str(path))
    reported = describe()
    require(live_revision(reported) == previous, "Candidate deployment changed production traffic")
    url = next((item.get("url") for item in reported["status"]["traffic"]
                if item.get("tag") == "candidate" and item.get("revisionName") == candidate), None)
    require(url, "Cloud Run did not publish the candidate URL")
    return url


def read(origin, path):
    request = Request(origin + path, headers={"Cache-Control": "no-cache", "User-Agent": "Apt-Deploy/1.0"})
    for attempt in range(1, 5):
        try:
            with urlopen(request, timeout=30) as response:
                return response.read()
        except HTTPError as error:
            if error.code not in TRANSIENT_HTTP or attempt == 4:
                raise RuntimeError(f"{path}: HTTP {error.code} (attempt {attempt}/4)") from error
            reason = f"HTTP {error.code}"
        except (URLError, TimeoutError) as error:
            if attempt == 4:
                raise RuntimeError(f"{path}: connection failed after {attempt} attempts") from error
            reason = "connection failed"
        print(f"{path}: {reason}; retrying ({attempt}/4)", flush=True)
        time.sleep(5 * attempt)


def wait_for_central_archive(origin):
    path = "/api/apt/catalog-market-directory?view=central-receipt"
    request = Request(origin + path, headers={"Cache-Control": "no-cache", "User-Agent": "Apt-Deploy/1.0"})
    deadline = time.monotonic() + 12 * 60
    last = None
    while (remaining := deadline - time.monotonic()) > 0:
        try:
            # Use a single bounded request per poll. The candidate can hold the
            # request up to eight seconds while the startup import is running.
            with urlopen(request, timeout=min(30, remaining)) as response:
                receipt = json.load(response)
            written, expected = receipt.get("written"), receipt.get("expected")
            active = receipt.get("active")
            status = f"{written}/{expected} district-months, {active} active sales"
            if receipt.get("complete") is True:
                require(written == expected == 24 * 36 and type(active) is int and active > 0,
                        f"Invalid regional archive receipt: {status}")
                print(f"Verified regional archive: {status}", flush=True)
                return
            if receipt.get("finished"):
                raise RuntimeError(f"Regional import stopped at {status} ({receipt.get('refreshIssue')})")
        except HTTPError as error:
            if error.code not in TRANSIENT_HTTP:
                raise RuntimeError(f"{path}: HTTP {error.code}") from error
            status = f"HTTP {error.code}"
        except (URLError, TimeoutError) as error:
            status = type(error).__name__
        if last != status:
            print(f"Waiting for regional archive: {status}", flush=True)
            last = status
        time.sleep(max(0, min(2, deadline - time.monotonic())))
    raise RuntimeError(f"regional archive incomplete after 12 minutes: {last}")


def frontend_entry(origin, page="/"):
    html = read(origin, page).decode()
    entry = re.search(r'<script[^>]+src="(/assets/[a-zA-Z0-9_.-]+\.js)"', html)
    require('<div id="root">' in html and entry, "Apt entry bundle was not found")
    return entry[1]


# Only follow the static same-origin imports emitted by Vite. In particular,
# __vite__mapDeps and import() also name lazy screens outside the finder.
APT_STATIC_MODULE_IMPORT = re.compile(
    r"""(?:^|[;\n])\s*import\s*(?:(?:[\w$*,{}\s]+?)\s*from\s*)?"""
    r"""["'](?:\./|/assets/)([a-zA-Z0-9_.-]+\.js)["']"""
)


def apt_static_module_graph(origin, entry, source):
    modules = {entry: source}
    pending = [entry]
    while pending:
        path = pending.pop()
        for name in APT_STATIC_MODULE_IMPORT.findall(modules[path]):
            child = "/assets/" + name
            if child not in modules:
                require(len(modules) < 64, "Apt static module graph exceeded the verification limit")
                modules[child] = read(origin, child).decode()
                pending.append(child)
    return modules


def verify_apt_finder_ui(origin, entry, source):
    for label in ("아파트 찾기", "최대 매매가 (억 원)", "회사 위치 추가", "아파트 목록"):
        require(label in source, "Apt max-price search entry is missing: " + label)
    modules = apt_static_module_graph(origin, entry, source)
    for href, label in (("/", "내집 찾기"), ("/?view=map", "지도"), ("/?view=redevelopment", "정비사업")):
        # Require the exact link and label on the same menu object, not an
        # unrelated description containing just "지도" or "정비사업".
        menu_item = re.compile(
            r"""\{(?=[^{}]*\bhref\s*:\s*["']""" + re.escape(href)
            + r"""["'])(?=[^{}]*\blabel\s*:\s*["']""" + re.escape(label) + r"""["'])[^{}]*\}"""
        )
        require(any(menu_item.search(module) for module in modules.values()),
                "Apt navigation link is missing: " + label + " (" + href + ")")
    for label in ("주택담보대출 원리금 계산", "대출금 (억 원)", "예상 월 납입액"):
        require(all(label not in module for module in modules.values()),
                "Removed Apt mortgage calculator UI still appears in a static finder module: " + label)


def has_school_evidence(grade):
    if grade.get("grade") is None:
        return "횡단" in (grade.get("pending") or "")
    label = grade.get("label") or ""
    has_crossing_evidence = "횡단" in label or "차도 교차 없음" in label
    return (grade.get("grade") in (1, 2, 3, 4, 5) and bool(grade.get("source"))
            and (has_crossing_evidence or grade.get("distanceBasis") in ("walk", "boundary", "boundary-touch")))


def verify_plan_origin(origin):
    cdn = os.environ.get("APT_PLAN_CDN_ORIGIN")
    if not cdn:
        return
    base = urlsplit(cdn)
    require(base.scheme == "https" and base.hostname and not base.username
            and not base.password and not base.query and not base.fragment, "Invalid plan CDN URL")
    manifest = json.loads(read(origin, "/plan-manifest.json"))
    revision = manifest["revision"]
    require(re.fullmatch(r"[a-f0-9]{64}", revision), "Invalid plan CDN revision")
    external = cdn.rstrip("/") + "/" + revision
    require(json.loads(read(external, "/manifest.json")) == manifest, "CDN plan manifest differs from the build")

    def verify_image(item):
        name, expected = item
        require(re.fullmatch(r"[A-Za-z0-9]+/[a-z0-9-]+\.webp", name), "Invalid plan filename")
        url = "/assets/plans/" + name
        image = read(external, url)
        require(image[8:12] == b"WEBP" and hashlib.sha256(image).hexdigest() == expected,
                f"CDN plan content differs for {name}")

    with ThreadPoolExecutor(max_workers=8) as executor:
        list(executor.map(verify_image, manifest["files"].items()))
    sample = "/assets/plans/chokjin3/site-plan.webp"
    with urlopen(Request(origin + sample, headers={"Cache-Control": "no-cache"}), timeout=30) as response:
        require(response.geturl() == external + sample and response.headers.get_content_type() == "image/webp",
                "The plan route did not use the configured CDN snapshot")


# New representatives supersede raw geometry using known provenance per ID.
# Keep older fixtures checking all other catalog entries.
REPRESENTATIVE_SCHOOL_IDS = {"A10020620", "A10025188"}


def verify_representative_school(row):
    apt_id = row["id"]
    school = row["grades"][5]
    notice = row["schoolEnrollment2027"]
    label = school.get("label") or ""
    require(school.get("score") == 7 and school.get("distanceBasis") == "boundary"
            and school.get("crossings") is None and "통학로·횡단 미확인" in label
            and notice.get("confirmedAcademicYears") == [2026, 2027],
            f"Representative school distance must retain its score, boundary basis and assignment evidence: {apt_id}")
    if apt_id == "A10020620":
        require(school.get("schoolDistanceMetres") == 247.186
                and "내손초등학교 · 지도 경계 최단 직선거리 247m" in label and "503m" not in label
                and school.get("source") == "https://www.openstreetmap.org/way/379073017"
                and notice.get("school", {}).get("id") == "B000004064",
                "Naeson SK VIEW school score must use the representative mapped boundary")
    else:
        require(apt_id == "A10025188" and school.get("schoolDistanceMetres") == 229.369
                and "인덕원초 배정구역 기준 · 지도 경계 최단 직선거리 229m" in label and "230m" not in label
                and school.get("source") == "https://www.openstreetmap.org/way/808258891"
                and notice.get("coverage") == "split-zone" and "school" not in notice
                and {(zone.get("id"), zone.get("zoneId")) for zone in notice.get("zones", [])}
                    == {("B000004060", "Z000102378"), ("B000003868", "Z000101979")},
                "El Centro must retain both split assignments and its exact zone-paired school distance")


SUWON_FINAL_2027 = {
    "A10022987": ("B000003639", "수일초등학교", 439.630, 4, 893128793, 469494748, 10),
    "A44071603": ("B000003619", "수성초등학교", 250.280, 7, 200586424, 200586420, 7),
    "A10022723": ("B000003647", "당수초등학교", 877.212, 1, 1525518368, 1566353793, 1),
}


def verify_suwon_final_school_boundaries(rows):
    for apt_id, (school_id, school, metres, score, apartment_way, school_way, version) in SUWON_FINAL_2027.items():
        row = rows[apt_id]
        notice = row["schoolEnrollment2027"]
        geometry = notice["boundaryDistance"]
        grade = row["grades"][5]
        source = f"https://www.openstreetmap.org/way/{school_way}"
        require(notice.get("academicYear") == 2027 and notice.get("confirmedAcademicYears") == [2027]
                and notice.get("coverage") == "residential-buildings"
                and notice.get("noticeUrl") == "https://www.goesw.kr/goesw/na/ntt/selectNttInfo.do?bbsId=11021&mi=18851&nttSn=599484"
                and notice.get("school") == {"id": school_id, "name": school}
                and row.get("reviewedSchoolAssignment") is None,
                f"Suwon final school notice did not supersede the old map snapshot for {apt_id}")
        require(geometry.get("projection") == "EPSG:5186" and geometry.get("basis") == "mapped-boundary-to-boundary"
                and geometry.get("apartmentBoundarySource") == "osm"
                and geometry.get("apartmentBoundaryReference") == f"https://www.openstreetmap.org/way/{apartment_way}"
                and geometry.get("schoolBoundarySource") == source and geometry.get("schoolBoundaryVersion") == version
                and geometry.get("metres") == metres,
                f"Suwon exact mapped boundary source did not verify for {apt_id}")
        require(grade.get("distanceBasis") == "boundary" and grade.get("schoolDistanceMetres") == metres
                and grade.get("score") == score and grade.get("source") == source
                and not grade.get("schoolProximity") and not grade.get("adjacentSchool") and grade.get("crossings") is None
                and grade.get("label", "").startswith(f"{school} · 지도 경계 최단 직선거리 {round(metres)}m")
                and "통학로·횡단 미확인" in grade.get("label", ""),
                f"Suwon assigned-school fallback did not verify for {apt_id}")


# 2026-12-20 16:47 KST production search/directory revision kapt-20261127-dbd055e8c9a1.
# Both endpoints had byte-identical (canonical JSON) school grade objects for these 13 IDs.
GWANGMYEONG_FINAL_2027 = {
    "A10020862": ("790-2", 3344, "B000004268", "광명초등학교",
                 "8d0d3aa9f5bf0cf1ab92e3b96dca896866bc48bf2903be209c6fb1a7ce204c1c"),
    "A10020377": ("88-14", 1957, "B000004268", "광명초등학교",
                 "60a00a0452488751f1546b05eb127c07b2667b0b9bf0475273c5912ae63d615f"),
    "A10022961": ("42-42", 1187, "B000004270", "광명남초등학교",
                 "af29df7f3076ae7e599bb7a0ff497a8fa7bdad4f8a72e65b44a9ae182741800d"),
    "A10021702": ("789-1", 1051, "B000004271", "광일초등학교",
                 "5ed5209e6983c6720244b6e0c660fb58e606c8442691707e192193a7f39c0bdf"),
    "A10020260": ("105-0", 1490, "B000004275", "광명북초등학교",
                 "91f191ddb85ab3abcec12cf7269e593aa8493352383685e38b94c7f281aadea1"),
    "A10020623": ("235-0", 3804, "B000004258", "도덕초등학교",
                 "903d74e401f87d66eeb11667e809baa75e495d12355245741441c813c1c9c615"),
    "A10023884": ("639-1", 1313, "B000004258", "도덕초등학교",
                 "3e125be8f3c42071ec280e0348eb5572780f4f35e894df088f4358c1e0f5996f"),
    "A42370302": ("637-0", 1264, "B000004262", "안현초등학교",
                 "4f3344a6022207eaa1f7e0ccb29f854574d377820e3a6447b596189beb2398cf"),
    "A10023536": ("322-0", 1335, "B000004272", "광문초등학교",
                 "882c0d5b353928cb69d62ce777c0761f430f14cc98f934061864934a8b610378"),
    "A42371502": ("1373-0", 1354, "B000004259", "충현초등학교",
                 "013a3f7af758f69f85dad1ab4598a8bd690b917eaecba8c9f29570dc232d7f8b"),
    "A10026455": ("513-0", 1430, "B000024196", "빛가온초등학교",
                 "bd89d5c93b3d8ef5bcc5142e54117a45608be0f70893236a6bee67b63ef7f512"),
    "A10025825": ("517-0", 1005, "B000024196", "빛가온초등학교",
                 "fc0c597439921d4f1a1bd4e9c512a1b351fd45c8070fd2974247f9ace69d7da1"),
    "A10025038": ("512-0", 1500, "B000024196", "빛가온초등학교",
                 "8a7a2ed7e8bdff65ee08afb136185d4ef654e2db0350f8ea38888f79d355e6e2"),
}


def verify_gwangmyeong_final_school_assignments(rows):
    for apt_id, (parcel, homes, school_id, school, expected_grade_hash) in GWANGMYEONG_FINAL_2027.items():
        row = rows[apt_id]
        require((row["lawd"], row["parcel"], row["homes"]) == ("41210", parcel, homes),
                f"Gwangmyeong final notice identity mismatch for {apt_id}")
        require(row.get("schoolEnrollment2027") == {
            "academicYear": 2027, "confirmedAcademicYears": [2027], "publishedOn": "2026-11-16",
            "noticeNumber": "게시번호 1263189",
            "noticeUrl": "https://www.goegm.kr/goegm/na/ntt/selectNttInfo.do?bbsId=4216&mi=5812&nttSn=1263189",
            "addressJoinUrl": "https://www.goegm.kr/upload/goegm/na/bbs_4216/2026/11/bc2e8989-8316-4fd7-b363-07583865d4ab.xlsx",
            "coverage": "whole-verified-compound", "assignmentOnly": True,
            "school": {"id": school_id, "name": school},
        } and row.get("reviewedSchoolAssignment") is None,
                f"Gwangmyeong final assignment-only metadata mismatch for {apt_id}")
        # Check the unchanged scored record against the original baseline. The
        # supplemental OSM nodes are compared to their own source below.
        scored = {k: v for k, v in row["grades"][5].items() if k != "schoolRouteReview"}
        payload = json.dumps(scored, sort_keys=True, ensure_ascii=False, separators=(",", ":"))
        require(hashlib.sha256(payload.encode("utf-8")).hexdigest() == expected_grade_hash,
                f"Gwangmyeong school grade/evidence changed from production baseline for {apt_id}")
    for apt_id in ("A10024531", "A10020329", "A42374402"):
        require(not rows[apt_id].get("schoolEnrollment2027"),
                f"Split Gwangmyeong complex must not be assigned as a whole estate: {apt_id}")


# Four exact newer final notices supersede the old 2026 polygon-derived assignment
# in the public response. They have independent address-join and boundary sources.
GURI_FINAL_2027 = {
    "A10026043": ("631-0", 1033, "B000004628", "갈매초등학교", 601, 610, 44.720, 8, 679154814, 679155555, 3),
    "A10026867": ("651-0", 1018, "B000004628", "갈매초등학교", 401, 412, 29.999, 8, 679155553, 679155555, 3),
    "A10027267": ("569-0", 1444, "B000026779", "산마루초등학교", 201, 214, 176.615, 8, 679174581, 679173492, 4),
    "A10027574": ("590-0", 1075, "B000026779", "산마루초등학교", 301, 314, 277.529, 6, 679174583, 679173492, 4),
}


def verify_guri_final_school_boundaries(rows):
    for apt_id, expected in GURI_FINAL_2027.items():
        parcel, homes, school_id, school, first, last, metres, score, apartment_way, school_way, version = expected
        row = rows[apt_id]
        notice = row.get("schoolEnrollment2027") or {}
        source = f"https://www.openstreetmap.org/way/{school_way}"
        outline = f"https://www.openstreetmap.org/way/{apartment_way}"
        require((row.get("lawd"), row.get("parcel"), row.get("homes")) == ("41310", parcel, homes)
                and row.get("reviewedSchoolAssignment") is None,
                f"Guri final school identity did not supersede the old map snapshot for {apt_id}")
        require(notice == {
            "academicYear": 2027, "confirmedAcademicYears": [2027], "publishedOn": "2026-12-04",
            "noticeNumber": "게시번호 1423174",
            "noticeUrl": "https://www.goegn.kr/goegn/na/ntt/selectNttInfo.do?bbsId=9410&mi=15907&nttSn=1423174",
            "addressJoinUrl": "https://www.law.go.kr/LSW/flDownload.do?gubun=ELIS&flSeq=148801197",
            "addressJoinEffectiveOn": "2024-12-26", "addressJoinReference": "구리시 조례 제2304호 별표",
            "coverage": "residential-buildings", "buildings": list(range(first, last + 1)),
            "school": {"id": school_id, "name": school},
            "boundaryDistance": {
                "basis": "mapped-boundary-to-boundary", "metres": metres, "projection": "EPSG:5186",
                "checkedOn": "2026-12-20", "apartmentBoundarySource": "osm",
                "apartmentBoundaryReference": outline, "schoolBoundarySource": source,
                "schoolBoundaryVersion": version,
                "schoolIdentitySource": "https://www.data.go.kr/data/15021148/standard.do",
            },
        }, f"Guri source dates, exact building scope or geometry mismatch for {apt_id}")
        grade = row["grades"][5]
        require(grade.get("distanceBasis") == "boundary" and grade.get("schoolDistanceMetres") == metres
                and grade.get("score") == score and grade.get("source") == source
                and not grade.get("schoolProximity") and not grade.get("adjacentSchool") and grade.get("crossings") is None
                and grade.get("label", "").startswith(f"{school} · 지도 경계 최단 직선거리 {round(metres)}m")
                and "통학로·횡단 미확인" in grade.get("label", ""),
                f"Guri assigned-school mapped-boundary fallback mismatch for {apt_id}")


CURRENT_REVIEWED_OUTLINE_SCHOOLS = {
    "A10022675": ("고양장항초등학교", 305.944, 6, 1292773374, 1408524615),
    "A10020472": ("고양장항초등학교", 681.751, 2, 1417661071, 1408524615),
    "A10025296": ("원흥초등학교", 39.55, 8, 609388934, 468988141),
    "A41222304": ("서정초등학교", 2.091, 8, 475886840, 475600984),
    "A41282606": ("화중초등학교", 1.654, 8, 468979003, 468707623),
    "A10023864": ("원중초등학교", 247.771, 7, 656168717, 468974814),
    "A10024362": ("초롱초등학교", 27.896, 8, 890141414, 890560591),
    "A41383141": ("운정초등학교", 276.135, 6, 641490970, 641490972),
    "A41383137": ("지산초등학교", 143.764, 8, 641948054, 499659321),
    "A41383125": ("운광초등학교", 40.657, 8, 641490965, 499659322),
    "A10026535": ("동탄목동초등학교", 190.837, 8, 614136534, 614136529),
}


def verify_current_reviewed_outline_schools(rows):
    published = {apt_id for apt_id, row in rows.items()
                 if (row.get("schoolEnrollment2027") or {}).get("currentAssignmentSource")}
    require(published == CURRENT_REVIEWED_OUTLINE_SCHOOLS.keys(),
            f"Unexpected current reviewed outline school cohort: {sorted(published)}")
    for apt_id, (school, distance, score, apartment_way, school_way) in CURRENT_REVIEWED_OUTLINE_SCHOOLS.items():
        row = rows[apt_id]
        notice = row["schoolEnrollment2027"]
        geometry = notice["boundaryDistance"]
        campus = f"https://www.openstreetmap.org/way/{school_way}"
        require(notice["school"]["name"] == school and notice["academicYear"] == 2027
                and notice["confirmedAcademicYears"] == [2026, 2027]
                and geometry["apartmentBoundaryReference"] == f"https://www.openstreetmap.org/way/{apartment_way}"
                and geometry["schoolBoundarySource"] == campus and geometry["metres"] == distance,
                f"Current school notice and geometry mismatch for {apt_id}")
        metric = row["grades"][5]
        require(metric.get("distanceBasis") == "boundary" and metric.get("schoolDistanceMetres") == distance
                and metric.get("score") == score and metric.get("source") == campus
                and metric.get("crossings") is None and not metric.get("adjacentSchool")
                and not metric.get("schoolProximity") and "통학로·횡단 미확인" in metric.get("label", ""),
                f"Current school score is not the verified geometry fallback for {apt_id}")


def verify_official_school_zone_matches(rows, evidence):
    provenance = evidence["provenance"]
    complexes = evidence["complexes"]
    method = "full-compound-gis-overlap"
    require(len(complexes) == provenance["supported"] == 559,
            "Official school-zone snapshot has an unexpected source coverage count")
    expected = {
        apt_id for apt_id, (lawd, parcel, homes, _, _) in complexes.items()
        if apt_id not in SUWON_FINAL_2027 and apt_id not in GWANGMYEONG_FINAL_2027 and apt_id not in GURI_FINAL_2027 and apt_id not in CURRENT_REVIEWED_OUTLINE_SCHOOLS and apt_id in rows and rows[apt_id]["lawd"] == lawd and rows[apt_id]["parcel"] == parcel
        and rows[apt_id]["homes"] == homes
    }
    published = {
        apt_id for apt_id, row in rows.items()
        if (row.get("reviewedSchoolAssignment") or {}).get("method") == method
    }
    require(published == expected,
            f"Official school-zone identity coverage mismatch: missing={sorted(expected-published)}, extra={sorted(published-expected)}")
    for apt_id in sorted(expected):
        _, _, _, boundary_source, zones = complexes[apt_id]
        coverage = "single-zone" if len({zone[0] for zone in zones}) == 1 else "split-zone"
        require(not rows[apt_id].get("schoolEnrollment2027")
                and rows[apt_id]["reviewedSchoolAssignment"] == {
                    "edition": provenance["edition"], "method": method,
                    "coverage": coverage, "boundarySource": boundary_source,
                    "source": provenance["source"], "schoolIdentityEdition": provenance["schoolIdentityEdition"],
                    "schoolIdentitySource": provenance["schoolIdentitySource"],
                    "zones": [{"schoolId": school_id, "name": name, "zoneId": zone_id}
                              for school_id, name, zone_id in zones],
                }, f"Official school-zone source evidence is incorrect for {apt_id}")
    for apt_id, coverage, zone_ids in (
        ("A10020039", "single-zone", ["Z000106495"]),
        ("A10020329", "split-zone", ["Z000102055", "Z000102056"]),
    ):
        sample = rows[apt_id]["reviewedSchoolAssignment"]
        require(apt_id in published and sample["coverage"] == coverage
                and [zone["zoneId"] for zone in sample["zones"]] == zone_ids,
                f"Official school-zone control {apt_id} did not verify")
    for apt_id in ("A10020620", "A10020038", "A10025188", "A10023519", "A10023160"):
        require(rows[apt_id].get("schoolEnrollment2027") and not rows[apt_id].get("reviewedSchoolAssignment"),
                f"Final school assignment does not take precedence for {apt_id}")
    for apt_id, school_id, first, last in (
        ("A10023519", "B000027079", 201, 215),
        ("A10023160", "B000027078", 401, 412),
    ):
        notice = rows[apt_id]["schoolEnrollment2027"]
        require(notice["confirmedAcademicYears"] == [2027] and notice["school"]["id"] == school_id
                and notice["noticeNumber"] == "제2026-221호"
                and notice["coverage"] == "residential-buildings"
                and notice["buildings"] == list(range(first, last + 1)) and "boundaryDistance" not in notice,
                f"2027 Yangju final school assignment does not verify for {apt_id}")
    reviewed_gracium = rows["A10025263"]["reviewedSchoolAssignment"]
    require("A10025263" not in published and reviewed_gracium["edition"] == "2026-09-20"
            and reviewed_gracium["coverage"] == "split-zone"
            and len(reviewed_gracium["zones"]) == 2,
            "Existing reviewed Seoul school names must take precedence over bulk geometry")
    return published


def verify_central_directory(search, map_directory, supplement):
    base = Path(__file__).resolve().parents[1] / "src/housing/central"
    counts = {"36110": 213, "30110": 89, "30140": 99, "30170": 168, "30200": 170, "30230": 60}
    require({path.stem for path in base.glob("[0-9]*.json")} == counts.keys(),
            "Unexpected regional district inventory")
    extra = base / "coastal"
    coastal = json.loads((extra / "inventory.json").read_text(encoding="utf-8"))
    require(coastal.keys() == set("26110 26140 26170 26200 26230 26260 26290 26320 26350 26380 26410 26440 26470 26500 26530 26710 47111 47113".split())
            and all(n > 0 for n in coastal.values()), "Missing Busan/Pohang district")
    counts.update(coastal)
    stock = {}
    for district, count in counts.items():
        rows = json.loads(((extra if district in coastal else base) / f"{district}.json").read_text(encoding="utf-8"))
        require(len(rows) == count and stock.keys().isdisjoint(rows)
                and all(re.fullmatch(r"A[0-9]{8}", key) and x["lawd"] == district for key, x in rows.items()),
                f"Invalid or duplicate K-apt records for {district}")
        stock.update(rows)
    sites = json.loads((base / "sites.odbl.json").read_text(encoding="utf-8"))
    sources = json.loads((base / "sources.json").read_text(encoding="utf-8"))
    sites.update(json.loads((extra / "sites.odbl.json").read_text(encoding="utf-8")))
    def access_file(name):
        return json.loads((base / "access" / (name + ".json")).read_text(encoding="utf-8"))

    access, schools, stops = access_file("rows"), access_file("schools"), access_file("stops.odbl")
    zones, source = access_file("zones"), access_file("sources")
    additions, checked = access_file("additional.odbl"), access_file("checks")
    require(access.keys() == stock.keys() and len(checked) == 1010 and len(schools) == 536
            and len(zones) >= 541 and not additions.keys() & sites.keys()
            and source["asOf"] == "2026-09-20" and source["schoolEdition"] == "2026-10-01"
            and source["source"] == "https://schoolzone.emac.kr/"
            and set(source["split"]) == access_file("buildings").keys(),
            "Regional attendance zone or residential evidence incomplete")
    sites.update(additions)
    require(checked.keys() <= sites.keys() and all(k in checked for k in additions)
            and all(access[k][3] == (sites[k][0] if k in checked else None) for k in access),
            "Residential reference rejected or missing from the reviewed set")
    sites = {k: sites[k] for k in checked}
    require(sites.keys() <= stock.keys() and len({tuple(x["coordinates"]) for x in stock.values()}) == len(stock),
            "Unknown regional reference or duplicate map point")

    sidecar = search["mapSearch"]
    require(stock.keys().isdisjoint(row["id"] for row in search["directory"] + map_directory["directory"])
            and stock.keys().isdisjoint(search["prices"]) and stock.keys().isdisjoint(search["fallbackPrices"]),
            "regional leaked into the original Apt directory or prices")

    def regional_rows(rows):
        selected = [row for row in rows if "central" in row or row["id"] in stock
                    or row.get("region") in ("세종특별자치시", "대전광역시", "부산광역시", "경상북도 포항시")]
        index = {row["id"]: row for row in selected}
        require(len(selected) == len(stock) and index.keys() == stock.keys(),
                "Missing, duplicate or unexpected regional map or search ID")
        return index

    mapped = regional_rows(supplement["directory"])
    searchable = regional_rows(sidecar["directory"])
    coverage = search["regionalCoverage"]
    require(coverage["confirmed"] == coverage["expected"] == 3 * len(counts),
            "regional search is missing a recent district-month")
    recorded = set(sidecar["recordedSaleIds"]) & stock.keys()
    priced = (sidecar["prices"].keys() | sidecar["fallbackPrices"].keys()) & stock.keys()
    require(priced <= recorded and len(recorded) == sum(key in stock for key in sidecar["recordedSaleIds"]),
            "Unrecorded prices or duplicate regional sales IDs")
    for key in priced:
        # Older sales outside the search area range only appear in recordedSaleIds.
        sales = list(sidecar["prices"].get(key, []))
        if key in sidecar["fallbackPrices"]:
            sales.append(sidecar["fallbackPrices"][key])
        require(sales and len(sales) == len({tuple(sale) for sale in sales})
                and all(re.fullmatch(r"20\d\d-\d\d-\d\d", date) and type(area) in (int, float) and area > 0
                        and type(price) is int and price > 0 and type(floor) is int
                        for date, area, price, floor in sales),
                f"Invalid or duplicated regional transaction for {key}")
    for key, x in stock.items():
        row = mapped[key]
        sejong = x["lawd"] == "36110"
        lat, lng = x["coordinates"]
        busan = x["lawd"].startswith("26")
        pohang = x["lawd"].startswith("47")
        region = "부산광역시" if busan else "경상북도 포항시" if pohang else "세종특별자치시" if sejong else "대전광역시"
        in_region = (34.95 < lat < 35.41 and 128.74 < lng < 129.32 if busan else
                     35.82 < lat < 36.31 and 129.06 < lng < 129.64 if pohang else
                     36.15 < lat < 36.79 and 127.05 < lng < 127.66)
        require(in_region and x["homes"] > 0
                and all(row.get(field) == (x[field] or None) for field in (
                    "name", "homes", "address", "roadAddress", "district", "dong", "coordinates", "approvalDate"))
                and row.get("region") == region
                and row.get("marketOnly") is True and row.get("unifiedGrades") is True
                and not ({"rows", "outline", "outlineSource", "outlineReference"} & row.keys())
                and {k: v for k, v in row.items() if k != "mapReference"} == searchable[key],
                f"regional identity or map/search mismatch for {key}")
        site = sites.get(key)
        require(row.get("mapReference") == ({"source": "osm_residential",
                "reference": "https://www.openstreetmap.org/" + site[0], "polygons": [[site[2]]]} if site else None),
                f"Unexpected regional map reference for {key}")
        central, details = row["central"], row["details"]
        homes, rented, tenure = x["homes"], x["rentalHomes"], x["tenure"]
        require((tenure == "분양" and rented == 0) or (tenure == "임대" and rented == homes and key not in recorded)
                or (tenure == "혼합" and (rented is None or 0 < rented < homes)),
                f"Invalid tenure or recorded sale in a rental-only complex: {key}")
        evidence = x.get("evidence", {})
        conflict = evidence.get("rentalConflict")
        require(bool(conflict) == (key == "A10020002") and
                (not conflict or (conflict["initial"] == 64 and rented == 0 and homes == 1233
                 and conflict["source"] == "https://www.df-ga.co.kr/data/gongo02.pdf#page=1")),
                f"Unreviewed rental conflict for {key}")
        denominator = evidence.get("rentalDenominator", homes)
        parking_basis = {"A30530111": 412, "A30217005": 168, "A60711001": 397, "A10021079": 193, "A10022350": 141}.get(key, homes)
        if key == "A10022350":
            require(homes == 140 and x["parking"] == 99 and evidence["priorManagement"]["homes"] == 141
                    and len(x["areas"]) == 9 and ["19.83", 1] in x["areas"],
                    "Jeil Jangmi residential units must exclude the shop and retain the management parking basis")
        refs = evidence.get("ratioReference", [])
        for ref in refs:
            require(all(raw is None or value is None for raw, value in zip(x["ratios"], ref["ratios"])),
                    f"External reference overlaps recorded ratio for {key}")
        published = [{"values": r["ratios"], **({"block": re.search(r"\d+단지", r["label"])[0]}
                      if len(refs) > 1 else {})} for r in refs]
        require("evidence" not in central and central.get("ratios", []) == published
                and evidence.get("parkingDenominator", homes) == parking_basis and
                (denominator == homes or (key == "A30217005" and denominator == 168 and rented == 41 and homes == 153))
                and (not x.get("areas") or sum(n for _, n in x["areas"]) == homes),
                f"regional source basis or residential unit total differs for {key}")
        require(all(central.get(field) == x[field] for field in ("tenure", "blocks", "builder"))
                and central.get("type") == x.get("housingType") and central.get("areas") == x.get("areas")
                and central.get("schoolByBuilding") == x.get("schoolByBuilding")
                and details.get("rentalShare") == (100 * rented / denominator if rented is not None and not conflict else None)
                and details.get("parkingPerHome") == (x["parking"] / parking_basis if x["parking"] > 0 else None)
                and [details.get("floorAreaRatio"), details.get("coverageRatio")] == x["ratios"],
                f"Missing or inconsistent regional housing details for {key}")
        grades = row["grades"]
        require(len(grades) == 6 and all(type(g.get("score")) is int and 0 <= g["score"] <= 10
                and g.get("source") and not g.get("pending") for g in grades),
                f"Incomplete regional hexagon evidence for {key}")
        zone_ids, options, trip, residential = access[key]
        stop, distance, mode = trip[:3]
        station, _, city = stops[stop]
        school_id, metres, method = options[0][:3]
        school, _, campus = schools[school_id]
        ids = [option[0] for option in options]
        require(zone_ids and len(set(ids)) == len(ids) and set(ids) == {k for z in zone_ids for k in zones[z]}
                and options == sorted(options, key=lambda r: (r[1], r[0]))
                and all(o[1] > 0 and math.isfinite(o[1]) for o in options)
                and (residential or (mode == "center" and method.startswith("center-")))
                and city == ("부산" if busan else "포항" if pohang else "세종" if sejong else "대전")
                and mode in ("walk", "center", "boundary") and distance > 0
                and (mode != "walk" or (not sejong and not pohang and len(trip) == 5 and trip[3] > 0 and trip[4] in (0, 1))),
                f"Wrong attendance zone, distance ordering, station or geometry for {key}")
        transit, terrain, education = grades[1], grades[4], grades[5]
        station_score = sum(distance <= t for t in (150,225,300,400,500,625,750,875,1000,1250))
        school_score = min(8, sum(metres <= t for t in (100,150,200,275,350,425,500,625,750,1000)))
        basis = "walk" if method == "walk" else "center" if method in ("center-point", "school-point") else "boundary"
        assignment = education.get("schoolAssignment", {})
        # A measured approach is not proof of enrolment. The official block
        # notice lists the default schools and a separate one-way transfer.
        notice = x.get("schoolByBuilding")
        if notice:
            groups = notice["byBuilding"]
            if key == "A10023365":
                require(notice["schoolYear"] == 2027 and notice["publishedOn"] == "2026-10-26"
                        and notice["source"].startswith("https://doc.sje.go.kr:8443/") and x["blocks"] == 16
                        and len(groups) == 1 and groups[0]["buildingNumbers"] == list(range(901, 917))
                        and groups[0]["zoneId"] == "Z000106233" and groups[0]["schoolId"] == "B000026572"
                        and groups[0]["schoolName"] == school == "솔빛초등학교" and "oneWayChoice" not in notice,
                        "Invalid Surubae 9 confirmed attendance zone")
            else:
                choice = notice["oneWayChoice"]
                require(key == "A30076903" and notice["schoolYear"] == 2026
                        and [(g["schoolName"], g["buildingNumbers"]) for g in groups] == [
                            ("대전신흥초등학교", [101, 102, 103, 104]),
                            ("대전천동초등학교", [105, 106, 107, 108, 109, 110])]
                        and choice["schoolName"] == "세천초등학교" and choice["defaultAssignment"] is False
                        and choice["eligibleFrom"] == [g["schoolId"] for g in groups],
                        f"Invalid residential block assignment for {key}")
            if datetime.now(timezone(timedelta(hours=9))).year == notice["schoolYear"]:
                valid_assignment = (assignment.get("schools") == [g["schoolName"] for g in groups]
                                    and assignment.get("kind") == "confirmed"
                                    and assignment.get("source") == notice["source"]
                                    and assignment.get("asOf") == notice.get("publishedOn", source["asOf"]))
            else:
                valid_assignment = "schoolAssignment" not in education
        else:
            valid_assignment = (assignment.get("schools") == [schools[k][0] for k in ids]
                                and assignment.get("kind") == ("joint" if len(ids)>1 and key not in source["split"] else "current_zone")
                                and assignment.get("source") == source["source"] and assignment.get("asOf") == source["asOf"])
        require(transit["distanceBasis"] == mode and transit["score"] == station_score
                and transit["stationDistanceMetres"] == distance and station in transit["label"]
                and transit["label"].startswith("BRT · ") == sejong
                and transit["label"].startswith("버스 · ") == pohang
                and ("보행망" in transit["label"]) == (mode == "walk")
                and transit["stationOfficialReference"] == ("https://www.data.go.kr/data/15067528/fileData.do" if pohang else
                    "https://www2.humetro.busan.kr/homepage/cyberstation/map.do" if busan else sources["brt" if sejong else "metro"])
                and education["schoolDistanceMetres"] == metres and school == education["label"].split(" · ")[0]
                and education["score"] == school_score and education["distanceBasis"] == basis
                and education["schoolMeasurement"] == method and ("보행망" in education["label"]) == (method == "walk")
                and education.get("schoolDistanceReference") == ("nearest-in-zone-options" if len(ids)>1 and not notice else None)
                and not education.get("schoolProximity") and "crossings" not in education
                and education["source"] == ("https://www.openstreetmap.org/" + campus if campus else source["source"])
                and valid_assignment
                and "추정" in terrain["label"] and "copernicus-dem" in terrain["source"],
                f"Wrong transport, school or terrain evidence for {key}")

    for prefix, city, minimum in (("36", "Sejong", 187), ("30", "Daejeon", 505), ("26", "Busan", 1000), ("47", "Pohang", 155)):
        ids = {key for key, x in stock.items() if x["lawd"].startswith(prefix)}
        sold = len(ids & recorded)
        require(sold >= minimum, f"Only {sold} {city} complexes have confirmed sales, expected at least {minimum}")
        require(ids & priced, f"No {city} sale rows available to Apt search")
        print(f"Verified {len(ids)} {city} complexes, {sold} with sales, {len(ids & priced)} with search prices", flush=True)
    return stock.keys()


def verify_apt_hexagon_directory(search, map_directory, supplement):
    """Check the entire public inventory, including sites without a comparable sale."""
    map_rows = map_directory["directory"] + supplement["directory"]
    search_rows = search["directory"] + search["mapSearch"]["directory"]
    mapped = {row["id"]: row for row in map_rows}
    searchable = {row["id"]: row for row in search_rows}
    require(len(mapped) == len(map_rows) and len(searchable) == len(search_rows),
            "Duplicate apartment ID in the map or search directory")
    require(mapped.keys() == searchable.keys(), "Apt map and search coverage differ")
    housing = Path(__file__).resolve().parents[1] / "src/housing"
    routes = json.loads((housing / "aptSchoolCrossingReview.20261222.odbl.json").read_text(encoding="utf-8"))
    attached = {k: row["grades"][5]["schoolRouteReview"] for k, row in mapped.items()
                if "schoolRouteReview" in row["grades"][5]}
    require(len(attached) == 2171 and attached.keys() == routes["records"].keys(),
            "School route evidence is missing or linked to an unreviewed school")
    for key, (school, _, start_kind, _, flags, crossings, start, end, _) in routes["records"].items():
        expected = dict(school=school, asOf=routes["asOf"], source=routes["copyright"], startNode=start, endNode=end)
        if start_kind == "point":
            expected["fromPoint"] = True
        if crossings:
            expected["possibleCrossings"] = [
                {"node": node, "road": road, **({"lanes": lanes} if "divided" not in flags and 0 < lanes <= 12 else {})}
                for node, road, lanes in crossings]
        require(attached[key] == expected, f"Wrong supplemental school route evidence for {key}")
    shapes = json.loads((housing / "apt-map-outlines/map-coverage-20261222.json").read_text(encoding="utf-8"))
    chowol = json.loads((housing / "apt-map-outlines/chowol-20261222.json").read_text(encoding="utf-8"))
    key = "A10020544"
    blocks = chowol["blocks"]
    require(key == chowol["id"] and key not in shapes
            and [(b["pnu"], b["homes"]) for b in blocks] ==
            [("4161025322104010000", 591), ("4161025322104020000", 506)]
            and all(r["homes"] == 1097 and r["name"] == chowol["name"] and r["coordinates"] == chowol["point"]
                    for r in (mapped[key], searchable[key]))
            and mapped[key]["grades"] == searchable[key]["grades"]
            and mapped[key].get("keepMapPoint") and not mapped[key].get("mapReference")
            and mapped[key].get("outlineSource") == "gg_kras"
            and mapped[key].get("outlineReference") == chowol["reference"]
            and mapped[key].get("outline") == [b["polygon"] for b in blocks],
            "Chowol must keep both separate registered parcels under one apartment ID")
    evidence = json.loads(Path(__file__).with_name("apt_boundary_register_20261222.json").read_text(encoding="utf-8"))
    gis = json.loads(Path(__file__).with_name("apt_gis_review_20261222.json").read_text(encoding="utf-8"))
    buildings_only = {key for key, audit in gis.items() if audit["kind"] == "buildings"}
    require(not (buildings_only & evidence.keys()) and
            evidence.keys() | buildings_only == {key for key, item in shapes.items() if "identity" in item},
            "Apartment register review and map geometry have different IDs")
    require({key for key, item in shapes.items() if item["source"] in ("seoul_parcel", "gg_parcel")}
            == gis.keys() - buildings_only and "A10020544" not in gis,
            "Additional GIS evidence must only cover new apartment records")
    seen_buildings = set()
    for key, audit in gis.items():
        item, row, search = shapes[key], mapped[key], searchable[key]
        members = audit["titles"]
        ids = {b["managementNo"] for b in members}
        require(audit["source"] == item["source"] and row["grades"] == search["grades"]
                and all(row[f] == search[f] for f in ("coordinates", "homes", "name"))
                and len(members) == len(ids) == len({b["title"] for b in members})
                and ids.isdisjoint(seen_buildings) and all(ids)
                and sum(b["homes"] for b in members) == row["homes"] == audit["residentialHouseholds"]
                and all(b["homes"] > 0 and b["floors"] > 0 for b in members),
                f"GIS title, building or search mismatch for {key}")
        seen_buildings.update(ids)
        if key in buildings_only:
            require(audit["before"] == "none" and item["source"] == "building_footprints"
                    and item["reference"] == audit["buildingSource"] and audit["markerGap"] <= 100,
                    f"Invalid building-only reference for {key}")
        else:
            require(audit["kind"] == "site" and audit["households"] == row["homes"]
                    and all(audit[f] == value for f, value in evidence[key].items())
                    and min(b["inside"] for b in members) == audit["minFootprintRatio"] >= .95
                    and all(depth <= .1 for _, _, depth in audit["roadChecks"]),
                    f"Unverified parcel, building or road for {key}")
    moved = json.loads((housing / "aptCatalogPinReview.20261222.json").read_text(encoding="utf-8"))["records"]
    stations = json.loads((housing / "aptCatalogStationCoverage.20261222.odbl.json").read_text(encoding="utf-8"))["records"]
    schools = json.loads((housing / "aptCatalogSchoolCoverage.20261222.odbl.json").read_text(encoding="utf-8"))["rows"]
    for key, review in moved.items():
        station, school = stations[key], schools[key][1][0]
        require(shapes[key]["point"] == review["point"] and evidence[key]["lots"] == [review["pnu"]]
                and station[2] == "boundary" and schools[key][0] and school[3] == "boundary" and school[4],
                f"Missing boundary measurements for {key}")
        for row in (mapped[key], searchable[key]):
            require(row["name"] == review["name"] and row["homes"] == review["homes"]
                    and row["coordinates"] == review["point"] == station[5]
                    and row["coordinates"] != review["previous"], f"Incorrect apartment pin for {key}")
            require(row["grades"][1].get("stationDistanceMetres") == station[1]
                    and row["grades"][5].get("schoolDistanceMetres") == school[2]
                    and row["grades"][1].get("distanceBasis") == row["grades"][5].get("distanceBasis") == "boundary"
                    and row["grades"][1].get("source") == f"https://www.openstreetmap.org/node/{station[7]}/history/{station[8]}"
                    and row["grades"][5].get("source") == f"https://www.openstreetmap.org/{school[4]}"
                    and school[0] == review["schoolId"]
                    and review["school"] in row["grades"][5]["label"], f"Stale distances for {key}")
    # A shared register may describe multiple separately managed apartment sites.
    # Check its total area and households once and require disjoint parcel lists.
    for register in {p["register"] for p in evidence.values() if "registerLots" in p}:
        group = [p for p in evidence.values() if p["register"] == register]
        lots = [lot for p in group for lot in p["lots"]]
        blocks = [block for p in group for block in p["residentialBlocks"]]
        require(len(group) > 1 and len(lots) == len(set(lots)) and len(blocks) == len(set(blocks))
                and sum(p["residentialHouseholds"] for p in group) == group[0]["households"]
                and all(sorted(p["registerLots"]) == sorted(lots)
                        and p["households"] == group[0]["households"]
                        and p["measured"] == group[0]["measured"]
                        and p["registered"] == group[0]["registered"] for p in group),
                f"Shared parcel review does not reconcile for {register}")
    manual = {
        "catalog-0ed43121296ddf959ee9a1c1": {250088345: .92707},
        "catalog-3e01a39c26e6f3a1a29c32dd": {840664328: .80868, 840664329: .84290},
    }
    require(manual.keys() <= evidence.keys(), "Missing individually reviewed apartment blocks")
    for key, item in shapes.items():
        row = mapped[key]
        require(row["coordinates"] == item["point"], f"Moved marker for {key}")
        if "identity" in item:
            require(item["identity"] == {"name": row["name"], "homes": row["homes"]},
                    f"Changed apartment identity for reviewed boundary {key}")
        if key in evidence:
            proof = evidence[key]
            lots = proof["lots"]
            area = proof["registered"]
            # For field-by-field reviews, verify every residential title against
            # the component parcel. Do not stretch the cadastral outline to fit OSM.
            buildings = proof.get("buildings")
            require(bool(buildings) == (key in manual), f"Unexpected manual building review for {key}")
            if buildings:
                parts = proof["parts"]
                require(len(parts) == len(item["polygons"]) > 1 and proof["apartmentReference"].startswith("https://")
                        and {p["polygon"] for p in parts} == set(range(len(parts)))
                        and len(buildings) == len({b["title"] for b in buildings}) == len({b["way"] for b in buildings})
                        and len(buildings) == len({b["dong"] for b in buildings})
                        and all(b["households"] == b["flats"] > 0 and b["floors"] > 0
                                and b["inside"] <= 1 for b in buildings)
                        and {b["way"]: b["inside"] for b in buildings if b["inside"] < .95} == manual[key]
                        and min(b["inside"] for b in buildings) == proof["minFootprintRatio"],
                        f"Missing building identity check for {key}")
                for part in parts:
                    members = [b for b in buildings if b["polygon"] == part["polygon"]]
                    require(sorted(b["title"] for b in members) == sorted(part["titles"])
                            and all(b["pnu"] == part["lots"][0] for b in members)
                            and sum(b["households"] for b in members) == part["homes"]
                            and abs(part["area"] - part["measured"]) < .1,
                            f"Building and parcel mismatch for {key}")
            require(proof["register"] and (proof["residentialHouseholds"] or proof["households"]) == row["homes"]
                    and area > 0 and abs(proof["measured"] - area) <= min(30, area * 0.005)
                    and (bool(buildings) or proof.get("minFootprintRatio", 1) >= 0.95), f"Inconsistent building register for {key}")
            if "parts" in proof:
                parts = proof["parts"]
                require([lot for p in parts for lot in p["lots"]] == lots
                        and "+".join(p["register"] for p in parts) == proof["register"]
                        and len({p["register"] for p in parts}) == len(parts)
                        and sum(p["homes"] for p in parts) == row["homes"]
                        and abs(sum(p["area"] for p in parts) - area) < 0.01
                        and abs(sum(p["measured"] for p in parts) - proof["measured"]) < 0.01
                        and all(p["lots"] and p["homes"] > 0 and p["area"] > 0
                                and abs(p["area"] - p["measured"]) <= min(30, p["area"] * .005) for p in parts),
                        f"Inconsistent component registers for {key}")
            region = {"seoul_kras": "11", "gg_kras": "41", "seoul_parcel": "11", "gg_parcel": "41"}.get(item["source"])
            require(region and lots and len(lots) == len(set(lots))
                    and all(len(pnu) == 19 and pnu.isdigit() and pnu.startswith(region) for pnu in lots),
                    f"Unverified parcel list for {key}")
        if item["source"] in ("kras_parcel", "building_footprints"):
            require(not row.get("outline") and row.get("mapReference") == {
                "source": item["source"], "polygons": item["polygons"], "reference": item["reference"]},
                f"Reference geometry incorrectly shown for {key}")
        else:
            require(row.get("keepMapPoint") and row.get("outline") == item["polygons"]
                    and row.get("outlineSource") == item["source"]
                    and row.get("outlineReference") == item["reference"]
                    and not row.get("mapReference"), f"Missing or conflicting site outline for {key}")
    reviewed = json.loads((Path(__file__).resolve().parents[1] / "src/housing/aptCatalogParcelAddressCoverage.json")
                          .read_text(encoding="utf-8"))
    pending = 0
    for key, row in mapped.items():
        grades = row["grades"]
        require(len(grades) == 6, f"Missing public hexagon axis for {key}")
        for axis, g in enumerate(grades):
            if axis == 4 and key in reviewed and g == {
                "grade": None, "score": None, "label": "평지 점수 산정 대기", "pending": "평지 점수 산정 대기"
            }:
                pending += 1
                continue
            require(type(g.get("score")) in (int, float) and 0 <= g["score"] <= 10
                    and not (g.get("pending") or "").startswith("경로 재확인 필요"),
                    f"Invalid public hexagon score for {key}, axis {axis}")
        require(grades == searchable[key]["grades"], f"Map and search grades differ for {key}")
    print(f"Verified map and search for {len(mapped)} complexes, {pending} pending terrain measurements", flush=True)


def verify(origin, expected_entries=None, *, verify_cdn=False):
    health = json.loads(read(origin, "/api/health"))
    require(health.get("status") == "ok" and health.get("firestoreReady") is True, "Apt health check failed")
    require(health.get("openaiConfigured") is True and health.get("aiModel") == "gpt-6-luna", "Apt OpenAI configuration check failed")
    json.loads(read(origin, "/api/registry"))
    def entries():
        return frontend_entry(origin), frontend_entry(origin, "/?view=redevelopment")

    apt_entry, redevelopment_entry = entries()
    if expected_entries is not None:
        for _ in range(4):
            if (apt_entry, redevelopment_entry) == expected_entries:
                break
            time.sleep(5)
            apt_entry, redevelopment_entry = entries()
        require((apt_entry, redevelopment_entry) == expected_entries, "Production did not serve both verified bundles")
    require(apt_entry != redevelopment_entry, "Apt and redevelopment should have separate entry bundles")
    redevelopment_bundle = read(origin, redevelopment_entry).decode()
    require("단지계획" in redevelopment_bundle and "아파트 찾기" not in redevelopment_bundle,
            "The redevelopment entry is missing or includes the Apt search UI")
    bundle = read(origin, apt_entry).decode()
    verify_apt_finder_ui(origin, apt_entry, bundle)
    map_launch = read(origin, "/?view=map&complex=A10023043").decode()
    require(map_launch.count("view=pins") == 2 and "ApartmentMarketMap-" in map_launch
            and map_launch.count("view=detail&amp;id=A10023043") == 1
            and "AptLivingPriceMap-" not in map_launch, "APT launch page is missing scoped preloads")
    require("view=pins" not in read(origin, "/").decode(), "Search must not fetch map data on launch")
    require(all(label not in bundle for label in ("최소 매매가", "매매가 범위")),
            "Removed Apt minimum price or sale-price range filter is still present")
    require(all(text not in bundle for text in (
        "전용 59㎡형 이하 · 입력한 예산 내 최고 실거래가",
        "최근 반영 계약일",
        "매매가 60% · 6각형 20% · 편도 통근시간 20%",
        "초기 상위 8곳까지 카카오맵 편도 경로 조회",
        "계산 조건 · 연", "고정금리·원리금균등 가정입니다.",
        "기본 배점: 가격", "통근 점수에 철도망과 거리·속도·대기시간", "종합 순위 (100점)",
    )), "Removed Apt search explanations are still present")
    require("단지명 또는 지역" not in bundle and "1,000세대 이상 지역" not in bundle, "Removed Apt filters are still present")
    require("\uc785\uc9c0 \ub4f1\uae09\ud45c" not in bundle, "Removed location grade table still appears in the Apt bundle")
    require(all(text not in bundle for text in ("일부 최근 거래의 API 갱신 대기 중", "처리 현황 보기",
                                                "미처리 자료는 다음 수집 때 이어서 분석합니다.")),
            "Removed Apt notices are still present")
    require("84A1형" not in bundle and "/assets/plans/chokjin3/" not in bundle,
            "Apt search entry still contains redevelopment plans")
    for plan_path in (
        "/assets/plans/chokjin3/site-plan.webp",
        "/assets/plans/chokjin3/98d-2.jfif",
        "/assets/plans/samikBeach/208pa.webp",
        "/assets/plans/samikBeach/244pa.webp",
    ):
        plan = read(origin, plan_path)
        require(plan[:4] == b"RIFF" and plan[8:12] == b"WEBP", f"Invalid WebP plan at {plan_path}")
    if verify_cdn:
        verify_plan_origin(origin)
    network = json.loads(read(origin, "/api/apt/transit-network"))
    require(len(network.get("stations", [])) >= 600 and len(network.get("edges", [])) >= 1400
            and {"2", "5", "9", "신분당"}.issubset(network.get("lines", [])),
            "Apt transit network is missing or incomplete")
    search = json.loads(read(origin, "/api/apt/search"))
    verify_apt_search_gap_receipts(search)
    # Two original Seoul entries contain fewer than 1,000 verified residential households.
    # Exactly three previously published Seoul rental management records are
    # now represented by their verified combined developments. Check those
    # three disappear and all six corrected total/share pairs below.
    expected = {"서울": 420 - 3, "과천": 5, "분당": 37, "구성남": 22, "하남": 22}
    directory = search.get("directory", [])
    require(search.get("source") == "APT_FIRESTORE" and len(directory) >= sum(expected.values()),
            "Apt Firestore directory is missing")
    for region, count in expected.items():
        require(sum(row.get("region") == region for row in directory) >= count, f"Missing Apt complexes in {region}")
    added_catalog = json.loads((Path(__file__).resolve().parents[1] / "src/housing/aptGyeonggiCatalog.json").read_text(encoding="utf-8"))
    # K-apt (2026-10) confirmed these two inherited catalog rows have fewer than 1,000 households.
    below_minimum = {"A41183816": 720, "A48772001": 398}
    added_ids = {row["id"] for row in added_catalog["complexes"]} - below_minimum.keys()
    posted_ids = {row["id"] for row in directory}
    require(added_ids.issubset(posted_ids), "Gyeonggi catalog expansion is missing")
    require(not (below_minimum.keys() & posted_ids), "Confirmed sub-1,000-household complexes are still eligible")
    require(len({row.get("id") for row in directory}) == len(directory)
            and all(re.fullmatch(r"(11|41)\d{3}", row.get("lawd", ""))
                    and row.get("homes", 0) >= 1000 and len(row.get("grades", [])) == 6
                    and row["grades"][2].get("grade") in (3, 4, 5)
                    and row["grades"][3].get("grade") in (1, 2, 3, 4, 5) for row in directory),
            "Apt complex IDs, household counts, or location grades are invalid")
    require(all("score" in metric and (metric["score"] is None or
                type(metric["score"]) is int and 0 <= metric["score"] <= 10)
                for row in directory for metric in row["grades"]),
            "Apt location scores must be in the 0–10 range or missing")
    by_id = {row["id"]: row for row in directory}
    mixed_pairs = (
        ("A13307204", "A13377902", 3404, 1005),
        ("A10045302", "A10045301", 5150, 2034),
        ("A14272304", "A14272311", 5327, 1497),
        ("A10044002", "A10044001", 1870, 336),
        ("A10045404", "A10045402", 2282, 684),
        ("A10027920", "A10027969", 1702, 333),
        ("A13003202", "A13075403", 1542, 432),
        ("A13187305", "A13176902", 1650, 335),
        ("A13201208", "A13275302", 2450, 734),
        ("A15303002", "A15303202", 2336, 564),
        ("A41222114", "A41271701", 2922, 504),
        ("A13606004", "A13606005", 4516, 580),
        ("A12181103", "A12181102", 1992, 568),
    )
    for sale_id, rental_id, total, rental in mixed_pairs:
        require(sale_id in by_id and rental_id not in by_id and by_id[sale_id]["homes"] == total
                and abs(by_id[sale_id].get("details", {}).get("rentalShare", -1)-100*rental/total)<1e-8,
                f"Verified mixed-tenure total or duplicate rental marker is wrong for {sale_id}")
    living_areas = json.loads((Path(__file__).resolve().parents[1] /
                               "src/housing/aptSeoulLivingAreas.json").read_text(encoding="utf-8"))["complexes"]
    require(all(row.get("livingArea") == living_areas.get(row["id"]) for row in directory)
            and by_id["A13704104"].get("livingArea") == "반포"
            and by_id["A10020230"].get("livingArea") == "잠실2",
            "Verified Seoul living areas are missing or incorrect in Apt search")
    for apt_id, homes, score in (("A48090113", 1551, 6), ("A43772723", 1074, 4)):
        require(by_id[apt_id]["homes"] == homes and by_id[apt_id]["grades"][2].get("score") == score,
                f"Verified household count and score missing for {apt_id}")
    require(all(by_id[row["id"]].get("details", {}).get("rentalShare") == 100
                for row in added_catalog["complexes"] if row.get("rental") and row["id"] in added_ids),
            "The exclusively rental classification is missing from Apt's published directory")
    # Geometry fallback is allowed only with separately labeled, reproducible endpoints.
    wolgot_station = by_id["A42983405"]["grades"][1]
    require(wolgot_station.get("score") == 8 and wolgot_station.get("distanceBasis") == "boundary"
            and "월곶역 1번 출구 · 경계 직선거리 289m" in wolgot_station.get("label", "")
            and wolgot_station.get("source") == "https://www.openstreetmap.org/node/3408217106",
            "Wolgot fallback should use the verified exit and must not impersonate a walk")
    gileum_station = by_id["A13611202"]["grades"][1]
    require(gileum_station.get("score") == 6 and gileum_station.get("distanceBasis") == "boundary"
            and "직선거리 453m" in gileum_station.get("label", ""),
            "Gileum fallback should not reuse the disputed reference-point route")
    require(all(isinstance(metric["score"], int)
                for apt_id in added_ids for metric in by_id[apt_id]["grades"]),
            "Gyeonggi catalog location scores are incomplete")
    require(by_id["A13704104"]["grades"][0]["score"] == 9
            and by_id["A10023043"]["grades"][0]["score"] == 10
            and any(row["grades"][0]["score"] == 0
                    and "단지명·시공사 자료에서 확인된 브랜드 없음" in (row["grades"][0].get("label") or "") for row in directory),
            "Named brand scoring is missing")
    require(by_id["A13084804"]["grades"][0]["score"] == 7
            and by_id["A13376906"]["grades"][0]["score"] == 7
            and by_id["A13375902"]["grades"][0]["score"] == 10,
            "Registered builders are missing from legacy complex brand scores")
    reviewed_brand_eras = {
        "A13010006": 6,  # Janghan Hyundai Hometown
        "A12201003": 8,  # Baekryeonsan Hillstate before the 2019 renewal
        "A10024719": 9,  # Hillstate Sinchon after the renewal
        "A46378626": 1,  # Jeongja Sangnok Maeul's documented former builder
    }
    require(all(by_id[key]["grades"][0]["score"] == score for key, score in reviewed_brand_eras.items()),
            "Verified former contractor and trademark scores were not applied in search")
    uberfield_brand = by_id["A10024433"]["grades"][0]
    require(uberfield_brand.get("score") == 7
            and "롯데건설·SK에코플랜트 공동시공" in (uberfield_brand.get("label") or ""),
            "Uberfield consortium brand was not applied")
    school_neighbours = json.loads((Path(__file__).resolve().parents[1] /
                                    "src/housing/aptSchoolProximity.20261209.json").read_text(encoding="utf-8"))
    require(school_neighbours.get("A42375506", [None, None, None, None])[3] == "touch"
            and school_neighbours.get("A13407104", [None, None, None, None])[3] == "near-five"
            and all(school_neighbours.get(cid, [None, None, None, None])[3] == "near"
                    for cid in ("catalog-51de9347cd89b7f7a9abac5f", "catalog-1fce91a4b4fb97bb306a93a9")),
            "Verified Gwangmyeong and Pyeongchon school boundary cases are missing")
    school_roads = json.loads((Path(__file__).resolve().parents[1] /
                                "src/housing/aptSchoolRoadEvidence.20261209.json").read_text(encoding="utf-8"))
    require(bool(school_roads), "Expected at least one imagery-verified road")
    for apt_id, road in school_roads.items():
        record = school_neighbours.get(apt_id)
        require(record is not None and record[3] == "near-five"
                and record[1] == road["metres"] and record[2] == road["campus"]
                and road["streetView"].startswith("https://www.google.com/maps/")
                and road["aerial"].startswith("https://server.arcgisonline.com/"),
                f"Road imagery does not match the measured school gap for {apt_id}")
    reviewed_eight = json.loads((Path(__file__).resolve().parents[1] /
                                 "src/housing/aptSchoolNearEightEvidence.20261209.json").read_text(encoding="utf-8"))
    mapped_footway = {apt_id: row for apt_id, row in reviewed_eight.items() if row.get("footway")}
    naver_coverage = {apt_id: row for apt_id, row in reviewed_eight.items() if row.get("naver")}
    require(len(reviewed_eight) == 40 and sum(row["assigned"] for row in reviewed_eight.values()) == 34
            and len(naver_coverage) == 12 and sum(row["assigned"] for row in naver_coverage.values()) == 10
            and sum(row["mappedRoad"] for row in naver_coverage.values()) == 2
            and not (mapped_footway.keys() & naver_coverage.keys())
            and len(mapped_footway) == 13 and sum(row["assigned"] for row in mapped_footway.values()) == 12
            and not (reviewed_eight.keys() & school_roads.keys()),
            "Unexpected scope of the aerial, mapped-footway and NAVER coverage school proximity cases")
    owner_confirmed_roads = {"catalog-267e97f396e368dac6b92d00", "A15879502", "A12104007"}
    require(owner_confirmed_roads <= school_neighbours.keys() and not (owner_confirmed_roads & reviewed_eight.keys()),
            "Do not apply the Naver no-coverage override to the three roads confirmed by the owner")
    for apt_id, reviewed in reviewed_eight.items():
        old = school_neighbours.get(apt_id)
        require(5 < reviewed["metres"] <= 8 and (reviewed["aerial"].startswith("https://server.arcgisonline.com/")
                    or reviewed.get("naver") and reviewed["aerial"].startswith("https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/"))
                and (not reviewed.get("footway") or re.fullmatch(r"https://www\.openstreetmap\.org/way/\d+", reviewed["footway"]))
                and (not reviewed.get("naver") or reviewed["naver"] ==
                     "https://navermaps.github.io/maps.js.ncp/docs/tutorial-1-Layers.html")
                and (old is None or old == [reviewed["name"],reviewed["metres"],reviewed["campus"],"near"]),
                f"Invalid or mismatched school evidence for {apt_id}")
        if apt_id in by_id:
            grade = by_id[apt_id]["grades"][5]
            require(grade.get("schoolProximity") == "near-eight-reviewed" and grade.get("score") == 10
                    and grade.get("source") == (reviewed.get("naver") or reviewed.get("footway") or reviewed["aerial"]) and grade.get("crossings") is None,
                    f"User-approved school score missing for {apt_id}")
    for apt_id, (name, distance, ref, kind) in school_neighbours.items():
        require(kind == "touch" and distance == 0 or kind == "near-five" and 0 < distance <= 5
                or kind == "near" and 5 < distance < 10,
                f"School geometry evidence has invalid distance for {apt_id}")
        if apt_id in by_id and apt_id not in reviewed_eight and apt_id not in SUWON_FINAL_2027 and apt_id not in CURRENT_REVIEWED_OUTLINE_SCHOOLS:
            grade = by_id[apt_id]["grades"][5]
            road = school_roads.get(apt_id)
            expected_kind = "near-five-road" if road else kind
            expected_source = road["streetView"] if road else "https://www.openstreetmap.org/" + ref
            require(grade.get("schoolProximity") == expected_kind and grade.get("score") == (9 if road or kind == "near" else 10)
                    and grade.get("source") == expected_source
                    and name in grade.get("label", "") and grade.get("crossings") is None,
                    f"School boundary priority did not apply to {apt_id}")
    require(school_neighbours.get("A10021122", [None, None, None, None])[3] == "touch",
            "Contact evidence must apply without a unique assigned school")
    official_contact = by_id["A10020623"]["grades"][5]
    require(official_contact.get("score") == 10 and official_contact.get("distanceBasis") == "boundary-touch"
            and official_contact.get("crossings") is None and "도덕초등학교" in official_contact.get("label", ""),
            "Shared school boundary must score 10 without claiming the road crossing condition")
    cheolsan_xi = by_id["A42370301"]["grades"][5]
    require(cheolsan_xi.get("score") == 10 and cheolsan_xi.get("distanceBasis") == "boundary-touch"
            and cheolsan_xi.get("crossings") is None and "철산초등학교" in cheolsan_xi.get("label", ""),
            "The verified Cheolsan Elementary map-boundary contact was not applied")
    cat_access = json.loads(read(origin, "/apt-hex-access/20261209/5.json"))
    central = cat_access["538ac89a15676929b9cf4d32"]
    require(central["station"][3] == "boundary" and central["school"][0] == "청계초등학교"
            and central["school"][3] == "boundary" and central["school"][1] > 0,
            "Catalog map details lack the new station and school evidence")
    for apt_id, expected, distance, crossing in (("A10027602", 8, None, None),
                                                  ("A10025263", 8, 66, None),
                                                  ("A10024433", 9, 197, 1)):
        if apt_id in school_neighbours:
            continue
        grade = by_id[apt_id]["grades"][5]
        require(grade["score"] == expected and (distance is None or f"{distance}m" in grade.get("label", ""))
                and (crossing is None or grade.get("crossings") == crossing),
                f"Reviewed school route scores are missing for {apt_id}")
    for apt_id, meters in (("A13876113", 74), ("A10027359", 91), ("A10022811", 94)):
        if apt_id in school_neighbours:
            continue
        school = by_id[apt_id]["grades"][5]
        require(school.get("score") == 9 and school.get("crossings") == 1
                and f"{meters}m" in (school.get("label") or ""), f"Reviewed school crossing is missing for {apt_id}")
    walks = json.loads((Path(__file__).resolve().parents[1] / "src/housing/aptShortestWalks.json").read_text(encoding="utf-8"))
    merged_walk_aliases = {rental_id for sale_id, rental_id, _, _ in mixed_pairs
                           if sale_id in by_id and rental_id in walks["complexes"] and rental_id not in by_id}
    require(walks["audit"]["total"] - len(below_minimum) - len(merged_walk_aliases) <= len(directory),
            "Apt's distance inputs exceed the published catalog after verified eligibility exclusions")
    require(sum(isinstance(row["grades"][1].get("score"), int) and bool(row["grades"][1].get("source"))
                for row in directory) >= len(directory) - 12,
            "Apt station walking or boundary distance coverage regressed")
    reviewed_routes = json.loads((Path(__file__).resolve().parents[1] / "src/housing/aptReviewedSchoolRoutes.json").read_text(encoding="utf-8"))["complexes"]
    adjacent_schools = {apt_id for apt_id, review in reviewed_routes.items()
                        if any(route.get("adjacent") and route.get("crossings") == 0 for route in review["routes"])}
    require({"A10024479", "A10027920"}.issubset(adjacent_schools), "Expected adjacent school evidence is missing")
    for apt_id in sorted(adjacent_schools):
        if apt_id in school_neighbours:
            continue
        school = by_id[apt_id]["grades"][5]
        require(school.get("score") == 10 and school.get("crossings") == 0
                and school.get("adjacentSchool") is True
                and "차도 횡단 없음" in (school.get("label") or ""),
                f"Verified adjacent school crossing score is missing for {apt_id}")
    reviewed_straight = {}
    for apt_id, meters in (("A15681503", 40), ("A15180705", 189)):
        if apt_id in school_neighbours:
            continue
        school = by_id[apt_id]["grades"][5]
        require(any(route.get("distanceKind") == "straight" and route.get("meters") == meters
                    for route in reviewed_routes[apt_id]["routes"])
                and school.get("score") == 8 and school.get("crossings") is None
                and f"직선거리 {meters}m" in (school.get("label") or ""),
                f"Verified school distance fallback is missing for {apt_id}")
        reviewed_straight[apt_id] = meters
    boundary_distances = json.loads((Path(__file__).resolve().parents[1] /
                                    "src/housing/aptSchoolBoundaryDistances.json").read_text(encoding="utf-8"))
    access_rows = json.loads((Path(__file__).resolve().parents[1] /
                             "src/housing/aptHexAccess.20261209.json").read_text(encoding="utf-8"))
    for apt_id, (school_name, meters, _, source, _school_id, expected_score) in boundary_distances.items():
        # Approved overrides were independently verified above; do not require the superseded raw distance here.
        if apt_id not in by_id or apt_id in school_neighbours or apt_id in reviewed_eight or apt_id in SUWON_FINAL_2027 or apt_id in GURI_FINAL_2027:
            continue
        if apt_id in REPRESENTATIVE_SCHOOL_IDS:
            verify_representative_school(by_id[apt_id])
            continue
        school = by_id[apt_id]["grades"][5]
        saved = access_rows.get(apt_id, {}).get("school")
        basis = school.get("distanceBasis")
        if saved and basis in ("walk", "boundary-touch"):
            require(saved[3] == basis and school.get("source") == "https://www.openstreetmap.org/" + saved[2]
                    and school.get("crossings") is None and saved[0] in (school.get("label") or "")
                    and (school.get("score") == 10 if basis == "boundary-touch" else school.get("score") <= 8),
                    f"Updated school evidence did not verify for {apt_id}")
        elif saved and basis == "boundary":
            rounded = int(-(-saved[1] // 1))
            require(saved[3] == basis and school.get("source") == "https://www.openstreetmap.org/" + saved[2]
                    and school.get("crossings") is None and school.get("score") <= 8
                    and f"직선거리 {rounded:,}m" in (school.get("label") or ""),
                    f"Updated school boundary distance did not verify for {apt_id}")
        else:
            require(school.get("score") == expected_score and school.get("crossings") is None
                    and school.get("source") == f"https://www.openstreetmap.org/{source}"
                    and f"{school_name} · 단지 경계→학교 경계 직선거리 {meters:,}m" in (school.get("label") or ""),
                    f"Measured school boundary distance did not verify for {apt_id}")
    for field, axis in (("station", 1), ("school", 5)):
        covered = {row["id"] for row in directory if isinstance(row["grades"][axis].get("score"), int)
                   and row["grades"][axis].get("source")}
        excluded_with_walk = {apt_id for apt_id in below_minimum if walks["complexes"].get(apt_id, {}).get(field)}
        require(len(covered) >= walks["audit"][field] - len(excluded_with_walk) - 12,
                f"Updated Apt {field} score coverage regressed")
    recovered_walks = {"A13611202": [1, 5], "A10019865": [5], "A10027691": [5], "A15807707": [5]}
    require(all(isinstance(by_id[apt_id]["grades"][axis]["score"], int)
                and bool(by_id[apt_id]["grades"][axis].get("source"))
                for apt_id, axes in recovered_walks.items() for axis in axes),
            "Recovered Apt walking scores are missing")
    hansol_rooms = [layout.get("rooms", 0) for layout in by_id["A46374428"].get("unitTypes", [])
                    if layout.get("area") == 37.67]
    require(hansol_rooms and min(hansol_rooms) == 2, "Apt search is missing the verified 37.67 m² two-bedroom layout")
    station = by_id["A10023043"]["grades"][1]
    require(station.get("grade") in (1, 2, 3, 4, 5) and bool(station.get("source"))
            and by_id["A10023043"]["grades"][4].get("grade") in (1, 2, 3, 4, 5)
            and has_school_evidence(by_id["A10023043"]["grades"][5])
            and has_school_evidence(by_id["A10025010"]["grades"][5]),
            "Apt walking, terrain, and school evidence is missing")
    months = search.get("months", [])
    snapshots = search.get("snapshotMonths", [])
    require(3 <= len(months) <= 6 and set(snapshots).issubset(months)
            and set(search.get("retainedMonths", [])).issubset(months)
            and bool(search.get("latestContractDate"))
            and sum(map(len, search.get("prices", {}).values())) >= 2000,
            "Apt search transaction coverage dropped below the safety threshold")
    tier_map = json.loads(read(origin, "/api/apt/living-prices"))
    tier_rows = {row["name"]: row for row in tier_map["rows"]}
    tier_sample_ids = [item["complex"]["id"] for row in tier_rows.values() for item in row["samples"]]
    tier_recommendations = json.loads(read(origin, "/api/apt/living-prices?view=recommendation"))
    rental_ids = {item["id"] for item in directory if item.get("details", {}).get("rentalShare") == 100}
    rental_ids.update(rental_id for _, rental_id, _, _ in mixed_pairs)

    def metres_between(a, b):
        lat_a, lon_a = map(math.radians, a)
        lat_b, lon_b = map(math.radians, b)
        hav = math.sin((lat_a-lat_b)/2)**2 + math.cos(lat_a)*math.cos(lat_b)*math.sin((lon_a-lon_b)/2)**2
        return 12_742_000 * math.asin(math.sqrt(min(1, hav)))

    priced_tiers = [row["price"] for row in tier_rows.values() if row["price"] is not None]
    require([row["price"] for row in tier_map["rows"]]
            == sorted(priced_tiers, reverse=True) + [None] * (len(tier_rows) - len(priced_tiers)),
            "Apt living areas must be ordered by descending price, with unpriced areas last")
    anchor_price = tier_rows.get("압구정", {}).get("price")
    if anchor_price is None:
        anchor_price = max(priced_tiers, default=0)

    def recommendation_price_band(price):
        if price >= anchor_price:
            return 1
        steps = math.floor(math.log(anchor_price / price) / math.log(1.05) + 0.5)
        return (10 + max(1, steps)) / 10

    require(tier_recommendations["revision"] == tier_map["revision"]
            and not (rental_ids & set(tier_recommendations["tiers"])),
            "Rental-only apartments must not receive a recommendation tier")
    assigned_rows = [(name, tier, member) for name, tier in tier_rows.items()
                     for member in tier["assignedMembers"]]
    require(all(tier["price"] is not None and tier["score"] is not None for _, tier, _ in assigned_rows),
            "Only a priced living area can assign recommendation tiers")
    assigned_from_map = {
        member["id"]: {"name": name, "rank": tier["score"], "priceBandRank": recommendation_price_band(tier["price"])}
        for name, tier, member in assigned_rows
    }
    require(len(assigned_rows) == len(assigned_from_map)
            and assigned_from_map == tier_recommendations["tiers"]
            and all(member["id"] in by_id and member["name"] == by_id[member["id"]]["name"]
                    and member["homes"] == by_id[member["id"]]["homes"]
                    for _, _, member in assigned_rows)
            and any(len(tier["assignedMembers"]) > 5 for tier in tier_rows.values()),
            "Apt tier member lists must resolve to the same scored complexes as the search feed")
    require(tier_map.get("representativeSeparationMetres") == 2000
            and tier_map.get("representativePriceRatio") == 1.75
            and tier_map.get("representativeHouseholdRatio") == 6.5,
            "Apt tiers must publish the distance, price, and household limits")
    for name, tier in tier_rows.items():
        representatives = tier["rankedComparisons"] + tier.get("unpricedRepresentatives", [])
        points = [row.get("coordinates") for row in representatives]
        priced = tier["rankedComparisons"]
        require(all(a["price"] >= b["price"] for a, b in zip(priced, priced[1:])),
                f"Apt tier {name} representatives are not ordered by price")
        require(all(max(a["price"], b["price"]) <= min(a["price"], b["price"]) * 1.75 + 1
                    and max(a["homes"], b["homes"]) <= min(a["homes"], b["homes"]) * 6.5
                    for a, b in combinations(priced, 2)),
                f"Apt tier {name} uses representatives with dissimilar prices or household counts")
        require(len(representatives) <= 5
                and all(isinstance(p, list) and len(p) == 2 for p in points)
                and all(metres_between(a, b) <= 2000 for a, b in combinations(points, 2))
                and not any((row.get("id") or row.get("marketId")) in rental_ids for row in representatives),
                f"Apt tier {name} has rental, unlocated, too many, or more than 2 km apart representatives")
    pangyo = {s["name"] for s in tier_rows.get("동판교", {}).get("rankedComparisons", [])}
    require(pangyo == {"판교푸르지오그랑블", "봇들마을7단지", "백현마을2단지", "봇들마을8단지", "봇들마을9단지"},
            "East Pangyo representative replacement failed")
    # Keep the general 400-home check, allowing only these two requested comparables.
    reviewed_household_exceptions = {
        ("서판교", "catalog-ce233c5cd74b93996561fa71", 266),
        ("서판교", "catalog-5bf75a94dc94fc8ea5adffc6", 257),
    }
    regional_definition = Path(__file__).resolve().parent / "apt-flow-metropolitan-zones-20261209.json"
    additional_tiers = {row["name"]: row for row in json.loads(regional_definition.read_text(encoding="utf-8"))["areas"]}
    require(tier_map["revision"] == search["revision"] and tier_map["source"] == "APT_FIRESTORE"
            and len(tier_map["months"]) == 12 and len(tier_rows) == len(tier_map["rows"]) == 107 + len(additional_tiers)
            and all(name in tier_rows and tier_rows[name]["region"] == definition["region"]
                    for name, definition in additional_tiers.items())
            and all(not tier_rows[name]["rankedComparisons"] or
                    len(tier_rows[name]["rankedComparisons"]) >= definition.get("minimumRepresentatives", 1)
                    for name, definition in additional_tiers.items())
            and all(tier_rows[name]["price"] and tier_rows[name]["score"] is not None for name in
                    ("킨텍스", "대화·주엽", "마두·백마", "백석", "탄현", "풍동숲속마을", "식사위시티",
                     "고덕국제신도시", "소사벌지구"))
            and {"동판교", "서판교", "성복", "수지", "광교", "고등", "구동탄", "신동탄", "우면", "독산"}.issubset(tier_rows)
            and tier_rows.get("반포", {}).get("price")
            and tier_rows.get("장위", {}).get("price") and tier_rows.get("광운대", {}).get("price")
            and tier_rows["장위"]["includedDongs"] == ["장위동"]
            and "장위동" not in tier_rows["광운대"]["includedDongs"]
            and not {c["name"] for c in tier_rows["장위"]["rankedComparisons"]}
                    & {c["name"] for c in tier_rows["광운대"]["rankedComparisons"]}
            and {"전농동", "용두동"}.issubset(tier_rows["청량리"]["includedDongs"])
            and {"목동", "신정동"}.issubset(tier_rows["목동"]["includedDongs"])
            and bool(tier_map.get("officialSeoulDealingThrough"))
            and bool(tier_map.get("representativeStockAsOf"))
            and tier_map.get("priceBasis") == "highest-unit-price"
            and tier_map.get("saleStatistic") == "highest-confirmed-sale"
            and tier_map.get("representativeOrder") == "unit-price-then-households"
            and bool(tier_map.get("seoulRightsSnapshot"))
            and bool(tier_map.get("gyeonggiRightsSnapshot"))
            and tier_map.get("livingPriceWeight") == "households-100pct"
            and bool(tier_rows.get("위례", {}).get("price"))
            and tier_map.get("minimumArea") == 59
            and tier_map.get("minimumTypeSales") == 1
            and tier_map.get("minimumHouseholds") == 400 and tier_map.get("representativeLimit") == 5
            and len(tier_sample_ids) == len(set(tier_sample_ids))
            and sum(row["referenceDeals"] for row in tier_rows.values()) > 0
            and {"신천", "압구정"}.issubset(tier_rows)
            and all(row["score"] is not None for row in tier_rows.values() if row["price"] is not None)
            and all((row["price"] is not None) == (row["complexCount"] > 0 and not row["missingHouseholds"])
                    and sum(item["sales"] for item in row["samples"]) + row["referenceDeals"] == row["deals"]
                    and row["complexCount"] == len(row["samples"]) + row["referenceComplexes"]
                    and row["complexCount"] <= min(5-len(row.get("unpricedRepresentatives", [])), row["candidateComplexes"])
                    and (not row["complexCount"] or abs(sum(c["weight"] for c in row["rankedComparisons"]) - 1) < 1e-8)
                    and len(row["rankedComparisons"]) == row["complexCount"]
                    and row["assessment"]["counts"]["eligible"] == row["candidateComplexes"]
                    and row["assessment"]["counts"]["type_unverified"] == 0
                    and all(c["name"] != "참고 단지" and c["sales"] >= 1 and c.get("tradeKind") in (0, 1, 2)
                            and (c["homes"] >= 400 or
                                 (row["name"], c.get("marketId"), c["homes"]) in reviewed_household_exceptions)
                            and 59 <= c["representativeArea"]["minimum"] < c["representativeArea"]["maximum"] <= 1000
                            and c["areaSource"] in ("official", "sales") for c in row["rankedComparisons"])
                    and (row["areaBasis"]["minimum"],row["areaBasis"]["maximum"]) == (
                        min((c["representativeArea"]["minimum"] for c in row["rankedComparisons"]),default=0),
                        max((c["representativeArea"]["maximum"] for c in row["rankedComparisons"]),default=0))
                    and (row["basis"] == "mixed" or row["price"] is not None)
                    and (row["basis"] != "mixed" or not row["complexCount"] or all(
                        count < row["complexCount"] for count, _ in
                        (row["coverage"]["standard"], row["coverage"]["alternate"])))
                    for row in tier_rows.values()),
            "Apt living-area tier coverage or minimum sample count is incorrect")
    if tier_map["months"][-1] == "202611":
        for name, definition in additional_tiers.items():
            if not definition.get("minimumRepresentatives"):
                continue
            row = tier_rows[name]
            require(row["price"] is not None and row["score"] is not None
                    and all(item.get("tradeKind") == 0 and (item.get("id") or item.get("marketId") or item.get("mapPointUrl"))
                            for item in row["rankedComparisons"]),
                    f"Reviewed living area {name} requires verified ordinary sales and map links")
            reviewed_ids = definition.get("reviewedMemberIds")
            require(reviewed_ids is None or all(member["id"] in reviewed_ids for member in row["assignedMembers"]),
                    f"Reviewed living area {name} absorbed a complex outside its reviewed membership")
    if tier_map["months"][0] <= "202512" and tier_map["months"][-1] >= "202611":
        require(all(tier_rows[name]["price"] is not None for name in ("미금", "태전", "고등")),
                "The confirmed December gap-fill tiers must have prices in their verified window")
    if tier_map["months"][0] <= "202512" and tier_map["months"][-1] >= "202611":
        expected_local_tiers = {
            "오전": {"호계e편한세상", "호계2차현대홈타운", "모락산현대", "의왕더샵캐슬", "의왕센트라인데시앙"},
            "호계": {"평촌어바인퍼스트", "평촌 센텀퍼스트", "평촌더샵아이파크아파트"},
            "의왕시청": {"e편한세상고천파크루체", "의왕시청역 SK VIEW IPARK",
                         "의왕시청역 풍경채어바니티", "고천지구 대방디에트르센트럴"},
            "평촌": {"아크로베스티뉴", "향촌현대5차", "평촌트리지아", "귀인마을현대홈타운", "향촌현대4차"},
            "인덕원": {"인덕원삼성", "인덕원삼호", "인덕원푸르지오 엘센트로아파트",
                      "인덕원숲속마을4단지", "인덕원센트럴푸르지오"},
            "비산": {"평촌래미안푸르지오아파트", "평촌자이아이파크", "평촌엘프라우드아파트", "평촌자이퍼스니티"},
        }
        for name, names in expected_local_tiers.items():
            reps = tier_rows[name]["rankedComparisons"]
            require({c["name"] for c in reps} == names and all(c.get("coordinates") for c in reps),
                    f"Apt tier {name} is missing requested representative names or map pins")
    if tier_map["months"][0] <= "202512" and tier_map["months"][-1] >= "202611":
        reviewed_additions = {
            "분당": {"A46390707", "catalog-2e6580fa3a6b9fdfad7b16ae", "catalog-336a2e7f79da7ec8937aa7c8",
                     "catalog-6dc7b27f22b588727fb09ac0", "catalog-ebf5c9af670cda436f2ab4e4"},
            "하안": {"A42374401", "A42385005", "A42384503", "A42385302", "A42384502"},
        }
        for area, expected in reviewed_additions.items():
            reps = tier_rows[area]["rankedComparisons"]
            require({c.get("id") or c.get("marketId") for c in reps} == expected
                    and all(c.get("outline") and c.get("coordinates") for c in reps),
                    f"Reviewed {area} representatives must each have a valid price, exact link and boundary")
    if tier_map["months"][-1] == "202611":
        for area, count in (("시흥능곡역", 5), ("송도센트럴파크", 5), ("까치울역", 1)):
            row = tier_rows[area]
            require(len(row["rankedComparisons"]) >= count and not row.get("fallbackPriceWindow")
                    and all(rep.get("outline") and (rep.get("id") or rep.get("marketId") or rep.get("mapPointUrl"))
                            for rep in row["rankedComparisons"]),
                    f"Apt tier {area} must use its verified recent sales, map links and boundaries")
    for name, tier in tier_rows.items():
        points = [c["coordinates"] for c in tier["rankedComparisons"] if c.get("coordinates")]
        if points:
            expected = [median(axis) for axis in zip(*points)]
            require(len(tier["anchor"]) == 2 and all(abs(a - b) < 1e-9 for a, b in zip(tier["anchor"], expected)),
                    f"Apt tier {name} does not use the verified representative coordinate median")
    regional_rows = tier_map["centralRows"]
    all_rows = list(tier_rows.values()) + regional_rows
    require(len(set(r["name"] for r in all_rows)) == len(all_rows) and
            all(row.get("regional") and not row.get("withinCity") and row["price"] > 0
                and 1 <= len(row["rankedComparisons"]) <= 5 for row in regional_rows),
            "Regional tiers missing or duplicated")
    priced_tiers = [r["price"] for r in all_rows if r["price"] is not None]
    city_tiers = {row["name"]: row for row in regional_rows}
    members = tier_recommendations["centralTiers"]
    stock = {row["id"]: row for row in search["mapSearch"]["directory"] if row.get("central")}
    require({r["region"] for r in regional_rows} == {"대전", "세종", "부산", "포항"}
            and all(key in stock and stock[key]["central"]["tenure"] != "임대"
                    and tier["name"] in city_tiers and tier["rank"] == city_tiers[tier["name"]]["score"]
                    and tier["priceBandRank"] == recommendation_price_band(city_tiers[tier["name"]]["price"])
                    for key, tier in members.items()), "Regional finder tiers differ from the map")
    for name, row in city_tiers.items():
        group = row["rankedComparisons"]
        require(len({r["id"] for r in group}) == len(group)
                and all(r["homes"] >= 400 and members[r["id"]]["name"] == name and r["sales"] > 0
                        and stock[r["id"]]["coordinates"] == r["coordinates"] for r in group)
                and abs(sum(r["price"] * r["weight"] for r in group) - row["price"]) <= 1.0001
                and all(metres_between(a["coordinates"], b["coordinates"]) <= 2000
                        and max(a["price"], b["price"]) <= min(a["price"], b["price"]) * 1.75 + 1.4
                        and max(a["homes"], b["homes"]) <= min(a["homes"], b["homes"]) * 6.5
                        for a, b in combinations(group, 2)), f"Invalid representative group for {name}")
    occupied_lower_bands = sorted({recommendation_price_band(price) for price in priced_tiers if price < anchor_price})
    expected_by_band = {band: (11 + index) / 10 for index, band in enumerate(occupied_lower_bands)}

    def expected_tier_score(row):
        price = row["price"]
        if price is None:
            return None
        return 1 if price >= anchor_price else expected_by_band[recommendation_price_band(price)]

    require(all(row["score"] == expected_tier_score(row) for row in all_rows)
            and tier_map["highestScore"] == max((row["score"] for row in all_rows
                                                 if row["score"] is not None), default=1),
            "Apt living-area ranks must tie within each price band and advance by 0.1 between occupied bands")
    expected_seoul_refresh = {
        "방화": {"방화동성아파트", "방화4단지", "방화동부센트레빌"},
        "자양": {"자양우성7차"},
        "장위": {"푸르지오 라디우스 파크"},
    }
    refresh_ranges = tier_map["months"][0] <= "202512" and tier_map["months"][-1] >= "202611"
    if refresh_ranges:
        jayang = tier_rows["자양"]
        jayang_representatives = jayang["rankedComparisons"]
        seoul_refresh_path = regional_definition.parents[1] / "src/housing/aptTierSeoulRefresh.json"
        seoul_exact = json.loads(seoul_refresh_path.read_text(encoding="utf-8"))["exactComparisons"]
        riverpark = next(c for c in seoul_exact if c.get("kaptId") == "A10023099" and c["tier"] == "자양")
        riverpark_sale = any(area >= 59 and price > 0 and floor > 0 and kind == 0
                             and date[:7].replace("-", "") in tier_map["months"]
                             for date, area, price, floor, kind in riverpark["rows"])
        # The verified River Park comparison is outside the operating directory.
        # A complete group may exclude it when its location breaks the 2 km limit.
        require(any(c.get("id") == "A10023099" for c in jayang_representatives)
                or (len(jayang_representatives) == 5 and jayang["candidateComplexes"] >= 6 and riverpark_sale
                    and any(metres_between(c["coordinates"], riverpark["coordinates"]) > 2000
                            for c in jayang_representatives)),
                "Apt tier Jayang must retain its verified River Park Signature coverage")
        require(all(names.issubset({c["name"] for c in tier_rows[zone]["rankedComparisons"]})
                    for zone, names in expected_seoul_refresh.items())
                and any(c.get("id") == "A10022859" and c.get("price", 0) >= 293159
                        for c in tier_rows["개포"]["rankedComparisons"]),
                "Verified Seoul transaction refresh is missing for the source window")
    yongsan_targets = tier_rows["한강로"]["reviewedTargets"]
    require(len(yongsan_targets) == 8 and len({row["name"] for row in yongsan_targets}) == 8
            and all(0 <= row["sales"] <= row["cleanSales"] for row in yongsan_targets)
            and all(row.get("status") in ("eligible", "sample_short", "no_sales", "excluded_by_households") for row in yongsan_targets)
            and not any(row.get("reviewedTargets") for name, row in tier_rows.items() if name != "한강로"),
            "The reviewed Yongsan comparison list is incomplete or duplicated")
    tier_entry = frontend_entry(origin, "/?view=tiers")
    require(tier_entry == apt_entry,
            f"Apt tier view must use the current Apt frontend (home {apt_entry}, tier {tier_entry})")
    map_directory = json.loads(read(origin, "/api/apt/directory"))
    require({row["id"] for row in map_directory["directory"]} == set(by_id) and "prices" not in map_directory,
            "Apt map directory is incomplete or contains transaction history")
    map_by_id = {row["id"]: row for row in map_directory["directory"]}
    require(all(map_by_id[key]["grades"][0]["score"] == score for key, score in reviewed_brand_eras.items()),
            "Verified former contractor and trademark scores differ between map and search")
    require(all(by_id[apt_id].get("unitTypes") == row.get("unitTypes") for apt_id, row in map_by_id.items()),
            "Verified apartment unit types differ between search and map")
    verify_suwon_final_school_boundaries(by_id)
    verify_suwon_final_school_boundaries(map_by_id)
    verify_gwangmyeong_final_school_assignments(by_id)
    verify_gwangmyeong_final_school_assignments(map_by_id)
    verify_guri_final_school_boundaries(by_id)
    verify_guri_final_school_boundaries(map_by_id)
    verify_current_reviewed_outline_schools(by_id)
    verify_current_reviewed_outline_schools(map_by_id)
    school_zone_evidence = json.loads((Path(__file__).resolve().parents[1] /
                                        "src/housing/aptOfficialSchoolZoneMatch.20260920.json").read_text(encoding="utf-8"))
    search_school_zones = verify_official_school_zone_matches(by_id, school_zone_evidence)
    map_school_zones = verify_official_school_zone_matches(map_by_id, school_zone_evidence)
    require(search_school_zones == map_school_zones, "Official school-zone coverage differs across search and map")
    print(f"Verified {len(search_school_zones)} identity-backed official school zones in search and map", flush=True)
    require(all(row.get("livingArea") == living_areas.get(row["id"]) for row in map_directory["directory"]),
            "Verified Seoul living areas differ between the map and search")
    checked_boundaries = (boundary_distances.keys() | reviewed_eight.keys()) & by_id.keys()
    for apt_id in sorted(adjacent_schools | reviewed_straight.keys() | checked_boundaries):
        require(map_by_id[apt_id]["grades"][5] == by_id[apt_id]["grades"][5],
                f"Apt map and search differ for the school score of {apt_id}")
    for apt_id in ("A10020623", "A42370301", "A42983405", "A13611202", "A13704104"):
        require(map_by_id[apt_id]["grades"] == by_id[apt_id]["grades"],
                f"Apt map and search differ for policy check {apt_id}")
    print(f"Verified {len(adjacent_schools)} reviewed school passages, boundary and name scoring in map and search", flush=True)
    expected_outlines = json.loads((Path(__file__).resolve().parents[1] /
                                    "src/housing/aptGwangmyeongMapOutlines.json").read_text(encoding="utf-8"))["complexes"]
    require(all(map_by_id[apt_id].get("outline") for apt_id in expected_outlines),
            "Gwangmyeong map directory lacks a reviewed apartment boundary")
    print(f"Verified {len(expected_outlines)} Gwangmyeong map boundaries", flush=True)
    for apt_id, source_id in (("A44695410", "771906172"), ("A44658209", "771906168")):
        outline = map_by_id.get(apt_id, {})
        require(bool(outline.get("outline")) and outline.get("outlineSource") == "osm"
                and outline.get("outlineReference") == f"https://www.openstreetmap.org/way/{source_id}",
                f"Verified Bora-dong polygon missing for {apt_id}")
    supplement = Path(__file__).resolve().parents[1] / "src/housing/apt-map-outlines"
    for file in supplement.glob("osm-gyeonggi-review-*.json"):
        for apt_id, record in json.loads(file.read_text(encoding="utf-8")).items():
            published = map_by_id.get(apt_id, {})
            require(published.get("outline") == record["outline"]
                    and published.get("outlineSource") == "osm"
                    and published.get("outlineReference") == record["references"][0],
                    f"Reviewed Gyeonggi apartment outline or its provenance missing for {apt_id}")
    supplemental_ids = {apt_id for file in supplement.glob("osm-*.json")
                        for apt_id in json.loads(file.read_text(encoding="utf-8"))}
    if supplemental_ids:
        require("A42270608" in supplemental_ids and "A10023362" in supplemental_ids
                and len(supplemental_ids) >= 300, "The reviewed map supplement is incomplete")
        for apt_id in supplemental_ids & map_by_id.keys():
            require(bool(map_by_id[apt_id].get("outline")), f"Apt map boundary missing for {apt_id}")
        print(f"Verified {len(supplemental_ids & map_by_id.keys())} supplemental map boundaries", flush=True)
    catalog_ref = json.loads(read(origin, "/api/apt/catalog-market-directory"))
    # Validate the actual map bootstrap and ID lookup on both candidate and production.
    for route, full in (("directory", map_directory), ("catalog-market-directory", catalog_ref)):
        pins = json.loads(read(origin, f"/api/apt/{route}?view=pins"))["directory"]
        primary = [row for row in full["directory"] if not row.get("catalogTile")]
        require(len(pins) == len(primary) and all(
            (pin["id"], pin["name"], pin.get("coordinates")) == (row["id"], row["name"], row.get("coordinates"))
            and (pin.get("details", {}).get("rentalShare") == 100) == ((row.get("details") or {}).get("rentalShare") == 100)
            and not set(pin).difference({"id", "name", "coordinates", "labelPoint", "details"})
            for pin, row in zip(pins, primary)), f"Map pin inventory differs: {route}")
    for selected_row in (map_directory["directory"][0], next(r for r in catalog_ref["directory"] if r.get("catalogTile")),
                         next(r for r in catalog_ref["directory"] if r["id"] == "A10020289")):
        detail = json.loads(read(origin, "/api/apt/catalog-market-directory?view=detail&id=" + selected_row["id"]))
        require(detail.get("complex") == selected_row, "Map detail mismatch for " + selected_row["id"])
    verify_apt_hexagon_directory(search, map_directory, catalog_ref)
    central_ids = verify_central_directory(search, map_directory, catalog_ref)
    # The existing pin audit below checks the exact Seoul/Gyeonggi inventory.
    # Keep its scope unchanged after checking the full map/search union above.
    catalog_ref = {"directory": [row for row in catalog_ref["directory"] if row["id"] not in central_ids]}
    catalog_ids = {row["id"] for row in catalog_ref["directory"]}
    require(len(catalog_ids) >= 114 and "catalog-d9ab675f3ab0ee2acce2c16f" in catalog_ids
            and "catalog-5d74e47161b6e725d8e9cf50" in catalog_ids
            and all("rows" not in row and row.get("marketOnly") for row in catalog_ref["directory"]),
            "Public Apt catalog must only expose official map directory facts")
    hill_id = "catalog-9ac9aa45354121a7ec9768e8"
    hill_map = next(row for row in catalog_ref["directory"] if row["id"] == hill_id)
    hill_tier = next(row for row in tier_rows["한남"]["rankedComparisons"] if row["name"] == "한남더힐")
    require(hill_tier.get("marketId") == hill_id and hill_tier.get("outlineSource") == "vworld"
            and hill_tier.get("outline") == hill_map.get("outline")
            and hill_tier.get("coordinates") == hill_map.get("coordinates")
            and len(hill_map["outline"][0][0]) == 168 and hill_map.get("homes") == 600,
            "Hannam The Hill must share its official outline and marker across both maps")
    hill_history = json.loads(read(origin, f"/api/apt/market-history?complex={hill_id}"))
    require(len(hill_history["rows"]) >= 9 and ["2026-11-10", 208.478, 1375000, 5] in hill_history["rows"],
            "Hannam The Hill is missing the saved verified apartment sales")
    forest_id = "catalog-ed08ad7506a7e1e8598ceb58"
    forest_map = next(row for row in catalog_ref["directory"] if row["id"] == forest_id)
    forest_tier = next(row for row in tier_rows["성수"]["rankedComparisons"] if row["name"] == "서울숲아이파크리버포레1차")
    require(forest_tier.get("marketId") == forest_id and forest_tier.get("outlineSource") == "vworld"
            and forest_tier.get("outline") == forest_map.get("outline")
            and forest_tier.get("coordinates") == forest_map.get("coordinates")
            and forest_map.get("homes") == 825 and forest_map["grades"][0].get("score") == 7,
            "Seoul Forest River Foret Phase 1 is not linked to its exact outline and public facts")
    forest_history = json.loads(read(origin, f"/api/apt/market-history?complex={forest_id}"))
    require(forest_history["rows"] == [["2026-11-09", 59.9925, 302000, 22], ["2026-04-06", 59.9304, 274000, 25]],
            "Seoul Forest River Foret Phase 1 reported sale history is not verified")
    summary = json.loads(read(origin, "/api/apt/map-recent-peaks"))
    pin = summary["peaks"].get(forest_id)
    eligible = [row for row in forest_history["rows"] if summary["fallbackSince"] <= row[0] <= summary["through"]]
    if eligible:
        date, area, price, _ = max(eligible, key=lambda row: (row[0] >= summary["since"], row[2] / row[1], row[0], row[2]))
        require(pin == {"price": price, "area": area, "date": date, "older": date < summary["since"]},
                "Seoul Forest River Foret Phase 1 map price does not match saved detail trade")
    else:
        require(pin is None, "Apt map price pin must not show a trade outside its history window")
    # Pin and detail must agree for a valid active transaction that has a
    # distinct cancellation with the same projected date/area/price/floor.
    twin_id = "A10024719"
    twin_history = json.loads(read(origin, f"/api/apt/market-history?complex={twin_id}"))
    twin_rows = [row for row in twin_history["rows"] if summary["fallbackSince"] <= row[0] <= summary["through"]]
    if ["2026-10-06", 84.6043, 200000, 9] in twin_rows:
        date, area, price, _ = max(twin_rows, key=lambda row: (row[0] >= summary["since"], row[2] / row[1], row[0], row[2]))
        require(summary["peaks"].get(twin_id) == {"price": price, "area": area, "date": date, "older": date < summary["since"]},
                "An active Apt transaction was wrongly hidden by a cancelled twin")
    for area, apt_id, minimum in (
        ("마포", "catalog-b231daf20a57763f90676041", 8),
        ("위례", "catalog-dfe784369b7870d6f6594287", 7),
        ("평촌", "catalog-28fb17ef9f2275852689f319", 62),
    ):
        record = next(row for row in catalog_ref["directory"] if row["id"] == apt_id)
        representative = next(row for row in tier_rows[area]["rankedComparisons"] if row.get("marketId") == apt_id)
        history = json.loads(read(origin, f"/api/apt/market-history?complex={apt_id}"))
        require(representative.get("outline") == record.get("outline") and representative.get("coordinates") == record.get("coordinates")
                and bool(record.get("outline")) and len(history.get("rows", [])) >= minimum,
                f"Reviewed Apt map market link did not verify for {apt_id}")
    # Any currently published reviewed reference must resolve to the exact
    # same market record; no inferred aliases or rights-to-sale substitution.
    review_dir = Path(__file__).resolve().parents[1] / "src/housing/apt-map-outlines"
    review_data = {}
    for source in sorted(review_dir.glob("market-reviewed-*.json")):
        reviewed = json.loads(source.read_text(encoding="utf-8"))
        require(not (set(reviewed) & set(review_data)), "Duplicate reviewed Apt market IDs")
        review_data.update(reviewed)
    by_catalog = {row["id"]: row for row in catalog_ref["directory"]}
    recent_market_reviews = {
        row["id"]: row for row in json.loads(
            (review_dir.parent / "aptTierRepresentativeReviewDec21.json").read_text(encoding="utf-8"))
        if row.get("market")
    }
    for apt_id, review in recent_market_reviews.items():
        record = by_catalog.get(apt_id)
        history = json.loads(read(origin, f"/api/apt/market-history?complex={apt_id}"))
        require(record and record.get("outline") and record["coordinates"] == review["coordinates"]
                and record["name"] == review["name"] and record["homes"] == review["homes"]
                and {tuple(sale) for sale in review["sales"]} <= {tuple(sale) for sale in history.get("rows", [])},
                f"Apt reviewed station lacks a matching map detail or saved market history: {apt_id}")
    verified_point_index = json.loads(read(origin, "/apt-catalog-points/20261209.json"))
    points = verified_point_index["points"]
    # Verified supplemental map entries can also open the detail view by ID.
    point_details = {key for key, point in points.items() if len(point) > 4 and point[4] is True}
    market_backfill_ids = set(json.loads(read(origin, "/apt-catalog-market-backfill/20261209.json")))
    detailed_complexes = map_by_id.keys() | by_catalog.keys() | point_details | market_backfill_ids
    station_reviews = [record for filename in (
        "aptStationTierReview.json", "aptRegionalTierReviewSeoul.json", "aptRegionalTierReviewGyeonggi.json",
        "aptTierRepresentativeReviewDec21.json",
    ) for record in json.loads((review_dir.parent / filename).read_text(encoding="utf-8"))]
    station_ids = {(record["area"], record["id"]): record for record in station_reviews}
    station_identities = {(record["area"], record["name"], record["homes"], tuple(record["coordinates"])): record
                          for record in station_reviews}
    def reviewed_station(area, row):
        link_id = row.get("id") or row.get("marketId")
        return (station_ids.get((area, link_id)) if link_id else
                station_identities.get((area, row["name"], row["homes"], tuple(row["coordinates"]))))
    missing_details = [
        (area, row["name"])
        for area, tier in tier_rows.items()
        if area not in additional_tiers
        for row in tier["rankedComparisons"]
        if not row.get("outline") or ((row.get("id") or row.get("marketId")) not in detailed_complexes
                                      and not reviewed_station(area, row))
    ]
    require(not missing_details, f"Apt tier representatives missing a detail link or outline: {missing_details}")
    regional_archive = json.loads((review_dir.parent / "aptMetropolitanTierArchive.json").read_text(encoding="utf-8"))
    archived_outlines = json.loads((review_dir.parent / "aptMetropolitanTierCatalogOutlines.json").read_text(encoding="utf-8"))
    incheon_outlines = json.loads((review_dir / "metro-incheon-osm-20261221.json").read_text(encoding="utf-8"))
    archive_points = {}
    for _, _, key, name, *_ in regional_archive["rows"]:
        if key.startswith("reference:"):
            record_id = key.removeprefix("reference:")
            point = tuple(regional_archive["coordinates"][key])
            identity = (name, regional_archive["homes"][record_id], point)
            archive_points.setdefault(identity, set()).add(record_id)
    require(tier_map["metropolitanArchiveSources"] == regional_archive["sources"],
            "Apt regional reference sources differ from the reviewed transaction archive")
    for area in sorted(additional_tiers.keys() | {record["area"] for record in station_reviews}):
        for row in tier_rows[area]["rankedComparisons"]:
            identity = (row["name"], row["homes"], tuple(row["coordinates"]))
            archived_ids = archive_points.get(identity, set())
            station_review = reviewed_station(area, row)
            link_id = row.get("id") or row.get("marketId")
            map_link = row.get("mapPointUrl")
            if link_id:
                archived_outline = archived_outlines.get(link_id)
                station_detail = False
                if link_id not in detailed_complexes and station_review and station_review["id"] == link_id:
                    history = json.loads(read(origin, f"/api/apt/market-history?complex={link_id}"))
                    station_detail = any(entry[1] >= 59 for entry in history.get("rows", ()))
                require(link_id in detailed_complexes or station_detail or
                        (link_id in archived_ids and archived_outline and archived_outline ==
                         [row["coordinates"], row.get("outline"), row.get("outlineSource")]),
                        f"Apt regional representative detail does not resolve: {area} {row['name']}")
            else:
                require((archived_ids or station_review) and map_link,
                        f"Apt regional representative has no verified map point: {area} {row['name']}")
                parsed = urlsplit(map_link)
                lat, lon = parsed.path.removeprefix("/link/map/").split(",")
                require(parsed.scheme == "https" and parsed.netloc == "map.kakao.com"
                        and parsed.path.startswith("/link/map/") and not parsed.query and not parsed.fragment
                        and (float(lat), float(lon)) == tuple(row["coordinates"]),
                        f"Apt regional map link does not match its verified point: {area} {row['name']}")
                for archived_id in archived_ids & incheon_outlines.keys():
                    outline = incheon_outlines[archived_id]
                    require(row.get("outlineSource") == "osm" and row.get("outline") == outline["outline"]
                            and row.get("outlineReference") == outline["source"],
                            f"Apt Incheon representative outline differs from its verified record: {area} {row['name']}")
    new_owner_groups = {
        "광명": ({"A10020377", "A10023536", "A10021702", "A10024531", "A10022961"}, {"A42376401"}),
        "염창": ({"A15805303"}, set()),
        "서판교": ({"catalog-ce233c5cd74b93996561fa71", "catalog-5bf75a94dc94fc8ea5adffc6", "catalog-ed78c49d69c46d7835adb94c", "A46341003"}, {"A46379108", "catalog-1038496135c545adcf57f729"}),
        "수내": ({"catalog-f7b5c9ec64a3b81a954c0996", "catalog-aa59aef395c56404a4c6eb7c", "catalog-76e820cfd14d0dc5a1a9d79e"}, {"A46377908"}),
        "오리": ({"catalog-b459d74bbad049433d2758a8", "catalog-64d083b9f93d4a4bf9ed690b"}, set()),
        "신동탄": ({"catalog-4c54b49cebb37f483fe1cceb", "catalog-9e4f36d61c3ae69716f8dfd8"}, {"A10026888", "catalog-eb4e71791459f42194d2d62e"}),
        "광교": ({"A10025483"}, {"catalog-af3d65ad283614a90250bf81"}),
    }
    for area, (included, excluded) in new_owner_groups.items():
        ids = {row.get("id") or row.get("marketId") for row in tier_rows[area]["rankedComparisons"]}
        require(included <= ids and not (ids & excluded), f"December 10 representative changes failed: {area}")
    for area, apt_id, source in (
        ("자양", "A10023099", "vworld"),
        ("청량리", "A10020081", "sales_plan"),
        ("장위", "catalog-ac34d79510a8d843bcd11809", "sales_plan"),
        ("서판교", "catalog-ce233c5cd74b93996561fa71", "vworld"),
        ("서판교", "catalog-5bf75a94dc94fc8ea5adffc6", "vworld"),
        ("수내", "catalog-f7b5c9ec64a3b81a954c0996", "osm"),
        ("수내", "catalog-aa59aef395c56404a4c6eb7c", "osm"),
        ("수내", "catalog-76e820cfd14d0dc5a1a9d79e", "osm"),
        ("신동탄", "catalog-4c54b49cebb37f483fe1cceb", "osm"),
        ("신동탄", "catalog-9e4f36d61c3ae69716f8dfd8", "vworld"),
        ("신동탄", "A10028055", "osm"),
        ("신동탄", "A10027830", "osm"),
    ):
        row = next((x for x in tier_rows[area]["rankedComparisons"] if (x.get("id") or x.get("marketId")) == apt_id), None)
        record = map_by_id.get(apt_id) or by_catalog[apt_id]
        if row is None and apt_id == "A10023099":
            require(record.get("outlineSource") == source and bool(record.get("outline")),
                    "Jayang River Park Signature must retain its verified map outline")
            continue
        require(row and row.get("outlineSource") == source and bool(row.get("outline"))
                and row["outline"] == record.get("outline") and not row.get("projectReference"),
                f"December 10 detail link or outline did not verify: {apt_id}")
    seongsan = map_by_id["A12185004"]
    require(seongsan.get("outlineSource") == "vworld" and len(seongsan.get("outline", [])) == 2,
            "Seongsan Siyoung needs both confirmed current residential parcels")
    doksan14 = next(x for x in tier_rows["독산"]["rankedComparisons"] if x.get("name") == "독산주공14단지")
    require(doksan14.get("marketId") == "catalog-29e0f60d524ffece8a6c1605"
            and len(json.loads(read(origin, "/api/apt/market-history?complex=catalog-29e0f60d524ffece8a6c1605")).get("rows", [])) == 67,
            "Doksan 14 must link to its already-verified market record")
    for zone, expected in (
        ("방화", {"catalog-3f0ba9c357f994860440a34d": (1, "vworld")}),
        ("수지", {"catalog-626a2b64642e86b230f8154a": (1, "vworld"), "catalog-5c58251d0b616cf9aba0c1c4": (1, "vworld")}),
        ("의왕시청", {"catalog-b7bc088606950ebad1723836": (1, "osm"),
                     "catalog-01f47fe26e43f2e28c37f820": (1, "osm"), "catalog-e370fd4fe9e7459fa1fbafe8": (1, "osm"),
                     "catalog-2cd284bfdb2e5ddac15ab4d4": (1, "sales_plan")}),
        ("태전", {"catalog-6fa2c9f252a42b4d67ceef76": (1, "osm")}),
        ("오전", {"catalog-31448007f48ea9fe5117f36a": (1, "osm"), "catalog-0b52061cbb81b106e7e3ab27": (1, "sales_plan")}),
        ("홍제", {"catalog-bf79f5cd4a124e9781120899": (1, "vworld")}),
        ("광운대", {"catalog-598ce860ac986c697efa8996": (1, "sales_plan")}),
        ("평촌", {"A10022268": (3, "osm")}),
        ("비산", {"A10022506": (2, "osm"), "catalog-1dc98fa28ce385c20c430641": (2, "sales_plan")}),
        ("덕은", {k: (1, "osm") for k in (
            "catalog-e9b625382649c36885d630fa", "catalog-8e4253fc9552b55ff13cfd54",
            "catalog-46094eaeea15c64f909ff909", "catalog-4b64b9f7fe42bdcb0a33f9a6")}),
    ):
        reps = {x.get("id") or x.get("marketId"): x for x in tier_rows[zone]["rankedComparisons"]}
        for key, (count, source) in expected.items():
            entry = reps[key]
            canonical = map_by_id.get(key) or by_catalog.get(key)
            require(canonical and len(entry.get("outline", [])) == count and entry.get("outlineSource") == source
                    and entry["outline"] == canonical.get("outline"),
                    f"Reviewed outline or linked complex missing: {zone} / {key}")
    for zone, catalog_id, filename in (
        ("오전", "catalog-0b52061cbb81b106e7e3ab27", "market-reviewed-dec10-uiwang-followup.json"),
        ("비산", "catalog-1dc98fa28ce385c20c430641", "market-reviewed-dec10-deogeun-anyang.json"),
    ):
        expected_outline = json.loads((review_dir / filename).read_text(encoding="utf-8"))[catalog_id]["outline"]
        rep = next(x for x in tier_rows[zone]["rankedComparisons"] if (x.get("id") or x.get("marketId")) == catalog_id)
        detail = map_by_id.get(catalog_id) or by_catalog[catalog_id]
        require(rep.get("outline") == detail.get("outline") == expected_outline,
                f"Corrected residential outline not served in both Apt entry points: {catalog_id}")
    ssangyong_id = "catalog-5b693594d444e85b51194bf1"
    ssangyong = next(r for r in tier_rows["태전"]["rankedComparisons"] if r.get("marketId") == ssangyong_id)
    lx_parcel = json.loads((review_dir / "market-reviewed-dec10-uiwang-followup.json").read_text(encoding="utf-8"))[ssangyong_id]
    require(ssangyong.get("outlineSource") == "lx_parcel" and len(ssangyong.get("outline", [])) == 1
            and ssangyong["outline"] == by_catalog[ssangyong_id]["outline"] == lx_parcel["outline"]
            and lx_parcel.get("pnu") == "4161011000106870000",
            "Taejeon Ssangyong 3 must show its verified LX reference parcel, not building footprints")
    city_hall_sk = json.loads(read(origin, "/api/apt/market-history?complex=catalog-2cd284bfdb2e5ddac15ab4d4"))
    require(not city_hall_sk.get("rows") and len(city_hall_sk.get("rightsRows", [])) == 3
            and all(row[-1] == "입주권" for row in city_hall_sk["rightsRows"]),
            "Uiwang City Hall SK must keep three observed occupancy rights separate")
    naeson_ids = {
        "A43708008": (2, "vworld"), "A43770703": (4, "vworld"),
        "A10020620": (1, "gov24"), "catalog-b242d3948e965726e6287b16": (1, "vworld"),
    }
    naeson = {r.get("id") or r.get("marketId"): r for r in tier_rows["내손"]["rankedComparisons"]}
    nearby = {r.get("id") or r.get("marketId") for r in tier_rows["인덕원"]["rankedComparisons"]}
    require(set(naeson) == set(naeson_ids) and not (nearby & naeson.keys()), "Naeson must have four distinct requested representatives")
    for key, (part_count, source) in naeson_ids.items():
        require(len(naeson[key].get("outline", [])) == part_count and naeson[key].get("outlineSource") == source,
                f"Naeson outline did not verify for {key}")
    sk_id = "A10020620"
    sk_survey = json.loads((review_dir / "canonical-naeson-dec10.json").read_text(encoding="utf-8"))[sk_id]
    sk_map = map_by_id[sk_id]
    require(sk_map.get("outlineSource") == "gov24" and len(sk_survey["outline"][0][0]) == 23
            and sk_map.get("outline") == naeson[sk_id].get("outline") == sk_survey["outline"]
            and sk_map.get("coordinates") == naeson[sk_id].get("coordinates") == sk_survey["coordinates"],
            "Naeson Xi SK VIEW must serve the same surveyed outline and point in both views")
    for public_rows in (by_id, map_by_id):
        for apt_id in sorted(REPRESENTATIVE_SCHOOL_IDS):
            verify_representative_school(public_rows[apt_id])
    naeson_sk = json.loads(read(origin, "/api/apt/market-history?complex=A10020620"))
    require(len(naeson_sk.get("rightsRows", [])) == 14 and naeson["A10020620"]["tradeKind"] in (1, 2)
            and sum(row[-1] == "입주권" for row in naeson_sk["rightsRows"]) == 10,
            "Naeson Xi SK VIEW rights history was not verified")
    for zone, ids in {
        "오전": {"A43183405", "A43176406"},
        "호계": {"A10023559", "A10022907", "A10025336"},
    }.items():
        reps = {r.get("id"): r for r in tier_rows[zone]["rankedComparisons"]}
        require(ids <= reps.keys() and all(reps[k].get("outline") and k in map_by_id for k in ids),
                f"Apt {zone} canonical representative links or boundaries are missing")
    gmc = next(x for x in tier_rows["광명"]["rankedComparisons"] if x.get("id") == "A10020377")
    winner = next(x for x in tier_rows["염창"]["rankedComparisons"] if x.get("id") == "A15805303")
    gmc_history = json.loads(read(origin, "/api/apt/market-history?complex=A10020377"))
    require(gmc.get("tradeKind") == 1 and gmc.get("outline") and winner.get("tradeKind") == 0 and winner.get("outline")
            and ["2026-07-17", 59.9811, 130000, 34, "입주권"] in gmc_history.get("rightsRows", []),
            "Gwangmyeong Central IPark or Yeomchang Winner trade and outline did not verify")
    reviewed_point_details = {
        "catalog-e47c95bce3449012f9c26e3f",
        "catalog-cf757824b47cfcdc6acefabc",
        "catalog-9ec142425bd2cbfffb8ee6dd",
        "catalog-f5d8c52c7be11db789c6fa3c",
        "catalog-ec6920a5e95b331a43f3b3d7",
    }
    # The unified directory also contains tile-only listings and verified address
    # additions. Only the original market cohort overlaps five reviewed points.
    address_records = {}
    for filename in ("aptCatalogAddressCoverage.json", "aptCatalogTierAddressCoverage.json",
                     "aptCatalogSeoulAddressCoverage.json"):
        additions = json.loads((review_dir.parent / filename).read_text(encoding="utf-8"))
        require(address_records.keys().isdisjoint(additions), f"Duplicate Apt address in {filename}")
        address_records.update(additions)
    require(len(address_records) == 213, "Previously verified Apt address data changed")
    rechecked = json.loads((review_dir.parent / "aptCatalogRecheckedAddressCoverage.json").read_text(encoding="utf-8"))
    require(len(rechecked) == 1456 and address_records.keys().isdisjoint(rechecked)
            and all(row.get("source") and row.get("coordinates") and row.get("homes", 0) > 0
                    and row.get("linkedRentalId") not in catalog_ids for row in rechecked.values()),
            "Rechecked Apt records incomplete or rental entries counted twice")
    address_records.update(rechecked)
    parcel_review = json.loads((review_dir.parent / "aptCatalogParcelAddressCoverage.json").read_text(encoding="utf-8"))
    require(address_records.keys().isdisjoint(parcel_review)
            and all(r.get("coordinateSource") and r["homes"] > 0 for r in parcel_review.values()),
            "Parcel review has duplicate or unverified addresses")
    address_records.update(parcel_review)
    tenure = json.loads((review_dir.parent / "aptParcelTenure.json").read_text(encoding="utf-8"))
    audit = json.loads(Path(__file__).with_name("apt_parcel_review_20261222.json").read_text(encoding="utf-8"))
    require(len(audit) == 312 and {k for k,v in audit.items() if v["status"] == "add"} == parcel_review.keys()
            and all(k not in by_id and k not in by_catalog for k,v in audit.items() if v["status"] != "add"),
            "Parcel review has missing decisions or a second pin for a linked or excluded record")
    for owner, counts in tenure.items():
        row = by_id.get(owner) or by_catalog.get(owner)
        homes = counts["saleHomes"] + counts["rentalHomes"]
        require(row and row["homes"] == homes
                and abs(row.get("details", {}).get("rentalShare", -1) - 100*counts["rentalHomes"]/homes) < 1e-8,
                f"Incorrect ownership and rental allocation for {owner}")
        if owner in address_records:
            require(address_records[owner]["homes"] == counts["saleHomes"], f"Owner scope changed for {owner}")
            address_records[owner]["homes"] = homes
    tile_ids = {key for key, row in by_catalog.items() if row.get("catalogTile")}
    market_ids = catalog_ids - tile_ids - address_records.keys()
    require(len(tile_ids) == 5138 and len(address_records) == 213 + len(rechecked) + len(parcel_review)
            and address_records.keys() <= catalog_ids and tile_ids.isdisjoint(address_records)
            and all(by_catalog[key].get(field) == record[field] for key, record in address_records.items()
                    for field in ("name", "homes", "address", "originalAddress", "coordinates")),
            "Apt map tiles or verified address records missing, duplicated or mismatched")
    withdrawn = set(json.loads(read(origin, "/apt-catalog-outlines/20261208/index.json"))["withdrawn"])
    active_points = points.keys() - withdrawn
    require(len(points) == 176 and sum(row[3] for row in points.values()) == 13
            and not (points.keys() & by_id.keys())
            and len(active_points) == 175 and (points.keys() & catalog_ids) == active_points
            and (points.keys() & market_ids) == reviewed_point_details
            and (points.keys() & tile_ids) == active_points - reviewed_point_details
            and all(by_catalog[key]["name"] == points[key][0] and by_catalog[key]["coordinates"] == points[key][1:3]
                    for key in active_points - reviewed_point_details)
            and all(not points[key][3] and by_catalog[key].get("outline") for key in reviewed_point_details)
            and verified_point_index["source"].startswith("https://data.seoul.go.kr/")
            and verified_point_index["gyeonggiSource"] == "https://www.data.go.kr/data/15045882/fileData.do",
            "Verified map points must resolve once to their active tile or reviewed market record")
    owner_tier_changes = {
        "서현": ("효자촌(현대)", None, "catalog-1e919067ebbcf599f1e6c236"),
        "명일": ("삼익맨션", "강동헤리티지자이", "catalog-d8e2509bda8bbb42f085de41"),
        "북아현": ("신촌푸르지오", None, "catalog-369cafb253a99731a0156f53"),
        "신길": ("신길파크자이", "영등포푸르지오", "catalog-80de6b2cca05dba7cdc30af2"),
        "마곡": ("마곡엠밸리7단지", "우장산힐스테이트", "A15721007"),
        "답십리": ("성동자이리버뷰 (청계리버뷰자이)", None, "catalog-3eb342de667d836b8744596a"),
    }
    for area, (name, removed, apt_id) in owner_tier_changes.items():
        ranking = tier_rows[area]["rankedComparisons"]
        matches = [q for q in ranking if q["name"] == name]
        require(len(matches) == 1 and (matches[0].get("id") or matches[0].get("marketId")) == apt_id
                and all(q["name"] != removed for q in ranking), f"Requested Apt tier edit missing or duplicated: {area}")
    tiereone_history = json.loads(read(origin, "/api/apt/market-history?complex=catalog-28d332097b302b33ffd531077"))
    require(all(q["name"] != "더샵 분당티에르원" for q in tier_rows["정자"].get("unpricedRepresentatives", []))
            and all(q["name"] not in {"더샵 분당파크리버", "미켈란쉐르빌"}
                    for q in tier_rows["정자"]["rankedComparisons"])
            and by_catalog.get("catalog-4f99483ac50b7beee7799446", {}).get("name") == "더샵 분당파크리버"
            and (tiereone_history.get("rows") or tiereone_history.get("rightsRows")
                 or all(q["name"] != "더샵 분당티에르원" for q in tier_rows["정자"]["rankedComparisons"]))
            and tiereone_history.get("noticeSupply", {}).get("bands") ==
                [[66,191000,197400],[74,223000,231800],[84,243000,268400]],
            "Tiere One must stay off Jeongja's tier list without a transaction; retain original supply in map details")
    xi = next(q for q in tier_rows["답십리"]["rankedComparisons"] if q.get("marketId") == "catalog-3eb342de667d836b8744596a")
    require(not xi.get("projectReference") and xi.get("outline") and xi.get("outlineSource") == "housing_plan",
            "Seongdong Xi business link was not removed or site-plan outline is missing")
    suji = tier_rows["수지"]["rankedComparisons"]
    seongbok = tier_rows["성복"]["rankedComparisons"]
    def tier_identity(row):
        return row.get("id") or row.get("marketId") or row["name"]
    require(bool(tier_rows["수지"]["price"] and tier_rows["성복"]["price"])
            and any(tier_identity(t) in {"catalog-b63fede45de22b7d91445a74", "A10025555"} for t in suji)
            and any(tier_identity(t) == "A10025412" for t in seongbok)
            and not ({tier_identity(t) for t in suji} & {tier_identity(t) for t in seongbok})
            and not any("동천센트럴자이" in t["name"] for t in seongbok),
            "Seongbok and Suji must have distinct eligible representatives")
    daewon = next(t for t in tier_rows["미금"]["rankedComparisons"] if t["name"] == "금곡청솔마을대원")
    require(daewon.get("marketId") == "catalog-eb90c76bb06d03403a07e642"
            and daewon.get("outlineSource") == "osm" and daewon.get("outline"),
            "Cheongsol Daewon tier card was not linked to its verified market record")
    lacerbo = by_catalog["catalog-b322aac0280f35453c4ee2ad"]
    lacerbo_rights = json.loads(read(origin, "/api/apt/market-history?complex=catalog-b322aac0280f35453c4ee2ad"))
    require(lacerbo.get("outlineSource") == "sales_plan" and len(lacerbo.get("outline", [])) == 1
            and "cleanup.seoul.go.kr/" in lacerbo.get("outlineReference", "")
            and lacerbo_rights.get("recruitmentNotice", "").endswith(".pdf"),
            "Lacerbo must show its sales-plan reference and both source links")
    point_boundary_records = verified_point_index.get("boundaryEvidence", {})
    singil_id = "catalog-f7ca9356bb861c72f4bb46be"
    singil = points[singil_id]
    require(len(point_boundary_records) == 25
            and singil_id not in point_boundary_records and singil_id in tile_ids
            and singil[0] == "신길우성2차" and singil[7] == "osm" and singil[6][0][0][0] == singil[6][0][0][-1]
            and point_boundary_records.keys() | {singil_id} == {apt_id for apt_id, p in points.items() if len(p) >= 7 and p[6]},
            "Verified catalog boundary cohort differs")
    point_fact_shards = {}
    for apt_id, point in points.items():
        name, lat, lon, rental = point[:4]
        require(re.fullmatch(r"catalog-[a-f0-9]{24}", apt_id) and name
                and 36.8 <= lat <= 38.4 and 126.3 <= lon <= 128.0 and isinstance(rental, bool),
                f"Invalid point-only map record {apt_id}")
        token = apt_id.removeprefix("catalog-")
        shard = token[0]
        if shard not in point_fact_shards:
            point_fact_shards[shard] = json.loads(read(origin, f"/apt-catalog-facts/20261208/{shard}.json"))
        require(token in point_fact_shards[shard], f"Point-only listing has no detail record {apt_id}")
    mixed_map_only = (
        ("A13302001", "A13388001", 1332, 510),
        ("A13373301", "A13373302", 1148, 211),
        ("A15210107", "A15278301", 1236, 304),
        ("A41183811", "A41137221", 1150, 645),
        ("A41183807", "A41174822", 912, 496),
        ("A12119007", "A12177802", 951, 311),
        ("A13402305", "A13472201", 643, 247),
        ("A14207202", "A14207201", 690, 180),
        ("A13813006", "A13873701", 438, 153),
        ("A13402002", "A13402304", 649, 264),
        ("A12009304", "A12009001", 704, 150),
        ("catalog-f5fe1acece67ceed18e9c35b", "A13375904", 774, 238),
    )
    for owner, rental_id, total, rent in mixed_map_only:
        row = by_catalog.get(owner, {})
        require(owner not in by_id and rental_id not in (by_catalog.keys() | by_id.keys())
                and row.get("homes") == total and row.get("coordinates")
                and abs(row.get("details", {}).get("rentalShare", -1) - 100*rent/total) < 1e-8,
                f"Verified mixed-tenure catalog listing missing or duplicated: {owner}")
    # The map can also resolve catalog-only selections directly from its static facts shards.
    facts_shards = {}
    for apt_id in (mapped_footway.keys() | naver_coverage.keys()) - (by_id.keys() | by_catalog.keys()):
        require(re.fullmatch(r"catalog-[a-f0-9]{24}", apt_id), f"Missing mapped-footway complex {apt_id}")
        token = apt_id.removeprefix("catalog-")
        shard = token[0]
        if shard not in facts_shards:
            facts_shards[shard] = json.loads(read(origin, f"/apt-catalog-facts/20261208/{shard}.json"))
        require(token in facts_shards[shard], f"Missing mapped-footway map listing {apt_id}")
    for apt_id, review in reviewed_eight.items():
        if apt_id in by_catalog:
            grade = by_catalog[apt_id]["grades"][5]
            require(grade.get("score") == 10 and grade.get("schoolProximity") == "near-eight-reviewed"
                    and grade.get("source") == (review.get("naver") or review.get("footway") or review["aerial"])
                    and grade.get("crossings") is None,
                    f"Approved school score missing from the catalog directory for {apt_id}")

    access_fill = json.loads(read(origin, "/apt-hex-access/20261209/vacant-axis-fill.json"))
    require(len(access_fill) == 389
            and sum("school" in item for item in access_fill.values()) == 386
            and sum("station" in item for item in access_fill.values()) == 6
            and all(axis[3] == "boundary" for item in access_fill.values() for axis in item.values()),
            "Apt verified vacant access-axis supplement is missing or not distance-only")
    survey_fill = json.loads(read(origin, "/apt-catalog-terrain/seoul-survey-dec09-supplement.json"))
    require(len(survey_fill) == 14,
            "Apt verified terrain supplement is incomplete")
    market_backfill = json.loads(read(origin, "/apt-catalog-market-backfill/20261209.json"))
    require(len(market_backfill) == len(set(market_backfill)) == 2020,
            "Apt bulk transaction listing availability is incomplete")
    for backfill_id, since, through, count in (
        ("catalog-00ff4bab962da46c16dc5337", "2025-12-01", "2026-11-30", 6),
        ("catalog-00080d078e26b98582d9b82b", "2024-12-08", "2026-12-07", 21),
    ):
        history = json.loads(read(origin, f"/api/apt/market-history?complex={backfill_id}"))
        require(backfill_id in market_backfill and history.get("officialSince") == since
                and history.get("officialThrough") == through and len(history.get("rows", [])) == count,
                f"Apt bulk transaction history not published: {backfill_id}")
        rows = [row for row in history["rows"] if summary["fallbackSince"] <= row[0] <= summary["through"]]
        if rows:
            date, area, price, _ = max(rows, key=lambda row: (
                row[0] >= summary["since"], row[2] / row[1], row[0], row[2]))
            require(summary["peaks"].get(backfill_id) == {
                "price": price, "area": area, "date": date, "older": date < summary["since"]},
                f"Apt bulk history and map price disagree: {backfill_id}")

    for area, catalog_id, rings, trades in (
        ("북아현", "catalog-369cafb253a99731a0156f53", [32, 24], 25),
        ("신길", "catalog-80de6b2cca05dba7cdc30af2", [63], 18),
    ):
        cadastre = by_catalog[catalog_id]
        match = next(q for q in tier_rows[area]["rankedComparisons"] if q.get("marketId") == catalog_id)
        history = json.loads(read(origin, f"/api/apt/market-history?complex={catalog_id}"))
        require(cadastre["outlineSource"] == match["outlineSource"] == "seoul_kras"
                and "kras.seoul.go.kr/" in cadastre["outlineReference"]
                and cadastre["outline"] == match["outline"]
                and cadastre["coordinates"] == match["coordinates"]
                and [len(r[0]) for r in cadastre["outline"]] == rings
                and len(history["rows"]) == trades,
                f"Official cadastral geometry or existing trade history mismatch: {catalog_id}")
    for apt_id in ("A43575706", "A42385503"):
        history = json.loads(read(origin, f"/api/apt/market-history?complex={apt_id}"))
        peak = summary["peaks"].get(apt_id)
        require(peak is not None and len(history["rows"]) > 0
                and any(row[:3] == [peak["date"], peak["area"], peak["price"]] for row in history["rows"]),
                f"Verified registry alias is not connected to its map price: {apt_id}")
    flow = json.loads(read(origin, "/apt-tier-flow-v5.json"))
    require(flow["version"] == 5 and len(flow["periods"]) >= 88
            and flow["periods"][0]["label"] == "2006-01"
            and flow["periods"][5]["label"] == "2006-06"
            and [p["months"] for p in flow["periods"][:6]] == list(range(1,7))
            and flow["periods"][-1]["label"] >= "2026-11"
            and any(p.get("anchorMissing") and p.get("observedSales", 0) > 0 for p in flow["periods"][:5])
            and all((x is None if p.get("anchorMissing") else x and x[0] == 100)
                    for p,x in zip(flow["periods"],flow["areas"]["압구정"]["points"]))
            and flow["periods"][0]["coverage"] == flow["periods"][-1]["coverage"] == "서울·경기·인천"
            and flow["areas"]["대화·주엽"]["points"][5] and flow["areas"]["부천상동역"]["points"][5]
            and flow["areas"]["송도센트럴파크"]["points"][-1]
            and all(flow["areas"][zone]["points"][-1] for zone in
                    ("방배","둔촌","방이","수내","오리","의왕시청","고촌","인천터미널역","인천가좌역","검암역")),
            "Historical relative flow missing verified timeline or same-window anchor")
    # Keep the legacy asset available for open tabs and check the active filled asset.
    filled_asset_path = "/apt-tier-flow-observed-v5.json"
    expected_filled = (Path(__file__).resolve().parents[1] / "public" / filled_asset_path.removeprefix("/")).read_bytes()
    actual_filled = read(origin, filled_asset_path)
    require(actual_filled == expected_filled, "Published relative map does not match the verified filled Flow asset")
    filled = json.loads(actual_filled)
    reviewed_flow_path = "/apt-tier-flow-reviewed-history-20261221.json"
    reviewed_flow_bytes = read(origin, reviewed_flow_path)
    require(reviewed_flow_bytes == (Path(__file__).resolve().parents[1] / "public" / reviewed_flow_path[1:]).read_bytes(),
            "Published historical Flow reviews differ from the verified asset")
    reviewed_flow = json.loads(reviewed_flow_bytes)
    reviewed_windows = {(row["area"], row["label"]): row for row in reviewed_flow["windows"]}
    require(reviewed_flow["version"] == 1 and reviewed_flow["baseSha256"] == hashlib.sha256(actual_filled).hexdigest()
            and len(reviewed_windows) == len(reviewed_flow["windows"])
            and ("과천", "2006-02") in reviewed_windows
            and all(("방배", label) in reviewed_windows for label in ("2006-02", "2011-12", "2012-09", "2013-06")),
            "Historical Flow must provide same-window Gwacheon and Bangbae observations")
    recent_gap_reviews = {("방배", "2022-12"), ("방배", "2023-03"),
                          ("성수", "2008-03"), ("청계", "2022-09"), ("위례", "2015-06"), ("둔촌", "2022-12")}
    require(recent_gap_reviews <= reviewed_windows.keys(),
            "Verified ordinary sales are missing from the repaired Flow windows")
    late_bangbae = reviewed_windows["방배", "2022-12"]
    require(late_bangbae["point"][1] == 4
            and {sample[1] for sample in late_bangbae["sample"]} == {"방배1차현대홈타운", "방배삼호1차"},
            "December 2022 Bangbae must show its actual verified alternative complexes")
    gwacheon_no_sales = {"2008-03", "2008-06"}
    require(all(reviewed_windows["과천", label].get("olderSaleDate") == "2007-07-21"
                and reviewed_windows["과천", label]["sample"] == [["reb-41290100007447", "과천주공8단지", 1400]]
                for label in gwacheon_no_sales)
            and all(filled["areas"]["과천"]["points"][index] is None
                    for index, period in enumerate(filled["periods"]) if period["label"] in gwacheon_no_sales),
            "Gwacheon's empty six-month windows must use the verified earlier ordinary sale")
    require(reviewed_windows["과천", "2006-02"]["point"][1] == 1
            and reviewed_windows["과천", "2006-02"]["sample"][0][2] == 1110
            and "주공4" in reviewed_windows["과천", "2006-02"]["sample"][0][1],
            "Early Gwacheon must use the verified former Gwacheon Jugong 4 observation")
    base_flow_indices = {period["label"]: index for index, period in enumerate(filled["periods"])}
    for (area, label), row in reviewed_windows.items():
        index = base_flow_indices[label]
        period = filled["periods"][index]
        require((row["start"], row["end"]) == (period["start"], period["end"])
                and row["anchorSales"] == filled["areas"][filled["anchor"]]["points"][index][1]
                and filled["areas"][area]["points"][index] is None
                and row["point"][0] > 0 and row["point"][1] >= 1
                and 1 <= len(row["sample"]) <= 5 and all(sample[2] >= 400 for sample in row["sample"]),
                f"Historical Flow replacement does not match an observed base window: {area} {label}")
        if "olderSaleDate" in row:
            latest = datetime.fromisoformat(row["olderSaleDate"])
            oldest = datetime.fromisoformat(row.get("olderSalesSince", row["olderSaleDate"]))
            require(oldest <= latest < datetime.fromisoformat(period["start"]),
                    f"Historical Flow fallback uses a sale within or after the selected window: {area} {label}")
    june_2014 = next(i for i, p in enumerate(filled["periods"]) if p["label"] == "2014-06")
    require(all(june_2014 in filled["areas"][area].get("fallbackPeriods", ())
                and filled["areas"][area]["points"][june_2014] for area in
                ("둔촌", "과천", "백석", "부천시청역", "송도센트럴파크", "주안역", "시민공원역", "석바위시장역"))
            and filled["periods"][0].get("anchorMissing") and filled["areas"]["압구정"]["points"][1][0] == 100,
            "Same-window verified Flow fills or benchmark are missing")
    rights_path = "/apt-flow-poreon-rights-20261210.json"
    rights_bytes = read(origin, rights_path)
    require(rights_bytes == (Path(__file__).resolve().parents[1] / "public" / rights_path[1:]).read_bytes(),
            "Verified Poreon rights overlay missing")
    rights = json.loads(rights_bytes)
    require(rights["area"] == "둔촌" and rights["sample"][0] == "A10021122",
            "Verified Poreon overlay identity mismatch")
    if filled.get("revision"):
        require(rights.get("baseRevision") == filled["revision"] and isinstance(rights.get("typedPeriods"), dict),
                "Poreon rights do not use the same verified ordinary-sale snapshot")
        source_windows = {p["label"]: (i, p) for i, p in enumerate(filled["periods"])}
        for label, row in rights["typedPeriods"].items():
            require(label in source_windows, "Poreon rights have no matching ordinary-sale Flow window")
            i, period = source_windows[label]
            anchor = filled["areas"]["압구정"]["points"][i]
            require(anchor and anchor[0] == 100 and row["start"] == period["start"] and row["end"] == period["end"]
                    and row["byKind"] and set(row["byKind"]).issubset({"입주권", "분양권"})
                    and all(len(point) == 2 and math.isfinite(point[0]) and point[0] > 0 and
                            type(point[1]) is int and point[1] > 0 for point in row["byKind"].values()),
                    "Poreon typed rights lack comparable anchor, source window or observed records")
        for label, row in rights["periods"].items():
            require(label in rights["typedPeriods"] and
                    not filled["areas"]["둔촌"]["points"][source_windows[label][0]] and
                    rights["typedPeriods"][label]["byKind"].get(row["kind"]) == row["point"],
                    "Legacy Poreon marker must be an observed typed right in an ordinary-sale gap")
    else:
        require(rights.get("baseRevision") is None and
                rights["periods"]["2022-03"]["kind"] == rights["periods"]["2026-03"]["kind"] == "입주권"
                and "2020-06" not in rights["periods"] and "2026-06" not in rights["periods"],
                "Legacy Poreon rights must show only in verified same-period ordinary gaps")
    current_month = datetime.now(timezone(timedelta(hours=9))).strftime("%Y-%m")
    for project_id, scheduled_month in {"catalog-3eb342de667d836b8744596a": "2027-02",
                                        "catalog-a9acbd7896c008a2a0dd54bf": "2027-10",
                                        "catalog-28d332097b302b33ffd531077": "2027-10"}.items():
        project = by_catalog[project_id]
        if current_month < scheduled_month and project.get("approvalDate") is None:
            require(project["grades"][3].get("score") == 10,
                    f"Official pre-occupancy score not delivered: {project_id}")
    banpo_school = by_id["A10019966"]["grades"][5]
    require(banpo_school.get("schoolAssignment", {}).get("asOf") == "2026-09-01"
            and banpo_school.get("label", "").startswith("서울반포초등학교")
            and "서울서래초등학교" not in banpo_school.get("label", "")
            and "622m" not in banpo_school.get("label", ""),
            "Banpo reopened school is missing or still uses the prior temporary route")
    river = by_catalog["catalog-3eb342de667d836b8744596a"]
    if current_month < "2027-02" and river.get("outlineSource") == "housing_plan":
        river_access = river["grades"]
        require(river_access[1].get("score") == 10 and river_access[5].get("score") == 3
                and river_access[1].get("stationDistanceMetres") == 68.580501
                and river_access[1].get("source") == "https://www.openstreetmap.org/node/3402983947/history/4"
                and river_access[1].get("pending") == "보행경로 미확인"
                and river_access[5].get("schoolDistanceMetres") == 567.65
                and river_access[5].get("pending") == "보행경로·입주 시 배정 미확인"
                and river_access[5].get("schoolAssignment", {}).get("kind") == "current_zone"
                and river_access[1].get("distanceBasis") == river_access[5].get("distanceBasis") == "boundary",
                "Approved housing-plan reference distances missing")
    prestier = by_catalog["catalog-a9acbd7896c008a2a0dd54bf"]
    if prestier.get("outlineSource") == "sales_plan":
        prestier_access = prestier["grades"]
        require(prestier_access[1].get("score") == 9 and prestier_access[5].get("score") == 8
                and prestier_access[1].get("stationDistanceMetres") == 172.310509
                and prestier_access[1].get("source") == "https://www.openstreetmap.org/node/3403176422/history/4"
                and prestier_access[1].get("pending") == "보행경로 미확인"
                and prestier_access[5].get("schoolDistanceMetres") == 83.981
                and prestier_access[5].get("pending") == "보행경로·입주 시 배정 미확인"
                and prestier_access[5].get("schoolAssignment", {}).get("kind") == "current_zone"
                and prestier_access[1].get("distanceBasis") == prestier_access[5].get("distanceBasis") == "boundary",
                "Prestier approved site-plan distance and route distinction missing")
    reviewed_access = json.loads(read(origin, "/apt-hex-access/20261209/parcel-reviewed-fill.json"))
    require(all(axis[3] in {"boundary", "walk", "boundary-touch"}
                for entry in reviewed_access.values() for axis in entry.values())
            and "station" in reviewed_access["1a761e89c623f117b123922d"],
            "Apt cadastral access supplement incomplete")

    require(set(review_data).issubset(catalog_ids), "Reviewed market entries are missing from the public directory")
    # Shared legal parcel: require two distinct market pins, building groups and saved histories.
    phase_ids = ("catalog-9b2bf36db8e440d8e5c7de23", "catalog-73d677522b97604ecfefe7f8")
    phases = [by_catalog[phase_id] for phase_id in phase_ids]
    require(phases[0]["address"] == phases[1]["address"]
            and phases[0]["coordinates"] != phases[1]["coordinates"]
            and [p.get("homes") for p in phases] == [448, 896]
            and [p.get("outlineSource") for p in phases] == ["building_layout", "building_layout"]
            and [len(p.get("outline", [])) for p in phases] == [1, 1]
            and len(review_data[phase_ids[0]]["phaseBuildingFootprints"]) == 5
            and len(review_data[phase_ids[1]]["phaseBuildingFootprints"]) == 11
            and review_data[phase_ids[1]]["phaseOutlineSource"]["phase1EnvelopeOverlapSqm"] == 0
            and review_data[phase_ids[0]]["phaseOutlineSource"]["phase2BuildingOverlapSqm"] == 0,
            "Gwangjang Geukdong phases must be distinct building groups, not separate inferred land parcels")
    phase_metadata = [json.loads(read(origin, f"/api/apt/market-history?complex={phase_id}")) for phase_id in phase_ids]
    require(all(meta.get("hideMarketCoverage") and not meta.get("historyNote") for meta in phase_metadata), "Gwangjang Geukdong detail must omit descriptive market footnotes")
    phase_history = [meta.get("rows", []) for meta in phase_metadata]
    require([len(rows) for rows in phase_history] == [4, 15]
            and not ({tuple(row) for row in phase_history[0]} & {tuple(row) for row in phase_history[1]}),
            "Gwangjang Geukdong independently reported sales were lost or duplicated")
    pin_source_data = dict(review_data)
    for source in sorted(review_dir.glob("market-official-dec08-*.json")):
        entries = json.loads(source.read_text(encoding="utf-8"))
        require(not (set(entries) & set(pin_source_data)), "Duplicate saved Apt market IDs")
        pin_source_data.update(entries)
    mixed_map_records = json.loads((review_dir / "market-mixed-tenure-dec09.json").read_text(encoding="utf-8"))
    reconciled = json.loads((review_dir.parent / "aptMixedSaleReview.20261222.json").read_text(encoding="utf-8"))
    require(len(reconciled) == 3 and sum(len(x["rows"]) for x in reconciled.values()) == 147,
            "Mixed-tenure reviewed transaction inventory changed")
    for key, record in reconciled.items():
        prior = mixed_map_records[key]
        require(prior["pnu"] == record["pnu"] and prior["homes"] == record["officialHomes"] + record["rentalHomes"]
                and key not in search["mapSearch"].get("identityHolds", {})
                and key in search["mapSearch"]["recordedSaleIds"]
                and json.loads(read(origin, f"/api/apt/market-history?complex={key}"))["rows"] == record["rows"],
                f"Mixed-tenure transactions not reconciled for {key}")
        prior["rows"] = record["rows"]
    require(not (mixed_map_records.keys() & pin_source_data.keys()), "Duplicate mixed-tenure market IDs")
    pin_source_data.update(mixed_map_records)
    require(not (recent_market_reviews.keys() & pin_source_data.keys()), "Duplicate reviewed station market IDs")
    pin_source_data.update({apt_id: {"name": row["name"], "homes": row["homes"], "rows": row["sales"]}
                            for apt_id, row in recent_market_reviews.items()})
    require(set(pin_source_data) == market_ids, "Apt catalog pin audit does not cover every saved market entry")
    address_history = json.loads((review_dir.parent / "aptCatalogAddressHistory.20261222.json").read_text(encoding="utf-8"))
    require(len(address_history) == 128 and address_history.keys() <= address_records.keys()
            and all(record["rows"] for record in address_history.values())
            and sum(len(record["rows"]) for record in address_history.values()) == 2429,
            "Verified address transaction histories missing or mislinked")
    pin_source_data.update(address_history)
    rechecked_sales = json.loads((review_dir.parent / "aptRecheckedSales.20261222.json").read_text(encoding="utf-8"))
    require(len(rechecked_sales) == 335 and sum(len(rec["rows"]) for rec in rechecked_sales.values()) == 4437
            and rechecked_sales.keys() <= rechecked.keys()
            and rechecked_sales.keys().isdisjoint(pin_source_data)
            and all(not rechecked[key].get("rental") and item["rows"]
                    and item["rows"] == sorted(item["rows"], reverse=True)
                    and item["officialThrough"] == item["rows"][0][0]
                    and item["officialSince"] == item["rows"][-1][0]
                    for key, item in rechecked_sales.items()), "Invalid rechecked Apt transactions")
    pin_source_data.update(rechecked_sales)
    parcel_sales = json.loads((review_dir.parent / "aptParcelSales.20261222.json").read_text(encoding="utf-8"))
    require(len(parcel_sales) == 207 and sum(len(item["rows"]) for item in parcel_sales.values()) == 6662
            and parcel_sales.keys().isdisjoint(pin_source_data)
            and parcel_sales.keys() == parcel_review.keys() & set(search["mapSearch"]["recordedSaleIds"])
            and all(not parcel_review[key].get("rental") and record["rows"]
                    for key, record in parcel_sales.items()), "Invalid phase-specific parcel sales")
    pin_source_data.update(parcel_sales)
    point_records = json.loads((Path(__file__).resolve().parents[1] /
                                "src/housing/aptPointMarketHistory.20261209.json").read_text(encoding="utf-8"))
    promoted_point_archives = point_records.keys() & reviewed_point_details
    require((point_records.keys() & pin_source_data.keys()) == promoted_point_archives
            and all(point_records[key]["rows"] == pin_source_data[key]["rows"] for key in promoted_point_archives)
            and point_records.keys() == point_details
            and len(point_records) == 88 and sum(len(record["rows"]) for record in point_records.values()) == 1687
            and all(not points[apt_id][3] and bool(record["rows"]) for apt_id,record in point_records.items()),
            "Map-only point archive identities are incomplete, duplicated, or rental")
    # A point-only listing can carry verified market history without an invented outline.
    require(sum(len(row) > 5 and isinstance(row[5], str) for row in points.values()) == 167,
            "Point-only school-zone reference inventory is incomplete")
    point_terrain = json.loads(read(origin, "/apt-catalog-terrain/seoul-survey-v1.json"))
    require(len(points.keys() & point_terrain.keys()) == 77,
            "Point-only official terrain coverage differs from reviewed sources")
    for region in ("서울", "경기"):
        prefix = "2025-12-01" if region == "서울" else "2024-12-08"
        ref = next(apt_id for apt_id, record in point_records.items() if record["officialSince"] == prefix)
        data = json.loads(read(origin, f"/api/apt/market-history?complex={ref}"))
        require(data.get("rows") == point_records[ref]["rows"], f"Published point market history differs: {ref}")
    pin_source_data.update(point_records)
    # The audited Bundang sales also feed tier selection, so the catalog shares that archive.
    tier_archive = json.loads((review_dir.parent / "aptTierBundangHaanReview.json").read_text(encoding="utf-8"))
    for prop in tier_archive["complexes"]:
        ref_id = "catalog-" + prop["referenceId"]
        if ref_id not in pin_source_data:
            continue
        record = pin_source_data[ref_id]
        require((record["name"], record["homes"]) == (prop["name"], prop["homes"]),
                f"Tier sale archive does not match the catalog identity: {ref_id}")
        rows = [row[:4] for row in prop["rows"]]
        market_history = json.loads(read(origin, f"/api/apt/market-history?complex={ref_id}"))
        require({tuple(row) for row in rows} <= {tuple(row) for row in market_history.get("rows", [])},
                f"Published tier representative is missing verified sales: {ref_id}")
        pin_source_data[ref_id] = {**record, "rows": rows}
    # Monthly tier statistics are not contracts. YYYYMM sorts inside the
    # rolling ISO date window after New Year, with count in the price slot.
    ichon_id = "catalog-ef44ab861270dc4b20824888"
    ichon = pin_source_data[ichon_id]
    ichon_detail = json.loads(read(origin, f"/api/apt/market-history?complex={ichon_id}"))
    require(ichon["name"] == "한강맨션" and len(ichon["monthlyTierRows"]) == 5
            and all(re.fullmatch(r"20260[3-6]", r[0]) for r in ichon["monthlyTierRows"])
            and ichon_detail["rows"] == ichon["rows"] and "monthlyTierRows" not in ichon_detail,
            "Monthly Ichon statistics must not be published as contracts")
    for ref_id, saved_market in pin_source_data.items():
        for trade in saved_market["rows"]:
            require(len(trade) == 4 and isinstance(trade[0], str) and re.fullmatch(r"[0-9]{4}-[0-9]{2}-[0-9]{2}", trade[0])
                    and datetime.fromisoformat(trade[0]).date().isoformat() == trade[0]
                    and type(trade[1]) in (float, int) and math.isfinite(trade[1]) and trade[1] > 0
                    and type(trade[2]) is int and trade[2] > 0 and type(trade[3]) is int,
                    f"Non-contract row in verified catalog history: {ref_id}")
        rows = [row for row in saved_market["rows"] if summary["fallbackSince"] <= row[0] <= summary["through"]]
        actual_peak = summary["peaks"].get(ref_id)
        if rows:
            date, area, price, _ = max(rows, key=lambda row: (row[0] >= summary["since"], row[2] / row[1], row[0], row[2]))
            require(actual_peak == {"price": price, "area": area, "date": date, "older": date < summary["since"]},
                    f"Verified catalog detail and price pin differ: {ref_id}")
        else:
            require(actual_peak is None, f"Catalog pin must not show an out-of-window saved trade: {ref_id}")
    for ref_id, review in review_data.items():
        if ref_id in {"catalog-289ff5840cda5666c64a1055", "catalog-410424ccc78d87c38cedaa58"}:
            # Map additions in Singil were reviewed independently of tier selection.
            require(all(by_catalog[ref_id].get(field) == review[field]
                        for field in ("name", "homes", "coordinates", "outline", "address")),
                    f"Reviewed Singil map listing differs: {ref_id}")
            region = tier_rows["신길"]
        else:
            region = tier_rows.get(review["tierArea"], {})
        active_refs = [row for row in region.get("rankedComparisons", [])
                       if row["name"] == review["name"] and row["homes"] == review["homes"]]
        for row in active_refs:
            require((row.get("marketId") == ref_id or (ref_id == "catalog-b63fede45de22b7d91445a74" and row.get("id") == "A10025555"))
                    and row.get("outline") == by_catalog[ref_id].get("outline") == review.get("outline"),
                    f"Verified representative did not link to its own market record: {ref_id}")
    project_sources = json.loads((Path(__file__).resolve().parents[1] / "src/housing/aptRightsProjectRefs.json").read_text(encoding="utf-8"))
    for key, project in project_sources.items():
        area, name = key.split("|", 1)
        for row in tier_rows.get(area, {}).get("rankedComparisons", []):
            if row["name"] == name and row["homes"] == project["homes"] and row.get("tradeKind") == project["tradeKind"] and not (row.get("id") or row.get("marketId")):
                require(row.get("projectReference") == project["href"],
                        f"Rights-only representative is missing the verified project reference: {key}")
    sample_market = json.loads(read(origin, "/api/apt/market-history?complex=catalog-d9ab675f3ab0ee2acce2c16f"))
    require(len(sample_market.get("rows", [])) >= 10 and sample_market.get("officialThrough"),
            "Banpo Central Xi does not resolve to verified public transaction history")
    market = json.loads(read(origin, "/api/apt/market-history?complex=A13405201"))
    require(len(market.get("rows", [])) >= 100 and market.get("asks"),
            "Apt map history or verified asking prices are missing")
    history = json.loads(read(origin, "/api/housing/apartment-trade-history"
                              "?complex=gwacheon_raemian_sur&family=raemian_sur_59&start=202609&end=202611&page=1"))
    require(history.get("source") == "APT_FIRESTORE" and history.get("coverage") == "saved_snapshot_only"
            and history.get("complex") == "gwacheon_raemian_sur"
            and isinstance(history.get("completeMonths"), list) and isinstance(history.get("rows"), list),
            "Apt trade history must use the Apt database")
    for path in ("/api/housing/apartment-budget", "/api/housing/collected-apartments"):
        try:
            read(origin, path)
        except RuntimeError as error:
            require(isinstance(error.__cause__, HTTPError) and error.__cause__.code == 410,
                    "Retired search did not respond with HTTP 410")
        else:
            raise RuntimeError("A legacy search route is still active")
    require(json.loads(read(origin, "/api/housing/floor-plans/raemian-sur")), "Saved floor plans are empty")
    print(f"{origin}: {len(directory)} Apt complexes, {len(search.get('prices', {}))} with trades, bundle {apt_entry}", flush=True)
    return apt_entry, redevelopment_entry


def set_traffic(revision):
    cloud("services", "update-traffic", SERVICE, "--to-revisions", f"{revision}=100")


def deploy():
    check_main()
    service = describe()
    previous = live_revision(service)
    candidate = f"{SERVICE}-{os.environ['GITHUB_SHA'][:7]}-{os.environ['GITHUB_RUN_ID']}-{os.environ['GITHUB_RUN_ATTEMPT']}"
    require(len(candidate) <= 63, "Candidate revision name exceeds the Cloud Run limit")
    print(f"Production {previous}; candidate {candidate}", flush=True)
    url = create_candidate(service, previous, candidate)
    wait_for_central_archive(url)
    entries = verify(url, verify_cdn=True)
    check_main()
    require(live_revision(describe()) == previous, "Production traffic changed during candidate verification")
    try:
        set_traffic(candidate)
        require(live_revision(describe()) == candidate, "Production traffic did not reach the verified revision")
        verify(PRODUCTION, entries)
    except (Exception, KeyboardInterrupt):
        if live_revision(describe()) == candidate:
            set_traffic(previous)
            require(live_revision(describe()) == previous, "Apt rollback verification failed")
            print(f"Restored production traffic to {previous}", flush=True)
        raise
    print(f"Verified {candidate} at {PRODUCTION}", flush=True)


if __name__ == "__main__":
    deploy()
