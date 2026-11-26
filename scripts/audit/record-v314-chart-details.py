"""Record selected chart-detail tables from the local StarQue 3.14.0 source.

Usage: python -B scripts/audit/record-v314-chart-details.py <reference-root> <output.json>
"""
import contextlib
import io
import json
from pathlib import Path
import sys

sys.dont_write_bytecode = True
if len(sys.argv) != 3:
    raise SystemExit("usage: record-v314-chart-details.py <reference-root> <output.json>")
source = Path(sys.argv[1]).resolve()
sys.path[:0] = [str(source / "astropy"), str(source / "flatlib-ctrad2")]
with contextlib.redirect_stdout(io.StringIO()):
    from astrostudy.chart_details import ChartView, dispositor_rows, final_dispositor, eminence_rows, sect_rows, hellenistic_row, slavery_rows, consideration_rows, persian_rows, reception_rows, relation_rows, topical_rows, aspect_patterns, pattern_points, compute_planetary_hours, compute_prenatal_syzygy, base_params, face_of, accidental_rows, lord_of_geniture, sun_points, partile, sun_phase_rows, sun_phase, sun_grade, cardan_phase, temperament_type, temperament_scores, TEMPERAMENTS, _hyleg_table
    from astrostudy.chart_details_more import anatomy_rows, bindhu_rows, chart_stats, cusp_aspects, detail_points, star_aspects, degree_rows, degree_quality, midpoints, in_mundo, planet_details, lunar_days, astrodynes
    from astrostudy.directed_figures import _natal_from_request
    from astrostudy.perchart import push_classical_request, pop_classical_request
    from astrostudy.timelord_tables import seasonal_hour_lord
    from astrostudy.generalized_hours import build_hour_aspects, hour_improved, hour_classic, aspect_of
    from astrostudy.lunar_cycles import crisis_days, fertility_dates

base = {"date": "1990/01/01", "time": "12:00:00", "zone": "+08:00",
        "lat": "30n15", "lon": "120e10", "hsys": 0}
requests = [
    ("north", base),
    ("north-night", {**base, "date": "1963/03/21", "time": "03:40:00", "zone": "+00:00", "lat": "51n30", "lon": "0w07"}),
    ("south", {**base, "date": "2000/02/29", "time": "23:45:30", "zone": "+10:00", "lat": "33s52", "lon": "151e12", "southchart": 1}),
    ("south-ordinary", {**base, "lat": "33s52", "lon": "151e12", "zone": "+10:00", "southchart": 0}),
    ("whole-sign", {**base, "date": "1987/03/15", "time": "04:05:00", "hsys": 1}),
    ("sidereal-input", {**base, "date": "2024/07/01", "zodiacal": 1}),
    ("polar", {**base, "lat": "68n00", "lon": "18e57", "zone": "+01:00"}),
    ("true-node", {**base, "westNodeType": "true"}),
    ("classic-node", {**base, "variant": "classic"}),
    ("ptolemaic", {**base, "triplicity": "Ptolemaic"}),
    ("ptolemaic-water-night", {**base, "date": "1963/03/21", "time": "03:40:00", "zone": "+00:00", "lat": "51n30", "lon": "0w07", "triplicity": "PtolemaicWaterVariant"}),
    ("hellenistic-other-light", {**base, "time": "04:00:00"}),
    ("hellenistic-asc", {**base, "time": "19:00:00"}),
    ("hellenistic-ptolemy-terms", {**base, "termsVariant": 1}),
    ("hellenistic-chaldean-terms-night", {**base, "time": "19:00:00", "termsVariant": 3}),
    ("slavery-chaldean-face", {**base, "date": "1980/01/15"}),
    ("slavery-element-face", {**base, "date": "1980/01/15", "detailFaces": "element"}),
    ("considerations-saturn-seven", {**base, "date": "1980/01/15", "time": "10:00:00"}),
    ("considerations-late-asc", {**base, "date": "1980/01/15", "time": "20:00:00"}),
    ("considerations-mars-cusp", {**base, "date": "1980/03/15", "time": "00:00:00"}),
    ("considerations-via-combusta", {**base, "date": "1980/08/15", "time": "20:00:00"}),
    ("receptions-fall", {**base, "date": "1980/02/10"}),
    ("receptions-chaldean-face", {**base, "date": "1980/01/01"}),
    ("receptions-element-face", {**base, "date": "1980/01/01", "detailFaces": "element"}),
    ("relations-chaldean-face", {**base, "date": "1980/01/10"}),
    ("relations-element-face", {**base, "date": "1980/01/10", "detailFaces": "element"}),
    ("topics-classic-element", {**base, "date": "1980/01/10", "detailFaces": "element", "variant": "classic"}),
    ("hour-classic-polar", {**base, "date": "1980/01/15", "lat": "68n00", "lon": "18e57", "zone": "+01:00", "variant": "classic"}),
    ("hour-classic-south", {**base, "date": "2000/02/29", "time": "23:45:30", "zone": "+10:00", "lat": "33s52", "lon": "151e12", "variant": "classic"}),
    ("fertility-at-birth", {**base, "targetDate": base["date"], "targetTime": base["time"]}),
    ("fertility-day-after", {**base, "targetDate": "1990/01/02", "targetTime": "00:00:00"}),
    ("lunar-polar", {**base, "lat": "80n00", "lunarMethod": "traditional"}),
]
cases = []
mundo_fixtures = []
mundo_systems = ("proportional", "placidus", "koch", "porphyry", "regiomontanus", "campanus", "alcabitius", "meridian", "horizontal", "topocentric", "morinus", "krusinski")
midpoint_coords = ("ecliptic", "mundane", "ra", "azimuth", "declination", "latitude")
lunar_methods = ("traditional", "tithi", "equal", "angle", "centered")
for index, (name, params) in enumerate(requests):
    params = {"targetDate": "2026/11/14", "targetTime": "12:00:00", **params, "midpointCoord": midpoint_coords[index % len(midpoint_coords)], "mundoSystem": mundo_systems[index % len(mundo_systems)], "lunarMethod": params.get("lunarMethod", lunar_methods[index % len(lunar_methods)])}
    with contextlib.redirect_stdout(io.StringIO()):
        token = push_classical_request(params.copy())
        try:
            frame = _natal_from_request(params.copy())
            view = ChartView(frame, "element" if params.get("detailFaces") == "element" else "chaldean")
            if params.get("variant") == "classic":
                view.node = frame["points"]["North Node"]["lon"]
            rows = dispositor_rows(view)
            hours = compute_planetary_hours(base_params(params)) or {}
            day_lord = hours.get("dayRuler") or frame["perchart"].getDayerStar()
            hour_lord = seasonal_hour_lord(frame["perchart"])
            prenatal = compute_prenatal_syzygy(base_params(params))
            moon_point = prenatal.get("moonLon", view.lons["Moon"])
            syzygy = {"sun": prenatal.get("sunLon", view.lons["Sun"]), "moon": moon_point,
                       "hylegDegree": moon_point if params.get("variant") == "classic" else prenatal.get("hylegDegree", moon_point),
                       "type": prenatal.get("type")}
            accidental = accidental_rows(view, params.get("variant") == "classic")
            geniture = lord_of_geniture(accidental)
            kind, votes = temperament_type(view, geniture, params.get("variant") == "classic")
            warm, moist = temperament_scores(view, geniture)
            crisis = crisis_days(frame["jd"])
            for row in crisis["rows"]:
                row["datetime"] = frame["dateOf"](row["jd"])
            fertility = fertility_dates(frame["jd"], frame["targetJd"])
            for row in fertility["rows"]:
                row["datetime"] = frame["dateOf"](row["jd"])
            expected = {"dispositors": {"rows": rows, "final": final_dispositor(rows)},
                        "accidental": {"rows": accidental, "geniture": geniture},
                        "temperament": {"type": kind, "name": TEMPERAMENTS[kind], "votes": votes, "warm": warm, "moist": moist},
                        "crisis": crisis,
                        "fertility": fertility,
                        "lunarDays": lunar_days(frame, params["lunarMethod"]),
                        "sunPhases": sun_phase_rows(view),
                        "planetDetails": planet_details(frame),
                        "astrodynes": astrodynes(frame, view),
                        "eminence": eminence_rows(view),
                        "anatomy": anatomy_rows(detail_points(frame, view), view.cusps),
                        "bindhu": bindhu_rows(detail_points(frame, view)),
                        "stats": chart_stats(frame, view),
                        "cuspAspects": cusp_aspects(frame, view),
                        "starAspects": star_aspects(frame, view),
                        "degrees": degree_rows(frame, view, lambda lon: face_of(lon, view.faces), params.get("variant") == "classic"),
                        "midpoints": midpoints(frame, view, params["midpointCoord"]),
                        "inMundo": in_mundo(frame, view, params["mundoSystem"]),
                        "sect": sect_rows(view, params.get("variant") == "classic"),
                        "hellenistic": hellenistic_row(view),
                        "slavery": slavery_rows(view),
                        "considerations": consideration_rows(view, hour_lord),
                        "persian": persian_rows(view),
                        "receptions": reception_rows(view),
                        "relations": relation_rows(view),
                        "topics": topical_rows(view, syzygy, day_lord, hour_lord, params.get("variant") == "classic"),
                        "hyleg": _hyleg_table(view, frame, syzygy, params.get("variant") == "classic"),
                        "hourAspects": build_hour_aspects(frame["perchart"].dateTime.jd, frame["perchart"].pos.lat, frame["perchart"].pos.lon,
                                                          "classic" if params.get("variant") == "classic" else "improved",
                                                          params.get("variant") == "classic" or params.get("westNodeType") == "true"),
                        "patterns": aspect_patterns(pattern_points(frame, view))}
            if name in ("north", "south", "polar", "classic-node"):
                mundo_fixtures.extend({"name": name + "-" + system, "params": {**params, "mundoSystem": system},
                                       "expected": in_mundo(frame, view, system)} for system in mundo_systems)
        finally:
            pop_classical_request(token)
    cases.append({"name": name, "params": params, "expected": expected})
hyleg_cases = []
for month in range(1, 13):
    for index, hour in enumerate((0, 6, 12, 18)):
        sites = (("30n15", "120e10", "+08:00"), ("51n30", "0w07", "+00:00"),
                 ("33s52", "151e12", "+10:00"), ("68n00", "18e57", "+01:00"))
        lat, lon, zone = sites[(month + index) % len(sites)]
        params = {**base, "date": f"1980/{month:02d}/15", "time": f"{hour:02d}:00:00",
                  "lat": lat, "lon": lon, "zone": zone,
                  "variant": "classic" if (month + index) % 2 else "improved",
                  "detailFaces": "element" if index % 2 else "chaldean"}
        with contextlib.redirect_stdout(io.StringIO()):
            token = push_classical_request(params.copy())
            try:
                frame = _natal_from_request(params.copy())
                view = ChartView(frame, params["detailFaces"])
                if params["variant"] == "classic":
                    view.node = frame["points"]["North Node"]["lon"]
                prenatal = compute_prenatal_syzygy(base_params(params))
                moon = prenatal.get("moonLon", view.lons["Moon"])
                syzygy = {"hylegDegree": moon if params["variant"] == "classic" else prenatal.get("hylegDegree", moon),
                           "type": prenatal.get("type")}
                result = _hyleg_table(view, frame, syzygy, params["variant"] == "classic")
            finally:
                pop_classical_request(token)
        hyleg_cases.append({"name": f"month-{month}-hour-{hour}", "params": params, "expected": result})
pattern_inputs = [
    {"Sun": 0, "Moon": 90, "Mercury": 180},
    {"Sun": 0, "Moon": 120, "Mercury": 240},
    {"Sun": 0, "Moon": 2, "Mercury": 120, "Venus": 240},
    {"Sun": 0, "Moon": 90, "Mercury": 180, "Venus": 270},
    {"Sun": 0, "Moon": 72, "Mercury": 144, "Venus": 216, "Mars": 288},
    {"Sun": 0, "Moon": 60, "Mercury": 120, "Venus": 180, "Mars": 240, "Jupiter": 300},
    {"Sun": 355, "Moon": 2, "Mercury": 8, "Venus": 110, "Mars": 118, "Jupiter": 210, "Saturn": 218},
    {"Sun": 0, "Moon": 11, "Mercury": 29, "Venus": 53, "Mars": 81, "Jupiter": 131, "Saturn": 174},
]
pattern_fixtures = [{"points": points, "expected": aspect_patterns(points)} for points in pattern_inputs]
degree_inputs = [i + 0.5 for i in range(360)] + [-0.000001, 0, 2.5, 9.999999, 10, 20, 29.999999, 30, 359.999999, 360]
degree_fixtures = [{"lon": lon, "classic": classic, "expected": degree_quality(lon, classic)}
                   for classic in (False, True) for lon in degree_inputs]
hour_inputs = [(0, 0, 0), (90, 0, 0), (-90, 0, 0), (180, 0, 0),
               (40, 23.5, 68), (100, 23.5, 68), (-130, -23.5, 68),
               (89.999, -23.5, -68), (120, 35, 75), (-120, -35, -75)]
hour_fixtures = [{"angle": angle, "dec": dec, "lat": lat, "variant": variant,
                  "expected": (hour_classic if variant == "classic" else hour_improved)(angle, dec, lat)}
                 for variant in ("improved", "classic") for angle, dec, lat in hour_inputs]
aspect_fixtures = [{"gap": gap, "expected": aspect_of(gap)}
                   for gap in (0, 0.999999, 1, 3, 3.000001, 4, 5, 6, 7, 8, 9, 11, 12)]
sun_score_fixtures = [{"gap": gap, "classic": classic, "expected": sun_points(gap, classic)}
                      for classic in (False, True) for gap in (0, 17/60, 17/60+1e-6, 8.5, 8.500001, 17, 17.000001, 180)]
partile_fixtures = [{"a": a, "b": b, "angle": angle, "expected": partile(a, b, angle)}
                    for a, b, angle in ((0, 0.999999, 0), (29.999999, 30, 0), (359.999999, 0, 0),
                                        (0, 60.999999, 60), (29.999999, 90, 60), (350.5, 170.99, 180))]
phase_inputs = [(name, elongation, ratio, hours) for name in ('Mercury', 'Mars')
                for elongation in (-180, -179.7333, -15.000001, -15, -7.000001, -7, -0.266701, -0.2667, 0, 0.2667, 7, 15, 15.000001, 179.7333)
                for ratio in (-1, -0.05, 0, 0.05, 0.050001, 1) for hours in (3.999999, 4, 6)]
phase_fixtures = [{"planet": name, "elongation": elongation, "ratio": ratio, "hours": hours,
                   "phase": sun_phase(name, elongation, ratio, hours), "grade": sun_grade(abs(elongation)),
                   "cardan": cardan_phase(elongation < 0, ratio)} for name, elongation, ratio, hours in phase_inputs]
class TemperView:
    oriental = ChartView.oriental
    def __init__(self, asc, cusps, lons):
        self.asc, self.cusps, self.lons = asc, cusps, lons

temper_lons = {"Sun": 0, "Moon": 89.999999, "Mercury": 180, "Venus": 64.5, "Mars": 5.5, "Jupiter": 178.5, "Saturn": 220}
temper_inputs = []
for planet, values in (("Moon", (89.999999, 90, 180, 270)),
                       ("Mercury", (179.999999, 180, 180.000001)),
                       ("Venus", (64.499999, 64.5, 64.500001)),
                       ("Mars", (0, 5.5, 5.500001)),
                       ("Jupiter", (178.499999, 178.5, 178.500001))):
    temper_inputs.extend(({**temper_lons, planet: value}, geniture, classic)
                         for value in values for geniture in ("Mercury", "Saturn") for classic in (False, True))
temper_fixtures = []
for lons, geniture, classic in temper_inputs:
    view = TemperView(0, [i * 30 for i in range(12)], lons)
    kind, votes = temperament_type(view, geniture, classic)
    warm, moist = temperament_scores(view, geniture)
    temper_fixtures.append({"asc": view.asc, "cusps": view.cusps, "lons": lons, "geniture": geniture, "classic": classic,
                            "expected": {"type": kind, "name": TEMPERAMENTS[kind], "votes": votes, "warm": warm, "moist": moist}})
Path(sys.argv[2]).write_text(json.dumps({"source": "v3.14.0 b22bf2d0 astrostudy.chart_details", "cases": cases, "hylegCases": hyleg_cases, "mundoFixtures": mundo_fixtures, "patternFixtures": pattern_fixtures, "degreeFixtures": degree_fixtures, "hourFixtures": hour_fixtures, "hourAspectFixtures": aspect_fixtures, "sunScoreFixtures": sun_score_fixtures, "partileFixtures": partile_fixtures, "sunPhaseFixtures": phase_fixtures, "temperamentFixtures": temper_fixtures},
                                       ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
