"""Capture synthetic complete-chart life degrees using v3.13.2 Python and Java.

Uses the reference Python PerChart, then passes its real Sun, houses and
mansion boundaries to the real Java OnlyFourColumns constructor and BaZi
life-degree method. The local 8899 helper is permitted only when its Python
implementation is unchanged between the installed version and v3.13.2.
"""
import json
import os
from pathlib import Path
import subprocess
import sys
import urllib.request
import swisseph

repo = Path(__file__).resolve().parents[2]
reference = Path(os.environ.get("HOROSA_REFERENCE_ROOT", str(Path.home() / "Desktop/Horosa/Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c")))
bundle = Path(os.environ.get("HOROSA_REFERENCE_JAVA_BUNDLE", str(Path.home() / "AppData/Local/HorosaDesktop/embedded-runtime/b06656f03a56e530df3b738d1ddcef7c86c04405/rt/bundle/astrostudyboot-exploded/BOOT-INF")))
jdk = Path(os.environ.get("HOROSA_JDK", r"C:\Program Files\Microsoft\jdk-21.0.1.12-hotspot\bin"))
revision = "af88b0de95796e3b3024ca9f7709bd5312a96f7e"
java_sources = [
    "astrostudysrv/astrostudycn/src/main/java/spacex/astrostudycn/model/BaZi.java",
    "astrostudysrv/astrostudycn/src/main/java/spacex/astrostudycn/model/OnlyFourColumns.java",
    "astrostudysrv/astrostudycn/src/main/java/spacex/astrostudycn/controller/ChartController.java",
    "astrostudysrv/astrostudycn/src/main/java/spacex/astrostudycn/constants/TimeZiAlg.java",
    "astrostudysrv/astrostudy/src/main/java/spacex/astrostudy/model/RealSunTimeOffset.java",
    "astrostudysrv/astrostudy/src/main/java/spacex/astrostudy/helper/BaZiHelper.java",
    "astrostudysrv/astrostudy/src/main/java/spacex/astrostudy/helper/NongliHelper.java",
    "astrostudysrv/astrostudy/src/main/java/spacex/astrostudy/helper/JdnHelper.java",
]
subprocess.run(["git", "diff", "--exit-code", revision, "--", "astropy", "flatlib-ctrad2", *java_sources], cwd=reference, check=True, stdout=subprocess.DEVNULL)
subprocess.run(["git", "diff", "--exit-code", "v3.13.0", revision, "--", "astropy/websrv/webcalc.py", "astropy/astrostudy/jieqi"], cwd=reference, check=True, stdout=subprocess.DEVNULL)
for degrees in (0.1, 39.7, 132.3, 359.8):
    for kind in (-1, 1):
        request = urllib.request.Request("http://127.0.0.1:8899/calc/cotrans",
            data=json.dumps({"lon":degrees, "lat":0, "type":kind}).encode(),
            headers={"Content-Type":"application/json"})
        with urllib.request.urlopen(request, timeout=5) as response:
            actual = json.load(response)["lon"]
        expected = swisseph.cotrans([degrees, 0, 1], -23.44 if kind == -1 else 23.44)[0]
        if abs(actual - expected) > 1e-10:
            raise RuntimeError(f"cotrans helper differs: {degrees}, {kind}: {actual} != {expected}")
sys.dont_write_bytecode = True
sys.path[:0] = [str(reference / "astropy"), str(reference / "flatlib-ctrad2")]
from astrostudy import astroextra, perchart

china = {"date":"2024/06/21", "time":"04:53:00", "lat":"31n14", "lon":"121e28", "zone":"+08:00"}
sydney = {"date":"2000/01/01", "time":"23:30:00", "lat":"33s52", "lon":"151e12", "zone":"+11:00"}
specs = [
    ("shanghai-real-center", china, 2, 0, "center", "yumao"),
    ("shanghai-direct-center", china, 2, 1, "center", "yumao"),
    ("shanghai-mean-center", china, 2, 3, "center", "yumao"),
    ("shanghai-direct-apparent", china, 2, 1, "apparent", "yumao"),
    ("sydney-real", sydney, 0, 0, "center", "yumao"),
    ("sydney-direct", sydney, 0, 1, "center", "yumao"),
    ("sydney-mean", sydney, 0, 3, "center", "yumao"),
    ("zheng-real-clock", sydney, 4, 0, "center", "yumao"),
    ("zheng-direct-clock", sydney, 4, 1, "center", "yumao"),
    ("zheng-custom-boundary", sydney, 4, 0, "center", "戌"),
    ("zheng-explicit-lahiri", sydney, 4, 0, "center", "yumao"),
    ("shanghai-gumao", china, 2, 0, "center", "gumao"),
    ("shanghai-custom", china, 2, 0, "center", "子"),
]
cases = []
for ident, place, su, alg, sunrise, mode in specs:
    p = {**place, "hsys":0, "ad":place.get("ad", 1), "doubingSu28":su, "guolaoLifeMode":mode,
         "sunriseMode":sunrise, "nongliTimeAlg":alg, "timeAlg":1,
         "zodiacal":int(su == 4), "guolaoZhengSidereal":int(su == 4)}
    if ident == "zheng-explicit-lahiri":
        p["siderealAyanamsa"] = "lahiri"
    pc = perchart.PerChart(astroextra.base_params(p))
    full = pc.getChartObj()
    sun = next(x for x in full["objects"] if x.id == "Sun")
    chart = {"displayCoord":full["displayCoord"], "sunRiseTime":full["sunRiseTime"],
             "objects":[{k:getattr(sun,k) for k in ("id", "lon", "ra", "decl", "house")}],
             "houses":[{k:getattr(h,k) for k in ("id", "lon", "size")} for h in full["houses"]],
             "fixedStarSu28":[{"name":x.name, "ra":x.ra} for x in full["fixedStarSu28"]]}
    cases.append({"id":ident, "params":p, "chart":chart})
    print("prepared", ident, flush=True)

# BaZi's standalone reference helper cannot construct this BCE case. Exercise
# the actual controller independently with synthetic objects and a BCE date.
cases.append({"id":"zheng-bce-controller", "controllerOnly":True,
              "params":{"date":"0300/07/01", "ad":-1, "doubingSu28":4},
              "chart":{"objects":[{"id":"Sun", "ra":26.0, "lon":29.0},
                                  {"id":"LifeMasterDeg74", "ra":359.0, "lon":2.0}]}})

classes = repo / ".artifacts/guolao-java-classes"
classes.mkdir(parents=True, exist_ok=True)
classpath = os.pathsep.join((str(classes), str(bundle / "lib/*"), str(bundle / "horosa-classes.jar"), str(bundle / "horosa-uber.jar")))
subprocess.run([str(jdk / "javac.exe"), "-encoding", "UTF-8", "-proc:none", "-cp", classpath, "-d", str(classes),
                *(str(reference / x) for x in java_sources), str(repo / "scripts/ai-oracle/GuolaoFullLifeProbe.java")], check=True)
result = subprocess.run([str(jdk / "java.exe"), "-Dfile.encoding=UTF-8", "-cp", classpath, "GuolaoFullLifeProbe"],
                        input=json.dumps(cases, ensure_ascii=False).encode("utf-8"), stdout=subprocess.PIPE, check=True, timeout=300)
rows = json.loads(result.stdout.decode("utf-8"))
if len(rows) != len(cases) or len({row["id"] for row in rows}) != len(cases):
    raise RuntimeError("Incomplete Java oracle output")
output = repo / "rust/horosa-contract/test-data/guolao-full-life-v3132.json"
output.write_text(json.dumps({"reference":"v3.13.2 " + revision, "cases":rows}, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print(f"Generated {len(rows)} full Java/Python cases: {output}")
