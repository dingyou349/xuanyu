# -*- coding: utf-8 -*-
"""Generate the public-input (Gregorian-only) Cetian full-chart oracle.

Runs the *unmodified* original astrostudy.cetian_ziwei.compute_cetian_ziwei_chart,
whose lunar conversion is sxtwl and whose solar term is pyswisseph
`calc_ut(jd, SUN)` (with `set_ephe_path("")`, i.e. the Moshier fallback used by
the original desktop build).

Usage:
    python test-data/generate-solar-input-oracle.py [output.json]

The runtime Python bundled under .runtime/core/*/python is used when available.
"""

import dataclasses
import datetime
import glob
import hashlib
import json
import os
import random
import sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", ".."))


def original_astropy_path():
    override = os.environ.get("HOROSA_ORIGINAL_ASTROSTUDY")
    if override:
        return override
    matches = glob.glob(os.path.join(ROOT, ".runtime", "core", "*", "project", "astropy"))
    if not matches:
        raise SystemExit("original astropy project not found; set HOROSA_ORIGINAL_ASTROSTUDY")
    return sorted(matches)[-1]


sys.path.insert(0, original_astropy_path())

import swisseph as swe  # noqa: E402
import sxtwl  # noqa: E402
from astrostudy.cetian_ziwei import compute_cetian_ziwei_chart  # noqa: E402

TIMEZONES = [-8.0, -5.0, 0.0, 5.5, 8.0, 9.0, 12.0]
CASES = []


def add_case(year, month, day, hour, minute, timezone, method="book", gender="男"):
    key = (year, month, day, hour, minute, timezone, method, gender)
    if key in SEEN:
        return
    SEEN.add(key)
    params = {
        "year": year,
        "month": month,
        "day": day,
        "hour": hour,
        "minute": minute,
        "timezone": timezone,
        "latitude": 30.0,
        "longitude": 120.0,
        "location_name": "solar-oracle",
        "gender": gender,
        "method": method,
        "lunar_mode": "sxtwl",
        "star_order": "reverse",
        "shen_gong_mode": "yizheng",
        "daxian_mode": "yiyu",
        "brightness_school": "yiyu",
    }
    chart = compute_cetian_ziwei_chart(
        year=year,
        month=month,
        day=day,
        hour=hour,
        minute=minute,
        timezone=timezone,
        latitude=30.0,
        longitude=120.0,
        location_name="solar-oracle",
        gender=gender,
        method=method,
        lunar_mode="sxtwl",
        star_order="reverse",
        shen_gong_mode="yizheng",
        daxian_mode="yiyu",
        brightness_school="yiyu",
    )
    expected = dataclasses.asdict(chart)
    CASES.append(
        {
            "params": params,
            "expected": expected,
            "sxtwl": {
                "lunar_year": int(sxtwl.fromSolar(year, month, day).getLunarYear()),
                "lunar_month": int(sxtwl.fromSolar(year, month, day).getLunarMonth()),
                "lunar_day": int(sxtwl.fromSolar(year, month, day).getLunarDay()),
                "is_leap_month": bool(sxtwl.fromSolar(year, month, day).isLunarLeap()),
            },
        }
    )


SEEN = set()


def main():
    output = sys.argv[1] if len(sys.argv) > 1 else os.path.join(
        os.path.dirname(__file__), "cetian-solar-input-oracle.json"
    )

    # 1) One mid-month date for every leap month in 1900–2050 (the main risk
    #    area for the lunar-javascript ↔ sxtwl equivalence claim).
    leap_days = {}
    day = datetime.date(1900, 1, 1)
    end = datetime.date(2050, 12, 31)
    while day <= end:
        d = sxtwl.fromSolar(day.year, day.month, day.day)
        if d.isLunarLeap():
            key = (d.getLunarYear(), d.getLunarMonth())
            leap_days.setdefault(key, []).append(day)
        day += datetime.timedelta(days=1)
    for index, ((lunar_year, lunar_month), days) in enumerate(sorted(leap_days.items())):
        target = days[len(days) // 2]
        # Rotate clock/timezone/method so the leap-month set also exercises
        # 23:00/00:00 and several timezones.
        hour, minute = [(0, 0), (23, 0), (23, 59), (12, 30)][index % 4]
        timezone = TIMEZONES[index % len(TIMEZONES)]
        method = "kentang" if index % 7 == 3 else "book"
        add_case(target.year, target.month, target.day, hour, minute, timezone, method)

    # 2) Chinese New Year eve/day boundaries (lunar year rollover) and
    #    mid-term dates across the whole range.
    rng = random.Random(20261022)
    for year in range(1900, 2051, 5):
        # Find the first day of the first lunar month.
        cursor = datetime.date(year, 1, 15)
        for _ in range(60):
            d = sxtwl.fromSolar(cursor.year, cursor.month, cursor.day)
            if d.getLunarMonth() == 1 and d.getLunarDay() == 1:
                break
            cursor += datetime.timedelta(days=1)
        for offset, hour, minute in [(-1, 23, 30), (0, 0, 0), (0, 23, 0), (1, 0, 0)]:
            target = cursor + datetime.timedelta(days=offset)
            if 1900 <= target.year <= 2050:
                add_case(target.year, target.month, target.day, hour, minute, 8.0)

    # 3) Seeded random coverage.
    start = datetime.date(1900, 1, 1)
    span = (end - start).days
    for _ in range(70):
        target = start + datetime.timedelta(days=rng.randrange(span + 1))
        hour = rng.choice([0, 1, 2, 10, 11, 12, 15, 22, 23])
        minute = rng.choice([0, 1, 15, 30, 45, 59])
        timezone = rng.choice(TIMEZONES)
        method = "kentang" if rng.random() < 0.3 else "book"
        gender = "女" if rng.random() < 0.4 else "男"
        add_case(target.year, target.month, target.day, hour, minute, timezone, method, gender)

    # 4) Timezone sweep on a fixed instant (solar term is timezone-sensitive,
    #    while the sxtwl lunar date is not).
    for timezone in [-12.0, -8.0, -5.0, 0.0, 5.5, 8.0, 9.0, 12.0, 14.0]:
        add_case(1988, 2, 14, 23, 0, timezone)
        add_case(2024, 6, 10, 0, 0, timezone)

    # 5) Explicit domain endpoints plus pre-1900-lunar rollover.
    for args in [
        (1900, 1, 1, 0, 0, 8.0),
        (1900, 1, 31, 23, 59, 8.0),
        (1900, 12, 31, 23, 0, 8.0),
        (2050, 1, 1, 0, 0, 8.0),
        (2050, 12, 31, 23, 59, 8.0),
    ]:
        add_case(*args)

    payload = {
        "meta": {
            "source": "original compute_cetian_ziwei_chart executed unmodified",
            "lunar_engine": "sxtwl %s" % getattr(sxtwl, "__version__", "2.0.7"),
            "solar_term_engine": "pyswisseph %s calc_ut(jd, SUN), set_ephe_path('') -> Moshier"
            % swe.version,
            "cases": len(CASES),
            "scope": "Gregorian-only input: year/month/day/hour/minute/timezone/latitude/longitude; "
            "real sxtwl lunar conversion + original nearest-solar-longitude term rule",
            "range": "1900-01-01..2050-12-31",
            "leap_months_covered": len(leap_days),
            "timezones": sorted({case["params"]["timezone"] for case in CASES}),
        },
        "cases": CASES,
    }
    canonical = json.dumps(CASES, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8")
    payload["meta"]["sha256"] = hashlib.sha256(canonical).hexdigest()
    with open(output, "w", encoding="utf-8", newline="\n") as handle:
        json.dump(payload, handle, ensure_ascii=False, indent=1)
        handle.write("\n")
    print("wrote %s cases to %s" % (len(CASES), output))
    print("leap months covered:", len(leap_days))


if __name__ == "__main__":
    main()
