"""Reference Java oracle for Bazi gods, hexagrams, Gong12 and directions.

Unmodified calculation classes and resources run only in a local test harness.
The original installation is read-only. Runtime code never invokes Java.
Large repeated static gua maps are losslessly interned in the test fixture.
"""
import argparse
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys

sys.dont_write_bytecode = True
STEMS = "甲乙丙丁戊己庚辛壬癸"
BRANCHES = "子丑寅卯辰巳午未申酉戌亥"
CYCLE = [STEMS[i % 10] + BRANCHES[i % 12] for i in range(60)]


def extract_method(text, marker):
    start = text.index(marker)
    brace = text.index("{", start)
    depth, end = 1, brace + 1
    while depth:
        depth += (text[end] == "{") - (text[end] == "}")
        end += 1
    return text[start:end]


def canonical(value, key=None, guolao=False):
    if isinstance(value, dict):
        return {k: canonical(v, k, guolao or k == "guolaoGods") for k, v in value.items()}
    if isinstance(value, list):
        v = [canonical(x, guolao=guolao) for x in value]
        # GuoLaoZiGods.taisuiGods is an ordered array, while GanZiCell uses
        # HashSet. Preserve the positional GuoLao list, sort source sets.
        if key in ["goodGods", "badGods", "neutralGods"] or (key == "taisuiGods" and not guolao) or (v and isinstance(v[0], dict) and set(v[0]) == {"cell", "zhu"}):
            v.sort(key=lambda x: json.dumps(x, ensure_ascii=False, sort_keys=True))
        return v
    return value


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--reference-root", type=Path, required=True)
    parser.add_argument("--work-dir", type=Path, required=True)
    parser.add_argument("--resource-dir", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--columns-oracle", type=Path)
    parser.add_argument("--maven-root", type=Path, default=Path.home() / ".m2/repository")
    args = parser.parse_args()
    reference = args.reference_root.resolve()
    work, resource_dir, output = args.work_dir.resolve(), args.resource_dir.resolve(), args.output.resolve()
    if any(p.is_relative_to(reference) for p in [work, resource_dir, output]):
        raise SystemExit("All outputs must be outside the read-only reference")
    src, classes = work / "src", work / "classes"
    src.mkdir(parents=True, exist_ok=True)
    classes.mkdir(parents=True, exist_ok=True)
    source_records, resource_records = [], []

    def copy(original_path, destination, record=source_records):
        original = reference / original_path
        destination.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(original, destination)
        sha = hashlib.sha256(original.read_bytes()).hexdigest()
        if hashlib.sha256(destination.read_bytes()).hexdigest() != sha:
            raise RuntimeError(f"Source bytes changed when copying {original}")
        record.append({"file": original_path, "sha256": sha})

    def write(file, content):
        path = src / file
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(content, encoding="utf-8", newline="\n")

    study = "astrostudysrv/astrostudy/src/main/java/"
    chinese = "astrostudysrv/astrostudycn/src/main/java/"
    package = "spacex/astrostudy/"
    files = ["model/GanZi.java", "model/GanZiCell.java", "model/FourColumns.java", "model/godrule/GuoLaoGods.java", "model/godrule/GuoLaoZiGods.java", "model/godrule/GodRule.java", "model/godrule/GodRuleByJiaZi.java", "model/godrule/GodRuleByNaYing.java", "model/godrule/GodRuleByPhase.java", "model/godrule/GodRuleByRiZhu.java", "constants/StemBranch.java", "constants/FiveElement.java", "constants/Polarity.java", "constants/Phase.java", "constants/PhaseType.java", "helper/WuXingPhaseHelper.java", "helper/GanZiRelativeHelper.java", "helper/Gong12Helper.java", "helper/GodsHelper.java", "helper/TiaoHouHelper.java"]
    for file in files:
        copy(study + package + file, src / package / file)
    for file in ["helper/GuaHelper.java", "helper/SeasonHelper.java"]:
        copy(chinese + "spacex/astrostudycn/" + file, src / "spacex/astrostudycn" / file)
    boundless = "astrostudysrv/boundless/src/main/java/"
    for file in ["types/Tuple.java", "types/Tuple3.java", "types/Tuple4.java", "net/ByteOrder.java"]:
        copy(boundless + "boundless/" + file, src / "boundless" / file)

    resource_map = []
    for name in ["gods", "taisui", "wuxingphase", "ganzirelative", "gong12", "gong12Su", "tiaohou"]:
        resource_map.append((study + package + f"helper/{name}.json", package + f"helper/{name}.json", f"{name}.json"))
    for name in ["season", "gua"]:
        resource_map.append((chinese + f"spacex/astrostudycn/helper/{name}.json", f"spacex/astrostudycn/helper/{name}.json", f"{name}.json"))
    for width, count, origin_folder, dest_folder in [(6, 64, "gua", "gua64"), (3, 8, "meihuayi", "meihuayi")]:
        for n in range(count):
            binary = f"{n:0{width}b}"
            resource_map.append((f"astrostudysrv/astrostudycn/src/main/resources/{origin_folder}/{binary}.json", f"{origin_folder}/{binary}.json", f"{dest_folder}/{binary}.json"))
    for original, classpath, production in resource_map:
        copy(original, classes / classpath)
        copy(original, resource_dir / production, resource_records)
        resource_records[-1]["destination"] = production
    for name in ["ganjizi", "ganzipos"]:
        copy(study + package + f"constants/{name}.json", classes / package / f"constants/{name}.json")
    manifest = {"origin": reference.name, "method": "Unchanged source JSON resources, imported byte-for-byte; source rules rather than expected output fixtures.", "resources": resource_records}
    (resource_dir / "source-manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\n")

    write("boundless/io/FileUtility.java", '''package boundless.io;
import java.io.*; import java.nio.charset.StandardCharsets;
public class FileUtility {
 public static String getStringFromClassPath(String p) {
  try(InputStream in=FileUtility.class.getClassLoader().getResourceAsStream(p)) {
   if(in==null) throw new IllegalStateException("missing resource: "+p);
   return new String(in.readAllBytes(),StandardCharsets.UTF_8);
  } catch(IOException e) { throw new RuntimeException(e); }
 }
}''')
    write("boundless/utility/JsonUtility.java", '''package boundless.utility;
import java.util.*; import com.fasterxml.jackson.annotation.*; import com.fasterxml.jackson.databind.*;
public class JsonUtility {
 public static final ObjectMapper mapper=new ObjectMapper();
 static { mapper.setVisibility(mapper.getSerializationConfig().getDefaultVisibilityChecker()
  .withFieldVisibility(JsonAutoDetect.Visibility.ANY).withGetterVisibility(JsonAutoDetect.Visibility.NONE)
  .withIsGetterVisibility(JsonAutoDetect.Visibility.NONE).withSetterVisibility(JsonAutoDetect.Visibility.NONE)
  .withCreatorVisibility(JsonAutoDetect.Visibility.NONE)); }
 public static Map<String,Object> toDictionary(String s) {
  try { return mapper.readValue(s,Map.class); } catch(Exception e) { throw new RuntimeException(e); }
 }
 public static <T> List<T> decodeList(String s,Class<T> type) {
  try { return mapper.readValue(s,mapper.getTypeFactory().constructCollectionType(List.class,type)); } catch(Exception e) { throw new RuntimeException(e); }
 }
 public static String encode(Object o) {
  try { return mapper.writeValueAsString(o); } catch(Exception e) { throw new RuntimeException(e); }
 }
 public static String encodePretty(Object o) { return encode(o); }
}''')
    string_source = (reference / (boundless + "boundless/utility/StringUtility.java")).read_text(encoding="utf-8")
    write("boundless/utility/StringUtility.java", '''package boundless.utility;
public class StringUtility {
 public static String[] splitString(String s,char c) { return s.split(java.util.regex.Pattern.quote(""+c)); }
 public static boolean isNullOrEmpty(String s) { return s==null || s.isEmpty(); }
''' + extract_method(string_source, "public static boolean isNumeric(") + "\n}")
    byte_source = (reference / (boundless + "boundless/utility/ByteUtility.java")).read_text(encoding="utf-8")
    write("boundless/utility/ByteUtility.java", "package boundless.utility; import boundless.net.ByteOrder; public class ByteUtility {\n" + extract_method(byte_source, "public static byte[] intToBinBytes(") + "\n" + extract_method(byte_source, "public static String intToBinString(") + '\n public static int toInt(String s) { return Integer.parseUnsignedInt(s,16); }\n}')
    convert_source = (reference / (boundless + "boundless/utility/ConvertUtility.java")).read_text(encoding="utf-8")
    for utility, methods in [("StringUtility", ["isNumeric"]), ("ByteUtility", ["intToBinBytes", "intToBinString"]), ("ConvertUtility", ["getValueAsInt"])]:
        relative = boundless + "boundless/utility/" + utility + ".java"
        source_records.append({"file":relative, "sha256":hashlib.sha256((reference/relative).read_bytes()).hexdigest(), "extractedMethods":methods})
    write("boundless/utility/ConvertUtility.java", "package boundless.utility; import java.math.*; public class ConvertUtility {\n" + extract_method(convert_source, "public static int getValueAsInt(Object value, int defvalue)") + "\n public static int getValueAsInt(Object o) { return getValueAsInt(o,0); }\n}")
    write("boundless/log/AppLoggers.java", "package boundless.log; public class AppLoggers { public static final Object ErrorLogger=new Object(); }")
    write("boundless/log/QueueLog.java", "package boundless.log; public class QueueLog { public static void error(Object o,Exception e) { throw new IllegalStateException(e); } }")
    bazi_path = chinese + "spacex/astrostudycn/model/BaZi.java"
    bazi_source = (reference / bazi_path).read_text(encoding="utf-8")
    source_records.append({"file": bazi_path, "sha256": hashlib.sha256((reference / bazi_path).read_bytes()).hexdigest(), "extractedMethod": "setupGua"})
    write("BaziGuaOracle.java", "import java.util.*; import spacex.astrostudy.model.*; import spacex.astrostudycn.helper.GuaHelper; import spacex.astrostudycn.helper.GuaHelper.HuGua; public class BaziGuaOracle {\n FourColumns fourColumns; public BaziGuaOracle(FourColumns c) { fourColumns=c; } public void run() { setupGua(); }\n" + extract_method(bazi_source, "private void setupGua()") + "\n}")
    write("BaziAnalysisOracle.java", '''import java.util.*; import java.io.*; import java.nio.charset.StandardCharsets;
import java.security.*; import com.fasterxml.jackson.databind.*; import com.fasterxml.jackson.databind.node.*;
import boundless.utility.JsonUtility; import spacex.astrostudy.model.*; import spacex.astrostudy.constants.*;
import spacex.astrostudy.helper.*; import spacex.astrostudycn.helper.*;
public class BaziAnalysisOracle {
 static final ObjectMapper M=JsonUtility.mapper;
 static final Map<String,JsonNode> objects=new TreeMap<>();
 static JsonNode intern(JsonNode value) throws Exception {
  if(value==null || value.isNull()) return value;
  byte[] hash=MessageDigest.getInstance("SHA-256").digest(M.writeValueAsBytes(value));
  StringBuilder name=new StringBuilder(); for(byte b:hash) name.append(String.format("%02x",b&255));
  String id=name.toString(); objects.put(id,value);
  ObjectNode ref=M.createObjectNode(); ref.put("$object",id); return ref;
 }
 static void compactColumn(ObjectNode c) throws Exception {
  for(String name:new String[]{"gua64","huGuaUp","huGuaDown","huGua","tongGua","starCharger","zhiStarGod"}) c.set(name,intern(c.get(name)));
  for(String name:new String[]{"stem","branch"}) { ObjectNode cell=(ObjectNode)c.get(name); cell.set("gua",intern(cell.get("gua"))); }
 }
 static FourColumns columns(List<String> p,PhaseType phase,String school) {
  FourColumns f=new FourColumns(); f.minggongMethod=school;
  f.year=new GanZi(p.get(0),phase); f.month=new GanZi(p.get(1),phase); f.day=new GanZi(p.get(2),phase); f.time=new GanZi(p.get(3),phase);
  f.fillRelative(); Map<String,Object> sun=new HashMap<>(); sun.put("sign","Aries");
  f.setupThreeSpec(phase,sun,new HashMap<>()); f.setupGanZiTransform(); return f;
 }
 public static void main(String[] args) throws Exception {
  BufferedReader reader=new BufferedReader(new InputStreamReader(System.in,StandardCharsets.UTF_8));
  PrintWriter out=new PrintWriter(new OutputStreamWriter(System.out,StandardCharsets.UTF_8),true); String line;
  while((line=reader.readLine())!=null) {
   Map<String,Object> p=JsonUtility.toDictionary(line); String op=(String)p.get("op");
   PhaseType phase=PhaseType.fromCode(((Number)p.get("phaseType")).intValue()); ObjectNode result=M.createObjectNode();
   if(op.equals("ganzi")) {
    GanZi g=new GanZi((String)p.get("ganzi"),phase); g.fillRela((String)p.get("master"));
    ObjectNode c=M.valueToTree(g); compactColumn(c); result.set("column",c);
   } else if(op.equals("charger")) {
    result.set("starCharger",intern(M.valueToTree(Gong12Helper.getYearCharger((String)p.get("yearBranch"),(String)p.get("mingBranch")))));
   } else {
    FourColumns f=columns((List<String>)p.get("pillars"),phase,(String)p.get("minggongMethod"));
    String key=(String)p.get("godKeyPos");
    if(op.equals("direction")) {
     GanZi g=new GanZi((String)p.get("ganzi"),phase); g.fillRela(f.day.stem.cell);
     List<String> keys=key.equals("年日") ? Arrays.asList("年","日") : Arrays.asList(key);
     for(String k:keys) GodsHelper.findGods(g,f.fourZhuMap.get(k),StemBranch.BranchIndex.get(f.year.branch.cell));
     if((Boolean)p.get("charger")) g.setupStarCharger((String)f.ming12.get("zhi"));
     ObjectNode c=M.valueToTree(g); compactColumn(c); result.set("column",c);
    } else {
     new BaziGuaOracle(f).run(); GodsHelper.findGods(f,key);
     ObjectNode c=M.valueToTree(f);
     for(String name:new String[]{"year","month","day","time","tai","ming","shen"}) compactColumn((ObjectNode)c.get(name));
     result.set("fourColumns",c); result.set("gong12God",M.valueToTree(f.setupGong12()));
     result.set("season",M.valueToTree(SeasonHelper.getState(f.month.branch.cell)));
     result.set("tiaohou",M.valueToTree(TiaoHouHelper.getTiaoHou(f.month.branch.cell,f.day.stem.cell)));
    }
   }
   out.println(M.writeValueAsString(result));
  }
  out.println(M.writeValueAsString(objects));
 }
}''')
    jars = [args.maven_root / f"com/fasterxml/jackson/core/{name}/{version}/{name}-{version}.jar" for name, version in [("jackson-annotations", "2.9.0"), ("jackson-core", "2.9.8"), ("jackson-databind", "2.9.8")]]
    for jar in jars:
        if not jar.exists():
            raise SystemExit(f"Missing test-only Jackson jar {jar}")
    cp = os.pathsep.join(map(str, jars))
    javac = Path(shutil.which("javac") or "javac")
    java = javac.parent / ("java.exe" if javac.suffix.lower() == ".exe" else "java")
    completed = subprocess.run([str(javac), "-encoding", "UTF-8", "-cp", cp, "-d", str(classes), *map(str, sorted(src.rglob("*.java")))], text=True, capture_output=True, errors="replace")
    if completed.returncode:
        raise RuntimeError(completed.stderr)

    specs, drivers = [], []
    def add(case, driver):
        specs.append(case); drivers.append(driver)
    columns_path = args.columns_oracle or output.parent / "bazi-columns-oracle.json"
    column_data = json.loads(columns_path.read_text(encoding="utf-8"))
    selected = []
    for case in column_data["cases"]:
        if case["id"].startswith("cycle-") and case["params"]["minggongMethod"] == "shufa":
            selected.append((case, ["年", "日", "年日"]))
        elif case["id"].startswith("birth-") and case["params"] == {"phaseType": 0, "minggongMethod": "shufa"}:
            selected.append((case, ["年", "日", "年日"]))
        elif case["id"].startswith(("palace-", "relative-", "branch-rel-")):
            selected.append((case, ["年日"]))
    for case, keys in selected:
        p = [case["calendar"][name]["ganzi"] for name in ["year", "month", "day", "hour"]]
        for key in keys:
            params = {**case["params"], "godKeyPos": key}
            add({"id": f"aux-{case['id']}-{key}", "op": "aux", "calendar": case["calendar"], "params": params}, {"op": "aux", **params, "pillars": p})
    # The source accepts all seven key pillar labels and also the legacy
    # numeric natal selector through BigDecimal.intValue (32-bit wrapping).
    selector_pillars = ["己巳", "壬申", "甲子", "庚午"]
    selector_calendar = dict(zip(["year", "month", "day", "hour"], [{"ganzi": p} for p in selector_pillars]))
    for phase in range(3):
        for key in ["年", "月", "日", "时", "胎", "命", "身", "年日", "0", "1", "3", "1.5", " 1 ", "+1", "3.9", "0.99", "4294967297", "2147483647", "", "-4294967296", "+.5", "-.5", "１", "١", "\x1c1\x1c"]:
            params = {"phaseType": phase, "minggongMethod": "shufa", "godKeyPos": key}
            add({"id": f"selector-{phase}-{repr(key)}", "op": "aux", "calendar": selector_calendar, "params": params}, {"op": "aux", **params, "pillars": selector_pillars})
        for key in ["月", "时", "胎", "命", "身"]:
            params = {"phaseType": phase, "minggongMethod": "shufa", "godKeyPos": key}
            for charger in [False, True]:
                add({"id": f"direction-selector-{phase}-{key}-{charger}", "op": "direction", "calendar": selector_calendar, "params": params, "ganzi": "乙丑", "charger": charger}, {"op": "direction", **params, "pillars": selector_pillars, "ganzi": "乙丑", "charger": charger})
    # Direct GanZi source construction covers every NaYin, phase, day master.
    for phase in range(3):
        for cycle in range(60):
            for master in STEMS:
                add({"id": f"ganzi-{cycle}-{master}-{phase}", "op": "ganzi", "ganzi": CYCLE[cycle], "master": master, "params": {"phaseType": phase}}, {"op": "ganzi", "ganzi": CYCLE[cycle], "master": master, "phaseType": phase})
    for year in BRANCHES:
        for ming in BRANCHES:
            add({"id": f"charger-{year}-{ming}", "op": "charger", "yearBranch": year, "mingBranch": ming}, {"op": "charger", "yearBranch": year, "mingBranch": ming, "phaseType": 0})
    # Directional god lookups use only Gan/Zi rules with empty valueZhu,
    # exactly as GodsHelper.findGods(GanZi,...), independently of natal rules.
    for phase in range(3):
        for cycle in range(60):
            idx = [cycle, (cycle + 17) % 60, (cycle + 31) % 60, (cycle + 42) % 60]
            pillars = [CYCLE[i] for i in idx]
            calendar = dict(zip(["year", "month", "day", "hour"], [{"ganzi": p} for p in pillars]))
            for key in ["年", "日", "年日"]:
                params = {"phaseType": phase, "minggongMethod": "shufa", "godKeyPos": key}
                ganzi = CYCLE[(cycle + 7) % 60]
                for charger in [False, True]:
                    add({"id": f"direction-{cycle}-{phase}-{key}-{charger}", "op": "direction", "calendar": calendar, "params": params, "ganzi": ganzi, "charger": charger}, {"op": "direction", **params, "pillars": pillars, "ganzi": ganzi, "charger": charger})
    payload = "\n".join(json.dumps(driver, ensure_ascii=False) for driver in drivers) + "\n"
    completed = subprocess.run([str(java), "-Xmx1536m", "-cp", os.pathsep.join([str(classes), cp]), "BaziAnalysisOracle"], input=payload, text=True, encoding="utf-8", capture_output=True)
    if completed.returncode:
        raise RuntimeError(completed.stderr)
    lines = completed.stdout.splitlines()
    if len(lines) != len(specs) + 1:
        raise RuntimeError(f"Expected {len(specs)+1} records, got {len(lines)}")
    objects = json.loads(lines[-1])
    for case, line in zip(specs, lines):
        case["expected"] = canonical(json.loads(line))
    result = {"generator": Path(__file__).name, "method": "Unchanged original Java GodRule subclasses, GodsHelper, GuaHelper, Gong12Helper, SeasonHelper and TiaoHouHelper plus unmodified extracted BaZi.setupGua. $object references are lossless static-map deduplication in test data only.", "sources": source_records, "columnsOracle": {"file": columns_path.name, "sha256": hashlib.sha256(columns_path.read_bytes()).hexdigest()}, "objects": objects, "cases": specs}
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps(result, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8", newline="\n")
    print(f"Generated {len(specs)} Java analysis cases and {len(objects)} static objects; imported {len(resource_records)} original production resources")


if __name__ == "__main__":
    main()
