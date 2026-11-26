"""Generate synthetic v3.13.2 BaZi life-degree fixtures from the actual Java class.

Requires a matching reference checkout, its bundled Java dependencies and a
local reference /calc/cotrans service on port 8899. The cotrans endpoint is
checked independently against Python Swiss Ephemeris before invoking Java.
"""
import json
import os
from pathlib import Path
import subprocess
import urllib.request
import swisseph

repo = Path(__file__).resolve().parents[2]
reference = Path(os.environ.get("HOROSA_REFERENCE_ROOT", r"C:\Users\mi\Desktop\Horosa\Horosa-Web-App-comprehensively-improved-Windows\local\workspace\Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c"))
bundle = Path(os.environ.get("HOROSA_REFERENCE_JAVA_BUNDLE", r"C:\Users\mi\AppData\Local\HorosaDesktop\embedded-runtime\b06656f03a56e530df3b738d1ddcef7c86c04405\rt\bundle\astrostudyboot-exploded\BOOT-INF"))
jdk = Path(os.environ.get("HOROSA_JDK", r"C:\Program Files\Microsoft\jdk-21.0.1.12-hotspot\bin"))
source = Path("astrostudysrv/astrostudycn/src/main/java/spacex/astrostudycn/model/BaZi.java")
cotrans = Path("astropy/websrv/webcalc.py")
subprocess.run(["git", "diff", "--exit-code", "v3.13.2", "--", str(source), str(cotrans)], cwd=reference, check=True)
subprocess.run(["git", "diff", "--exit-code", "v3.13.0", "v3.13.2", "--", str(cotrans)], cwd=reference, check=True)
for degrees in (0.1, 39.7, 132.3, 359.8):
    for kind in (-1, 1):
        data = json.dumps({"lon":degrees,"lat":0,"type":kind}).encode()
        request = urllib.request.Request("http://127.0.0.1:8899/calc/cotrans", data=data, headers={"Content-Type":"application/json"})
        with urllib.request.urlopen(request, timeout=5) as response:
            actual = json.load(response)["lon"]
        expected = swisseph.cotrans([degrees, 0, 1], -23.44 if kind == -1 else 23.44)[0]
        if abs(actual - expected) > 1e-10:
            raise RuntimeError(f"cotrans reference differs for {degrees}, {kind}: {actual} != {expected}")
classes = repo / ".artifacts" / "guolao-java-classes"
classes.mkdir(parents=True, exist_ok=True)
classpath = os.pathsep.join((str(classes), str(bundle / "lib" / "*"), str(bundle / "horosa-classes.jar"), str(bundle / "horosa-uber.jar")))
subprocess.run([str(jdk / "javac.exe"), "-encoding", "UTF-8", "-proc:none", "-cp", classpath, "-d", str(classes), str(reference / source), str(repo / "scripts/ai-oracle/GuolaoLifeProbe.java")], check=True)
result = subprocess.run([str(jdk / "java.exe"), "-Dfile.encoding=UTF-8", "-cp", classpath, "GuolaoLifeProbe"], check=True, stdout=subprocess.PIPE)
fixture = json.loads(result.stdout.decode("utf-8"))
if len(fixture["cases"]) != 40:
    raise RuntimeError("Unexpected oracle case count")
probe = next(c for c in fixture["cases"] if c["id"] == "yumao-equatorial-day")
if abs(probe["expected"]["lon"] - probe["expected"]["ra"]) < 0.01:
    raise RuntimeError("Java appears to have used its cotrans fallback; refusing fixture")
output = repo / "rust/horosa-contract/test-data/guolao-life-v3132.json"
output.write_text(json.dumps(fixture, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print(f"Generated {len(fixture['cases'])} upstream Java cases: {output}")
