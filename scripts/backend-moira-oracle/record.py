"""Run unmodified reference Java Moira source on synthetic complete charts.

The reference classes are compiled ahead of the installed Java dependency
bundle, and its resource directory is first on the classpath. This is an oracle
recorder, not a production dependency. It only creates task-specific files
under the existing workspace target directory and the dedicated test fixture.
"""
import hashlib
import json
import os
import random
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
REF = Path(os.environ.get("HOROSA_REFERENCE_ROOT", r"C:\Users\mi\Desktop\Horosa\Horosa-Web-App-comprehensively-improved-Windows\local\workspace\Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c"))
JDK = Path(os.environ.get("HOROSA_JDK", r"C:\Program Files\Microsoft\jdk-21.0.1.12-hotspot\bin"))
DEFAULT_RUNTIME = Path.home() / "AppData/Local/HorosaDesktop/embedded-runtime"
bundles = list(DEFAULT_RUNTIME.glob("*/rt/bundle/astrostudyboot-exploded/BOOT-INF"))
BUNDLE = Path(os.environ.get("HOROSA_REFERENCE_JAVA_BUNDLE", str(bundles[0]) if len(bundles) == 1 else ""))
JAVA_ROOT = REF / "astrostudysrv/astrostudycn/src/main/java"
RES_ROOT = REF / "astrostudysrv/astrostudycn/src/main/resources"
FILES = [JAVA_ROOT / "spacex/astrostudycn/service/QizhengMoiraRuleService.java",
    JAVA_ROOT / "spacex/astrostudycn/service/MoiraPropRuleEngine.java",
    JAVA_ROOT / "spacex/astrostudycn/helper/CivilDateParts.java",
    RES_ROOT / "moira/moira_s.prop",
    JAVA_ROOT / "spacex/astrostudycn/controller/QizhengMoiraController.java"]
STEMS = "甲乙丙丁戊己庚辛壬癸"
BRANCHES = "子丑寅卯辰巳午未申酉戌亥"
SIGNS = ["Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces"]
IDS = ["Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "North Node", "South Node", "Purple Clouds", "Dark Moon"]
SU = "角亢氐房心尾箕斗牛女虚危室壁奎娄胃昴毕觜参井鬼柳星张翼轸"
CYCLE = [STEMS[i % 10] + BRANCHES[i % 12] for i in range(60)]


def chart(seed, poles, coord, include_objects=True):
    rng = random.Random(seed)
    objects = []
    if include_objects:
        # Different RA and longitude exercise displayCoord, plus boundary and
        # shared signs exercise conjunction, rulership, pattern and house DSL.
        asc = (seed * 29 + (0.4 if seed % 5 == 0 else 4.2)) % 360
        objects = [{"id":"Asc", "lon":asc, "ra":(asc + 33.5) % 360},
            {"id":"LifeMasterDeg74", "lon":(asc+60) % 360, "ra":(asc+90) % 360}]
        for i, ident in enumerate(IDS):
            degree = (rng.randrange(12) * 30 + rng.randrange(0, 30) + 0.2) % 360
            objects.append({"id":ident, "lon":degree, "ra":(degree + (i * 11 + seed) % 53) % 360,
                "sign":SIGNS[int(degree // 30)], "signlon":degree % 30,
                "lonspeed":-0.13 if (seed+i) % 3 == 0 else 0.74,
                "su28":SU[(seed * 3 + i * 5) % len(SU)], "house":f"House{(i % 12)+1}"})
    bazi = {key:{"text":poles[i]} for i,key in enumerate(["year", "month", "day", "time"])}
    return {"chart":{"displayCoord":coord,"objects":objects,
        "houses":[{"id":f"House{i+1}"} for i in range(12)],
        "fixedStarSu28":[{"ra":(seed * 29 + 4.2 + j*12.857) % 360} for j in range(28)],
        "nongli":{"bazi":bazi}}}


def make_cases():
    cases = []
    for i in range(120):
        mode = ["asc", "yumao", "cotrans", "gumao", "子", "亥"][i % 6]
        coord = ["ecliptic", "equatorial"][i % 2]
        birth = [CYCLE[(i * 7 + k * 11) % 60] for k in range(4)]
        transit = [CYCLE[(i * 13 + k * 17 + 9) % 60] for k in range(4)]
        request = {"chartObj":chart(i, birth, coord),
            "params":{"date": ["1990-01-15", "1990-04-15", "1990-11-15", "-0300-12-10"][i % 4],
                "time":f"{(i * 7) % 24:02d}:30:00", "guolaoLifeMode":mode,
                "guolaoBodyMode":["taiyin", "youjin", "卯"][i % 3]},
            "transitParams":{"date":f"{2024 + i % 7}-08-15", "time":f"{(i*5)%24:02d}:00:00"}}
        if i % 5 != 0:
            request["transitChartObj"] = chart(1000+i, transit, coord)
        cases.append({"id":f"cycle-{i:03d}", "request":request})
    cases += [
        {"id":"empty-chart", "request":{"chartObj":{"chart":{}},"params":{}}},
        {"id":"no-planets", "request":{"chartObj":chart(121,["甲子","乙丑","丙寅","丁卯"],"ecliptic",False),"params":{"date":"2026-03-01"}}},
        {"id":"missing-nongli", "request":{"chartObj":{"chart":{"objects":[{"id":"Asc","lon":1.0},{"id":"Sun","lon":1.0}],"displayCoord":"ecliptic"}},"params":{"date":"2026-03-01","time":"05:59"}}},
        {"id":"root-bazi-fallback", "request":{"chartObj":{"chart":{"objects":[]},"nongli":{"bazi":{"year":{"text":"壬寅"},"month":{"stem":{"cell":"丁"},"branch":{"cell":"未"}}}}},"params":{"date":"2026-03-01"}}},
    ]
    # These requests run through the original controller, with only TransData's
    # request/response storage stubbed. Keep every other field nonempty so an
    # accidental fallback to natal data or dropped transit parameters is visible.
    base = {
        "chartObj": chart(0, [CYCLE[(k * 11) % 60] for k in range(4)], "ecliptic"),
        "params": {"date":"1990-01-15", "time":"00:30:00", "guolaoLifeMode":"asc", "guolaoBodyMode":"taiyin"},
        "transitChartObj": chart(1000, [CYCLE[(k * 17 + 9) % 60] for k in range(4)], "ecliptic"),
        "transitParams": {"date":"2026-08-15", "time":"12:00:00"},
    }
    for field in ("params", "transitChartObj", "transitParams"):
        for name, value in (("null", None), ("array", []), ("number", 42), ("absent", None)):
            request = dict(base)
            if name == "absent":
                del request[field]
            else:
                request[field] = value
            cases.append({"id":f"controller-{field}-{name}", "scope":"controller", "request":request})
    for name, value in (("null", None), ("array", []), ("number", 42)):
        request = dict(base, params=value, transitChartObj=value, transitParams=value)
        cases.append({"id":f"controller-all-{name}", "scope":"controller", "request":request})
    return cases


def main():
    if not (BUNDLE / "horosa-classes.jar").is_file():
        raise RuntimeError("Set HOROSA_REFERENCE_JAVA_BUNDLE to installed BOOT-INF directory")
    outdir = ROOT / "target/backend-moira-source-oracle/classes"
    outdir.mkdir(parents=True, exist_ok=True)
    cp = os.pathsep.join(map(str, [outdir, RES_ROOT, BUNDLE / "lib/*", BUNDLE / "horosa-classes.jar", BUNDLE / "horosa-uber.jar"]))
    probe = ROOT / "scripts/backend-moira-oracle/BackendMoiraOracleProbe.java"
    transport_stub = ROOT / "scripts/backend-moira-oracle/TransData.java"
    compile_args = [str(JDK / "javac.exe"), "-encoding", "UTF-8", "-proc:none", "-cp", cp,
        "-d", str(outdir), *(str(p) for p in FILES[:3]), str(FILES[4]), str(transport_stub), str(probe)]
    subprocess.run(compile_args, check=True)
    cases = make_cases()
    result = subprocess.run([str(JDK / "java.exe"), "-Dfile.encoding=UTF-8", "-cp", cp, "BackendMoiraOracleProbe"],
        input=json.dumps(cases, ensure_ascii=False).encode("utf-8"), stdout=subprocess.PIPE, check=True, timeout=180)
    recorded = json.loads(result.stdout.decode("utf-8"))
    if len(recorded) != len(cases):
        raise RuntimeError("Incomplete reference response")
    sha = lambda p: hashlib.sha256(p.read_bytes()).hexdigest()
    out = {"meta":{"reference":"original Java QizhengMoiraRuleService + MoiraPropRuleEngine",
        "sourceHashes":{str(p.relative_to(REF)).replace("\\", "/"):sha(p) for p in FILES},
        "syntheticSeed":"Python random.Random per case 0..119", "classPath":"compiled reference source and reference resource before installed dependencies",
        "controllerCases":"unchanged original QizhengMoiraController; only TransData request/response storage is stubbed"},"cases":recorded}
    path = ROOT / "rust/horosa-qizheng/test-data/backend-moira-original-oracle.json"
    if path.exists():
        previous = json.loads(path.read_text(encoding="utf-8"))
        latest = {case["id"]:case for case in recorded}
        for case in previous["cases"]:
            now = latest.get(case["id"])
            if now is None or now.get("request") != case.get("request") or now.get("expected") != case.get("expected"):
                raise RuntimeError(f"Refusing to overwrite changed original case: {case['id']}")
    path.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":"))+"\n", encoding="utf-8")
    print(f"Recorded {len(recorded)} real Java source responses: {path}")


if __name__ == "__main__":
    main()
