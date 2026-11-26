"""Generate independent numeric regression data with the pinned reference core.

Run with the reference embedded Python (pyswisseph 2.10.03). No service is
started, and no files are written to the reference tree.
"""
import argparse
import hashlib
import json
from pathlib import Path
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
    from flatlib.ephem import swe
    from flatlib import const
    from flatlib.chart import Chart
    from flatlib.geopos import GeoPos
    from astrostudy.perchart import PerChart
    from astrostudy.india.india_chart_kernel import INDIA_AYANAMSA_MODES

    if s.version != "2.10.03":
        raise SystemExit(f"Expected Swiss Ephemeris 2.10.03, got {s.version}")
    s.set_ephe_path(str(args.ephe_path.resolve()))
    jd = s.julday(2000, 1, 1, 4 + 34 / 60 + 57 / 3600)
    latitude = 26 + 4 / 60
    longitude = 119 + 19 / 60
    bodies = [("Sun", 0), ("Moon", 1), ("Mercury", 2), ("Venus", 3),
              ("Mars", 4), ("Jupiter", 5), ("Saturn", 6), ("Uranus", 7),
              ("Neptune", 8), ("Pluto", 9), ("North Node", 10),
              ("Chiron", 15), ("Dark Moon", 12)]
    systems = ["Whole Sign", "Alcabitus", "Regiomontanus", "Placidus",
               "Koch", "Vehlow Equal", "Polich Page", "Sripati", "Equal_MC_Middle",
               "Porphyrius", "Campanus", "Equal", "Equal MC", "Meridian",
               "Azimuthal", "Morinus", "Carter Poli-Equatorial", "Sunshine",
               "Sunshine Alternate", "Krusinski-Pisa-Goelzer", "Pullen SD",
               "Pullen SR", "APC Houses", "Savard-A", "Fortuna_Whole"]
    cases = []

    def add_case(case_id, hsys, ayan_key=None, lat=latitude, lon=longitude,
                 date="2000/01/01", time="12:34:57", zone="+08:00", ad=1,
                 custom=None, topocentric=False):
        from flatlib.datetime import Datetime
        signed_date = "-" + date if ad != 1 and not date.startswith("-") else date
        date_time = Datetime(signed_date, time, zone)
        case_jd = date_time.jd
        flags = s.FLG_SWIEPH | s.FLG_SPEED
        house_flags = 0
        params = {"date": date, "time": time, "zone": zone,
                  "lat": lat, "lon": lon, "hsys": hsys, "ad": ad}
        if ayan_key:
            s.set_sid_mode(INDIA_AYANAMSA_MODES[ayan_key]["mode"])
            flags |= s.FLG_SIDEREAL
            house_flags = s.FLG_SIDEREAL
            params.update(zodiacal=1, siderealAyanamsa=ayan_key)
        if custom:
            s.set_sid_mode(s.SIDM_USER, custom[0], custom[1])
            flags |= s.FLG_SIDEREAL
            house_flags = s.FLG_SIDEREAL
            params.update(zodiacal=1, siderealAyanamsa="user", userAyanT0=custom[0], userAyanDeg=custom[1])
        name = systems[hsys]
        base_name = "Alcabitus" if hsys == 8 else "Whole Sign" if hsys == 24 else name
        code = swe.SWE_HOUSESYS[base_name]
        fallback = None
        try:
            cusps, angles = s.houses_ex(case_jd, lat, lon, code, house_flags)
        except s.Error:
            cusps, angles = s.houses_ex(case_jd, lat, lon, b"O", house_flags)
            fallback = "Porphyry"
        planets = []
        for name, body in bodies:
            if body == 15 and not 1967602.5 <= case_jd <= 3419436.2:
                continue
            body_flags = flags
            original_values = s.calc_ut(case_jd, body, flags)[0]
            original_eq = s.calc_ut(case_jd, body, flags | s.FLG_EQUATORIAL)[0]
            if body == 1 and topocentric:
                s.set_topo(lon, lat, 0)
                body_flags |= s.FLG_TOPOCTR
                params["topocentricMoon"] = 1
            values, returned_flags = s.calc_ut(case_jd, body, body_flags)
            eq = s.calc_ut(case_jd, body, body_flags | s.FLG_EQUATORIAL)[0]
            horizontal = s.azalt(case_jd, s.ECL2HOR, (lon, lat, 150.0), 1000.0, 20.0,
                                 (original_values[0], original_values[1], 0.0))
            if returned_flags & s.FLG_SWIEPH == 0:
                raise RuntimeError(f"Reference silently degraded: {case_id}/{name}")
            planets.append({"id": name, "lon": values[0], "lat": values[1],
                            "lonspeed": values[3], "latspeed": values[4],
                            "ra": eq[0], "decl": eq[1], "raspeed": original_eq[3],
                            "declspeed": original_eq[4], "azimuth": horizontal[0],
                            "altitudeTrue": horizontal[1], "altitudeAppa": horizontal[2]})
        mode = {"mode": INDIA_AYANAMSA_MODES[ayan_key]["mode"]} if ayan_key else None
        if custom:
            mode = {"mode": s.SIDM_USER, "t0": custom[0], "ayan_t0": custom[1]}
        reference_chart = Chart(date_time, GeoPos(lat, lon),
                                const.SIDEREAL if mode else const.TROPICAL,
                                hsys=base_name, IDs=[const.SUN, const.MOON, const.PARS_FORTUNA],
                                needpars=False, sidereal_mode=mode)
        # Exercise the actual source custom-house and lot postprocessors.
        perchart = PerChart.__new__(PerChart)
        perchart.chart = reference_chart
        perchart.data = params
        perchart._topoMoon = topocentric
        perchart.isDiurnal = perchart._diurnalWithSectBuffer()
        perchart._applyTopoMoon()
        perchart._applyLotVariants()
        if hsys in (8, 24):
            perchart.houseCust = systems[hsys]
            perchart.custHouse()
            cusps = [house.lon for house in reference_chart.houses]
        axes = [{key: getattr(axis, key) for key in
                 ("id", "lon", "lat", "ra", "decl", "azimuth", "altitudeTrue", "altitudeAppa")}
                for axis in reference_chart.angles]
        house_coords = [{"ra": house.ra, "decl": house.decl} for house in reference_chart.houses]
        cases.append({"id": case_id, "params": params, "jd": case_jd,
                      "jdn": date_time.date.jdn,
                      "hsysName": systems[hsys], "planets": planets,
                      "cusps": list(cusps), "asc": angles[0], "mc": angles[1],
                      "axes": axes, "houseCoords": house_coords,
                      "fortuna": reference_chart.getObject(const.PARS_FORTUNA).lon,
                      "isDiurnal": perchart.isDiurnal,
                      "ayanamsa": s.get_ayanamsa_ut(case_jd) if ayan_key or custom else 0,
                      "fallback": fallback})

    for index, system in enumerate(systems):
        if system:
            add_case(f"tropical-house-{index}", index)
    for key in INDIA_AYANAMSA_MODES:
        add_case(f"sidereal-{key}", 0, key)
    for house in [1, 3, 4, 7, 11]:
        for key in ["lahiri", "raman", "true_citra"]:
            add_case(f"sidereal-house-{house}-{key}", house, key)
    add_case("polar-placidus", 3, lat=78.2, lon=15.6)
    add_case("polar-koch-lahiri", 4, "lahiri", lat=78.2, lon=15.6)
    add_case("southern-campanus", 10, lat=-33.8688, lon=151.2093)
    add_case("julian-last-day", 1, date="1582/10/04", time="00:00:00", zone="+00:00")
    add_case("gregorian-first-day", 1, date="1582/10/15", time="00:00:00", zone="+00:00")
    add_case("bce-caesar", 3, date="0044/03/15", ad=-1, time="00:00:00", zone="+00:00")
    add_case("half-zone-midnight", 2, date="2026/05/18", time="00:00:00", zone="+05:30", lat=19.076, lon=72.8777)
    add_case("negative-zone-midnight", 4, date="1990/07/06", time="00:00:00", zone="-03:30", lat=-23.55, lon=-46.63)
    add_case("user-ayanamsa", 3, custom=(2451545.0, 24.0))
    add_case("topocentric-moon", 3, topocentric=True)
    for house in [8, 24]:
        add_case(f"custom-{house}-night", house, time="00:01:23", date="2026/10/11")
        add_case(f"custom-{house}-raman", house, "raman", time="00:01:23", date="2026/10/11")
        add_case(f"custom-{house}-southern", house, lat=-33.8688, lon=151.2093,
                 time="00:01:23", zone="+10:00")
    sources = [reference / "flatlib-ctrad2/flatlib/ephem/swe.py",
               reference / "astropy/astrostudy/perchart.py",
               reference / "astropy/astrostudy/india/india_chart_kernel.py"]
    result = {"swissephVersion": s.version, "generator": "generate-rust-ephemeris-oracle.py",
              "sources": [{"file": str(p.relative_to(reference)),
                           "sha256": hashlib.sha256(p.read_bytes()).hexdigest()} for p in sources],
              "cases": cases}
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_bytes((json.dumps(result, ensure_ascii=False, indent=2) + "\n").encode("utf-8"))
    print(f"Generated {len(cases)} cases / {len(INDIA_AYANAMSA_MODES)} ayanamsas to {output}")


if __name__ == "__main__":
    main()
