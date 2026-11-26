"""Capture the original four Jyotish nakshatra-dasha methods as an oracle.

Run with the independent pinned Python runtime and -B. Imports from the
reference are read-only; no service, chart fixture, or production subprocess
is involved. The pure Rust entry receives an already resolved D1 seed, so the
oracle supplies the same seed to the original methods after constructor
normalization. Actual source datetime.now is frozen explicitly.
"""
import argparse
from datetime import datetime as RealDatetime, timedelta
import hashlib
import json
import math
from pathlib import Path
import random
import re
from types import SimpleNamespace
import sys
sys.dont_write_bytecode = True

SYSTEMS = ("vimshottari", "yogini", "ashtottari", "tribhagi")
YEAR_LENGTHS = (365.25, 365.2425, 360.0, 365.2422, 365.2563)
DEFAULT_BIRTH = "1993-06-26 08:44:19"
DEFAULT_NOW = "2026-10-11 12:34:56.123456"
SEEDS = ("moon", "sun", "mars", "mercury", "jupiter", "venus", "saturn",
         "rahu", "ketu", "asc", "bhavaLagna", "horaLagna", "ghatikaLagna", "sreeLagna",
         "gulika", "maandi", "dhuma", "vyatipata", "parivesha", "indrachapa", "upaketu")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--reference-root", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    reference, output = args.reference_root.resolve(), args.output.resolve()
    if output.is_relative_to(reference):
        raise SystemExit("Oracle output must be outside the read-only reference")
    sys.path.insert(0, str(reference / "flatlib-ctrad2"))
    sys.path.insert(0, str(reference / "astropy"))
    import swisseph as s
    from flatlib import const
    import astrostudy.india.jyotish_engine as source
    from astrostudy.india.dasha_variants import VARIANT_SPECS, resolve_variants
    from astrostudy.nakshatra import nakshatra_from_lon
    if s.version != "2.10.03":
        raise SystemExit(f"Expected Swiss 2.10.03, got {s.version}")

    class FrozenDatetime(RealDatetime):
        frozen = RealDatetime.fromisoformat(DEFAULT_NOW)

        @classmethod
        def now(cls, tz=None):
            if tz is not None:
                raise RuntimeError("Unexpected timezone-aware source clock")
            return cls.frozen

    source.datetime = FrozenDatetime
    cases = []
    failures = []

    def capture(case_id, seed=249.876543210987, params=None, birth=DEFAULT_BIRTH, now=DEFAULT_NOW):
        params = {} if params is None else dict(params)
        FrozenDatetime.frozen = RealDatetime.fromisoformat(now)
        match = re.fullmatch(r"([+-]?\d+)-(\d+)-(\d+) (.+)", birth or "")
        fields = match.groups() if match else ("0", "1", "1", "00:00:00")
        context = params.get("_dashaContext") or {}

        class D1Chart:
            def get(self, obj_id):
                index = context.get("lagnaSign" if obj_id == const.ASC else "rahuSign")
                if obj_id not in (const.ASC, const.NORTH_NODE) or type(index) is not int or not 0 <= index < 12:
                    return None
                return SimpleNamespace(sign=const.LIST_SIGNS[index])

        perchart = SimpleNamespace(year=fields[0], month=fields[1], day=fields[2], time=fields[3], chart=D1Chart(), zone=params.get("zone"))
        engine = source.JyotishEngine(perchart, dasha_seed=params.get("dashaSeed"),
                                      dasha_system=params.get("dashaSystem"),
                                      dasha_year_days=params.get("dashaYearLength"),
                                      dasha_variants=params.get("dashaVariants"))
        # This entry's contract receives the already resolved D1 seed. It
        # does not claim to test chart/virtual-point selection upstream.
        engine._dasha_seed_lon = lambda: seed
        engine._now_local = lambda: FrozenDatetime.frozen
        expected = {}
        for system in SYSTEMS:
            try:
                expected[system] = getattr(engine, system)()
            except Exception as error:
                # Original _dasha_block catches EACH method and writes None.
                expected[system] = None
                failures.append({"case": case_id, "system": system,
                                 "type": type(error).__name__, "message": str(error)})
        case = {"id": case_id, "birthLocal": birth, "seedLon": seed,
                "params": params, "nowLocal": now, "expected": expected}
        cases.append(case)
        return case

    # All five accepted year bases, each selected full tree, and the same
    # untouched other three maha blocks under each selection.
    for year in YEAR_LENGTHS:
        for system in SYSTEMS:
            capture(f"year-{year}-{system}", params={"dashaYearLength": year, "dashaSystem": system})
    for raw in ("٣٦٠", "３６０", "3_60", "٣٦٥.٢٤٢٥", "365.242_2", True, [], "bad"):
        capture(f"year-source-grammar-{len(cases)}",params={"dashaYearLength":raw,"dashaSystem":"yogini"})
    span = 360.0 / 27.0
    for index in range(27):
        capture(f"nak-{index + 1}-remainder", seed=(index + 0.37) * span,
                params={"dashaSystem": SYSTEMS[index % 4]})
    for index, seed in enumerate(SEEDS):
        lon = ((index * 47.123456789) + 7.987654321) % 360.0
        capture(f"resolved-seed-{seed}", seed=lon,
                params={"dashaSeed": seed, "dashaSystem": SYSTEMS[index % 4]})

    abhijit_start = 276.0 + 40.0 / 60.0
    abhijit_end = 280.0 + 53.0 / 60.0 + 20.0 / 3600.0
    special_lons = [0.0, -0.0, -1e-14, -1.0, -360.0, 360.0, 720.0, 359.999999999999,
                    span - 1e-12, span, span + 1e-12,
                    abhijit_start - 1e-12, abhijit_start, abhijit_start + 1e-12,
                    abhijit_end - 1e-12, abhijit_end, abhijit_end + 1e-12]
    for index, lon in enumerate(special_lons):
        capture(f"longitude-boundary-{index}", seed=lon, params={"dashaSystem": SYSTEMS[index % 4]})

    for reckoning, context in [
        ("ardradi", {"lagnaSign": 0, "rahuSign": 4}),
        ("krittikadi", {}),
        ("auto_by_rahu", {"lagnaSign": 0, "rahuSign": 4}),
        ("auto_by_rahu", {"lagnaSign": 5, "rahuSign": 1}),
        ("auto_by_rahu", {"lagnaSign": 2, "rahuSign": 2}),
        ("auto_by_rahu", {"lagnaSign": 9, "rahuSign": 0}),
        ("auto_by_rahu", {}),
        ("auto_by_rahu", {"lagnaSign": 12, "rahuSign": "4"}),
    ]:
        capture(f"ashtottari-{reckoning}-{len(cases)}", seed=144.0,
                params={"dashaSystem": "ashtottari", "_dashaContext": context,
                        "dashaVariants": {"ashtottariReckoning": reckoning}})
    for on in [False, True, 0, 1]:
        capture(f"ignored-ashtottariNak28-{on}", seed=278.123456789,
                params={"dashaSystem": "ashtottari", "ashtottariNak28": on,
                        "dashaVariants": {"ashtottariNak28": on}})

    for value in [None, "360", " 365.2425 ", 365.2500005, 365.2499995,
                  365.2500011, 365.250001, "bad", 999, True, "nan", "inf", [], {}]:
        capture(f"year-normalization-{len(cases)}", params={"dashaYearLength": value})
    for value in [None, "YOGINI", "ASHTOTTARI", "TRIBHAGI", "chara", " yogini ", 123, False]:
        capture(f"system-normalization-{len(cases)}", params={"dashaSystem": value})
    capture("canonical-wins", params={"dashaSystem": "yogini", "dashaYearLength": 360,
                                      "options": {"dashaSystem": "tribhagi", "dashaYearLength": 365.25}})
    for zone in ("+08:00", "-07:00", "+05:30", "8", 5.5):
        capture(f"v312-zone-{zone}", params={"zone": zone})
    for birth in ("1500-02-29 12:00:00", "1582-10-04 12:00:00", "1582-10-15 12:00:00"):
        capture(f"v312-civil-{birth}", birth=birth, params={"zone": "+05:30"})
    for raw in [None, "not-json", '{"ashtottariReckoning":"krittikadi"}',
                {key: spec["values"][-1] for key, spec in VARIANT_SPECS.items()}]:
        capture(f"variant-normalization-{len(cases)}", seed=278.123456789,
                params={"dashaSystem": "ashtottari", "dashaVariants": raw})

    # Birth domain failure versus per-family arithmetic overflow. Source
    # catches the latter as None and continues the remaining families.
    for birth, lon in [(None, 42), ("-0001-01-01 00:00:00", 42),
                       ("0000-01-01 00:00:00", 42), ("10000-01-01 00:00:00", 42),
                       ("2000-02-30 12:00:00", 42), ("2000-01-01 24:00:00", 42),
                       ("2000-01-01 12:34:56.5", 42), ("2000-01-01 12:34:56", None),
                       ("0001-01-01 00:00:00", 0), ("0001-01-01 00:00:00", 13.333333333),
                       ("0001-01-01 00:00:00", 359.99999), ("0010-01-01 00:00:00", 249.87654),
                       ("9870-01-01 00:00:00", 249.87654), ("9890-01-01 00:00:00", 249.87654),
                       ("9999-12-31 23:59:59", 0), ("2000-01-01 12", 0),
                       ("2000-01-01 12:34:56:99", 0)]:
        capture(f"date-domain-{len(cases)}", seed=lon, birth=birth)
    first = cases[0]["expected"]["vimshottari"]["mahadashas"][0]
    end = RealDatetime.fromisoformat(first["endIso"])
    for now in [RealDatetime.fromisoformat(first["startIso"]), end - timedelta(microseconds=1),
                end, end + timedelta(microseconds=1), RealDatetime(1800, 1, 1), RealDatetime(2200, 1, 1)]:
        capture(f"current-boundary-{len(cases)}", now=now.isoformat(sep=" "))

    # Tiny direct metadata oracle covers EVERY 27-host/pada boundary while
    # complete period records above still test production integration.
    nak_lons = list(special_lons)
    for boundary in range(109):
        lon = boundary * (span / 4)
        nak_lons.extend([lon - 1e-12, lon, lon + 1e-12])
    nak_cases = [{"lon": lon, "expected": nakshatra_from_lon(lon)} for lon in nak_lons]

    variant_raws = [None, {}, "", "not-json", "null", "[]", "{}", [], 123, True,
                    {"unknown": "krittikadi"}, {key: None for key in VARIANT_SPECS},
                    {key: "bad" for key in VARIANT_SPECS},
                    {key: spec["values"][-1] for key, spec in VARIANT_SPECS.items()}]
    for key, spec in VARIANT_SPECS.items():
        for value in spec["values"]:
            variant_raws.extend([{key: value}, json.dumps({key: value})])
    variant_cases = [{"raw": raw, "expected": resolve_variants(raw)} for raw in variant_raws]

    # Timedelta constructor exact microsecond conversion, including ties to
    # even. Capture actual runtime outputs rather than inferring its rounding.
    day_values = [n / 86400000000 for n in [-3.5, -2.5, -1.5, -0.5, 0.5, 1.5, 2.5, 3.5]]
    day_values += [0, 1, -1, 0.1, -0.1, 12345.123456789, -12345.123456789, 43830.123456789]
    randomizer = random.Random(20261011)
    day_values += [randomizer.uniform(-50000, 50000) for _ in range(64)]
    timedelta_cases = []
    for value in day_values:
        delta = timedelta(days=value)
        microseconds = (delta.days * 86400 + delta.seconds) * 1000000 + delta.microseconds
        timedelta_cases.append({"days": value, "microseconds": microseconds})

    source_files = ["astropy/astrostudy/india/jyotish_engine.py", "astropy/astrostudy/india/dasha_variants.py",
                    "astropy/astrostudy/nakshatra.py", "astropy/astrostudy/india/primitives.py",
                    "astropy/websrv/webindiasrv.py"]
    sources = [{"file": name, "sha256": hashlib.sha256((reference / name).read_bytes()).hexdigest()}
               for name in source_files]
    result = {"generator": Path(__file__).name, "swissephVersion": s.version,
              "pythonVersion": sys.version.split()[0], "sources": sources,
              "provenance": "Actual original JyotishEngine.__init__ and four methods; D1 seed supplied explicitly; datetime.now frozen; original per-family catch-to-None preserved.",
              "cases": cases, "nakshatraCases": nak_cases, "variantCases": variant_cases,
              "timedeltaCases": timedelta_cases, "sourceExceptions": failures}
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_bytes((json.dumps(result, ensure_ascii=False, separators=(",", ":"), allow_nan=False) + "\n").encode("utf-8"))
    print(f"Recorded {len(cases)} four-block outputs, {len(nak_cases)} nakshatra, "
          f"{len(variant_cases)} variant, {len(timedelta_cases)} timedelta; "
          f"{len(failures)} source per-family exceptions; {output.stat().st_size} bytes")


if __name__ == "__main__":
    main()
