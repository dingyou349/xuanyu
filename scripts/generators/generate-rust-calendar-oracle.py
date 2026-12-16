"""Record actual reference WebJdnSrv outputs without starting a service.

Use the pinned Swiss 2.10.03 Python runtime. Original reference files are
read-only; bytecode is disabled and the output must be outside that tree.
"""
import argparse
import hashlib
import json
from pathlib import Path
import random
import sys
sys.dont_write_bytecode = True


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--reference-root", type=Path, required=True)
    parser.add_argument("--ephe-path", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    reference = args.reference_root.resolve()
    output = args.output.resolve()
    if output.is_relative_to(reference):
        raise SystemExit("Oracle output must be outside the read-only reference")
    sys.path.insert(0, str(reference / "flatlib-ctrad2"))
    sys.path.insert(0, str(reference / "astropy"))
    import swisseph as s
    import cherrypy
    from websrv.webjdn import WebJdnSrv
    if s.version != "2.10.03":
        raise SystemExit(f"Expected Swiss 2.10.03, got {s.version}")
    s.set_ephe_path(str(args.ephe_path.resolve()))
    srv = WebJdnSrv()
    cherrypy.request.method = "POST"

    def call(method, params):
        cherrypy.request.json = params
        value = json.loads(getattr(srv, method)())
        if "err" in value:
            raise RuntimeError(f"Reference rejected {method}: {params}")
        return value

    dates = [
        ("2000/01/01", "12:00:00", "+00:00"),
        ("2000/01/01", "12:34:56", "+08:00"),
        ("1582/10/04", "23:59:59", "+00:00"),
        ("1582/10/15", "00:00:00", "+00:00"),
        ("1582/10/10", "12:00:00", "+08:00"),
        ("1582-10-15", "00:00:00", "-04:30"),
        ("-1/01/01", "12:34:56", "+08:00"),
        ("-1-02-29", "00:00:00", "+00:00"),
        ("-2/12/31", "23:59:59", "-05:00"),
        ("1/01/01", "00:00:00", "+05:45"),
        ("0/01/01", "00:00:00", "+00:00"),
        ("1500/02/29", "00:00:00", "+00:00"),
        ("1700/02/28", "23:59:59", "+00:00"),
        ("1900/02/29", "00:00:00", "+00:00"),
        ("2000/02/29", "00:00:00", "-03:30"),
        ("1971/12/31", "23:59:59", "+00:00"),
        ("1972/01/01", "00:00:00", "+00:00"),
        ("2016/12/31", "23:59:59", "+00:00"),
        ("2017/01/01", "00:00:00", "+00:00"),
        ("2017/01/01", "08:00:00", "+08:00"),
        ("2024/02/29", "00:00", "+05:30"),
        ("9999/12/31", "23:59:59", "-04:30"),
        ("10000/01/01", "00:00:00", "+00:00"),
        ("-10000/01/01", "00:00:00", "+00:00"),
        ("2016/12/31", "23:59:60", "+00:00"),
        ("2000/01/01", "12:34:56", "+99:59"),
        ("2000/01/01", "12:34:56", "+08:60"),
        ("2000/01/01", "-00:30:00", "+00:00"),
        ("2000/01/01", 12.5, 5.75),
        ("2000/01/01", "12:34:56:99", "+00:00"),
        ("2000/13/32", "25:61:99", "+00:00"),
        ("99999/01/01", "00:00:00", "+00:00"),
        ("-99999/01/01", "00:00:00", "+00:00"),
    ]
    randomizer = random.Random(20261011)
    for _ in range(32):
        year = randomizer.choice([-1, -2, -500, 1, 1500, 1582, 1993, 2000, 2024, 2033, 2100])
        month, day = randomizer.randrange(1, 13), randomizer.randrange(1, 29)
        hour, minute, second = [randomizer.randrange(n) for n in (24, 60, 60)]
        dates.append((f"{year}/{month:02}/{day:02}", f"{hour:02}:{minute:02}:{second:02}",
                      randomizer.choice(["+00:00", "+08:00", "-04:30", "+05:45", "-12:00", "+14:00"])))
    num_cases = []
    date_cases = []
    for index, (date, time, zone) in enumerate(dates):
        params = {"date": date, "time": time, "zone": zone}
        expected = call("num", params)
        num_cases.append({"id": f"num-{index}", "params": params, "expected": expected})
        rev_params = {"jdn": expected["jdn"], "zone": zone}
        date_cases.append({"id": f"num-reverse-{index}", "params": rev_params,
                           "expected": call("date", rev_params)})
    for jdn in [0, -0.5, 0.5, 2451545, 2451545.5, 2451546, 2460000.5,
                1721057.5, 1721423.5, -1000000.25, 5373484.5]:
        for zone in ["+00:00", "+08:00", "-04:30", "+05:45"]:
            params = {"jdn": jdn, "zone": zone}
            date_cases.append({"id": f"jd-{jdn}-{zone}", "params": params,
                               "expected": call("date", params)})
    for zone, offset in [("+00:00", 0), ("+08:00", 8), ("-04:30", -4.5), ("+05:45", 5.75)]:
        cutover = call("num", {"date": "1582/10/15", "time": "00:00:00", "zone": zone})["jdn"]
        for seconds in [-86401, -1, -0.001, 0, 0.001, 1, 86401]:
            params = {"jdn": cutover + seconds / 86400, "zone": zone}
            date_cases.append({"id": f"cutover-{zone}-{seconds}", "params": params,
                               "expected": call("date", params)})
    # Produce actual UT1 values which the source maps into a UTC leap second.
    for year, month, day in [(1972, 6, 30), (1998, 12, 31), (2016, 12, 31)]:
        for second in [59, 60, 60.5]:
            jdn = s.utc_to_jd(year, month, day, 23, 59, second, s.GREG_CAL)[1]
            params = {"jdn": jdn, "zone": "+00:00"}
            date_cases.append({"id": f"utc-leap-{year}-{second}", "params": params,
                               "expected": call("date", params)})
    source_files = ["flatlib-ctrad2/flatlib/datetime.py", "flatlib-ctrad2/flatlib/angle.py",
                    "astropy/websrv/webjdn.py"]
    sources = [{"file": name, "sha256": hashlib.sha256((reference / name).read_bytes()).hexdigest()}
               for name in source_files]
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_bytes((json.dumps({"generator": Path(__file__).name, "swissephVersion": s.version,
                                   "sources": sources, "numCases": num_cases, "dateCases": date_cases},
                                  ensure_ascii=False, indent=2) + "\n").encode("utf-8"))
    print(f"Recorded {len(num_cases)} num and {len(date_cases)} date actual source outputs")


if __name__ == "__main__":
    main()
