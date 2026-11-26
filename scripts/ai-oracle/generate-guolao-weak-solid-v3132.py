"""Capture v3.13.2 Java weak/solid rows and its original snapshot formatter.

The synthetic inputs cover all 60 cycle entries and all 12 life signs.  No
personal chart or upstream service is used.  Output is consumed by Vitest.
"""
import json
import os
from pathlib import Path
import subprocess

repo = Path(__file__).resolve().parents[2]
reference = Path(os.environ.get("HOROSA_REFERENCE_ROOT", str(Path.home() / "Desktop/Horosa/Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c")))
bundle = Path(os.environ.get("HOROSA_REFERENCE_JAVA_BUNDLE", str(Path.home() / "AppData/Local/HorosaDesktop/embedded-runtime/b06656f03a56e530df3b738d1ddcef7c86c04405/rt/bundle/astrostudyboot-exploded/BOOT-INF")))
jdk = Path(os.environ.get("HOROSA_JDK", r"C:\Program Files\Microsoft\jdk-21.0.1.12-hotspot\bin"))
revision = "af88b0de95796e3b3024ca9f7709bd5312a96f7e"
source = "astrostudysrv/astrostudycn/src/main/java/spacex/astrostudycn/service/MoiraPropRuleEngine.java"
service = "astrostudysrv/astrostudycn/src/main/java/spacex/astrostudycn/service/QizhengMoiraRuleService.java"
resource = "astrostudysrv/astrostudycn/src/main/resources/moira/moira_s.prop"
snapshot = "astrostudyui/src/components/guolao/main/snapshot.js"
format_source = "astrostudyui/src/components/guolao/main/format.js"
wheel_source = "astrostudyui/src/components/guolao/GuoLaoMoiraWheel.js"
subprocess.run(["git", "diff", "--exit-code", revision, "--", source, service, resource, snapshot, format_source, wheel_source], cwd=reference, check=True, stdout=subprocess.DEVNULL)

stems, branches = "甲乙丙丁戊己庚辛壬癸", "子丑寅卯辰巳午未申酉戌亥"
cycle = [stems[i % 10] + branches[i % 12] for i in range(60)]
cases = [{"id": f"cycle-{i:02d}", "lifeSign": i % 12,
          "pillars": [cycle[i], cycle[(i + 11) % 60], cycle[(i + 23) % 60], cycle[(i + 37) % 60]]}
         for i in range(60)]
cases += [{"id": "overlap", "lifeSign": 11, "pillars": ["甲子", "甲子", "乙亥", "乙亥"]}]

classes = repo / ".artifacts/guolao-java-classes"
classes.mkdir(parents=True, exist_ok=True)
classpath = os.pathsep.join((str(classes), str(reference / "astrostudysrv/astrostudycn/src/main/resources"),
    str(bundle / "lib/*"), str(bundle / "horosa-classes.jar"), str(bundle / "horosa-uber.jar")))
subprocess.run([str(jdk / "javac.exe"), "-encoding", "UTF-8", "-proc:none", "-cp", classpath,
    "-d", str(classes), str(reference / source), str(reference / service),
    str(repo / "scripts/ai-oracle/GuolaoWeakSolidProbe.java")], check=True)
result = subprocess.run([str(jdk / "java.exe"), "-Dfile.encoding=UTF-8", "-cp", classpath, "GuolaoWeakSolidProbe"],
    input=json.dumps(cases, ensure_ascii=False).encode("utf-8"), stdout=subprocess.PIPE, check=True, timeout=60)
rows = json.loads(result.stdout.decode("utf-8"))
if len(rows) != len(cases):
    raise RuntimeError("Incomplete Java oracle output")

# Evaluate the actual, unchanged upstream formatter with only its small
# dependencies injected, rather than reproducing its text in the generator.
formatter = r"""
const fs = require('fs');
const source = fs.readFileSync(process.argv[1], 'utf8');
const helpers = fs.readFileSync(process.argv[2], 'utf8');
const wheel = fs.readFileSync(process.argv[3], 'utf8');
const extract = (text, name) => {
  const start = text.indexOf(`function ${name}(`);
  const end = text.indexOf('\n}', start);
  if (start < 0 || end < 0) throw Error(`Reference helper ${name} not found`);
  return text.slice(start, end + 2);
};
const start = source.indexOf('export function buildGuolaoWeakSolidSection(');
const end = source.indexOf('\n// [本命化曜]', start);
if (start < 0 || end < 0) throw Error('Reference formatter not found');
const body = source.slice(start, end).replace('export function', 'function');
const dependencies = [extract(helpers, 'safeList'), extract(helpers, 'safeMap'),
  extract(wheel, 'cleanText'), extract(wheel, 'formatGodName'), extract(helpers, 'joinNames')].join('\n');
const format = new Function(dependencies + '\n' + body + '\nreturn buildGuolaoWeakSolidSection;')();
const rows = JSON.parse(fs.readFileSync(0, 'utf8'));
for (const row of rows) row.section = format({weakSolid: row.weakSolid});
process.stdout.write(JSON.stringify(rows));
"""
formatted = subprocess.run(["node", "-e", formatter, str(reference / snapshot), str(reference / format_source), str(reference / wheel_source)],
    input=json.dumps(rows, ensure_ascii=False).encode("utf-8"), stdout=subprocess.PIPE, check=True, timeout=30)
rows = json.loads(formatted.stdout.decode("utf-8"))
for row in rows:
    # The formatted section is the independent golden; the verbose Java
    # intermediate repeats every house and is not needed by the regression.
    del row["weakSolid"]
output = repo / "web/tests/fixtures/ai-guolao-weak-solid-v3132-oracle.json"
output.write_text(json.dumps({"reference": "v3.13.2 " + revision, "cases": rows}, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print(f"Generated {len(rows)} reference cases: {output}")
