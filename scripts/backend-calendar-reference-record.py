"""Record the original Python JieQi endpoints without starting a service.

Run with Python 3.11 and the reference dependencies already installed:
  python -X utf8 scripts/backend-calendar-reference-record.py
The source tree is read-only: bytecode generation is disabled. The expected
responses are jsonpickle's actual endpoint serialization of the original
YearJieQi, BirthJieQi, and NongLi classes, not results from the Rust port.
"""
import argparse
import hashlib
import json
import sys
from pathlib import Path

sys.dont_write_bytecode = True
REPO = Path(__file__).resolve().parents[1]
DEFAULT_SOURCE = Path(r"C:\Users\mi\Desktop\Horosa\Horosa-Web-App-comprehensively-improved-Windows\local\workspace\Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c")
OUTPUT = REPO / "rust/horosa-contract/test-data/calendar-reference-original.json"


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--source-root", type=Path, default=DEFAULT_SOURCE)
    parser.add_argument("--output", type=Path, default=OUTPUT)
    parser.add_argument("--audit-java", type=Path, help="Compare recorded Java month-term fields to the imported Python source")
    args = parser.parse_args()
    root = args.source_root.resolve()
    source_files = [root / "astropy/astrostudy/jieqi" / name for name in
                    ("YearJieQi.py", "BirthJieQi.py", "NongLi.py", "jieqiconst.py")]
    source_files += [root / "astropy" / name for name in
                     ("websrv/webjieqisrv.py", "astrostudy/helper.py", "astrostudy/perchart.py")]
    source_files += [root / "flatlib-ctrad2/flatlib" / name for name in
                     ("datetime.py", "geopos.py", "object.py", "chart.py", "ephem/ephem.py", "ephem/swe.py")]
    for path in source_files:
        if not path.is_file():
            parser.error(f"missing reference source: {path}")
    sys.path[:0] = [str(root / "astropy"), str(root / "flatlib-ctrad2")]
    import jsonpickle
    import swisseph
    swisseph.set_ephe_path(str(root / "flatlib-ctrad2/flatlib/resources/swefiles"))
    from astrostudy.jieqi.YearJieQi import YearJieQi
    from astrostudy.jieqi.BirthJieQi import BirthJieQi
    from astrostudy.jieqi.NongLi import NongLi

    if args.audit_java:
        reference = json.loads(args.audit_java.read_text(encoding="utf-8"))
        cache, checked, errors = {}, 0, []
        for case in reference["cases"]:
            if case["endpoint"] != "/calendar/month":
                continue
            zone, lon = case["params"]["zone"], case["params"]["lon"]
            for row in case["expected"]["days"] + case["expected"]["prevDays"]:
                date = row["date"]
                key = (int(date.rsplit("-", 2)[0]), zone, lon)
                if key not in cache:
                    params = {"year": str(key[0]), "zone": zone, "lat": "0n00", "lon": lon}
                    terms = YearJieQi(params).computeJieQi(False)
                    cache[key] = {term["time"].split(" ")[0]: term for term in terms}
                term = cache[key].get(date)
                expected = (term["jieqi"], term["time"], term["jdn"]) if term else (None, None, 0.0)
                actual = (row["jieqi"], row["jieqiTime"], row["jieqiJdn"])
                checked += 1
                if actual != expected:
                    errors.append((case["id"], date, actual, expected))
        if not checked or errors:
            raise SystemExit(f"Java/Python month-term mismatch ({checked} checked): {errors[:10]}")
        print(f"Java/Python original month-term agreement: {checked} days, {len(cache)} source years")
        return

    north = {"zone": "+08:00", "lat": "39n54", "lon": "116e28"}
    cases = []
    def record(identifier, method, params):
        cls = {"python_year": YearJieQi, "python_birth": BirthJieQi,
               "python_nongli": NongLi}[method]
        # Matches the three JieQiSrv handlers' jsonpickle.encode(...,
        # unpicklable=False), preserving all nested wire fields.
        expected = json.loads(jsonpickle.encode(cls(params).compute(), unpicklable=False))
        cases.append({"id": identifier, "method": method, "params": params, "expected": expected})
        print(identifier, method, flush=True)

    record("year-seed-2024", "python_year", {**north, "year": "2024", "seedOnly": True})
    record("year-default-2024", "python_year", {**north, "year": "2024"})
    record("year-filter-south", "python_year", {"year": "2033", "zone": "+10:00",
           "lat": "33s52", "lon": "151e12", "seedOnly": "yes",
           "jieqis": ["立春", "冬至"]})
    record("year-filter-north", "python_year", {**north, "year": "2026", "seedOnly": True,
           "jieqis": ["春分", "大雪", "不是节气"]})
    record("year-selected-chart", "python_year", {**north, "year": "2024", "jieqis": ["立春"]})
    record("year-selected-sidereal", "python_year", {**north, "year": "2026", "jieqis": ["春分"],
           "hsys": 2, "zodiacal": 1, "doubingSu28": 1})
    record("year-historic", "python_year", {**north, "year": "-44", "seedOnly": True,
           "jieqis": ["立春", "冬至"]})
    record("birth-spring-mao", "python_birth", {**north, "date": "2024/02/04", "time": "16:27:08"})
    record("birth-local-mao", "python_birth", {**north, "date": "2024/06/21", "time": "23:30:00",
           "useLocalMao": 1, "byLon": 1})
    record("birth-south", "python_birth", {"date": "1985/12/31", "time": "23:30:00", "zone": "+10:00",
           "lat": "33s52", "lon": "151e12", "useLocalMao": 1})
    record("birth-bce", "python_birth", {**north, "date": "-44/03/15", "time": "12:00:00"})
    record("birth-reform", "python_birth", {**north, "date": "1582/10/15", "time": "00:00:00"})
    record("nongli-2024", "python_nongli", {**north, "year": "2024"})
    record("nongli-solstice-2033", "python_nongli", {**north, "year": "2033"})
    # The Python year table runs from the preceding winter month through the
    # current winter month, so the 2033 leap eleventh month belongs to the
    # table requested as year 2034.
    record("nongli-leap-eleventh-2033", "python_nongli", {**north, "year": "2034"})
    record("nongli-julian-1500", "python_nongli", {"year": "1500", "zone": "-05:00",
           "lat": "39n54", "lon": "116e28"})
    record("nongli-bce", "python_nongli", {**north, "year": "-44"})
    record("nongli-south", "python_nongli", {"year": "2024", "zone": "+10:00",
           "lat": "33s52", "lon": "151e12"})
    record("nongli-south-leap-era", "python_nongli", {"year": "2034", "zone": "+10:00",
           "lat": "33s52", "lon": "151e12"})
    meta = {"source": str(root), "sourceHashes": {str(path.relative_to(root)).replace("\\", "/"):
            hashlib.sha256(path.read_bytes()).hexdigest() for path in source_files},
            "swissephVersion": swisseph.version, "serialization": "jsonpickle unpicklable=False",
            "count": len(cases)}
    args.output.write_text(json.dumps({"meta": meta, "cases": cases}, ensure_ascii=False, indent=2) + "\n",
                           encoding="utf-8")
    print("recorded", len(cases), "cases in", args.output)


if __name__ == "__main__":
    main()
