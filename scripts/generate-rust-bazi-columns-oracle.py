"""Run unchanged reference Java four-column metadata in a local test harness.

The reference tree stays read-only. Calculation classes/resources are copied
byte-for-byte into --work-dir. Only I/O utility adapters and an oracle driver
are supplied here; no production Python or Java execution is introduced.
This oracle ends before GodsHelper's god/hexagram interpretation stage.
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


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--reference-root", type=Path, required=True)
    parser.add_argument("--work-dir", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--calendar-oracle", type=Path, help="Independent reference calendar oracle (default: output sibling bazi-calendar-oracle.json)")
    parser.add_argument("--maven-root", type=Path, default=Path.home() / ".m2/repository")
    args = parser.parse_args()
    reference = args.reference_root.resolve()
    work, output = args.work_dir.resolve(), args.output.resolve()
    if work.is_relative_to(reference) or output.is_relative_to(reference):
        raise SystemExit("Harness and output must be outside read-only reference")
    src, classes = work / "src", work / "classes"
    src.mkdir(parents=True, exist_ok=True)
    classes.mkdir(parents=True, exist_ok=True)
    source_records = []

    def copy(original, destination):
        original = reference / original
        destination.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(original, destination)
        source_records.append({"file": original.relative_to(reference).as_posix(), "sha256": hashlib.sha256(original.read_bytes()).hexdigest()})

    java_base = "astrostudysrv/astrostudy/src/main/java/"
    package = "spacex/astrostudy/"
    files = ["model/GanZi.java", "model/GanZiCell.java", "model/FourColumns.java", "model/godrule/GuoLaoGods.java", "model/godrule/GuoLaoZiGods.java", "constants/StemBranch.java", "constants/FiveElement.java", "constants/Polarity.java", "constants/Phase.java", "constants/PhaseType.java", "helper/WuXingPhaseHelper.java", "helper/GanZiRelativeHelper.java", "helper/Gong12Helper.java"]
    for file in files:
        copy(java_base + package + file, src / package / file)
    for file in ["Tuple.java", "Tuple3.java", "Tuple4.java"]:
        copy("astrostudysrv/boundless/src/main/java/boundless/types/" + file, src / "boundless/types" / file)
    for file in ["constants/ganjizi.json", "constants/ganzipos.json", "helper/wuxingphase.json", "helper/ganzirelative.json", "helper/gong12.json", "helper/gong12Su.json"]:
        copy(java_base + package + file, classes / package / file)

    def write(file, content):
        path = src / file
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(content, encoding="utf-8", newline="\n")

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
    # Match the actual JsonUtility mapper configuration; retain null fields
    # and serialize enum names exactly as source controller JSON does.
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
 public static String encode(Object o) {
  try { return mapper.writeValueAsString(o); } catch(Exception e) { throw new RuntimeException(e); }
 }
}''')
    write("boundless/utility/StringUtility.java", '''package boundless.utility;
public class StringUtility {
 public static String[] splitString(String s,char c) { return s.split(java.util.regex.Pattern.quote(""+c)); }
 public static boolean isNullOrEmpty(String s) { return s==null || s.isEmpty(); }
}''')
    write("boundless/utility/ConvertUtility.java", "package boundless.utility; public class ConvertUtility {}")
    # The excluded calculation stage must fail if accidentally reached.
    write(package + "helper/GodsHelper.java", '''package spacex.astrostudy.helper;
import spacex.astrostudy.model.*; import spacex.astrostudy.model.godrule.*;
public class GodsHelper {
 public static void findGods(GanZi a,GanZi b,int y) { throw new UnsupportedOperationException("god stage excluded"); }
 public static GuoLaoGods findGuoLaoGods(String a,String b) { throw new UnsupportedOperationException("god stage excluded"); }
 public static void addDouShao(GuoLaoGods g,String a,String b) { throw new UnsupportedOperationException("god stage excluded"); }
}''')
    write("BaziColumnsOracle.java", '''import java.util.*; import java.io.*; import java.nio.charset.StandardCharsets;
import java.lang.reflect.*; import boundless.utility.JsonUtility;
import spacex.astrostudy.model.*; import spacex.astrostudy.constants.*;
public class BaziColumnsOracle {
 public static void main(String[] args) throws Exception {
  BufferedReader reader=new BufferedReader(new InputStreamReader(System.in,StandardCharsets.UTF_8));
  PrintWriter out=new PrintWriter(new OutputStreamWriter(System.out,StandardCharsets.UTF_8),true);
  String line;
  while((line=reader.readLine())!=null) {
   Map<String,Object> p=JsonUtility.toDictionary(line);
   PhaseType phase=PhaseType.fromCode(((Number)p.get("phaseType")).intValue());
   List<String> pillars=(List<String>)p.get("pillars");
   FourColumns f=new FourColumns(); f.minggongMethod=(String)p.get("minggongMethod");
   f.year=new GanZi(pillars.get(0),phase); f.month=new GanZi(pillars.get(1),phase);
   f.day=new GanZi(pillars.get(2),phase); f.time=new GanZi(pillars.get(3),phase);
   f.fillRelative();
   Map<String,Object> sun=new HashMap<>(); sun.put("sign","Aries");
   f.setupThreeSpec(phase,sun,new HashMap<>());
   String[] methods={"setupGanHe","setupGanCong","setupZiHe6","setupZiHe3","setupZiHui","setupZiXin","setupZiCong","setupZiCuan","setupZiPo"};
   for(String name:methods) { Method m=FourColumns.class.getDeclaredMethod(name); m.setAccessible(true); m.invoke(f); }
   out.println(JsonUtility.mapper.writeValueAsString(f));
  }
 }
}''')
    jar_parts = [("jackson-annotations", "2.9.0"), ("jackson-core", "2.9.8"), ("jackson-databind", "2.9.8")]
    jars = [args.maven_root / f"com/fasterxml/jackson/core/{name}/{version}/{name}-{version}.jar" for name, version in jar_parts]
    for jar in jars:
        if not jar.exists():
            raise SystemExit(f"Missing test-only Jackson dependency: {jar}")
    cp = os.pathsep.join(map(str, jars))
    javac = Path(shutil.which("javac") or "javac")
    java = javac.parent / ("java.exe" if javac.suffix.lower() == ".exe" else "java")
    completed = subprocess.run([str(javac), "-encoding", "UTF-8", "-cp", cp, "-d", str(classes), *map(str, sorted(src.rglob("*.java")))], text=True, capture_output=True)
    if completed.returncode:
        raise RuntimeError(completed.stderr)

    specs = []
    def add(label, indices, phase=0, school="shufa"):
        pillars = [CYCLE[i % 60] for i in indices]
        specs.append({"id": label, "calendar": dict(zip(["year", "month", "day", "hour"], [{"ganzi": p} for p in pillars])), "params": {"phaseType": phase, "minggongMethod": school}, "driver": {"phaseType": phase, "minggongMethod": school, "pillars": pillars}})
    for phase in range(3):
        for school in ["shufa", "xingming"]:
            for cycle in range(60):
                add(f"cycle-{cycle}-phase-{phase}-{school}", [cycle, cycle + 13, cycle + 27, cycle + 42], phase, school)
    for school in ["shufa", "xingming"]:
        for month in range(12):
            for hour in range(12):
                add(f"palace-month-{month}-hour-{hour}-{school}", [0, month + 2, 17, hour], (month + hour) % 3, school)
    for master in range(10):
        for other in range(10):
            add(f"relative-master-{master}-other-{other}", [other, other + 10, master, other + 20], other % 3)
    for branch1 in range(12):
        for branch2 in range(12):
            add(f"branch-rel-{branch1}-{branch2}", [branch1, branch2, branch1 + 12, branch2 + 12], (branch1 + branch2) % 3)
    for stem1 in range(10):
        for stem2 in range(10):
            add(f"stem-rel-{stem1}-{stem2}", [stem1, stem2, stem1 + 20, stem2 + 30], (stem1 + stem2) % 3)
    calendar_path = args.calendar_oracle or output.parent / "bazi-calendar-oracle.json"
    calendar_data = json.loads(calendar_path.read_text(encoding="utf-8"))
    for birth in calendar_data["cases"]:
        pillars = [birth["expected"]["pillars"][name] for name in ["year", "month", "day", "hour"]]
        for phase in range(3):
            for school in ["shufa", "xingming"]:
                indices = [CYCLE.index(p) for p in pillars]
                add(f"birth-{birth['id']}-phase-{phase}-{school}", indices, phase, school)
    for code in [-2, 9]:
        add(f"phase-fallback-{code}", [24, 32, 47, 11], code)
    for school in ["custom", "XINGMING"]:
        add(f"school-fallback-{school}", [24, 32, 47, 11], 0, school)
    payload = "\n".join(json.dumps(c["driver"], ensure_ascii=False) for c in specs) + "\n"
    completed = subprocess.run([str(java), "-cp", os.pathsep.join([str(classes), cp]), "BaziColumnsOracle"], input=payload, text=True, encoding="utf-8", capture_output=True)
    if completed.returncode:
        raise RuntimeError(completed.stderr)
    lines = completed.stdout.splitlines()
    if len(lines) != len(specs):
        raise RuntimeError(f"Expected {len(specs)} cases, got {len(lines)}")
    # HashSet arrays are sets, not ordered lists. Canonicalize only set fields
    # and relationship item arrays so equality compares source semantics.
    def canonical(value, key=None):
        if isinstance(value, dict):
            return {k: canonical(v, k) for k, v in value.items()}
        if isinstance(value, list):
            v = [canonical(x) for x in value]
            if key in ["goodGods", "badGods", "neutralGods", "taisuiGods"] or (v and isinstance(v[0], dict) and set(v[0]) == {"cell", "zhu"}):
                v.sort(key=lambda x: json.dumps(x, ensure_ascii=False, sort_keys=True))
            return v
        return value
    cases = []
    for spec, line in zip(specs, lines):
        spec.pop("driver")
        spec["expected"] = canonical(json.loads(line))
        cases.append(spec)
    result = {"generator": Path(__file__).name, "method": "Unmodified reference Java GanZi/FourColumns/phase/relative/Gong12 classes; metadata snapshot immediately before GodsHelper interpretation. Jackson source visibility and enum naming. Set order canonicalized.", "sources": source_records, "calendarOracle": {"file": calendar_path.name, "sha256": hashlib.sha256(calendar_path.read_bytes()).hexdigest(), "birthCases": len(calendar_data["cases"])}, "cases": cases}
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps(result, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8", newline="\n")
    print(f"Generated {len(cases)} source Java metadata cases: {output}")


if __name__ == "__main__":
    main()
