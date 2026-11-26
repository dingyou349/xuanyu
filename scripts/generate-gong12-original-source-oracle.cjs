// 十二串宫（辅助菜单）原版金标生成器。
//
// 原版实现是 Java 服务端：astrostudysrv 的 Gong12Helper（读 gong12.json / gong12Su.json
// 两张原版表）+ StemBranch.deltaBranch。本脚本【不改动】原版 Gong12Helper.java 一个字节，
// 只在临时目录里补上它依赖的三个外部类（boundless.io.FileUtility / boundless.utility.JsonUtility
// 的资源加载、spacex.astrostudy.model.FourColumns 的类型占位），其中 StemBranch 的
// Stems/Branches 常量与 deltaBranch 方法体是从原版 StemBranch.java 里【按正则逐字提取】的，
// 不复写。随后用真实 JDK 编译并执行原版代码，把输出冻结成金标。
//
// 运行：node scripts/generate-gong12-original-source-oracle.cjs
// 产出：rust/horosa-bazi/test-data/gong12-oracle.json
const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");
const { execFileSync } = require("child_process");

const JDK = process.env.HOROSA_JDK || "C:/Program Files/Microsoft/jdk-21.0.1.12-hotspot";
const JAVAC = path.join(JDK, "bin", "javac.exe");
const JAVA = path.join(JDK, "bin", "java.exe");

const repoRoot = path.join(__dirname, "..");
const OUT = path.join(repoRoot, "web", "src-tauri", "test-data", "gong12-oracle.json");

const srcRoot = path.join(
  process.env.USERPROFILE,
  "Desktop",
  "Horosa",
  "Horosa-Web-App-comprehensively-improved-Windows",
  "local",
  "workspace",
  "Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c",
  "astrostudysrv",
  "astrostudy",
  "src",
  "main",
  "java",
);

const readSource = (rel) => fs.readFileSync(path.join(srcRoot, rel));
const sha256 = (buf) => crypto.createHash("sha256").update(buf).digest("hex");

// ---------------------------------------------------------------- 原版文件（只读，不改）
const gong12HelperBytes = readSource("spacex/astrostudy/helper/Gong12Helper.java");
const stemBranchBytes = readSource("spacex/astrostudy/constants/StemBranch.java");
const gong12JsonBytes = readSource("spacex/astrostudy/helper/gong12.json");
const gong12SuJsonBytes = readSource("spacex/astrostudy/helper/gong12Su.json");

const stemBranchSrc = stemBranchBytes.toString("utf8");

/** 从原版 StemBranch.java 逐字提取一段（找不到就报错，绝不静默改口径）。 */
function extract(src, regex, label) {
  const m = src.match(regex);
  if (!m) throw new Error(`无法从原版 StemBranch.java 提取 ${label}（源码形态已变，需人工复核）`);
  return m[0];
}

const stemConstants = extract(
  stemBranchSrc,
  /public static final String STEM_JIA[\s\S]*?BRANCH_HAI = "亥";/,
  "天干地支常量",
);
const stemsArray = extract(
  stemBranchSrc,
  /public static final String\[\] Stems = new String\[\][\s\S]*?};/,
  "Stems 数组",
);
const branchesArray = extract(
  stemBranchSrc,
  /public static final String\[\] Branches = new String\[\][\s\S]*?};/,
  "Branches 数组",
);
const deltaBranchMethod = extract(
  stemBranchSrc,
  /public static int deltaBranch\(String zi1, String zi2\) \{[\s\S]*?\n\t\}/,
  "deltaBranch 方法体",
);

// ---------------------------------------------------------------- 临时工程
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "horosa-gong12-"));
const pkg = (p) => path.join(tmp, "src", ...p.split("/"));
const write = (rel, content) => {
  const target = pkg(rel);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, content);
  return target;
};

// ① 原版 Gong12Helper.java 原样落盘
write("spacex/astrostudy/helper/Gong12Helper.java", gong12HelperBytes);
// 原版资源原样落盘（FileUtility 桩从这里读，路径语义与 classpath 相同）
write("spacex/astrostudy/helper/gong12.json", gong12JsonBytes);
write("spacex/astrostudy/helper/gong12Su.json", gong12SuJsonBytes);

// ② StemBranch：常量/数组/deltaBranch 逐字来自原版，只剔除原版里与本算法无关的静态块依赖
write(
  "spacex/astrostudy/constants/StemBranch.java",
  `package spacex.astrostudy.constants;

import java.util.HashMap;
import java.util.Map;

/** 由 scripts/generate-gong12-original-source-oracle.cjs 从原版逐字提取生成。 */
public class StemBranch {
${stemConstants}

	${stemsArray}

	${branchesArray}

	public static final Map<String, Integer> StemIndex = new HashMap<String, Integer>();
	public static final Map<String, Integer> BranchIndex = new HashMap<String, Integer>();

	static {
		for (int i = 0; i < Stems.length; i++) {
			StemIndex.put(Stems[i], i);
		}
		for (int i = 0; i < Branches.length; i++) {
			BranchIndex.put(Branches[i], i);
		}
	}

	${deltaBranchMethod}
}
`,
);

// ③ 只补原版依赖的外部类型（Gong12Helper 只用到这几个入口）
write(
  "boundless/io/FileUtility.java",
  `package boundless.io;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Paths;

/** 桩：按 classpath 语义从资源根目录读文件。 */
public class FileUtility {
	private static String root = System.getProperty("horosa.resource.root", ".");

	public static String getStringFromClassPath(String path) {
		try {
			byte[] bytes = Files.readAllBytes(Paths.get(root, path));
			return new String(bytes, StandardCharsets.UTF_8);
		} catch (IOException e) {
			throw new RuntimeException(e);
		}
	}
}
`,
);

write(
  "boundless/utility/JsonUtility.java",
  `package boundless.utility;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** 桩：最小 JSON 解析器，仅用于把原版资源读成 Map/List/String/Double/Boolean。 */
public class JsonUtility {
	private final String text;
	private int pos = 0;

	private JsonUtility(String text) {
		this.text = text;
	}

	public static Map<String, Object> toDictionary(String json) {
		JsonUtility p = new JsonUtility(json);
		p.ws();
		Object value = p.value();
		if (!(value instanceof Map)) {
			throw new RuntimeException("JSON 顶层不是对象");
		}
		@SuppressWarnings("unchecked")
		Map<String, Object> map = (Map<String, Object>) value;
		return map;
	}

	private void ws() {
		while (pos < text.length() && Character.isWhitespace(text.charAt(pos))) {
			pos++;
		}
	}

	private Object value() {
		ws();
		char c = text.charAt(pos);
		if (c == '{') return object();
		if (c == '[') return array();
		if (c == '"') return string();
		if (text.startsWith("true", pos)) { pos += 4; return Boolean.TRUE; }
		if (text.startsWith("false", pos)) { pos += 5; return Boolean.FALSE; }
		if (text.startsWith("null", pos)) { pos += 4; return null; }
		return number();
	}

	private Map<String, Object> object() {
		Map<String, Object> map = new LinkedHashMap<String, Object>();
		pos++;
		ws();
		if (text.charAt(pos) == '}') { pos++; return map; }
		while (true) {
			ws();
			String key = string();
			ws();
			pos++; // ':'
			map.put(key, value());
			ws();
			char c = text.charAt(pos++);
			if (c == '}') return map;
		}
	}

	private List<Object> array() {
		List<Object> list = new ArrayList<Object>();
		pos++;
		ws();
		if (text.charAt(pos) == ']') { pos++; return list; }
		while (true) {
			list.add(value());
			ws();
			char c = text.charAt(pos++);
			if (c == ']') return list;
		}
	}

	private String string() {
		StringBuilder sb = new StringBuilder();
		pos++;
		while (true) {
			char c = text.charAt(pos++);
			if (c == '"') return sb.toString();
			if (c == '\\\\') {
				char e = text.charAt(pos++);
				switch (e) {
					case 'n': sb.append('\\n'); break;
					case 't': sb.append('\\t'); break;
					case 'r': sb.append('\\r'); break;
					case 'b': sb.append('\\b'); break;
					case 'f': sb.append('\\f'); break;
					case 'u':
						sb.append((char) Integer.parseInt(text.substring(pos, pos + 4), 16));
						pos += 4;
						break;
					default: sb.append(e);
				}
			} else {
				sb.append(c);
			}
		}
	}

	private Object number() {
		int start = pos;
		while (pos < text.length() && "+-.eE0123456789".indexOf(text.charAt(pos)) >= 0) {
			pos++;
		}
		String raw = text.substring(start, pos);
		if (raw.indexOf('.') < 0 && raw.indexOf('e') < 0 && raw.indexOf('E') < 0) {
			return Long.valueOf(raw);
		}
		return Double.valueOf(raw);
	}
}
`,
);

// FourColumns 只出现在 Gong12Helper 的一个未被驱动调用的方法签名里，给类型占位即可。
write(
  "spacex/astrostudy/model/FourColumns.java",
  `package spacex.astrostudy.model;

/** 桩：Gong12Helper.getLiuNianGong12(FourColumns) 的签名占位，本驱动不调用该重载。 */
public class FourColumns {
	public Cell year, month, day, time, tai, ming, shen;

	public static class Cell {
		public StemBranchCell stem, branch;
	}

	public static class StemBranchCell {
		public String cell;
	}
}
`,
);

// ④ 驱动：枚举全部输入，打印 JSON 金标
write(
  "Gong12OracleDriver.java",
  `import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import spacex.astrostudy.constants.StemBranch;
import spacex.astrostudy.helper.Gong12Helper;

/** 直接调用原版 Gong12Helper 静态方法，导出金标 JSON。 */
public class Gong12OracleDriver {
	static String json(Object value) {
		StringBuilder sb = new StringBuilder();
		writeJson(sb, value);
		return sb.toString();
	}

	@SuppressWarnings("unchecked")
	static void writeJson(StringBuilder sb, Object value) {
		if (value == null) { sb.append("null"); return; }
		if (value instanceof String) { writeString(sb, (String) value); return; }
		if (value instanceof Boolean || value instanceof Number) { sb.append(value.toString()); return; }
		if (value instanceof Map) {
			sb.append('{');
			boolean first = true;
			for (Map.Entry<String, Object> e : ((Map<String, Object>) value).entrySet()) {
				if (!first) sb.append(',');
				first = false;
				writeString(sb, e.getKey());
				sb.append(':');
				writeJson(sb, e.getValue());
			}
			sb.append('}');
			return;
		}
		if (value instanceof List || value instanceof Object[]) {
			List<Object> items = asList(value);
			sb.append('[');
			boolean first = true;
			for (Object item : items) {
				if (!first) sb.append(',');
				first = false;
				writeJson(sb, item);
			}
			sb.append(']');
			return;
		}
		throw new RuntimeException("不可序列化类型 " + value.getClass());
	}

	static void writeString(StringBuilder sb, String s) {
		sb.append('"');
		for (int i = 0; i < s.length(); i++) {
			char c = s.charAt(i);
			switch (c) {
				case '"': sb.append("\\\\\\""); break;
				case '\\\\': sb.append("\\\\\\\\"); break;
				case '\\n': sb.append("\\\\n"); break;
				case '\\r': sb.append("\\\\r"); break;
				case '\\t': sb.append("\\\\t"); break;
				default:
					if (c < 0x20) { sb.append(String.format("\\\\u%04x", (int) c)); }
					else { sb.append(c); }
			}
		}
		sb.append('"');
	}

	@SuppressWarnings("unchecked")
	static int indexOfGod(Map<String, Object> god, List<Object> gods) {
		return gods.indexOf(god);
	}

	static int indexOfIn(List<Object> list, Map<String, Object> item) {
		for (int i = 0; i < list.size(); i++) {
			if (list.get(i) == item) return i;
		}
		return list.indexOf(item);
	}

	/** 原版 getGong12 返回的是 Map[] 原始数组，统一成 List 便于枚举。 */
	static List<Object> asList(Object value) {
		if (value instanceof List) {
			@SuppressWarnings("unchecked")
			List<Object> list = (List<Object>) value;
			return list;
		}
		if (value instanceof Object[]) {
			List<Object> list = new ArrayList<Object>();
			for (Object item : (Object[]) value) list.add(item);
			return list;
		}
		throw new RuntimeException("既非数组也非列表：" + value);
	}

	public static void main(String[] args) throws Exception {
		@SuppressWarnings("unchecked")
		Map<String, Object> gong = boundless.utility.JsonUtility.toDictionary(
				boundless.io.FileUtility.getStringFromClassPath("spacex/astrostudy/helper/gong12.json"));
		@SuppressWarnings("unchecked")
		Map<String, Object> su = boundless.utility.JsonUtility.toDictionary(
				boundless.io.FileUtility.getStringFromClassPath("spacex/astrostudy/helper/gong12Su.json"));

		List<Object> gods = (List<Object>) gong.get("gods");
		List<Object> stars = (List<Object>) gong.get("stars");
		List<Object> starSu = (List<Object>) su.get("stars");

		Map<String, Object> tables = new LinkedHashMap<String, Object>();
		tables.put("gods", gods);
		tables.put("stars", stars);
		tables.put("starSu", starSu);
		tables.put("starType", su.get("type"));
		tables.put("ganTongZi", su.get("ganTongZi"));

		// 原版 /common/gong12 的全部 22 个合法输入（12 支 + 10 干），非法输入应当抛异常
		List<String> inputs = new ArrayList<String>();
		for (String z : StemBranch.Branches) inputs.add(z);
		for (String g : StemBranch.Stems) inputs.add(g);

		Map<String, Object> query = new LinkedHashMap<String, Object>();
		for (String gz : inputs) {
			Map<String, Object> r = Gong12Helper.getGong12(gz);
			List<Object> gan = asList(r.get("干"));
			List<Object> zi = asList(r.get("支"));
			List<Object> ganSu2 = asList(r.get("干苏"));
			List<Object> ziSu2 = asList(r.get("支苏"));
			Map<String, Object> entry = new LinkedHashMap<String, Object>();
			List<Object> ganIdx = new ArrayList<Object>();
			List<Object> ziIdx = new ArrayList<Object>();
			List<Object> ganSuIdx = new ArrayList<Object>();
			List<Object> ziSuIdx = new ArrayList<Object>();
			for (Object o : gan) ganIdx.add(indexOfIn(stars, (Map<String, Object>) o));
			for (Object o : zi) ziIdx.add(indexOfIn(stars, (Map<String, Object>) o));
			for (Object o : ganSu2) ganSuIdx.add(indexOfIn(starSu, (Map<String, Object>) o));
			for (Object o : ziSu2) ziSuIdx.add(indexOfIn(starSu, (Map<String, Object>) o));
			entry.put("干", ganIdx);
			entry.put("支", ziIdx);
			entry.put("干苏", ganSuIdx);
			entry.put("支苏", ziSuIdx);
			query.put(gz, entry);
		}

		Map<String, Object> ming = new LinkedHashMap<String, Object>();
		Map<String, Object> charger = new LinkedHashMap<String, Object>();
		for (String m : StemBranch.Branches) {
			for (String t : StemBranch.Branches) {
				ming.put(m + t, indexOfGod(Gong12Helper.getMing(m, t), gods));
				charger.put(m + t, indexOfIn(stars, Gong12Helper.getYearCharger(m, t)));
			}
		}

		Map<String, Object> godByZhi = new LinkedHashMap<String, Object>();
		for (String z : StemBranch.Branches) {
			godByZhi.put(z, indexOfGod(Gong12Helper.getGod(z), gods));
		}

		Map<String, Object> ganTongZi = new LinkedHashMap<String, Object>();
		for (String g : StemBranch.Stems) {
			ganTongZi.put(g, Gong12Helper.ganTongZi(g));
		}

		Map<String, Object> out = new LinkedHashMap<String, Object>();
		out.put("source", new LinkedHashMap<String, Object>() {{
			put("helper", "astrostudysrv/astrostudy/src/main/java/spacex/astrostudy/helper/Gong12Helper.java");
			put("stemsource", "astrostudysrv/astrostudy/src/main/java/spacex/astrostudy/constants/StemBranch.java");
			put("resources", new String[] {
				"astrostudysrv/astrostudy/src/main/java/spacex/astrostudy/helper/gong12.json",
				"astrostudysrv/astrostudy/src/main/java/spacex/astrostudy/helper/gong12Su.json",
			});
			put("sha256", new LinkedHashMap<String, Object>() {{
				put("Gong12Helper.java", Hash.HELPER);
				put("StemBranch.java", Hash.STEMBRANCH);
				put("gong12.json", Hash.GONG12);
				put("gong12Su.json", Hash.GONG12SU);
			}});
			put("note", "由 scripts/generate-gong12-original-source-oracle.cjs 用真实 JDK 执行原版 Java 代码导出");
		}});
		out.put("tables", tables);
		out.put("query", query);
		out.put("ming", ming);
		out.put("yearCharger", charger);
		out.put("god", godByZhi);
		out.put("ganTongZi", ganTongZi);

		java.nio.file.Files.write(java.nio.file.Paths.get(args[0]),
				json(out).getBytes(java.nio.charset.StandardCharsets.UTF_8));
		System.out.println("gong12 oracle written: " + args[0]);
	}
}
` // 替换顺序敏感：GONG12SU 是 GONG12 的前缀扩展，必须先替换长的那个
  .replace("Hash.HELPER", '"' + sha256(gong12HelperBytes) + '"')
  .replace("Hash.STEMBRANCH", '"' + sha256(stemBranchBytes) + '"')
  .replace("Hash.GONG12SU", '"' + sha256(gong12SuJsonBytes) + '"')
  .replace("Hash.GONG12", '"' + sha256(gong12JsonBytes) + '"'),
);

// ---------------------------------------------------------------- 编译 + 运行
const sources = [];
(function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (entry.name.endsWith(".java")) sources.push(full);
  }
})(path.join(tmp, "src"));

const classesDir = path.join(tmp, "classes");
fs.mkdirSync(classesDir, { recursive: true });
execFileSync(JAVAC, ["-encoding", "UTF-8", "-d", classesDir, ...sources], { stdio: "inherit" });
execFileSync(
  JAVA,
  ["-Dfile.encoding=UTF-8", `-Dhorosa.resource.root=${path.join(tmp, "src")}`, "-cp", classesDir, "Gong12OracleDriver", OUT],
  { stdio: "inherit" },
);

fs.rmSync(tmp, { recursive: true, force: true });
console.log(
  JSON.stringify(
    {
      out: path.relative(repoRoot, OUT),
      bytes: fs.statSync(OUT).size,
      sha256: {
        "Gong12Helper.java": sha256(gong12HelperBytes),
        "StemBranch.java": sha256(stemBranchBytes),
        "gong12.json": sha256(gong12JsonBytes),
        "gong12Su.json": sha256(gong12SuJsonBytes),
      },
    },
    null,
    2,
  ),
);
