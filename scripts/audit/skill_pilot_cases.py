"""Synthetic inputs and the exact original result boundary for each selected Skill."""

from collections import defaultdict

ENTRIES = {
    "astrochart": ("services/astro.fetchChart → Java /chart", "publicApi('/charts/calculate', astrology)"),
    "bazi": ("BaZi.requestBazi → state.result and directResult", "publicApi('/charts/calculate', bazi)"),
    "solarreturn": ("AstroSolarReturn.requestDirection → state.dirChart and source natal chart", "invokeAstroPredictiveNative(solar_lunar_return)"),
    "rizi": ("RiziMain.recompute/selectRankRow/renderDetail/saveAISnapshot", "RiziDayPanel mount and rank selection"),
}

# Skill enriches the complete original result for its AI and export consumers.
# Only these top-level additions may be removed; every original child must match.
EXPORT_METADATA = {"export_snapshot", "technique_card", "snapshot_text"}
EXTENSIONS = {
    "astrochart": EXPORT_METADATA | {"_natalExtras", "_classicalDerived", "_egyptSection", "_classicalAnalysis",
                                     "_chartDetails", "chart_details", "settings_applied"},
    "bazi": EXPORT_METADATA | {"compute_sources"},
    "solarreturn": EXPORT_METADATA | {"params"},
    # The original RiziMain snapshot is part of the expected result itself.
    "rizi": {"compute_sources", "export_snapshot"},
}
EXPORT_CASES = ("astrochart-default", "bazi-option-1-1-1-1-0-shufa", "solarreturn-default", "rizi-2-selected")


def cases():
    rows = []
    base = dict(date="1990-01-01", time="12:00:00", zone="+08:00", lat="30n00", lon="120e00",
                gpsLat=30, gpsLon=120, ad=1, tradition=False, southchart=False, hsys=1, zodiacal=0,
                asporb=1, strongRecption=0, after23NewDay=1, lateZiHourUseNextDay=1)
    for suffix, extra in (("default", {}), ("sidereal-location", dict(zone="+05:30", lat="28n36", lon="77e12",
                              gpsLat=28.6, gpsLon=77.2, hsys=2, zodiacal=1, siderealAyanamsa="LAHIRI"))):
        birth = {**base, **extra}
        rows.append({"id": "astrochart-" + suffix, "technique": "astrochart", "input": {**birth, "predictive": True}})
        rows.append({"id": "solarreturn-" + suffix, "technique": "solarreturn",
                     "input": {**birth, "predictive": False, "datetime": "2026-01-01 12:00:00",
                               "dirZone": "+05:30", "dirLat": "28n36", "dirLon": "77e12"}})
    for bit in (1, 0):
        rows.append({"id": f"bazi-option-{bit}-{bit}-{bit}-{bit}-0-shufa", "technique": "bazi",
                     "input": dict(date="1990-05-18", time="23:30:00", zone="+08:00", lat="31n38", lon="118e27",
                                   gpsLat=31 + 38 / 60, gpsLon=118.45, gender=bit, ad=1, timeAlg=bit, phaseType=0,
                                   godKeyPos="年", after23NewDay=bit, lateZiHourUseNextDay=bit, minggongMethod="shufa",
                                   adjustJieqi=0, fenyeVersion="common", southMonth="none", cangVersion="common",
                                   dayunPrecision="precise", tianyiSchool="xieji")})
    persons = [dict(id="self", role="self", name="甲", gender=1, date="1990-05-18", time="23:30:00", zone="+08:00"),
               dict(id="spouse", role="spouse", name="乙", gender=0, date="1988-11-28", time="16:30:25", zone="+08:00")]
    for count in (1, 2):
        value = dict(event="marriage", year=2026, topN=20, persons=persons[:count],
                     after23NewDay=1, lateZiHourUseNextDay=1, selectedYmd=None)
        rows.append({"id": f"rizi-{count}", "technique": "rizi", "input": value})
        rows.append({"id": f"rizi-{count}-selected", "technique": "rizi", "input": value, "selectIndex": 1})
    return rows


def inventory():
    grouped = defaultdict(list)
    for row in cases():
        grouped[row["technique"]].append(row["id"])
    return {"techniques": [{"id": kind, "cases": grouped[kind]} for kind in ENTRIES],
            "exportCases": list(EXPORT_CASES), "errorCases": ["invalid-selected"]}
