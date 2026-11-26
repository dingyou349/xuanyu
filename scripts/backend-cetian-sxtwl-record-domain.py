"""Record sxtwl's complete positive-year civil-day domain as month runs.

This is a reference-data recorder, not a calculated or interpolated calendar:
every valid civil day is read from sxtwl 2.0.7 and cross-checked against a
fresh fromSolar call, then compressed only while all getters remain consistent.
The resulting SXLU v2 records match the existing historical table format.

The default output is a diagnostic under this task's existing .scratch folder.
Use --output explicitly when adopting a separately reviewed runtime resource.
"""

import argparse
import bisect
import hashlib
import json
import struct
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
REFERENCE = Path(r"C:\Users\mi\Desktop\Horosa\Horosa-Web-App-comprehensively-improved-Windows\local\workspace\Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c")
PYTHON = ROOT / ".runtime/core/90269b7e14cece298898d9c408e8f687feba5ae0a9a0bc04cb055cc1936dbc30/python/Lib/site-packages"
OUTPUT = ROOT / ".scratch/backend-technique-completion/backend-cetian-sxtwl-positive-domain.bin"


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def read_getters(day):
    return (int(day.getLunarYear()), int(day.getLunarMonth()), int(day.getLunarDay()), bool(day.isLunarLeap()))


def record(reference, python_path, first_year, last_year):
    sys.dont_write_bytecode = True
    sys.path[:0] = [str(python_path), str(reference / "astropy")]
    import sxtwl
    import _sxtwl
    import swisseph as swe

    rows = []
    run = None
    invalid_runs = []
    invalid_run = None
    days = 0
    for year in range(first_year, last_year + 1):
        day = sxtwl.fromSolar(year, 1, 1)
        while day.getSolarYear() == year:
            civil = (int(day.getSolarYear()), int(day.getSolarMonth()), int(day.getSolarDay()))
            gregorian = civil >= (1582, 10, 15)
            jdn = int(swe.julday(*civil, 12.0, swe.GREG_CAL if gregorian else swe.JUL_CAL))
            actual = read_getters(day)
            direct = read_getters(sxtwl.fromSolar(*civil))
            if actual != direct:
                raise RuntimeError(f"sxtwl fromSolar/after mismatch at {civil}: {actual} != {direct}")
            lunar_year, lunar_month, lunar_day, leap = actual
            if not (0 <= lunar_month <= 255 and 1 <= lunar_day <= 30):
                raise RuntimeError(f"sxtwl getter cannot fit the source table at {civil}: {actual}")
            if not 1 <= lunar_month <= 12:
                date = f"{civil[0]:04}-{civil[1]:02}-{civil[2]:02}"
                if invalid_run is not None and jdn == invalid_run["lastJdn"] + 1 and lunar_month == invalid_run["lunarMonth"]:
                    invalid_run["lastJdn"] = jdn
                    invalid_run["lastDate"] = date
                    invalid_run["days"] += 1
                else:
                    if invalid_run is not None:
                        invalid_runs.append(invalid_run)
                    invalid_run = {"firstDate": date, "lastDate": date, "firstJdn": jdn,
                                   "lastJdn": jdn, "lunarMonth": lunar_month, "days": 1}
            elif invalid_run is not None:
                invalid_runs.append(invalid_run)
                invalid_run = None
            if (run is not None and jdn == run[1] + 1 and lunar_year == run[2]
                    and lunar_month == run[3] and int(leap) == run[4]
                    and lunar_day == run[5] + jdn - run[0]):
                run[1] = jdn
            else:
                if run is not None:
                    rows.append(tuple(run))
                run = [jdn, jdn, lunar_year, lunar_month, int(leap), lunar_day]
            days += 1
            day = day.after(1)
    if run is not None:
        rows.append(tuple(run))
    if invalid_run is not None:
        invalid_runs.append(invalid_run)
    blob = b"SXLU" + struct.pack("<HI", 2, len(rows)) + b"".join(struct.pack("<iiiBBB", *r) for r in rows)
    return blob, {"source": "sxtwl 2.0.7 direct fromSolar and after(1) compared for every valid civil day",
                  "firstCivilYear": first_year, "lastCivilYear": last_year,
                  "civilDays": days, "runs": len(rows), "bytes": len(blob),
                  "invalidSourceLunarMonths": invalid_runs,
                  "sha256": hashlib.sha256(blob).hexdigest(),
                  "sxtwlModuleSha256": digest(Path(_sxtwl.__file__)),
                  "swissVersion": swe.version, "swissModuleSha256": digest(Path(swe.__file__)),
                  "referenceCivilCalendarSha256": digest(reference / "astropy/astrostudy/civil_calendar.py")}


def verify(reference, python_path, table_path, first_year, last_year):
    """Replay a saved resource independently against fresh sxtwl calls."""
    sys.dont_write_bytecode = True
    sys.path[:0] = [str(python_path), str(reference / "astropy")]
    import sxtwl
    import swisseph as swe

    blob = table_path.read_bytes()
    if blob[:4] != b"SXLU" or len(blob) < 10:
        raise RuntimeError("invalid source lunar table header")
    version, count = struct.unpack_from("<HI", blob, 4)
    if version != 2 or len(blob) != 10 + count * 15:
        raise RuntimeError("invalid source lunar table version or length")
    rows = [struct.unpack_from("<iiiBBB", blob, 10 + i * 15) for i in range(count)]
    keys = [row[0] for row in rows]
    if any(left >= right for left, right in zip(keys, keys[1:])):
        raise RuntimeError("source lunar checkpoints are not strictly ordered")
    days = 0
    for year in range(first_year, last_year + 1):
        cursor = sxtwl.fromSolar(year, 1, 1)
        while cursor.getSolarYear() == year:
            civil = (int(cursor.getSolarYear()), int(cursor.getSolarMonth()), int(cursor.getSolarDay()))
            gregorian = civil >= (1582, 10, 15)
            jdn = int(swe.julday(*civil, 12.0, swe.GREG_CAL if gregorian else swe.JUL_CAL))
            index = bisect.bisect_right(keys, jdn) - 1
            if index < 0:
                raise RuntimeError(f"checkpoint missing for {civil}")
            start, end, lunar_year, month, leap, first_day = rows[index]
            decoded = (lunar_year, month, first_day + jdn - start, bool(leap))
            actual = read_getters(sxtwl.fromSolar(*civil))
            if jdn > end or decoded != actual:
                raise RuntimeError(f"source replay mismatch at {civil}: {decoded} != {actual}")
            days += 1
            cursor = cursor.after(1)
    return {"source": "independent source getter replay of saved SXLU checkpoints",
            "firstCivilYear": first_year, "lastCivilYear": last_year, "civilDays": days,
            "runs": count, "sha256": hashlib.sha256(blob).hexdigest()}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--reference", type=Path, default=REFERENCE)
    parser.add_argument("--python-path", type=Path, default=PYTHON)
    parser.add_argument("--output", type=Path, default=OUTPUT)
    parser.add_argument("--first-year", type=int, default=1)
    parser.add_argument("--last-year", type=int, default=3003)
    parser.add_argument("--verify-only", action="store_true", help="replay an existing output without writing")
    args = parser.parse_args()
    if not 1 <= args.first_year <= args.last_year <= 3003:
        raise SystemExit("This diagnostic covers positive source years 1..3003")
    if args.output.resolve().is_relative_to(args.reference.resolve()):
        raise SystemExit("Oracle output must be outside the read-only reference tree")
    if args.verify_only:
        print(json.dumps(verify(args.reference, args.python_path, args.output, args.first_year, args.last_year), ensure_ascii=False))
        return
    blob, metadata = record(args.reference, args.python_path, args.first_year, args.last_year)
    args.output.write_bytes(blob)
    args.output.with_suffix(".json").write_text(json.dumps(metadata, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(metadata, ensure_ascii=False))


if __name__ == "__main__":
    main()
