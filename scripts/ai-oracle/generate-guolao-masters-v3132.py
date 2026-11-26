"""Produce synthetic anchor/master goldens from v3.13.2 Java and UI sources."""
import copy
import json
import os
from pathlib import Path
import subprocess

repo = Path(__file__).resolve().parents[2]
reference = Path(os.environ.get("HOROSA_REFERENCE_ROOT", str(Path.home() / "Desktop/Horosa/Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c")))
bundle = Path(os.environ.get("HOROSA_REFERENCE_JAVA_BUNDLE", str(Path.home() / "AppData/Local/HorosaDesktop/embedded-runtime/b06656f03a56e530df3b738d1ddcef7c86c04405/rt/bundle/astrostudyboot-exploded/BOOT-INF")))
jdk = Path(os.environ.get("HOROSA_JDK", r"C:\Program Files\Microsoft\jdk-21.0.1.12-hotspot\bin"))
rev = "af88b0de95796e3b3024ca9f7709bd5312a96f7e"
service = "astrostudysrv/astrostudycn/src/main/java/spacex/astrostudycn/service/QizhengMoiraRuleService.java"
engine = "astrostudysrv/astrostudycn/src/main/java/spacex/astrostudycn/service/MoiraPropRuleEngine.java"
resource = "astrostudysrv/astrostudycn/src/main/resources/moira/moira_s.prop"
panel = "astrostudyui/src/components/guolao/GuoLaoMoiraPanel.js"
snapshot = "astrostudyui/src/components/guolao/main/snapshot.js"
tables = "astrostudyui/src/components/guolao/guolaoMoiraTables.js"
data = "astrostudyui/src/components/guolao/guolaoData.js"
wheel = "astrostudyui/src/components/guolao/GuoLaoMoiraWheel.js"
subprocess.run(["git", "diff", "--exit-code", rev, "--", service, engine, resource, panel, snapshot, tables, data, wheel], cwd=reference, check=True, stdout=subprocess.DEVNULL)
base = json.loads((repo / "web/tests/fixtures/ai-guolao-full-chart-synthetic.json").read_text(encoding="utf-8"))
stems, branches = "甲乙丙丁戊己庚辛壬癸", "子丑寅卯辰巳午未申酉戌亥"
life_modes = ["asc", "yumao", "cotrans", "gumao", *branches]
body_modes = ["taiyin", "youjin", *branches]
rows = []
for i in range(48):
    result = copy.deepcopy(base)
    chart = result["chart"]
    chart["displayCoord"] = "ecliptic" if i % 2 == 0 else "equatorial"
    positions = {"Asc": [(i * 29.19 + 0.33) % 360, (i * 23.57 + 8.61) % 360],
                 "LifeMasterDeg74": [(i * 17.71 + 6.11) % 360, (i * 19.23 + 20.19) % 360],
                 "Moon": [(i * 11.31 + 50.77) % 360, (i * 13.21 + 57.43) % 360]}
    for obj in chart["objects"]:
        if obj["id"] in positions:
            obj["lon"], obj["ra"] = positions[obj["id"]]
    year_pole = stems[i % 10] + branches[i % 12]
    chart["nongli"]["bazi"]["year"]["ganzi"] = year_pole
    params = {"date": "1990/07/15", "time": f"{(i * 3) % 24:02d}:00:00", "guolaoLifeMode": life_modes[i % len(life_modes)],
              "guolaoBodyMode": body_modes[(i // 2) % len(body_modes)]}
    mode = ["gong", "du", "dudegrade"][i % 3]
    rows.append({"id": f"case-{i:02d}", "positions": positions, "coord": chart["displayCoord"],
                 "yearPole": year_pole, "params": params, "masterMode": mode, "result": result})

classes = repo / ".artifacts/guolao-java-classes"
classes.mkdir(parents=True, exist_ok=True)
classpath = os.pathsep.join((str(classes), str(reference / "astrostudysrv/astrostudycn/src/main/resources"),
    str(bundle / "lib/*"), str(bundle / "horosa-classes.jar"), str(bundle / "horosa-uber.jar")))
subprocess.run([str(jdk / "javac.exe"), "-encoding", "UTF-8", "-proc:none", "-cp", classpath, "-d", str(classes),
    str(reference / service), str(reference / engine), str(repo / "scripts/ai-oracle/GuolaoMastersProbe.java")], check=True)
raw = subprocess.run([str(jdk / "java.exe"), "-Dfile.encoding=UTF-8", "-cp", classpath, "GuolaoMastersProbe"],
    input=json.dumps(rows, ensure_ascii=False).encode("utf-8"), stdout=subprocess.PIPE, check=True, timeout=120)

# Run the real pure prefix of the reference fact builder and its two exact
# snapshot formatters. Rules anchors above came from the real Java service.
js = r"""
const fs = require('fs');
const [panel, snapshot, tables, data, wheel] = process.argv.slice(1).map(p => fs.readFileSync(p, 'utf8'));
function fn(src, name) {
  const start = src.indexOf(`function ${name}(`);
  if (start < 0) throw Error('missing function ' + name);
  const lineEnd = src.indexOf('\n', start);
  const sameLine = src.slice(start, lineEnd).trimEnd();
  if (sameLine.endsWith('}')) return sameLine;
  const end = src.indexOf('\n}', start);
  if (end < 0) throw Error('missing end ' + name);
  return src.slice(start, end + 2);
}
function constant(src, name) {
  const start = src.indexOf(`const ${name} =`);
  if (start < 0) throw Error('missing constant ' + name);
  const end = src.indexOf(';', start);
  return src.slice(start, end + 1);
}
const declarations = [
  ...['SU28','DUZHU_CYCLE','SU28_DEGREE_LORD','PALACE_LORD','HUAYAO_A'].map(n => constant(data, n)),
  ...['LIFE_HELPER_LABELS','LIFE_HELPER_TABLE'].map(n => constant(tables, n)), constant(wheel,'STEM_BRANCHES'),
  ...['safeList','safeMap','mergeDefined','glZiChar','glSuChar','suDegreeText','suHostForLon',
     'yearFromParams','getBazi','textFromBaziPole','readBaziPole','baziStemBranch','deriveGuolaoMasters'].map(n => fn(panel,n)),
  fn(wheel,'norm'), fn(wheel,'stemBranchForYear'), fn(tables,'lifeHelperRow'),
  "const GL_GAN='甲乙丙丁戊己庚辛壬癸'; const GL_ZHI='子丑寅卯辰巳午未申酉戌亥'; const GL_PALACE_LORD=PALACE_LORD; const GL_SU28=SU28; const GL_SU28_LORD=SU28_DEGREE_LORD; const GL_HUAYAO_A=HUAYAO_A;",
  fn(snapshot,'buildGuolaoAnchorLines'), fn(snapshot,'buildGuolaoMastersSection')
].join('\n');
const from = panel.indexOf('function buildGuolaoMoiraInfoFacts(');
const to = panel.indexOf('// 虚实四柱', from);
if (from < 0 || to < 0) throw Error('missing fact builder');
const fact = panel.slice(from,to) + '\nreturn {life,self,lifeSuHost,selfSuHost,lifeModeName,masterItems,useDu,helperRows,helperLabels:LIFE_HELPER_LABELS};\n}';
const calc = new Function(declarations + '\n' + fact + '\nreturn {buildGuolaoMoiraInfoFacts,buildGuolaoAnchorLines,buildGuolaoMastersSection};')();
const rows = JSON.parse(fs.readFileSync(0, 'utf8'));
for (const row of rows) {
  const info = calc.buildGuolaoMoiraInfoFacts({value:{anchors:row.anchors,lifeModeName:row.lifeModeName},rootValue:row.result,
      params:row.params,transitParams:{date:'2026/01/01'},display:{lifeMasterMode:row.masterMode}});
  row.anchorLines = calc.buildGuolaoAnchorLines(info);
  row.masterSection = calc.buildGuolaoMastersSection(info);
  delete row.result;
}
process.stdout.write(JSON.stringify(rows));
"""
formatted = subprocess.run(["node", "-e", js, *(str(reference / x) for x in (panel, snapshot, tables, data, wheel))],
    input=raw.stdout, stdout=subprocess.PIPE, check=True, timeout=60)
output = repo / "web/tests/fixtures/ai-guolao-masters-v3132-oracle.json"
output.write_text(json.dumps({"reference": "v3.13.2 " + rev, "cases": json.loads(formatted.stdout.decode("utf-8"))}, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print(f"Generated {len(rows)} reference cases: {output}")
