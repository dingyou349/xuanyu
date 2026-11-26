"""Generate Bazi calendar oracles by executing the read-only reference core.

Python calls the reference BirthJieQi.approach and extreme_pillars functions.
NOAA offsets and direction age/JD arithmetic execute unmodified method bodies
extracted from reference Java, in a temporary local harness (no server).
Neither the Rust implementation nor UI fixtures participate in generation.
"""
import argparse
import hashlib
import json
import math
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

sys.dont_write_bytecode = True


def method(text, marker):
    start = text.index(marker)
    brace = text.index("{", start)
    depth = 1
    end = brace + 1
    while depth:
        depth += (text[end] == "{") - (text[end] == "}")
        end += 1
    return text[start:end]


class JavaOracle:
    def __init__(self, reference, directory):
        java_root = reference / "astrostudysrv"
        real_sun = (java_root / "astrostudy/src/main/java/spacex/astrostudy/model/RealSunTimeOffset.java").read_text(encoding="utf-8")
        date_time = (java_root / "boundless/src/main/java/boundless/utility/DateTimeUtility.java").read_text(encoding="utf-8")
        direct = (java_root / "astrostudycn/src/main/java/spacex/astrostudycn/model/BaZiDirect.java").read_text(encoding="utf-8")
        forward = method(direct, "private void forwardDirect(")
        numeric = forward[forward.index("this.directAge ="):forward.index("this.directTime =")]
        numeric = numeric.replace("this.nextJieSeconds", "this.jieSeconds")
        # Both direction methods have the identical numerical block, with only
        # prevJieSeconds vs nextJieSeconds different. Assert this mechanically.
        backward = method(direct, "private void backwardDirect(")
        back_numeric = backward[backward.index("this.directAge ="):backward.index("this.directTime =")].replace("this.prevJieSeconds", "this.jieSeconds")
        if numeric != back_numeric:
            raise RuntimeError("Reference forward/backward direction arithmetic diverged")
        java_source = """import java.util.*;
public class BaziCalendarOracle {
    static class ConvertUtility {
        static int getValueAsInt(Object v) { return ((Number)v).intValue(); }
    }
    static class TimeZiAlg { static final int DirectTime = 1; }
    private static final double DirectTimeFactor = 365.25 / 3;
    double directAge, directTimeJdn, birthJdn, oldBirthJdn;
    long jieSeconds;
    int timeAlg;
"""
        for marker in ["public static double equationOfTimeMinutes(", "public static int getOffset("]:
            java_source += method(real_sun, marker) + "\n"
        for marker in ["public static int[] getTimePartsFromJdnTime(", "public static long getTotalSecondsFromJdnTime("]:
            java_source += method(date_time, marker) + "\n"
        java_source += "double[] luck(long seconds, double jd) { this.jieSeconds = seconds; this.birthJdn = jd; this.oldBirthJdn = jd; this.timeAlg = 1;\n"
        java_source += numeric + "\n return new double[]{directAge, directTimeJdn}; }\n"
        java_source += """public static void main(String[] args) {
        Scanner scanner = new Scanner(System.in); scanner.useLocale(Locale.ROOT);
        BaziCalendarOracle o = new BaziCalendarOracle();
        while(scanner.hasNext()) {
            String op = scanner.next();
            if(op.equals("offset")) {
                System.out.println(getOffset(scanner.nextDouble(), scanner.nextDouble(), scanner.nextDouble()));
            } else {
                double gap = scanner.nextDouble(); double jd = scanner.nextDouble();
                long seconds = getTotalSecondsFromJdnTime(gap);
                double[] v = o.luck(seconds, jd);
                System.out.println(seconds + " " + v[0] + " " + v[1]);
            }
        }
    }
}
"""
        source = directory / "BaziCalendarOracle.java"
        source.write_text(java_source, encoding="utf-8")
        javac = Path(shutil.which("javac") or "javac")
        subprocess.run([str(javac), "-encoding", "UTF-8", str(source)], check=True, capture_output=True)
        self.java = str(javac.parent / "java.exe") if javac.suffix.lower() == ".exe" else "java"
        self.directory = directory

    def run(self, command):
        completed = subprocess.run([self.java, "-cp", str(self.directory), "BaziCalendarOracle"], input=command + "\n", text=True, capture_output=True)
        if completed.returncode:
            raise RuntimeError(completed.stderr)
        return completed.stdout.strip()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--reference-root", type=Path, required=True)
    parser.add_argument("--ephe-path", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    reference = args.reference_root.resolve()
    output = args.output.resolve()
    if output.is_relative_to(reference):
        raise SystemExit("Output must be outside the read-only reference")
    for part in ["flatlib-ctrad2", "astropy", "astropy/websrv", "vendor"]:
        sys.path.insert(0, str(reference / part))
    import swisseph as swe
    from flatlib.datetime import Datetime
    from astrostudy.jieqi.BirthJieQi import BirthJieQi
    from astrostudy.jieqi import jieqiconst
    from kin_year_domain import extreme_pillars

    if swe.version != "2.10.03":
        raise SystemExit(f"Expected Swiss 2.10.03, got {swe.version}")
    swe.set_ephe_path(str(args.ephe_path.resolve()))
    names = ["立春", "惊蛰", "清明", "立夏", "芒种", "小暑", "立秋", "白露", "寒露", "立冬", "大雪", "小寒"]
    tg, dz = "甲乙丙丁戊己庚辛壬癸", "子丑寅卯辰巳午未申酉戌亥"
    cycles = [tg[i % 10] + dz[i % 12] for i in range(60)]
    term_cache = {}

    def parts(jd, zone):
        local = jd + zone / 24
        calendar = swe.GREG_CAL if local >= 2299160.5 else swe.JUL_CAL
        y, m, d, h = swe.revjul(local, calendar)
        seconds = math.floor(h * 3600 + 0.5)
        if seconds >= 86400:
            y, m, d, _ = swe.revjul(math.floor(local + 0.5) + 0.5, calendar)
            seconds = 0
        h, rem = divmod(seconds, 3600)
        mi, s = divmod(rem, 60)
        return (y if y > 0 else y - 1, m, d, h, mi, s)

    def formatted(values):
        y, m, d, h, mi, sec = values
        return f"{y}-{m:02d}-{d:02d} {h:02d}:{mi:02d}:{sec:02d}"

    def terms(year, zone):
        key = (year, zone)
        if key not in term_cache:
            obj = BirthJieQi.__new__(BirthJieQi)
            obj.zone = zone
            result = []
            ay = year + 1 if year < 0 else year
            for astro_year in range(ay - 1, ay + 2):
                hist_year = astro_year if astro_year > 0 else astro_year - 1
                for name in names:
                    data = jieqiconst.JieQiLon[name]
                    seed = Datetime(f"{hist_year}/{data['start']}", "00:00", zone)
                    moment = obj.approach(seed, data["lon"])
                    result.append({"name": name, "ord": data["ord"], "jd": moment.jd})
            term_cache[key] = sorted(result, key=lambda q: q["jd"])
        return term_cache[key]

    specs = []

    def add(case_id, date, time="12:30:00", **kwargs):
        p = {"date": date, "time": time, "zone": "+08:00", "lon": "118e27", "lat": "31n38", "timeAlg": 1, "gender": 1, "after23NewDay": 1, "lateZiHourUseNextDay": 1}
        p.update(kwargs)
        specs.append((case_id, p))

    for after in (0, 1):
        for late in (0, 1):
            add(f"late-zi-{after}-{late}", "1990-05-18", "23:30:00", after23NewDay=after, lateZiHourUseNextDay=late)
    for h in ["00:00:00", "00:30:00", "01:00:00", "03:00:00", "22:59:59", "23:00:00"]:
        add(f"clock-{h}", "1990-05-18", h)
    for alg in (0, 1, 2, 3):
        for time in ["00:10:00", "03:00:00", "23:30:00"]:
            add(f"urumqi-{alg}-{time}", "1990-05-18", time, timeAlg=alg, lon="87e36", lat="43n48")
        add(f"lichun-converted-{alg}", "1990-02-04", "10:08:00", timeAlg=alg, lon="126e38", lat="45n45")
        add(f"mangzhong-converted-{alg}", "1990-06-06", "07:26:30", timeAlg=alg, lon="87e36", lat="43n48")
    add("mean-solar-second-boundary", "2024-04-04", "15:07:29", timeAlg=3)
    places = [("mumbai", "+05:30", "72e52", "19n04"), ("newfoundland", "-03:30", "52w42", "47n34"), ("sydney", "+10:00", "151e12", "33s52"), ("london", "+00:00", "0e00", "51n30")]
    for name, zone, lon, lat in places:
        for alg in (0, 1, 3):
            add(f"{name}-{alg}", "2026-10-11", "00:00:00", zone=zone, lon=lon, lat=lat, timeAlg=alg)
    for gender in (0, 1):
        for year in (1990, 1991):
            add(f"direction-gender-{gender}-{year}", f"{year}-05-18", gender=gender)
    add("numeric-coordinates", "2003-11-28", "16:30:25", lon=121.25, lat=31.25, timeAlg=0)
    add("gps-coordinate-fallback", "2003-11-28", "16:30:25", lon=None, lat=None, gpsLon="121e15", gpsLat="31n15", timeAlg=0)
    add("south-month-flip", "2026-10-11", zone="+10:00", lon="151e12", lat="33s52", southMonth="chong")
    add("adjust-jieqi-north", "2026-10-11", lat="45n45", adjustJieqi=1)
    add("adjust-jieqi-south", "2026-10-11", lat="33s52", adjustJieqi=1)
    add("julian-before-lichun", "1000-01-29")
    add("julian-after-lichun", "1000-01-30")
    add("julian-last-day", "1582-10-04", "00:00:00", zone="+00:00")
    add("gregorian-first-day", "1582-10-15", "00:00:00", zone="+00:00")
    add("bce-caesar", "0044-03-15", "00:00:00", zone="+00:00", ad=-1)
    add("bce-signed-year", "-0044-03-15", "00:00:00", zone="+00:00")
    add("era-no-year-zero", "-0001-12-20", "12:30:00", zone="+00:00")
    # Cross every actual solar-month boundary at second precision, including
    # Lichun's simultaneous year change. BirthJieQi computes each boundary.
    for term in terms(2026, "+08:00"):
        year, _, _, _, _, _ = parts(term["jd"], 8)
        if year != 2026:
            continue
        for delta in (-2, 2):
            y, m, d, h, mi, sec = parts(term["jd"] + delta / 86400, 8)
            add(f"term-{term['name']}-{delta}", f"{y}-{m:02d}-{d:02d}", f"{h:02d}:{mi:02d}:{sec:02d}")

    from kentang.kinastro_common import coord_to_float, timezone_to_float
    cases = []
    output.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="bazi-oracle-", dir=output.parent) as directory:
        java = JavaOracle(reference, Path(directory))
        for case_id, p in specs:
            date = p["date"].replace("-", "/") if not p["date"].startswith("-") else "-" + p["date"][1:].replace("-", "/")
            if p.get("ad", 1) != 1 and not date.startswith("-"):
                date = "-" + date
            clock = Datetime(date, p["time"], p["zone"])
            zone = timezone_to_float(p["zone"])
            lon = coord_to_float(p.get("lon") if p.get("lon") is not None else p.get("gpsLon"))
            lat = coord_to_float(p.get("lat") if p.get("lat") is not None else p.get("gpsLat"))
            real_offset = int(java.run(f"offset {clock.jd} {lon} {zone * 15}"))
            mean_offset = math.floor((lon - zone * 15) * 240 + 0.5)
            alg = p["timeAlg"]
            offset = real_offset if alg == 0 else mean_offset if alg == 3 else 0
            basis_jd = clock.jd + offset / 86400
            basis = parts(basis_jd, zone)
            y, m, d, h, mi, sec = basis
            # The authoritative source function accepts minutes, so sec is
            # supplied as a fractional minute to preserve the source kernel.
            yp, mp, dp, hp, _ = extreme_pillars(y, m, d, h, mi + sec / 60, after23=p["after23NewDay"], hour_gan_next=p["lateZiHourUseNextDay"], zone_hours=zone)
            adjustment = 0
            if p.get("adjustJieqi") and (23.5 <= abs(lat) <= 66.5):
                adjustment = (lat - 35) * 2 if lat >= 0 else (lat + 35) * 2
            tq = [{**q, "jd": q["jd"] + adjustment} for q in terms(y, p["zone"])]
            before = [q for q in tq if q["jd"] <= basis_jd]
            after = [q for q in tq if q["jd"] > basis_jd]
            prev, nxt = before[-1], after[0]
            lichun = min((q for q in tq if q["ord"] == 0), key=lambda q: abs(q["jd"] - basis_jd))
            ay = y + 1 if y < 0 else y
            pillar_ay = ay - 1 if m <= 2 and basis_jd < lichun["jd"] else ay
            yp = cycles[(pillar_ay - 4) % 60]
            month_index = prev["ord"] // 2
            if p.get("southMonth") == "chong" and lat < 0:
                month_index = (month_index + 6) % 12
            yi = cycles.index(yp)
            mp = tg[(yi % 10 % 5 * 2 + 2 + month_index) % 10] + dz[(month_index + 2) % 12]
            forward = (p["gender"] == 1) == (yi % 2 == 0)
            gap = nxt["jd"] - basis_jd if forward else basis_jd - prev["jd"]
            seconds, direct_age, direct_jd = map(float, java.run(f"luck {gap} {basis_jd}").split())
            direction_year = parts(direct_jd, zone)[0]
            birth_year = parts(clock.jd, zone)[0]
            start_age = (direction_year + 1 if direction_year < 0 else direction_year) - (birth_year + 1 if birth_year < 0 else birth_year)
            expected = {"pillars": {"year": yp, "month": mp, "day": dp, "hour": hp}, "jd": clock.jd, "basisJd": basis_jd, "clockTime": formatted(parts(clock.jd, zone)), "basisTime": formatted(basis), "solarTime": formatted(parts(clock.jd + real_offset / 86400, zone)), "timeOffset": offset, "realSolarOffset": real_offset, "meanSolarOffset": mean_offset, "prevJieJd": prev["jd"], "nextJieJd": nxt["jd"], "lichunJd": lichun["jd"], "forward": forward, "jieSeconds": int(seconds), "directAge": direct_age, "directTimeJd": direct_jd, "startAge": start_age, "direction": []}
            month_cycle = cycles.index(mp)
            for step in range(9):
                expected["direction"].append({"ganzi": cycles[(month_cycle + (step + 1) * (1 if forward else -1)) % 60], "age": start_age + step * 10, "startYear": parts(direct_jd + step * 10 * 365.2425, zone)[0]})
            cases.append({"id": case_id, "params": p, "expected": expected})
    paths = ["vendor/kin_year_domain.py", "astropy/astrostudy/jieqi/BirthJieQi.py", "astropy/astrostudy/jieqi/jieqiconst.py", "astrostudysrv/astrostudy/src/main/java/spacex/astrostudy/model/RealSunTimeOffset.java", "astrostudysrv/astrostudycn/src/main/java/spacex/astrostudycn/model/BaZiDirect.java", "astrostudysrv/astrostudycn/src/main/java/spacex/astrostudycn/model/BaZi.java", "astrostudysrv/astrostudy/src/main/java/spacex/astrostudy/helper/BaZiHelper.java", "astrostudysrv/boundless/src/main/java/boundless/utility/DateTimeUtility.java"]
    data = {"generator": Path(__file__).name, "swissephVersion": swe.version, "sources": [{"file": path, "sha256": hashlib.sha256((reference / path).read_bytes()).hexdigest()} for path in paths], "method": "Actual reference Python pillars and solar-term solver; extracted original Java offset/age/JD methods. Month adjustments and 9 direction records assembled from documented Java fields.", "cases": cases}
    output.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\n")
    print(f"Generated {len(cases)} independent Bazi calendar cases to {output}")


if __name__ == "__main__":
    main()
