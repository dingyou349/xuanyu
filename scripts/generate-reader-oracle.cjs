// 书籍阅读（astroreader）整模块移植：vendored 随包文件生成 + 原版金标冻结。
//
// 原版链路（星阙 Windows astrostudyui + astrostudysrv）：
//   前端 components/reader/{BookMain,BookReader,BookList,MyBookList,BookUpload,ReaderTTS}.js
//     → constants/ReaderConst.js（主题表/存储键）
//     → utils/{idbCacheStore（章节缓存,IndexedDB）,safeStorage,request,helper,shellZoom,zoomDomain}.js
//   分章算法**不在前端**：书内容由后端提供 —— ReaderController(/astroreader/upload|getchapter|readprogress|…)
//     → ReaderHelper.java 的 isNewChapter（两条 Java 正则）+ splitChapter（逐行分章/字数统计）
//     → saveBook（catalog + percent 进度换算）→ boundless 缓存;前端只按章取正文 + IndexedDB 缓存 + localStorage 进度。
//   本仓无该后端 → 本脚本冻结两段**真实执行**的金标：
//     ① JS 段（esbuild 直执行**未改动原版**的 components/reader/BookReader.js，antd/xq-ui 等以 stub 悬挂）：
//        构造器（字号/主题/TTS 选项解析）、sizeUp/sizeDown、changeTheme 族、genChapterDom 的 chapterPos、
//        setupChapterPos/getLineNo/scrollToLine/getTTSText/ttsEnd/clickLine/saveChapter/clickCatalog、
//        requestChapter/updateReadProgress（含坏载荷守卫）、readLocalStorage（IDB 优先→旧 localStorage 迁移）。
//     ② Java 段（javac 直编译**未改动原版** ReaderHelper.java 的 isNewChapter/splitChapter/getChapterId/getUserBookId
//        + saveBook 的 percent 换算语句；boundless 的 Tuple/Tuple3/Tuple4/OutParameter 逐字随驱动编译）：
//        270+ 组自造中文长文本样本 → 真实分章结果（章标题/行数/字数/累计位次/千分位 percent）。
//
// 运行：node scripts/generate-reader-oracle.cjs
// 产出：① web/src/platform/reader/{readerConst.js,idbCacheStore.js}（整文件逐字副本 + 头记录 sha256）
//      ② web/tests/fixtures/reader-original-source-oracle.json（金标；被 .gitignore 覆盖，勿 git add）
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const crypto = require("node:crypto");
const Module = require("node:module");
const { spawnSync } = require("node:child_process");
const esbuild = require("../web/node_modules/esbuild");

const repoRoot = path.join(__dirname, "..");
const wsRoot = path.join(
  process.env.USERPROFILE || process.env.HOME,
  "Desktop",
  "Horosa",
  "Horosa-Web-App-comprehensively-improved-Windows",
  "local",
  "workspace",
  "Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c",
);
const SRC = path.join(wsRoot, "astrostudyui", "src");
const SRV = path.join(wsRoot, "astrostudysrv");
const OUT_DIR = path.join(repoRoot, "web", "src", "platform", "reader");
const FIXTURE = path.join(repoRoot, "web", "tests", "fixtures", "reader-original-source-oracle.json");

const sha256 = (buf) => crypto.createHash("sha256").update(buf).digest("hex");
const sha256Text = (text) => sha256(Buffer.from(text, "utf8"));
const readOrig = (rel) => fs.readFileSync(path.join(SRC, rel.split("/").join(path.sep)));
const readText = (rel) => readOrig(rel).toString("utf8");
const readJava = (rel) => fs.readFileSync(path.join(SRV, rel.split("/").join(path.sep))).toString("utf8");
const readJavaRaw = (rel) => fs.readFileSync(path.join(SRV, rel.split("/").join(path.sep)));

const BODY_MARK = "// ── vendored-body-begin ──\n";

// jsonStable：与非 JSON 数值约定一致（NaN/±Infinity 用标记，undefined→null）。
function jsonStable(value) {
  return JSON.parse(JSON.stringify(value === undefined ? null : value, (_k, v) => {
    if (typeof v === "number" && !Number.isFinite(v)) {
      return Number.isNaN(v) ? "__NaN__" : (v > 0 ? "__Infinity__" : "__-Infinity__");
    }
    return v;
  }));
}

// ─────────────────────────── ① 整文件逐字随包 ───────────────────────────
const VENDOR_WHOLE = [
  ["constants/ReaderConst.js", "readerConst.js", "原版主题表（ColorTheme 10 色）+ 存储键常量；无 import，正文逐字节一致。"],
  ["utils/idbCacheStore.js", "idbCacheStore.js", "原版章节缓存 IndexedDB 后端（idbGet/idbScheduleWrite/字节预算 LRU/idbFlushForTest）；无 import，正文逐字节一致。"],
];

const metaFiles = {};
function vendorWholeFiles() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  for (const [rel, outName, note] of VENDOR_WHOLE) {
    const buf = readOrig(rel);
    const sha = sha256(buf);
    const header =
      `/* [vendored-reader] 原版逐字随包（整文件；正文与原文逐字节一致，勿 reformat）。\n` +
      ` * 原版路径: astrostudyui/src/${rel}\n` +
      ` * 原版 sha256: ${sha}\n` +
      ` * 说明: ${note}\n` +
      ` * 还原校验: web/tests/reader-original-source-parity.test.ts（剥头 + 逆向回放 → 原版 sha256）。\n` +
      ` */\n` +
      BODY_MARK;
    fs.writeFileSync(path.join(OUT_DIR, outName), Buffer.concat([Buffer.from(header, "utf8"), buf]));
    metaFiles[`astrostudyui/src/${rel}`] = { sha256: sha, bytes: buf.length, vendoredTo: `web/src/platform/reader/${outName}`, normalizations: [] };
    console.log(`[vendor] ${rel} -> ${outName} (${buf.length} bytes, sha256=${sha.slice(0, 12)}…)`);
  }
}

// ─────────────────────────── 抠取工具（JS / Java） ───────────────────────────
/** 按内容行序贯抠取：逐个正则按顺序向下匹配，返回从首个命中（可回退 backLines 行）到末个命中的原文。 */
function grabSeq(text, regexes, backLines = 0) {
  const lines = text.split(/\r?\n/);
  let idx = 0;
  let first = -1;
  let last = -1;
  for (const re of regexes) {
    let hit = -1;
    for (let i = idx; i < lines.length; i += 1) {
      if (re.test(lines[i])) { hit = i; break; }
    }
    if (hit < 0) throw new Error(`序贯抠取未命中: ${re}`);
    if (first < 0) first = hit;
    last = hit;
    idx = hit + 1;
  }
  first = Math.max(0, first - backLines);
  return lines.slice(first, last + 1).join("\n");
}

/** 原版 JS 方法/函数体抠取：大括号配平（字符串/模板/注释/正则感知），返回含签名与收尾大括号的整体。 */
function grabJsFunction(text, name) {
  const lines = text.split(/\r?\n/);
  const start = lines.findIndex((l) => new RegExp(`^\\s*(export\\s+)?(async\\s+)?(function\\s+)?${name}\\s*\\(`).test(l) && /[{(]\s*$/.test(l));
  if (start < 0) throw new Error(`JS 方法 ${name} 未找到`);
  let depth = 0;
  let started = false;
  const out = [];
  for (let i = start; i < lines.length; i += 1) {
    out.push(lines[i]);
    const line = lines[i];
    let inStr = null;
    let inTpl = false;
    for (let j = 0; j < line.length; j += 1) {
      const ch = line[j];
      const next = line[j + 1];
      if (inStr) { if (ch === "\\") { j += 1; continue; } if (ch === inStr) inStr = null; continue; }
      if (inTpl) { if (ch === "\\") { j += 1; continue; } if (ch === "`") inTpl = false; continue; }
      if (ch === "/" && next === "/") break;
      if (ch === "/" && next === "*") { j += 1; continue; }
      if (ch === '"' || ch === "'") { inStr = ch; continue; }
      if (ch === "`") { inTpl = true; continue; }
      if (ch === "{") { depth += 1; started = true; }
      else if (ch === "}") {
        depth -= 1;
        if (started && depth === 0) return out.join("\n");
      }
    }
  }
  throw new Error(`JS 方法 ${name} 大括号未闭合`);
}

/** 方法体抠取：去掉签名行与末行大括号（供粘贴进端口文件的内层函数）。 */
function grabJsBody(text, name) {
  const full = grabJsFunction(text, name).split("\n");
  return full.slice(1, full.length - 1).join("\n");
}

/** Java 单文件函数抠取（字符串/字符/注释感知的大括号配平）。 */
function grabJavaFunction(text, name) {
  const lines = text.split(/\r?\n/);
  let start = -1;
  for (let i = 0; i < lines.length; i += 1) {
    if (new RegExp(`^(\\s*)(private|public|protected)?\\s*(static\\s+)?[\\w<>,\\[\\]\\s.]+\\s+${name}\\s*\\(`).test(lines[i])) { start = i; break; }
  }
  if (start < 0) throw new Error(`Java 函数 ${name} 未找到`);
  let depth = 0;
  let started = false;
  const out = [];
  for (let i = start; i < lines.length; i += 1) {
    out.push(lines[i]);
    const line = lines[i];
    let inStr = false;
    let inChar = false;
    for (let j = 0; j < line.length; j += 1) {
      const ch = line[j];
      if (inStr) { if (ch === "\\") { j += 1; continue; } if (ch === '"') inStr = false; continue; }
      if (inChar) { if (ch === "\\") { j += 1; continue; } if (ch === "'") inChar = false; continue; }
      if (ch === "/" && line[j + 1] === "/") break;
      if (ch === '"') { inStr = true; continue; }
      if (ch === "'") { inChar = true; continue; }
      if (ch === "{") { depth += 1; started = true; }
      else if (ch === "}") depth -= 1;
    }
    if (started && depth === 0) return out.join("\n");
  }
  throw new Error(`Java 函数 ${name} 大括号未闭合`);
}

function grabJavaMethod(text, signature) {
  const idx = text.indexOf(signature);
  if (idx < 0) throw new Error(`Java 片段未找到: ${signature}`);
  const open = text.indexOf("{", idx);
  let depth = 0;
  for (let i = open; i < text.length; i += 1) {
    if (text[i] === "{") depth += 1;
    else if (text[i] === "}") {
      depth -= 1;
      if (depth === 0) return text.slice(idx, i + 1);
    }
  }
  throw new Error(`Java 片段未闭合: ${signature}`);
}

function reindent(lines, prefix) {
  return lines.map((l) => (l.trim() === "" ? l : prefix + l.replace(/^\t*/, ""))).join("\n");
}

// ─────────────────────────── ② Java 段：原版分章算法真实执行 ───────────────────────────
const JAVA_SOURCES = {
  "astrostudysrv/astroreader/src/main/java/spacex/astroreader/helper/ReaderHelper.java": "astroreader/src/main/java/spacex/astroreader/helper/ReaderHelper.java",
  "astrostudysrv/boundless/src/main/java/boundless/utility/StringUtility.java": "boundless/src/main/java/boundless/utility/StringUtility.java",
  "astrostudysrv/boundless/src/main/java/boundless/types/Tuple.java": "boundless/src/main/java/boundless/types/Tuple.java",
  "astrostudysrv/boundless/src/main/java/boundless/types/Tuple3.java": "boundless/src/main/java/boundless/types/Tuple3.java",
  "astrostudysrv/boundless/src/main/java/boundless/types/Tuple4.java": "boundless/src/main/java/boundless/types/Tuple4.java",
  "astrostudysrv/boundless/src/main/java/boundless/types/OutParameter.java": "boundless/src/main/java/boundless/types/OutParameter.java",
};

function buildJavaDriver() {
  const helper = readJava(JAVA_SOURCES["astrostudysrv/astroreader/src/main/java/spacex/astroreader/helper/ReaderHelper.java"]);
  const stringUtil = readJava(JAVA_SOURCES["astrostudysrv/boundless/src/main/java/boundless/utility/StringUtility.java"]);
  const isNewChapter = grabJavaFunction(helper, "isNewChapter");
  const splitChapter = grabJavaFunction(helper, "splitChapter");
  const getChapterId = grabJavaFunction(helper, "getChapterId");
  const getUserBookId = grabJavaFunction(helper, "getUserBookId");
  const isNullOrEmpty = grabJavaMethod(stringUtil, "public static boolean isNullOrEmpty(String str)");
  const percentBlock = grabSeq(helper, [/double percent = pos\*100\.0 \/ words;/, /percent = Math\.floor\(percent\) \+ \(Math\.round\(percent\*1000\) % 1000\) \* 0\.001;/]);
  const exportAppend = grabSeq(helper, [/for\(String str : content\) \{/, /sb\.append\("\\r\\n"\);/]);

  const driver = `import java.io.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import boundless.types.OutParameter;
import boundless.types.Tuple4;
import boundless.utility.StringUtility;

public class ReaderSplitDriver {

${isNewChapter}

${splitChapter}

${getChapterId}

${getUserBookId}

	static String esc(String s){
		if(s == null) return "\\u0000";
		StringBuilder b = new StringBuilder();
		for(int i=0; i<s.length(); i++){
			char c = s.charAt(i);
			if(c == '\\\\') b.append("\\\\\\\\");
			else if(c == '\\n') b.append("\\\\n");
			else if(c == '\\r') b.append("\\\\r");
			else if(c == '\\t') b.append("\\\\t");
			else if(c < 32) b.append(String.format("\\\\u%04x", (int)c));
			else b.append(c);
		}
		return b.toString();
	}

	public static void main(String[] args) throws Exception {
		List<String> manifest = Files.readAllLines(Paths.get(args[0]), StandardCharsets.UTF_8);
		StringBuilder out = new StringBuilder();
		boolean firstCase = true;
		for(String row : manifest){
			if(row.isEmpty()) continue;
			String[] parts = row.split("\\t", -1);
			String caseId = parts[0];
			String bookName = parts[1].isEmpty() ? null : new String(Base64.getDecoder().decode(parts[1]), StandardCharsets.UTF_8);
			String txt = new String(Files.readAllBytes(Paths.get(parts[2])), StandardCharsets.UTF_8);
			boolean withExport = parts.length > 3 && "1".equals(parts[3]);
			OutParameter<Integer> total = new OutParameter<Integer>();
			OutParameter<Integer> chapters = new OutParameter<Integer>();
			List<Tuple4<String, List<String>, Integer, Integer>> list = splitChapter(bookName, txt, total, chapters);
			if(!firstCase) out.append('\\u0003');
			firstCase = false;
			out.append(caseId).append('\\u0001').append(total.value).append('\\u0001').append(chapters.value);
			int pos = 0;
			int ord = 0;
			int words = total.value;
			for(Tuple4<String, List<String>, Integer, Integer> tuple : list){
${reindent(percentBlock.split("\n"), "\t\t\t\t")}
				out.append('\\u0002').append(esc(tuple.item1())).append('\\u0001').append(tuple.item3()).append('\\u0001').append(tuple.item4()).append('\\u0001').append(pos).append('\\u0001').append(Double.toString(percent)).append('\\u0001').append(esc(getChapterId("book0", ord)));
				for(String line : tuple.item2()){
					out.append('\\u0001').append(esc(line));
				}
				ord++;
				pos += tuple.item4();
			}
			if(words != total.value) throw new RuntimeException("words mismatch");
			out.append('\\u0004').append(esc(getUserBookId("user0", "book0")));
			if(withExport){
				StringBuilder sb = new StringBuilder();
				for(Tuple4<String, List<String>, Integer, Integer> tuple : list){
					List<String> content = tuple.item2();
${reindent(exportAppend.split("\n"), "\t\t\t\t\t")}
				}
				out.append('\\u0005').append(esc(sb.toString()));
			}
		}
		Files.write(Paths.get(args[1]), out.toString().getBytes(StandardCharsets.UTF_8));
	}
}
`;

  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), "reader-oracle-"));
  const pkgDir = path.join(workDir, "src");
  fs.mkdirSync(path.join(pkgDir, "boundless", "types"), { recursive: true });
  fs.mkdirSync(path.join(pkgDir, "boundless", "utility"), { recursive: true });
  for (const rel of ["boundless/types/Tuple.java", "boundless/types/Tuple3.java", "boundless/types/Tuple4.java", "boundless/types/OutParameter.java"]) {
    fs.writeFileSync(path.join(pkgDir, rel.split("/").join(path.sep)), readJava(`boundless/src/main/java/${rel}`));
  }
  fs.writeFileSync(path.join(pkgDir, "boundless", "utility", "JsonUtility.java"),
    "package boundless.utility;\n\n// 编译用最小桩：Tuple.toString 依赖，分章路径不触及。\npublic class JsonUtility {\n\tpublic static String encode(Object o){ return String.valueOf(o); }\n}\n");
  fs.writeFileSync(path.join(pkgDir, "boundless", "utility", "StringUtility.java"),
    "package boundless.utility;\n\n// 编译用最小桩：isNullOrEmpty 逐字摘录自 boundless StringUtility（该类其余静态方法不被分章路径触及）。\npublic class StringUtility {\n\t" + isNullOrEmpty.replace(/\n/g, "\n\t") + "\n}\n");
  fs.writeFileSync(path.join(pkgDir, "ReaderSplitDriver.java"), driver);
  console.log(`[java] 驱动源码 ${driver.length} 字符 → ${workDir}`);

  const cases = buildSplitCorpus();
  const casesDir = path.join(workDir, "cases");
  fs.mkdirSync(casesDir, { recursive: true });
  const manifest = [];
  for (const c of cases) {
    const file = path.join(casesDir, `${c.id}.txt`);
    fs.writeFileSync(file, c.txt, "utf8");
    manifest.push([c.id, c.bookName === null ? "" : Buffer.from(c.bookName, "utf8").toString("base64"), file, c.withExport ? "1" : "0"].join("\t"));
  }
  const manifestPath = path.join(workDir, "manifest.txt");
  fs.writeFileSync(manifestPath, manifest.join("\n"), "utf8");

  const javaHome = process.env.READER_ORACLE_JAVA_HOME || "C:\\Program Files\\Microsoft\\jdk-21.0.1.12-hotspot";
  const exe = process.platform === "win32" ? ".exe" : "";
  const javac = fs.existsSync(path.join(javaHome, "bin", `javac${exe}`)) ? path.join(javaHome, "bin", `javac${exe}`) : "javac";
  const java = fs.existsSync(path.join(javaHome, "bin", `java${exe}`)) ? path.join(javaHome, "bin", `java${exe}`) : "java";
  const classesDir = path.join(workDir, "classes");
  fs.mkdirSync(classesDir, { recursive: true });
  const sources = [
    path.join(pkgDir, "boundless", "types", "Tuple.java"),
    path.join(pkgDir, "boundless", "types", "Tuple3.java"),
    path.join(pkgDir, "boundless", "types", "Tuple4.java"),
    path.join(pkgDir, "boundless", "types", "OutParameter.java"),
    path.join(pkgDir, "boundless", "utility", "JsonUtility.java"),
    path.join(pkgDir, "boundless", "utility", "StringUtility.java"),
    path.join(pkgDir, "ReaderSplitDriver.java"),
  ];
  const compile = spawnSync(javac, ["-encoding", "UTF-8", "-d", classesDir, ...sources], { encoding: "utf8" });
  if (compile.status !== 0) throw new Error(`javac 失败(${compile.status}):\n${compile.stdout}\n${compile.stderr}`);
  const outPath = path.join(workDir, "out.txt");
  const run = spawnSync(java, ["-Dfile.encoding=UTF-8", "-cp", classesDir, "ReaderSplitDriver", manifestPath, outPath], { encoding: "utf8" });
  if (run.status !== 0) throw new Error(`java 失败(${run.status}):\n${run.stdout}\n${run.stderr}`);
  const splitCases = decodeJavaOutput(fs.readFileSync(outPath, "utf8"), cases);
  console.log(`[java] ${splitCases.length} 组样本分章金标完成（javac: ${javac}）`);

  return {
    driverText: driver,
    extraction: { isNewChapter, splitChapter, getChapterId, getUserBookId, isNullOrEmpty, percentBlock, exportAppend },
    javaFileSha: Object.fromEntries(Object.entries(JAVA_SOURCES).map(([label, rel]) => [label, sha256(readJavaRaw(rel))])),
    splitCases,
  };
}

function unescapeJava(s) {
  if (s === "\u0000") return null;
  let out = "";
  for (let i = 0; i < s.length; i += 1) {
    const ch = s[i];
    if (ch !== "\\") { out += ch; continue; }
    const next = s[i + 1];
    if (next === "\\") { out += "\\"; i += 1; }
    else if (next === "n") { out += "\n"; i += 1; }
    else if (next === "r") { out += "\r"; i += 1; }
    else if (next === "t") { out += "\t"; i += 1; }
    else if (next === "u") { out += String.fromCharCode(parseInt(s.slice(i + 2, i + 6), 16)); i += 5; }
    else { out += next; i += 1; }
  }
  return out;
}

function decodeJavaOutput(raw, cases) {
  const byId = new Map(cases.map((c) => [c.id, c]));
  const out = [];
  for (const caseBlob of raw.split("\u0003")) {
    if (!caseBlob) continue;
    const sections = caseBlob.split("\u0004");
    const chapterBlobs = sections[0].split("\u0002");
    const caseHeader = chapterBlobs[0].split("\u0001");
    const caseId = caseHeader[0];
    const src = byId.get(caseId);
    const record = {
      id: caseId,
      bookName: src.bookName,
      txt: src.txt,
      words: Number(caseHeader[1]),
      chapters: Number(caseHeader[2]),
      userBookId: unescapeJava(String(sections[1] || "").split("\u0005")[0]),
      list: [],
    };
    for (const chapterBlob of chapterBlobs.slice(1)) {
      const f = chapterBlob.split("\u0001");
      record.list.push({
        title: unescapeJava(f[0]),
        lines: Number(f[1]),
        words: Number(f[2]),
        pos: Number(f[3]),
        percent: Number(f[4]),
        chapterId: unescapeJava(f[5]),
        content: f.slice(6).map(unescapeJava),
      });
    }
    if (String(sections[1] || "").indexOf("\u0005") >= 0) record.exportText = unescapeJava(String(sections[1]).split("\u0005")[1]);
    out.push(record);
  }
  return out;
}

// 自造中文长文本样本（无版权书内容；全部程序生成）。
const FILLER = [
  "他抬头看了看天，云层压得很低，像要落雨。",
  "「你终于来了。」老人缓缓说道，声音沙哑。",
  "风从山谷里吹上来，带着湿润的草木气息。",
  "路边那棵老槐树落了一地细碎的花。",
  "夜里三点，灯还亮着，影子投在墙上。",
  "渡口的船迟迟不来，水面上浮着薄雾。",
  "他把信折好，收进胸前的口袋里。",
  "远处传来钟声，一下，又一下。",
];
function fillerLines(seed, n) {
  const lines = [];
  for (let i = 0; i < n; i += 1) lines.push(FILLER[(seed * 7 + i * 3) % FILLER.length]);
  return lines;
}

function buildSplitCorpus() {
  const cases = [];
  const prefixes = ["", "  ", "  正文", "正文 ", "序", "第十二夜的小说", "写给远方的信", "　"];
  const nums = ["一", "二", "十", "十二", "一百", "〇", "零", "二〇二四", "1", "12", "1000", "两千一百", "12a", "第"];
  const units = ["章", "节", "卷", "集", "部", "篇", "回", "讲", "季", ".", ""];
  const titles = ["", "　标题", " 标题", "标题", "：副标题", "标题　标题", "一九九七年的春天", "一二三四五六七八九十一二三四五六七八九十一二三四五"];
  let seq = 0;
  const push = (bookName, lines, extra) => {
    const id = `split-${String(seq).padStart(3, "0")}`;
    seq += 1;
    cases.push({ id, bookName, txt: typeof lines === "string" ? lines : lines.join("\n"), withExport: !!(extra && extra.withExport) });
  };

  let grid = 0;
  for (const prefix of prefixes) {
    for (const num of nums) {
      for (const unit of units) {
        grid += 1;
        if (grid % 6 !== 0) continue;
        const title = titles[grid % titles.length];
        const heading = `${prefix}第${num}${unit}${title}`;
        const heading2 = `${prefix}第${num}${unit}${titles[(grid + 3) % titles.length]}`;
        push("自造之书", [
          ...fillerLines(seq + 1, 2),
          heading,
          ...fillerLines(seq, 3),
          "",
          ...fillerLines(seq + 2, 2),
          heading2,
          ...fillerLines(seq + 4, 4),
        ]);
      }
    }
  }
  const branch2 = ["1、开篇", "12、中卷", "一、缘起", "二 相遇", "三  别离", "10 尾聲", "12abc", "1.前言", "两百、归途"];
  for (const head of branch2) {
    push("数卷录", [...fillerLines(seq, 2), head, ...fillerLines(seq + 1, 3), "2、接着", ...fillerLines(seq + 2, 2)]);
  }
  push("穹顶之上", ["穹顶之上", ...fillerLines(1, 2), "穹顶之上·序", ...fillerLines(2, 2), "穹顶之上的夜与昼，写于旅途尽头无人知晓的清晨", ...fillerLines(3, 1)]);
  push("星槎记", ["卷首", ...fillerLines(4, 2), "星槎记", ...fillerLines(5, 2)]);
  // H. Java/JS 空白语义差异钉死（\s 是否含 U+3000 全角空格；Java trim 不去 U+3000）
  push("穹顶之上", ["　穹顶之上", ...fillerLines(6, 2), "\t穹顶之上", ...fillerLines(7, 1), " 穹顶之上", ...fillerLines(8, 1)]);
  push("星槎记", ["　星槎记·序", ...fillerLines(9, 2), "星槎记　　续篇", ...fillerLines(10, 1)]);
  push("数卷录", ["　三　别离", ...fillerLines(11, 2), "三　别离", ...fillerLines(12, 1), "三  别离", ...fillerLines(13, 2)]);
  push("数卷录", ["　1、开篇", ...fillerLines(14, 1), "1　开篇", ...fillerLines(15, 1), "1、开篇", ...fillerLines(16, 2)]);
  const boundary = [
    "第一章  ", "第一章　", "  第一章", "第一章" + "标".repeat(30), "第一章" + "标".repeat(31), "第一章" + "标".repeat(33),
    "第1章 标题  ", "第 1 章", "第1 2章", "本章小结", "他说：「第一章讲的是旧的秩序。」", "第一章的注释：见附录",
  ];
  for (const head of boundary) {
    push("边界录", [...fillerLines(seq, 1), head, ...fillerLines(seq + 1, 2)]);
  }
  push("空卷", []);
  push("空卷", [""], { withExport: true });
  push("空卷", ["", "", "   ", "\t"]);
  push("无章之书", ["只有一段不加标题的引言。", "", "第二段仍然没有标题。"], { withExport: true });
  push("无章之书", ["", "", "第三行才有字。"]);
  push("换行录", "第一章 甲\r\n正文甲\r\n第二章 乙\r\n正文乙", { withExport: true });
  push("换行录", "第一章 甲\n正文甲\n第二章 乙\n正文乙");
  push("换行录", "第一章 甲\r正文甲\r第二章 乙\r正文乙");
  push("换行录", "第一章 甲\r\n正文甲\r第二章 乙\n正文乙");
  push("换行录", "第一章 甲\r\n\r\n\r\n第二章 乙");
  {
    const numerals = ["一","二","三","四","五","六","七","八","九","十","十一","十二","十三","十四","十五","十六","十七","十八","十九","二十","二十一","二十二","二十三","二十四","二十五","二十六","二十七","二十八","二十九","三十","三十一","三十二","三十三","三十四","三十五","三十六"];
    const lines = ["长夜将至 · 自造样本"];
    for (let ci = 1; ci <= 36; ci += 1) {
      lines.push(`第${numerals[ci - 1]}章 第${ci}段旅程`);
      lines.push(...fillerLines(ci, 15));
      if (ci % 5 === 0) lines.push("", "　");
    }
    push("长夜将至", lines, { withExport: true });
  }
  return cases;
}

// ─────────────────────────── ③ JS 段：未改动原版 BookReader.js 真实执行 ───────────────────────────
const JS_STUBS = {
  "../../utils/safeStorage": `export function safeLocalStorageSet(key, value){ return globalThis.__readerOracle.safeSet(key, value); }`,
  antd: `export const Row=()=>null;export const Col=()=>null;export const List=()=>null;export const Typography=()=>null;export const Dropdown=()=>null;export const Menu=()=>null;export const Slider=()=>null;export const Popover=()=>null;`,
  "../../utils/constants": `export const ServerRoot="ORACLE_SERVER_ROOT";export const ResultKey="Result";`,
  "../../utils/request": `export default async function request(url, opt){ return globalThis.__readerOracle.onRequest(url, opt); }
export async function requestRaw(url, opt){ return globalThis.__readerOracle.onRequestRaw(url, opt); }`,
  "../../utils/helper": `export function randomStr(len){ return globalThis.__readerOracle.randomStr(len); }
export function launchFullScreen(){}
export function exitFullScreen(){}
export function checkFullScreen(){ return false; }
export function selectText(elemId){ globalThis.__readerOracle.selected.push(elemId); }`,
  "../../utils/idbCacheStore": `export function idbGet(key){ return globalThis.__readerOracle.onIdbGet(key); }
export function idbScheduleWrite(key, factory){ globalThis.__readerOracle.idbWrites.push({ key, text: String(factory()) }); }`,
  "../../css/styles.less": `export default { scrollbar: "scrollbar" };`,
  "../xq-ui": `export const XQDrawer=()=>null;export const XQSelect=()=>null;XQSelect.Option=()=>null;`,
  "../xq-icons": `export default ()=>null;`,
  "../../utils/zoomDomain": `export function getEffectiveScale(){ return 1; }`,
  "../../utils/shellZoom": `export function getLayoutViewportWidth(){ return 1000; }export function getLayoutViewportHeight(){ return 800; }`,
};

async function buildOriginalBookReader() {
  const entryDir = path.join(SRC, "components", "reader");
  const entry = `import BookReader from "./BookReader.js";\nmodule.exports = { BookReader };`;
  const stubPlugin = {
    name: "reader-oracle-stubs",
    setup(b) {
      for (const [spec, contents] of Object.entries(JS_STUBS)) {
        b.onResolve({ filter: new RegExp(`^${spec.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`) }, () => ({ path: spec, namespace: "reader-stub" }));
        b.onLoad({ filter: /.*/, namespace: "reader-stub" }, (args) => (args.path === spec ? { contents, loader: "js" } : null));
      }
    },
  };
  const bundle = await esbuild.build({
    stdin: { contents: entry, resolveDir: entryDir, sourcefile: "original-reader-entry.js", loader: "js" },
    bundle: true,
    write: false,
    platform: "node",
    format: "cjs",
    target: "node20",
    loader: { ".js": "jsx" },
    jsx: "automatic",
    nodePaths: [path.resolve(repoRoot, "web", "node_modules")],
    plugins: [stubPlugin],
    logLevel: "silent",
  });
  // 只读参考源不留痕：bundle 落在系统临时目录（不写回 astrostudyui 树）
  const outPath = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "reader-oracle-bundle-")), "__reader_oracle_bundle.cjs");
  const mod = new Module(outPath);
  mod.filename = outPath;
  mod.paths = module.paths;
  mod._compile(bundle.outputFiles[0].text, outPath);
  console.log("[js] 原版 BookReader.js 已按 stub 悬挂编译执行（未改动原文件）");
  return mod.exports.BookReader;
}

function makeOracleContext(seed = {}) {
  const store = new Map(Object.entries(seed));
  const ctx = {
    store,
    writes: [],
    idbWrites: [],
    idbData: new Map(),
    idbGetCalls: [],
    selected: [],
    requests: [],
    ttsRequests: [],
    dispatches: [],
    played: [],
    requestQueue: [],
    idbQueue: [],
    randomSeq: 0,
    safeSet(key, value) {
      ctx.writes.push({ key, value: String(value) });
      store.set(key, String(value));
      return true;
    },
    randomStr(len) {
      ctx.randomSeq += 1;
      const n = len || 8;
      let out = "";
      for (let i = 0; i < n; i += 1) out += "abcdefghijklmnopqrstuvwxyz"[(ctx.randomSeq * 7 + i * 3) % 26];
      return out;
    },
    onRequest(url, opt) {
      const body = opt && opt.body ? JSON.parse(opt.body) : null;
      ctx.requests.push({ url, body });
      if (ctx.requestQueue.length) return Promise.resolve(ctx.requestQueue.shift());
      return Promise.resolve(null);
    },
    onRequestRaw(url, opt) {
      ctx.ttsRequests.push({ url, body: opt && opt.body ? JSON.parse(opt.body) : null });
      return Promise.resolve({ __blob: true });
    },
    onIdbGet(key) {
      ctx.idbGetCalls.push(key);
      if (ctx.idbQueue.length) return Promise.resolve(ctx.idbQueue.shift());
      return Promise.resolve(ctx.idbData.has(key) ? ctx.idbData.get(key) : null);
    },
  };
  return ctx;
}

function installGlobals(ctx) {
  globalThis.__readerOracle = ctx;
  globalThis.localStorage = {
    getItem: (k) => (ctx.store.has(String(k)) ? ctx.store.get(String(k)) : null),
    setItem: (k, v) => { ctx.store.set(String(k), String(v)); },
    removeItem: (k) => { ctx.store.delete(String(k)); },
    key: (i) => Array.from(ctx.store.keys())[i] ?? null,
    get length() { return ctx.store.size; },
  };
  const els = new Map();
  ctx.els = els;
  const makeEl = (id) => ({
    id,
    scrollTop: 0,
    offsetTop: 0,
    clientWidth: 800,
    clientHeight: 600,
    style: {},
    src: "",
    type: "",
    currentTime: 0,
    pause() {},
    load() {},
    play() { ctx.played.push(id); },
  });
  ctx.ensureEl = (id) => {
    if (!els.has(id)) els.set(id, makeEl(id));
    return els.get(id);
  };
  globalThis.document = {
    getElementById: (id) => els.get(id) ?? null,
    addEventListener() {},
    removeEventListener() {},
    body: {},
    createRange: () => ({ selectNodeContents() {} }),
  };
  globalThis.window = globalThis;
  // Node 自带 URL.createObjectURL 但要求真 Blob；驱动一律换成记录式桩。
  globalThis.URL.createObjectURL = () => "blob:oracle";
  globalThis.URL.revokeObjectURL = () => {};
  globalThis.webkitURL = globalThis.URL;
}

function makeInstance(BookReader, ctx, props) {
  const inst = new BookReader(props);
  inst.setState = (st, cb) => { Object.assign(inst.state, st); if (cb) cb(); };
  return inst;
}

function chapterFixture(index) {
  return {
    bookId: "book-oracle",
    ord: index,
    title: `第${index + 1}章 样本`,
    content: [`第${index + 1}章 样本`, "第一段正文。", "", "第二段正文，稍长一些。", "「引语。」", "收束段。", "尾声。"],
    lines: 7,
    words: 58,
    pos: index * 58,
    percent: 0.125,
  };
}

const ORACLE_BOOK = { bookId: "book-oracle", name: "样本之书", author: "自造", currentOrd: 1, catalog: [
  { title: "第1章", ord: 0, words: 58 },
  { title: "第2章", ord: 1, words: 58 },
  { title: "第3章", ord: 2, words: 58 },
] };
const BOOK_IDS = { div: "div", cata: "cata", tts: "tts" };

async function buildJsCases(BookReader) {
  const cases = { state: [], fontSize: [], theme: [], ttsOpt: [], chapterPos: [], lineNo: [], ttsText: [], ttsAdvance: [], cache: [], request: [], ttsRequest: [] };
  const book = ORACLE_BOOK;

  // ① 构造器：字号/主题/TTS 选项解析
  const stateSeeds = [
    ["fresh", {}],
    ["font-18", { readerFontSize: "18" }],
    ["font-30", { readerFontSize: "30" }],
    ["font-34", { readerFontSize: "34" }],
    ["font-17", { readerFontSize: "17" }],
    ["font-24.9", { readerFontSize: "24.9" }],
    ["font-abc", { readerFontSize: "abc" }],
    ["font-empty", { readerFontSize: "" }],
    ["theme-valid", { readerTheme: JSON.stringify({ bgColor: "#123456", color: "#abcdef" }) }],
    ["theme-broken", { readerTheme: "{oops" }],
    ["theme-null", { readerTheme: "null" }],
    ["tts-valid", { TTSOpt: JSON.stringify({ speed: 50, pitch: -20, voice: "pinyin-yali", overlap: 10 }) }],
    ["tts-no-voice", { TTSOpt: JSON.stringify({ speed: 50 }) }],
    ["tts-voice-null", { TTSOpt: JSON.stringify({ speed: 50, voice: null }) }],
    ["tts-broken", { TTSOpt: "{oops" }],
    ["tts-false", { TTSOpt: "false" }],
    ["tts-zero", { TTSOpt: "0" }],
  ];
  for (const [id, seed] of stateSeeds) {
    const ctx = makeOracleContext(seed);
    installGlobals(ctx);
    let observed = null;
    let thrown = null;
    try {
      const inst = new BookReader({ book: null });
      observed = {
        fontSize: inst.state.fontSize,
        theme: inst.state.theme,
        ttsOpt: inst.state.ttsOpt,
        tts: inst.state.tts,
        ttsText: inst.state.ttsText,
        ttsoptVisible: inst.state.ttsoptVisible,
        ttsoptVisibleDown: inst.state.ttsoptVisibleDown,
        showCatalog: inst.state.showCatalog,
        chapter: inst.state.chapter,
        book: inst.state.book,
        divIdPrefix: String(inst.state.divId).slice(0, 3),
        divIdLen: String(inst.state.divId).length,
        cataIdPrefix: String(inst.state.cataId).slice(0, 4),
        ttsIdPrefix: String(inst.state.ttsId).slice(0, 3),
      };
    } catch (e) {
      thrown = String(e && e.message ? e.message : e);
    }
    cases.state.push({ id, seed, thrown, expected: jsonStable(observed) });
  }

  // ② sizeUp / sizeDown 序列
  const sizeActions = [
    ["up-from-18", {}, ["up"]],
    ["up-x8", {}, ["up", "up", "up", "up", "up", "up", "up", "up"]],
    ["down-from-fresh", {}, ["down"]],
    ["up-down-mix", {}, ["up", "up", "down", "down", "down", "up"]],
    ["start-30", { readerFontSize: "30" }, ["up", "down", "down", "down", "down", "down", "down", "down"]],
    ["start-28", { readerFontSize: "28" }, ["down", "down", "down", "down", "down", "down"]],
  ];
  for (const [id, seed, actions] of sizeActions) {
    const ctx = makeOracleContext(seed);
    installGlobals(ctx);
    const inst = makeInstance(BookReader, ctx, { book: null });
    const seq = [];
    for (const action of actions) {
      if (action === "up") inst.sizeUp(); else inst.sizeDown();
      seq.push({ action, fontSize: inst.state.fontSize, stored: ctx.store.has("readerFontSize") ? ctx.store.get("readerFontSize") : null, writeCount: ctx.writes.length });
    }
    cases.fontSize.push({ id, seed, actions, seq: jsonStable(seq) });
  }

  // ③ 主题 / TTS 选项写盘
  {
    const ctx = makeOracleContext({});
    installGlobals(ctx);
    const inst = makeInstance(BookReader, ctx, { book: null });
    const theme = { bgColor: "#111111", color: "#778899" };
    inst.changeTheme(theme);
    cases.theme.push({ id: "changeTheme", theme, state: jsonStable(inst.state.theme), stored: ctx.store.get("readerTheme"), writes: jsonStable(ctx.writes) });
  }
  {
    const ctx = makeOracleContext({});
    installGlobals(ctx);
    const inst = makeInstance(BookReader, ctx, { book: null });
    inst.changeSpeed(120);
    inst.changePitch(-30);
    inst.changeOverlap(2048);
    inst.changeVoice("pinyin-yali");
    cases.ttsOpt.push({ id: "change-tts-opt", state: jsonStable(inst.state.ttsOpt), stored: ctx.store.get("TTSOpt"), writes: jsonStable(ctx.writes) });
  }
  {
    const ctx = makeOracleContext({});
    installGlobals(ctx);
    const inst = makeInstance(BookReader, ctx, { book: null });
    inst.showTTSOpt(0);
    inst.showTTSOpt(1);
    const opened = jsonStable({ up: inst.state.ttsoptVisible, down: inst.state.ttsoptVisibleDown });
    inst.hideTTSOpt();
    cases.ttsOpt.push({ id: "tts-opt-popover", opened, closed: jsonStable({ up: inst.state.ttsoptVisible, down: inst.state.ttsoptVisibleDown }) });
  }

  // ④ chapterPos / setupChapterPos / getLineNo
  const offsetPatterns = [
    [0, 90, 200, 330, 470, 610, 760],
    [0, 0, 0, 0, 0, 0, 0],
    [0, 150, 150, 150, 150, 150, 150],
  ];
  for (let p = 0; p < offsetPatterns.length; p += 1) {
    const ctx = makeOracleContext({});
    installGlobals(ctx);
    const inst = makeInstance(BookReader, ctx, { book: { ...book, currentOrd: 0 } });
    inst.state.chapter = chapterFixture(1);
    inst.genChapterDom();
    const dom = ctx.ensureEl(inst.state.divId);
    inst.chapterPos.forEach((c, idx) => { ctx.ensureEl(c.id).offsetTop = offsetPatterns[p][idx % offsetPatterns[p].length]; });
    const beforeSetup = jsonStable(inst.chapterPos.map((c) => c.pos));
    inst.setupChapterPos();
    cases.chapterPos.push({
      id: `chapterPos-${p}`,
      offsets: offsetPatterns[p],
      count: inst.chapterPos.length,
      posBeforeSetup: beforeSetup,
      posValues: jsonStable(inst.chapterPos.map((c) => c.pos)),
      idPrefixes: inst.chapterPos.map((c) => String(c.id).slice(0, 4)),
      idLen: String(inst.chapterPos[0].id).length,
    });
    const scrolls = [0, 1, 89, 90, 91, 200, 700, 5000];
    const lines = [];
    for (const scroll of scrolls) {
      dom.scrollTop = scroll;
      lines.push({ scroll, lineNo: inst.getLineNo() });
    }
    cases.lineNo.push({ id: `lineNo-${p}`, scrolls, results: jsonStable(lines) });

    const ctx2 = makeOracleContext({});
    installGlobals(ctx2);
    const inst2 = makeInstance(BookReader, ctx2, { book: { ...book, currentOrd: 0 } });
    inst2.state.chapter = chapterFixture(1);
    inst2.genChapterDom();
    ctx2.ensureEl(inst2.state.divId).scrollTop = 300;
    cases.lineNo.push({ id: `lineNo-unpositioned-${p}`, scrolls: [300], results: jsonStable([{ scroll: 300, lineNo: inst2.getLineNo() }]) });
  }

  // ⑤ getTTSText：逐行取句 + 跳过空行 + 行号推进
  const ttsContents = [
    [1, ["第2章 样本", "第一段正文。", "", "第二段正文，稍长一些。", "「引语。」", "收束段。", "尾声。"]],
    [2, ["第3章 样本", "", "", "只有最后一行有字。"]],
    [3, ["第4章 样本", "", ""]],
    [4, ["第5章 样本", "唯一一行。"]],
  ];
  for (const [idx, content] of ttsContents) {
    const ctx = makeOracleContext({});
    installGlobals(ctx);
    const inst = makeInstance(BookReader, ctx, { book: { ...book, currentOrd: idx } });
    inst.state.chapter = { ...chapterFixture(idx), content };
    inst.genChapterDom();
    const dom = ctx.ensureEl(inst.state.divId);
    inst.chapterPos.forEach((c, i) => { ctx.ensureEl(c.id).offsetTop = i * 100; });
    inst.setupChapterPos();
    const starts = [0, 1, 2, 3, null, 6, 7];
    const results = [];
    for (const start of starts) {
      inst.lineNo = 0;
      ctx.selected.length = 0;
      dom.scrollTop = 0;
      const txt = inst.getTTSText(start);
      results.push({ start: start === null ? "__null__" : start, txt, lineNoAfter: inst.lineNo, selected: ctx.selected.slice(), scrollTopAfter: dom.scrollTop });
    }
    cases.ttsText.push({ id: `ttsText-${idx}`, content, results: jsonStable(results) });
  }

  // ⑥ ttsEnd 链 + clickLine + clickTTS
  {
    const ctx = makeOracleContext({});
    installGlobals(ctx);
    const inst = makeInstance(BookReader, ctx, { book: { bookId: "book-oracle", currentOrd: 1, catalog: book.catalog } });
    inst.state.chapter = chapterFixture(1);
    inst.state.tts = true;
    inst.genChapterDom();
    ctx.ensureEl(inst.state.divId);
    ctx.ensureEl(inst.state.ttsId);
    inst.chapterPos.forEach((c, i) => { ctx.ensureEl(c.id).offsetTop = i * 100; });
    inst.setupChapterPos();
    inst.lineNo = 1;
    inst.state.ttsText = inst.getTTSText(1);
    const steps = [];
    for (let i = 0; i < 9; i += 1) {
      inst.ttsEnd();
      steps.push({ i, ttsText: inst.state.ttsText, lineNo: inst.lineNo, ttsCalls: ctx.ttsRequests.length, requests: jsonStable(ctx.requests.map((r) => r.body)) });
    }
    cases.ttsAdvance.push({ id: "ttsEnd-chain", steps: jsonStable(steps), playedCount: ctx.played.length });
  }
  {
    const ctx = makeOracleContext({});
    installGlobals(ctx);
    const inst = makeInstance(BookReader, ctx, { book: { ...book, currentOrd: 1 } });
    inst.state.chapter = chapterFixture(1);
    inst.state.tts = true;
    inst.genChapterDom();
    ctx.ensureEl(inst.state.divId);
    ctx.ensureEl(inst.state.ttsId);
    inst.chapterPos.forEach((c, i) => { ctx.ensureEl(c.id).offsetTop = i * 100; });
    inst.setupChapterPos();
    const seq = [];
    for (const idx of [4, 2, 6]) {
      inst.clickLine(null, idx);
      seq.push({ idx, ttsText: inst.state.ttsText, lineNo: inst.lineNo, ttsCalls: ctx.ttsRequests.length });
    }
    cases.ttsAdvance.push({ id: "clickLine-seq", steps: jsonStable(seq) });
  }
  {
    const ctx = makeOracleContext({});
    installGlobals(ctx);
    const inst = makeInstance(BookReader, ctx, { book: { ...book, currentOrd: 1 } });
    inst.clickTTS();
    const noChapter = jsonStable({ tts: inst.state.tts, ttsText: inst.state.ttsText });
    inst.state.chapter = chapterFixture(1);
    inst.genChapterDom();
    ctx.ensureEl(inst.state.divId);
    ctx.ensureEl(inst.state.ttsId);
    inst.chapterPos.forEach((c, i) => { ctx.ensureEl(c.id).offsetTop = i * 100; });
    ctx.ensureEl(inst.state.divId).scrollTop = 250;
    inst.clickTTS();
    const withChapter = jsonStable({ tts: inst.state.tts, ttsText: inst.state.ttsText, lineNo: inst.lineNo });
    inst.clickTTS();
    cases.ttsAdvance.push({ id: "clickTTS-toggle", noChapter, withChapter, off: jsonStable({ tts: inst.state.tts }) });
  }

  // ⑦ saveChapter / touchHandle
  {
    const ctx = makeOracleContext({});
    installGlobals(ctx);
    const inst = makeInstance(BookReader, ctx, { book: { ...book, bookId: "book-oracle", currentOrd: 1 } });
    inst.state.chapter = chapterFixture(1);
    inst.genChapterDom();
    ctx.ensureEl(inst.state.divId).scrollTop = 640;
    inst.saveChapter();
    inst.touchHandle();
    cases.cache.push({ id: "saveChapter", writes: jsonStable(ctx.writes), record: ctx.writes.length ? JSON.parse(ctx.writes[ctx.writes.length - 1].value) : null });
  }

  // ⑧ readLocalStorage：IDB 命中 / 旧键迁移 / 旧键损坏 / miss
  {
    const hit = JSON.stringify({ chapter: { bookId: "book-oracle", ord: 2, title: "第3章", content: ["第3章", "正文"], lines: 2, words: 12, pos: 116, percent: 0.25 }, scroll: 321 });
    const scenarios = [
      { id: "idb-hit", seed: {}, idb: [hit], ord: 2 },
      { id: "idb-wrong-ord", seed: {}, idb: [JSON.stringify({ chapter: { bookId: "book-oracle", ord: 1, title: "第2章", content: ["第2章"], lines: 1, words: 6, pos: 58, percent: 0.125 }, scroll: 10 })], ord: 2, extraQueue: [null] },
      { id: "legacy-migrate", seed: { "book-oracle": JSON.stringify({ chapter: { bookId: "book-oracle", ord: 1, title: "第2章", content: ["第2章", "正文"], lines: 2, words: 12, pos: 58, percent: 0.125 }, scroll: 44 }) }, idb: [null], ord: 1 },
      { id: "legacy-broken", seed: { "book-oracle": "{oops" }, idb: [null], ord: 1, extraQueue: [null] },
      { id: "miss", seed: {}, idb: [null], ord: 0, extraQueue: [{ Result: { Chapter: chapterFixture(0) } }] },
      { id: "idb-broken", seed: {}, idb: ["{oops"], ord: 2, extraQueue: [null] },
    ];
    for (const sc of scenarios) {
      const ctx = makeOracleContext(sc.seed);
      installGlobals(ctx);
      ctx.idbQueue.push(...sc.idb);
      if (sc.extraQueue) ctx.requestQueue.push(...sc.extraQueue);
      const inst = makeInstance(BookReader, ctx, { book: { ...book, currentOrd: sc.ord }, dispatch: (a) => ctx.dispatches.push(a) });
      const dom = ctx.ensureEl(inst.state.divId);
      let hitFlag = null;
      await inst.readLocalStorage("book-oracle", sc.ord).then((h) => { hitFlag = h; });
      await new Promise((r) => setTimeout(r, 0));
      cases.cache.push({
        id: `readLocalStorage-${sc.id}`,
        hit: hitFlag,
        chapterOrd: inst.state.chapter ? inst.state.chapter.ord : null,
        showCatalog: inst.state.showCatalog,
        divScrollTop: dom.scrollTop,
        lineNo: inst.lineNo,
        legacyKeyPresentAfter: ctx.store.has("book-oracle"),
        idbGetCalls: ctx.idbGetCalls.slice(),
        idbWrites: jsonStable(ctx.idbWrites),
        debug: [{ storeKeys: Array.from(ctx.store.keys()) }],
      });
    }
  }

  // ⑨ requestChapter：数组载荷 / JSON 字符串载荷 / 坏 JSON / 空载荷
  {
    const payloads = [
      ["content-array", { Result: { Chapter: chapterFixture(2) } }],
      ["content-json-string", { Result: { Chapter: { ...chapterFixture(2), content: JSON.stringify(chapterFixture(2).content) } } }],
      ["content-bad-string", { Result: { Chapter: { ...chapterFixture(2), content: "{oops" } } }],
      ["empty-payload", null],
      ["no-chapter", { Result: { Chapter: null } }],
    ];
    for (const [id, payload] of payloads) {
      const ctx = makeOracleContext({});
      installGlobals(ctx);
      ctx.requestQueue.push(payload);
      const propsBook = { ...book, currentOrd: 1 };
      const inst = makeInstance(BookReader, ctx, { book: propsBook, dispatch: (a) => ctx.dispatches.push(a) });
      const dom = ctx.ensureEl(inst.state.divId);
      dom.scrollTop = 999;
      await inst.requestChapter("book-oracle", 2);
      await new Promise((r) => setTimeout(r, 0));
      cases.request.push({
        id,
        requests: jsonStable(ctx.requests),
        chapterOrd: inst.state.chapter ? inst.state.chapter.ord : null,
        chapterContent: inst.state.chapter ? jsonStable(inst.state.chapter.content) : null,
        showCatalog: inst.state.showCatalog,
        bookCurrentOrd: propsBook.currentOrd,
        divScrollTop: dom.scrollTop,
        lineNo: inst.lineNo,
        idbWrites: jsonStable(ctx.idbWrites.map((w) => ({ key: w.key, text: w.text }))),
        dispatches: jsonStable(ctx.dispatches),
      });
    }
  }
  // updateReadProgress：坏 catalog 自愈 + readerBook 落盘
  {
    const ctx = makeOracleContext({});
    installGlobals(ctx);
    ctx.requestQueue.push({ Result: { Books: [
      { name: "甲书", catalog: "[{\"title\":\"一\",\"ord\":0}]" },
      { name: "乙书", catalog: "{oops" },
      { name: "丙书", catalog: [{ title: "丙一", ord: 0 }] },
    ] } });
    const propsBook = { ...book, currentOrd: 0 };
    const inst = makeInstance(BookReader, ctx, { book: propsBook, dispatch: (a) => ctx.dispatches.push(a) });
    await inst.updateReadProgress("book-oracle", 2);
    await new Promise((r) => setTimeout(r, 0));
    cases.request.push({
      id: "updateReadProgress",
      requests: jsonStable(ctx.requests),
      dispatches: jsonStable(ctx.dispatches),
      readerBook: ctx.store.has("readerBook") ? ctx.store.get("readerBook") : null,
      bookCurrentOrd: propsBook.currentOrd,
    });
  }

  // ⑩ requestTTS 参数与音频换源
  {
    const ctx = makeOracleContext({});
    installGlobals(ctx);
    const inst = makeInstance(BookReader, ctx, { book: { ...book, currentOrd: 1 } });
    const audio = ctx.ensureEl(inst.state.ttsId);
    inst.state.ttsText = "第一段正文。";
    await inst.requestTTS();
    await inst.requestTTS();
    cases.ttsRequest.push({ id: "requestTTS", calls: jsonStable(ctx.ttsRequests), audio: jsonStable({ type: audio.type, src: audio.src, currentTime: audio.currentTime }), played: ctx.played.length });
    const ctx2 = makeOracleContext({});
    installGlobals(ctx2);
    const inst2 = makeInstance(BookReader, ctx2, { book: null });
    inst2.state.ttsText = "";
    await inst2.requestTTS();
    cases.ttsRequest.push({ id: "requestTTS-empty", calls: jsonStable(ctx2.ttsRequests) });
  }

  // ⑪ clickCatalog / prevChapter / nextChapter 边界
  {
    const ctx = makeOracleContext({});
    installGlobals(ctx);
    ctx.idbQueue.push(null);
    ctx.requestQueue.push({ Result: { Chapter: chapterFixture(1) } });
    const propsBook = { ...book, currentOrd: 1, catalog: book.catalog };
    const inst = makeInstance(BookReader, ctx, { book: propsBook });
    inst.clickCatalog({ title: "第2章", ord: 1, words: 58 });
    await new Promise((r) => setTimeout(r, 0));
    await new Promise((r) => setTimeout(r, 0));
    cases.request.push({ id: "clickCatalog", requests: jsonStable(ctx.requests), chapterOrd: inst.state.chapter ? inst.state.chapter.ord : null, showCatalog: inst.state.showCatalog });
    const ctx2 = makeOracleContext({});
    installGlobals(ctx2);
    const inst2 = makeInstance(BookReader, ctx2, { book: propsBook });
    inst2.state.showCatalog = true;
    inst2.clickCatalog(null);
    cases.request.push({ id: "clickCatalog-null", showCatalog: inst2.state.showCatalog });
    const ctx3 = makeOracleContext({});
    installGlobals(ctx3);
    const book3 = { ...book, currentOrd: 0, catalog: book.catalog };
    const inst3 = makeInstance(BookReader, ctx3, { book: book3 });
    inst3.prevChapter();
    for (const ord of [0, 2, 3]) {
      book3.currentOrd = ord;
      inst3.nextChapter();
    }
    cases.request.push({ id: "prev-next-bounds", requests: jsonStable(ctx3.requests.map((r) => r.body)) });
  }

  // ⑫ afterDrawVisible 目录滚动
  {
    const ctx = makeOracleContext({});
    installGlobals(ctx);
    const inst = makeInstance(BookReader, ctx, { book: { ...book, currentOrd: 12, catalog: book.catalog } });
    inst.state.chapter = chapterFixture(12);
    const cata = ctx.ensureEl(inst.state.cataId);
    const parent = { scrollTop: 0 };
    cata.parentNode = parent;
    inst.afterDrawVisible(true);
    const applied = parent.scrollTop;
    parent.scrollTop = 0;
    inst.afterDrawVisible(false);
    cases.chapterPos.push({ id: "afterDrawVisible", ord: 12, appliedScroll: applied, afterHidden: parent.scrollTop });
  }
  return cases;
}

// ─────────────────────────── ④ 摘录登记（原版逐字片段 → 端口文件） ───────────────────────────
function buildExtracts(java) {
  const helperText = readText("utils/helper.js");
  const bookReaderText = readText("components/reader/BookReader.js");
  const readerTtsText = readText("components/reader/ReaderTTS.js");
  const helperSha = sha256Text(helperText);
  const bookReaderSha = sha256Text(bookReaderText);
  const readerTtsSha = sha256Text(readerTtsText);
  const javaSha = java.javaFileSha;
  const readerHelperLabel = "astrostudysrv/astroreader/src/main/java/spacex/astroreader/helper/ReaderHelper.java";
  const stringUtilLabel = "astrostudysrv/boundless/src/main/java/boundless/utility/StringUtility.java";
  const extract = (e) => ({ ...e, snippetSha256: sha256Text(e.snippet) });
  const js = (id, source, sourceSha256, snippet, target, note) => extract({ id, source, sourceSha256, snippet, target, lang: "js", note });
  const javaE = (id, snippet, target, note) => extract({ id, source: readerHelperLabel, sourceSha256: javaSha[readerHelperLabel], snippet, target, lang: "java", note });

  const list = [
    js("randomStr", "astrostudyui/src/utils/helper.js", helperSha, grabJsFunction(helperText, "randomStr"), "web/src/platform/reader/bookReaderCore.jsx", "DOM id 生成器（原版函数逐字）"),
    js("selectText", "astrostudyui/src/utils/helper.js", helperSha, grabJsFunction(helperText, "selectText"), "web/src/platform/reader/bookReaderCore.jsx", "TTS 当前句高亮选中（原版函数逐字；document/window 走本模块适配器）"),
    js("constructor-state", "astrostudyui/src/components/reader/BookReader.js", bookReaderSha,
      grabSeq(bookReaderText, [/let sz = localStorage\.getItem\(ReaderFontSizeKey\);/, /^\t\tthis\.lineNo = 0;$/]),
      "web/src/platform/reader/bookReaderCore.jsx", "构造器状态初始化（字号钳制/主题解析/TTS 选项缺省，原版逐字；仅 this.props.book→props.book、外层容器改 return）"),
    js("sizeUp", "astrostudyui/src/components/reader/BookReader.js", bookReaderSha, grabJsBody(bookReaderText, "sizeUp"), "web/src/platform/reader/bookReaderCore.jsx", "字号放大（原版方法体逐字）"),
    js("sizeDown", "astrostudyui/src/components/reader/BookReader.js", bookReaderSha, grabJsBody(bookReaderText, "sizeDown"), "web/src/platform/reader/bookReaderCore.jsx", "字号缩小（原版方法体逐字）"),
    js("changeTheme", "astrostudyui/src/components/reader/BookReader.js", bookReaderSha, grabJsBody(bookReaderText, "changeTheme"), "web/src/platform/reader/bookReaderCore.jsx", "主题切换落盘（原版方法体逐字）"),
    js("changeSpeed", "astrostudyui/src/components/reader/BookReader.js", bookReaderSha, grabJsBody(bookReaderText, "changeSpeed"), "web/src/platform/reader/bookReaderCore.jsx", "TTS 速度落盘（原版方法体逐字；changePitch/changeOverlap/changeVoice 同构）"),
    js("genChapterPos", "astrostudyui/src/components/reader/BookReader.js", bookReaderSha, grabSeq(bookReaderText, [/parag = chatper\.content\.map\(\(item, idx\)=>\{/, /^\t\t\t\}\);$/]), "web/src/platform/reader/bookReaderCore.jsx", "章节行位次表构建（原版逐字；JSX 由移动端渲染承接）"),
    js("afterDrawVisible", "astrostudyui/src/components/reader/BookReader.js", bookReaderSha, grabJsBody(bookReaderText, "afterDrawVisible"), "web/src/platform/reader/bookReaderCore.jsx", "目录自动滚动 38*ord（原版方法体逐字）"),
    js("handleScroll", "astrostudyui/src/components/reader/BookReader.js", bookReaderSha, grabJsBody(bookReaderText, "handleScroll"), "web/src/platform/reader/bookReaderCore.jsx", "滚动节流 1000ms（原版方法体逐字）"),
    js("isScrollEnd", "astrostudyui/src/components/reader/BookReader.js", bookReaderSha, grabJsBody(bookReaderText, "isScrollEnd"), "web/src/platform/reader/bookReaderCore.jsx", "滚动停止落盘（原版方法体逐字）"),
    js("setupChapterPos", "astrostudyui/src/components/reader/BookReader.js", bookReaderSha, grabJsBody(bookReaderText, "setupChapterPos"), "web/src/platform/reader/bookReaderCore.jsx", "行位次实测（原版方法体逐字）"),
    js("saveChapter", "astrostudyui/src/components/reader/BookReader.js", bookReaderSha, grabJsBody(bookReaderText, "saveChapter"), "web/src/platform/reader/bookReaderCore.jsx", "章节+滚动落盘（原版方法体逐字；落盘后端 localStorage→IndexedDB 见 bookReaderCore.js 头 adaptation）"),
    js("getLineNo", "astrostudyui/src/components/reader/BookReader.js", bookReaderSha, grabJsBody(bookReaderText, "getLineNo"), "web/src/platform/reader/bookReaderCore.jsx", "滚动位置→行号（原版方法体逐字）"),
    js("scrollToLine", "astrostudyui/src/components/reader/BookReader.js", bookReaderSha, grabJsBody(bookReaderText, "scrollToLine"), "web/src/platform/reader/bookReaderCore.jsx", "行号→滚动（原版方法体逐字）"),
    js("getTTSText", "astrostudyui/src/components/reader/BookReader.js", bookReaderSha, grabJsBody(bookReaderText, "getTTSText"), "web/src/platform/reader/bookReaderCore.jsx", "TTS 逐句切分（跳过空行；含 this.lineNo 仅在跳过分支推进的原版怪癖，逐字照搬）"),
    js("clickLine", "astrostudyui/src/components/reader/BookReader.js", bookReaderSha, grabJsBody(bookReaderText, "clickLine"), "web/src/platform/reader/bookReaderCore.jsx", "点行朗读（原版方法体逐字）"),
    js("clickTTS", "astrostudyui/src/components/reader/BookReader.js", bookReaderSha, grabJsBody(bookReaderText, "clickTTS"), "web/src/platform/reader/bookReaderCore.jsx", "TTS 开关（原版方法体逐字）"),
    js("ttsEnd", "astrostudyui/src/components/reader/BookReader.js", bookReaderSha, grabJsBody(bookReaderText, "ttsEnd"), "web/src/platform/reader/bookReaderCore.jsx", "一句读完→下一句/下一章（原版方法体逐字）"),
    js("applyRec", "astrostudyui/src/components/reader/BookReader.js", bookReaderSha, grabSeq(bookReaderText, [/const applyRec = \(rec\)=>\{/, /^\t\t\};$/]), "web/src/platform/reader/bookReaderCore.jsx", "缓存命中判定（原版逐字）"),
    js("readLocalStorage", "astrostudyui/src/components/reader/BookReader.js", bookReaderSha, grabJsBody(bookReaderText, "readLocalStorage"), "web/src/platform/reader/bookReaderCore.jsx", "IDB 优先→旧 localStorage 键渐进迁移、损坏自愈（原版方法体逐字）"),
    js("requestChapter-normalize", "astrostudyui/src/components/reader/BookReader.js", bookReaderSha, grabSeq(bookReaderText, [/^\t\tif\(chapter\)\{$/, /^\t\t\tif\(chapter\.content\)\{$/, /^\t\t\tthis\.props\.book\.currentOrd = ord;$/, /^\t\t\}$/]), "web/src/platform/reader/bookReaderCore.jsx", "章正文归一化 + 缓存写入门槛（原版逐字）"),
    js("parseBookCatalogs", "astrostudyui/src/components/reader/BookReader.js", bookReaderSha, grabSeq(bookReaderText, [/result\.Books\.map\(\(book, idx\)=>\{/, /^\t\tlet books = result\.Books;$/]), "web/src/platform/reader/bookReaderCore.jsx", "书架 catalog 解析自愈（原版逐字）"),
    js("progressLabel", "astrostudyui/src/components/reader/BookReader.js", bookReaderSha, grabSeq(bookReaderText, [/percent = Math\.round\(this\.state\.chapter\.percent \* 1000\) \/ 1000;/, /words = \`\$\{this\.state\.chapter\.words\} 字\`;$/]), "web/src/platform/reader/bookReaderCore.jsx", "进度百分比串（原版逐字）"),
    js("nextChapter", "astrostudyui/src/components/reader/BookReader.js", bookReaderSha, grabJsBody(bookReaderText, "nextChapter"), "web/src/platform/reader/bookReaderCore.jsx", "下一章边界（原版方法体逐字）"),
    js("prevChapter", "astrostudyui/src/components/reader/BookReader.js", bookReaderSha, grabJsBody(bookReaderText, "prevChapter"), "web/src/platform/reader/bookReaderCore.jsx", "上一章边界（原版方法体逐字）"),
    js("requestTTS-params", "astrostudyui/src/components/reader/BookReader.js", bookReaderSha, grabSeq(bookReaderText, [/^\t\t\tOverlap: this\.state\.ttsOpt\.overlap,$/, /^\t\t\}$/], 5), "web/src/platform/reader/bookReaderCore.jsx", "TTS 请求参数（原版逐字）"),
    js("ReaderTTS-params", "astrostudyui/src/components/reader/ReaderTTS.js", readerTtsSha, grabSeq(readerTtsText, [/^\t\t\tSpeed: speed,$/, /^\t\t\}$/], 2), "web/src/platform/reader/bookReaderCore.jsx", "ReaderTTS 组件请求参数（原版逐字）"),
    javaE("isNewChapter", java.extraction.isNewChapter, "web/src/platform/reader/bookSplit.js", "标题识别两条 Java 正则（逐字移植；\\s/\\S/. 按 Java 语义翻译为 JS 等价类）"),
    javaE("splitChapter", java.extraction.splitChapter, "web/src/platform/reader/bookSplit.js", "逐行分章（逐字移植）"),
    javaE("getChapterId", java.extraction.getChapterId, "web/src/platform/reader/bookSplit.js", "chapterId 格式 %s_%d（逐字移植）"),
    javaE("getUserBookId", java.extraction.getUserBookId, "web/src/platform/reader/bookSplit.js", "shelfId 格式 %s_||_%s（逐字移植）"),
    javaE("saveBook-percent", java.extraction.percentBlock, "web/src/platform/reader/bookSplit.js", "saveBook 千分位 percent 换算（逐字移植）"),
    javaE("export-append", java.extraction.exportAppend, "web/src/platform/reader/bookSplit.js", "exportbook 拼接（逐字移植）"),
    extract({ id: "isNullOrEmpty", source: stringUtilLabel, sourceSha256: javaSha[stringUtilLabel], snippet: java.extraction.isNullOrEmpty, target: "(Java 驱动编译用)", lang: "java", note: "boundless isNullOrEmpty 语义：null 或零长（不 trim）——空行判定据此" }),
  ];
  return list;
}

// ─────────────────────────── ⑤ 主流程 ───────────────────────────
async function main() {
  vendorWholeFiles();
  const java = buildJavaDriver();
  const BookReader = await buildOriginalBookReader();
  const jsCases = await buildJsCases(BookReader);
  const extracts = buildExtracts(java);

  const fixture = {
    generatedBy: "scripts/generate-reader-oracle.cjs",
    originalWorkspace: "Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c",
    javaToolchain: "jdk-21（javac/java；READER_ORACLE_JAVA_HOME 可覆盖）",
    meta: {
      files: {
        ...metaFiles,
        ...Object.fromEntries(Object.entries(java.javaFileSha).map(([label, sha]) => [label, { sha256: sha, bytes: readJavaRaw(JAVA_SOURCES[label]).length, vendoredTo: label.endsWith("ReaderHelper.java") ? "（Java 驱动逐字摘录编译执行）" : "（Java 驱动随编）" }])),
        "astrostudyui/src/components/reader/BookReader.js": { sha256: sha256Text(readText("components/reader/BookReader.js")), bytes: readOrig("components/reader/BookReader.js").length, vendoredTo: "（esbuild 直执行未改动原版 + 摘录进 bookReaderCore.js）" },
        "astrostudyui/src/components/reader/ReaderTTS.js": { sha256: sha256Text(readText("components/reader/ReaderTTS.js")), bytes: readOrig("components/reader/ReaderTTS.js").length, vendoredTo: "（摘录进 bookReaderCore.js）" },
        "astrostudyui/src/utils/helper.js": { sha256: sha256Text(readText("utils/helper.js")), bytes: readOrig("utils/helper.js").length, vendoredTo: "（摘录 randomStr/selectText 进 bookReaderCore.js）" },
      },
      extracts,
      java: {
        driverSha256: sha256Text(java.driverText),
        driverBytes: java.driverText.length,
        driverFile: "scripts/generate-reader-oracle.cjs（生成期落 os.tmpdir）",
        normalized: [
          "setState 由驱动同步化（原版 React 批处理；捕获的是回调执行后的最终状态）",
          "antd/xq-ui/request/idbCacheStore/less 等以 stub 悬挂（原版正文未改）",
          "splitChapter 函数体逐字 + boundless Tuple3/Tuple4/OutParameter 原类、StringUtility.isNullOrEmpty 原法随编",
        ],
      },
      js: {
        bundler: "esbuild（未改动原版 BookReader.js；import 说明符以 stub 悬挂）",
        stubs: Object.keys(JS_STUBS),
        normalized: [
          "genChapterDom 返回值（JSX）不做金标；只观察其构建的 chapterPos 位次表结构",
          "randomStr 由驱动注入确定性序列（原版算法另以摘录体钉死）",
        ],
      },
    },
    jsCases,
    splitCases: java.splitCases.map(jsonStable),
  };
  fs.mkdirSync(path.dirname(FIXTURE), { recursive: true });
  fs.writeFileSync(FIXTURE, JSON.stringify(fixture, null, 1));
  const splitCount = fixture.splitCases.length;
  const jsCount = Object.values(jsCases).reduce((s, a) => s + a.length, 0);
  console.log(`[fixture] ${FIXTURE}`);
  console.log(`[fixture] splitCases=${splitCount} jsCases=${jsCount} total=${splitCount + jsCount}`);
  console.log(`[fixture] bytes=${fs.statSync(FIXTURE).size}`);
  const problems = verifyShipped(extracts, fixture.meta.files);
  if (problems.length) {
    console.error('[verify] 端口文件自检失败:');
    problems.forEach((x) => console.error('  - ' + x));
    process.exit(2);
  }
  console.log('[verify] 端口文件自检通过（vendored 剥头 sha + 摘录逐字）');
}

// ─────────────────────────── ⑥ 生成后自检（剥头 sha + 摘录逐字命中） ───────────────────────────
function verifyShipped(extracts, files) {
  const problems = [];
  for (const [rel, meta] of Object.entries(files)) {
    if (!meta.vendoredTo || !meta.vendoredTo.startsWith('web/src/platform/reader/')) continue;
    const shipped = fs.readFileSync(path.join(repoRoot, meta.vendoredTo.split('/').join(path.sep)));
    const at = shipped.indexOf(BODY_MARK);
    if (at < 0) { problems.push(meta.vendoredTo + ': 未找到剥头标记'); continue; }
    const body = shipped.slice(at + Buffer.byteLength(BODY_MARK, "utf8"));
    const sha = sha256(body);
    if (sha !== meta.sha256) problems.push(meta.vendoredTo + ': 剥头 sha 不等（' + sha.slice(0, 12) + ' != ' + meta.sha256.slice(0, 12) + '）');
  }
  const cache = new Map();
  for (const e of extracts) {
    if (!e.target || !e.target.startsWith('web/src/platform/reader/')) continue;
    if (e.lang === 'java') continue; // Java 片段逐字核对见 parity 测试（正文字面量/公式行对照）
    const file = path.join(repoRoot, e.target.split('/').join(path.sep));
    if (!cache.has(file)) cache.set(file, fs.existsSync(file) ? fs.readFileSync(file, 'utf8').split('\r\n').join('\n') : null);
    const text = cache.get(file);
    if (text === null) { problems.push(e.target + ': 文件不存在'); continue; }
    const snippet = e.snippet.split('\r\n').join('\n');
    if (!text.includes(snippet)) problems.push(e.target + ': 摘录 ' + e.id + ' 未逐字命中（sha ' + e.snippetSha256.slice(0, 12) + '）');
    if (!text.includes(e.sourceSha256)) problems.push(e.target + ': 文件头未记录 ' + e.source + ' 的 sha256（' + e.sourceSha256.slice(0, 12) + '）');
  }
  return problems;
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
