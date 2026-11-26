"""Run the reference V2 snapshot's local pattern functions on synthetic charts."""
import copy
import json
import os
from pathlib import Path
import subprocess

repo = Path(__file__).resolve().parents[2]
ref = Path(os.environ.get("HOROSA_REFERENCE_ROOT", str(Path.home() / "Desktop/Horosa/Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c")))
revision = "af88b0de95796e3b3024ca9f7709bd5312a96f7e"
paths = ["astrostudyui/src/components/guolao/main/snapshot.js", "astrostudyui/src/components/guolao/main/moiraConst.js",
         "astrostudyui/src/components/guolao/main/format.js", "astrostudyui/src/components/guolao/main/fieldModes.js",
         "astrostudyui/src/components/guolao/GuoLaoMoiraWheel.js", "astrostudyui/src/utils/dateStrSafe.js"]
subprocess.run(["git", "diff", "--exit-code", revision, "--", *paths], cwd=ref, check=True, stdout=subprocess.DEVNULL)
base = json.loads((repo / "web/tests/fixtures/ai-guolao-full-chart-synthetic.json").read_text(encoding="utf-8"))
ids = ["Sun", "Moon", "Venus", "Jupiter", "Mercury", "Mars", "Saturn", "South Node", "North Node", "Purple Clouds", "Dark Moon", "Asc"]
rows = []
for i in range(300):
    result = copy.deepcopy(base)
    life_mode = "asc"
    coord = "ecliptic" if i % 2 == 0 else "equatorial"
    result["chart"]["displayCoord"] = coord
    positions = {}
    for j, obj_id in enumerate(ids):
        lon = (i * 53 + j * 61 + (i * j * 17) % 113 + 3) % 360
        ra = (lon + ((i + j * 7) % 83)) % 360
        positions[obj_id] = [lon, ra]
        obj = next((x for x in result["chart"]["objects"] if x["id"] == obj_id), None)
        if obj is None:
            obj = {"id": obj_id}
            result["chart"]["objects"].append(obj)
        obj["lon"], obj["ra"] = lon, ra
    # Explicitly exercise 疾厄宫主入命 and 罗犯太阳, rare in the generated grid.
    if i == 0:
        for obj_id in ("Asc", "Mars", "Sun", "North Node"):
            positions[obj_id] = [5, 5]
            obj = next(x for x in result["chart"]["objects"] if x["id"] == obj_id)
            obj["lon"], obj["ra"] = 5, 5
    date = "1990-01-15" if i % 3 == 0 else "1990-07-15"
    time = "02:00:00" if i % 2 else "12:00:00"
    if 240 <= i < 280:
        edge = i - 240
        coord = ["ecliptic", "equatorial"][edge % 2]
        date = ["1990-01-15", "1990-02-15", "1990-10-15", "1990-11-15", "1990-12-15"][edge // 8]
        time = ["05:59:59", "06:00:00", "17:59:59", "18:00:00"][(edge // 2) % 4]
        result["chart"]["displayCoord"] = coord
        for obj_id, value in (("Venus", 100), ("Mercury", 100),
                              ("Asc", [1, 1.0001, 28.9999, 29][(edge // 2) % 4])):
            positions[obj_id] = [value, value]
            obj = next(x for x in result["chart"]["objects"] if x["id"] == obj_id)
            obj["lon"], obj["ra"] = value, value
    if i >= 280:
        edge = i - 280
        life_mode = ["asc", "yumao", "cotrans", "gumao", "子"][edge // 4]
        coord = ["ecliptic", "equatorial"][edge % 2]
        time = ["05:59:59", "06:00:00"][(edge // 2) % 2]
        result["chart"]["displayCoord"] = coord
        # Keep the two possible life anchors in different signs so the
        # reference's selected source affects the rules and emitted text.
        for obj_id, value in (("Asc", 5), ("LifeMasterDeg74", 125)):
            positions[obj_id] = [value, value]
            obj = next(x for x in result["chart"]["objects"] if x["id"] == obj_id)
            obj["lon"], obj["ra"] = value, value
    result["params"]["guolaoLifeMode"] = life_mode
    result["params"]["birth"] = f"{date} {time}"
    rows.append({"id": f"pattern-{i:03d}", "coord": coord, "positions": positions,
                 "date": date, "time": time, "lifeMode": life_mode, "result": result})

js = r"""
const fs = require('fs');
const [snapshot, constants, format, fieldModes, wheel, dates] = process.argv.slice(1).map(p => fs.readFileSync(p, 'utf8'));
function fn(src, name) {
  const start = src.indexOf(`function ${name}(`), end = src.indexOf('\n}', start);
  if (start < 0 || end < 0) throw Error('missing function ' + name);
  return src.slice(start, end + 2);
}
function constant(src, name) {
  const start = src.indexOf(`const ${name} =`), end = src.indexOf(';', start);
  if (start < 0 || end < 0) throw Error('missing constant ' + name);
  return src.slice(start, end + 1);
}
const ids = ['SUN','MOON','VENUS','JUPITER','MERCURY','MARS','SATURN','SOUTH_NODE','NORTH_NODE','PURPLE_CLOUDS','DARKMOON','ASC','LIFEMASTERDEG74'];
const values = ['Sun','Moon','Venus','Jupiter','Mercury','Mars','Saturn','South Node','North Node','Purple Clouds','Dark Moon','Asc','LifeMasterDeg74'];
const astro = Object.fromEntries(ids.map((id,i) => [id,values[i]]));
astro.LIST_SIGNS = ['Aries','Taurus','Gemini','Cancer','Leo','Virgo','Libra','Scorpio','Sagittarius','Capricorn','Aquarius','Pisces'];
const zhi = ['戌','酉','申','未','午','巳','辰','卯','寅','丑','子','亥'];
const prefix = `const AstroConst=${JSON.stringify(astro)}; const SZConst={SignZi:Object.fromEntries(AstroConst.LIST_SIGNS.map((s,i)=>[s,${JSON.stringify(zhi)}[i]]))};
  let SNAPSHOT_PREFER_LON=false; const GUOLAO_LIFE_MODE_YUMAO='yumao', GUOLAO_LIFE_MODE_COTRANS='cotrans';
  const guolaoLifeModeFromFields=fields=>fields?.guolaoLifeMode?.value || 'asc';
  const computeAscSignIndex=()=>0, houseFullLabel=()=>'', msg=x=>x || '';`;
const declarations = [prefix,
  ...['MOIRA_PLANET_ORDER','MOIRA_PLANET_CN_TO_ID','MOIRA_RULER_BY_SIGN','MOIRA_OVERCOMING','MOIRA_BIRTH_GOD_ORDER','MOIRA_TRANSIT_GOD_ORDER'].map(n=>constant(constants,n)),
  ...['safeList','safeMap','normDegree'].map(n=>fn(format,n)),
  ...['cleanText','formatGodName'].map(n=>fn(wheel,n)), fn(fieldModes,'signFromLon'), fn(dates,'parseDateParts'),
  ...['objectLon','getChartRoot','getChart','getZiGods','orderGods','findChartObject','buildGodRowsFromChart',
      'signIndexFromLon','objectSignIndex','localLifeObject','localLifeSignIndex','localMoiraHouseSign','localSignZi',
      'localPlanetCnById','localSignOfCn','localMoiraGodSigns','localMoiraIsWinter','localMoiraIsDay',
      'localMoiraNearSignBoundary','localMoiraNearSuBoundary','localMoiraLostRulership','addLocalMoiraPattern',
      'buildLocalMoiraPatterns','buildGuolaoPatternSection'].map(n=>fn(snapshot,n)),
].join('\n');
const calc = new Function(declarations + `\nreturn row=>{SNAPSHOT_PREFER_LON=row.coord==='ecliptic'; return buildGuolaoPatternSection(row.result,{guolaoLifeMode:{value:row.lifeMode}},{date:row.date,time:row.time});};`)();
const rows=JSON.parse(fs.readFileSync(0,'utf8'));
for(const row of rows){row.patternSection=calc(row); delete row.result;}
process.stdout.write(JSON.stringify(rows));
"""
run = subprocess.run(["node", "-e", js, *(str(ref / x) for x in paths)], input=json.dumps(rows, ensure_ascii=False).encode("utf-8"),
    stdout=subprocess.PIPE, check=True, timeout=60)
output = repo / "web/tests/fixtures/ai-guolao-patterns-v3132-oracle.json"
output.write_text(json.dumps({"reference": "v3.13.2 " + revision, "cases": json.loads(run.stdout.decode("utf-8"))}, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print(f"Generated {len(rows)} original V2 snapshot pattern cases: {output}")
