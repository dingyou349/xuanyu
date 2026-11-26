"""Extract Moira year tables and build goldens using the unmodified v3.13.2 Java service."""
import json
import os
from pathlib import Path
import subprocess

repo = Path(__file__).resolve().parents[2]
reference = Path(os.environ.get("HOROSA_REFERENCE_ROOT", str(Path.home() / "Desktop/Horosa/Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c")))
bundle = Path(os.environ.get("HOROSA_REFERENCE_JAVA_BUNDLE", str(Path.home() / "AppData/Local/HorosaDesktop/embedded-runtime/b06656f03a56e530df3b738d1ddcef7c86c04405/rt/bundle/astrostudyboot-exploded/BOOT-INF")))
jdk = Path(os.environ.get("HOROSA_JDK", r"C:\Program Files\Microsoft\jdk-21.0.1.12-hotspot\bin"))
revision = "af88b0de95796e3b3024ca9f7709bd5312a96f7e"
service = "astrostudysrv/astrostudycn/src/main/java/spacex/astrostudycn/service/QizhengMoiraRuleService.java"
engine = "astrostudysrv/astrostudycn/src/main/java/spacex/astrostudycn/service/MoiraPropRuleEngine.java"
resource = "astrostudysrv/astrostudycn/src/main/resources/moira/moira_s.prop"
snapshot = "astrostudyui/src/components/guolao/main/snapshot.js"
constants = "astrostudyui/src/components/guolao/main/moiraConst.js"
format_file = "astrostudyui/src/components/guolao/main/format.js"
wheel = "astrostudyui/src/components/guolao/GuoLaoMoiraWheel.js"
moira_tables = "astrostudyui/src/components/guolao/guolaoMoiraTables.js"
subprocess.run(["git", "diff", "--exit-code", revision, "--", service, engine, resource, snapshot, constants, format_file, wheel, moira_tables], cwd=reference, check=True, stdout=subprocess.DEVNULL)
stems, branches = "甲乙丙丁戊己庚辛壬癸", "子丑寅卯辰巳午未申酉戌亥"
poles = [stems[i % 10] + branches[i % 12] for i in range(60)]
source = (reference / resource).read_text(encoding="utf-16-be")
raw = {}
for line in source.splitlines():
    line = line.strip()
    if line and not line.startswith("#") and "=" in line:
        key, value = line.split("=", 1)
        raw[key.strip()] = value.strip().strip('"')
house_names = raw["birth_year_signs"].split(", ")
keys = [*poles, "birth_year_info", "current_year_info", "year_star_seq", "wife_signs", "birth_wife_sign", "值难", "地纬",
        *[house + raw["year_sign_key"] for house in house_names],
        *[name + stem for name in ("职元", "局主", "天经", "天元", "地元", "人元") for stem in stems]]
tables = {key: raw[key] for key in keys}
data_file = repo / "web/src/ai/guolaoYearStarsTables.json"
data_file.write_text(json.dumps(tables, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

# Keep exactly the keys consulted by the native god table, including alias
# chains resolved by addStar. Preserve insertion order from the source file.
god_keys = [*("干支" + x for x in poles), *("天干" + x for x in stems),
    *("地支" + x for x in branches), *("月支" + x for x in branches),
    *("月时" + month + hour for month in branches for hour in branches),
    *("卦气" + x for x in stems), "birth_master_display_list", "now_master_display_list"]
todo = []
for key in god_keys:
    for entry in raw.get(key, "").split(","):
        if ":" in entry:
            todo.append(entry.split(":", 1)[1].strip())
seen = set(god_keys)
while todo:
    key = todo.pop()
    if key in seen:
        continue
    seen.add(key)
    value = raw.get(key, "")
    if value and ':' not in value and not value.startswith(('+', '-')) and '[' not in value:
        todo.extend(x.strip() for x in value.split(","))
god_tables = {key: value for key, value in raw.items() if key in seen}
(repo / "web/src/ai/guolaoGodTables.json").write_text(json.dumps(god_tables, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

def chart(year, month, hour_pole, sign, coord, sun, moon):
    return {"chart": {"displayCoord": coord, "objects": [
        {"id": "Asc", "lon": sign * 30 + 2, "ra": sign * 30 + 4},
        {"id": "Sun", "lon": sun, "ra": (sun + 35) % 360}, {"id": "Moon", "lon": moon, "ra": (moon + 42) % 360},
    ], "houses": [], "nongli": {"bazi": {"year": {"text": year}, "month": {"text": month},
        "day": {"text": "甲子"}, "time": {"text": hour_pole}}}}}

rows = []
for i in range(180):
    year = poles[i % 60]
    transit_year = poles[(i * 7 + 13) % 60]
    month = poles[(i * 11 + i // 60) % 60]
    sign = (i * 5 + i // 60) % 12
    coord = "ecliptic" if i % 2 == 0 else "equatorial"
    hour_pole = poles[(i * 17 + i // 12) % 60]
    time = f"{(12 + i * 7) % 24:02d}:00:00"
    sun = (i * 29 + 3) % 360
    moon = (i * 41 + 9) % 360
    rows.append({"id": f"case-{i:03d}", "year": year, "transitYear": transit_year,
        "month": month, "hourPole": hour_pole, "lifeSign": sign, "coord": coord, "sun": sun, "moon": moon,
        "params": {"date": "1990/07/15", "time": time, "guolaoLifeMode": "asc"},
        "transitParams": {"date": "2026/07/15", "time": "12:00:00"},
        "result": chart(year, month, hour_pole, sign, coord, sun, moon), "transit": chart(transit_year, "丙午", "戊午", 0, coord, sun, moon)})

classes = repo / ".artifacts/guolao-java-classes"
classes.mkdir(parents=True, exist_ok=True)
classpath = os.pathsep.join((str(classes), str(reference / "astrostudysrv/astrostudycn/src/main/resources"),
    str(bundle / "lib/*"), str(bundle / "horosa-classes.jar"), str(bundle / "horosa-uber.jar")))
subprocess.run([str(jdk / "javac.exe"), "-encoding", "UTF-8", "-proc:none", "-cp", classpath, "-d", str(classes),
    str(reference / service), str(reference / engine), str(repo / "scripts/ai-oracle/GuolaoYearStarsProbe.java")], check=True)
run = subprocess.run([str(jdk / "java.exe"), "-Dfile.encoding=UTF-8", "-cp", classpath, "GuolaoYearStarsProbe"],
    input=json.dumps(rows, ensure_ascii=False).encode("utf-8"), stdout=subprocess.PIPE, check=True, timeout=120)

js = r"""
const fs = require('fs');
const [snapshot, constants, format, wheel, tables] = process.argv.slice(1).map(p => fs.readFileSync(p, 'utf8'));
function fn(src, name) {
  const start = src.indexOf(`function ${name}(`);
  if (start < 0) throw Error('missing ' + name);
  const end = src.indexOf('\n}', start);
  if (end < 0) throw Error('missing end ' + name);
  return src.slice(start, end + 2);
}
function constant(src, name) {
  const start = src.indexOf(`const ${name} =`);
  const end = src.indexOf(';', start);
  if (start < 0 || end < 0) throw Error('missing ' + name);
  return src.slice(start, end + 1);
}
const declarations = [
  ...['MOIRA_TEN_GOD_ORG', 'MOIRA_TEN_GOD_ALT', 'MOIRA_YEAR_INFO_GROUPS'].map(n => constant(constants, n)),
  ...['cleanText', 'formatGodName'].map(n => fn(wheel, n)),
  ...['GAN', 'ZHI', 'LONG_LIFE_SIGNS', 'LONG_LIFE_POS', 'TWELVE_SIGNS_REV'].map(n => constant(tables, n)),
  tables.slice(tables.indexOf('const NAYIN_WUXING ='), tables.indexOf('})();', tables.indexOf('const NAYIN_WUXING =')) + 5),
  fn(tables, 'longLifeMapForYear'), ...['godsFromRuleHits', 'longLifeCharFor'].map(n => fn(wheel, n)),
  'const moiraGodsFromRuleHits = godsFromRuleHits; const moiraLongLifeCharFor = longLifeCharFor;',
  ...['safeList', 'safeMap', 'joinNames'].map(n => fn(format, n)),
  ...['buildGuolaoBirthStarsSection', 'buildGuolaoTransitStarsSection', 'buildRulesGodsSection'].map(n => fn(snapshot, n)),
].join('\n');
const calc = new Function(declarations + '\nreturn {buildGuolaoBirthStarsSection,buildGuolaoTransitStarsSection,buildRulesGodsSection};')();
const rows = JSON.parse(fs.readFileSync(0, 'utf8'));
for (const row of rows) {
  row.birthSection = calc.buildGuolaoBirthStarsSection(row.rules);
  row.transitSection = calc.buildGuolaoTransitStarsSection({}, row.rules);
  row.godSection = calc.buildRulesGodsSection(row.rules);
  if (!row.birthSection || !row.transitSection) throw Error(`missing formatted section: ${row.id}`);
  delete row.rules;
}
process.stdout.write(JSON.stringify(rows));
"""
formatted = subprocess.run(["node", "-e", js, *(str(reference / x) for x in (snapshot, constants, format_file, wheel, moira_tables))],
    input=run.stdout, stdout=subprocess.PIPE, check=True, timeout=60)
output = repo / "web/tests/fixtures/ai-guolao-yearstars-v3132-oracle.json"
output.write_text(json.dumps({"reference": "v3.13.2 " + revision, "cases": json.loads(formatted.stdout.decode("utf-8"))}, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print(f"Generated {len(rows)} Java/source-formatter goldens: {output}")
