#!/usr/bin/env node
// 风水 · 纳气盘法/八卦阳宅法画布引擎（fengshuiEngine.js）+ 理气工作台（LiqiWorkspace.js）整链路移植：
//   ① vendored 文件生成（原版逐字副本 + 声明的 import 归一化，头内登记原版路径/sha256）
//   ② 移动端 shim 生成（xq-ui 子集 / shellZoom 视口高 / moduleAiSnapshot 存储 —— 单独登记，不冒充原版副本）
//   ③ 原版金标冻结：**未改动原版 fengshuiEngine.js / LiqiWorkspace.js** 经 esbuild 独立执行
//      · engineScenarios：原型桩（Object.create(原型)，无需 canvas）重放扇区/评分/龙虎/移动盘/形势卦象/快照/报告
//      · liqiSnapshotCases：各派 compute + buildSnapshot 逐字快照；luopanReading / zuoShanYearCheck
//   ④ 盘面皮肤 PNG 逐字节随包（原版 public/fengshui/skins/*.png → web/public/fengshui/skins/）
//
// 运行：node scripts/generate-fengshui-engine-liqi-original-source.cjs
// 产出：① web/src/platform/fengshui/{fengshuiEngine.js,zoomDomain.js,fengshuiRichText.js,LiqiWorkspace.jsx,
//          charts/*.jsx,liqi/*,liqiXqUi.jsx(shim),shellZoom.js(shim),moduleAiSnapshot.js(shim)}
//      ② web/public/fengshui/skins/*.png
//      ③ web/tests/fixtures/fengshui-engine-liqi-original-source-oracle.json
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const Module = require("node:module");
const esbuild = require("../web/node_modules/esbuild");

const repoRoot = path.join(__dirname, "..");
const SRC = path.join(
  process.env.USERPROFILE,
  "Desktop",
  "Horosa",
  "Horosa-Web-App-comprehensively-improved-Windows",
  "local",
  "workspace",
  "Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c",
  "astrostudyui",
  "src",
);
const PUBLIC = path.join(
  process.env.USERPROFILE,
  "Desktop",
  "Horosa",
  "Horosa-Web-App-comprehensively-improved-Windows",
  "local",
  "workspace",
  "Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c",
  "astrostudyui",
  "public",
);
const OUT_DIR = path.join(repoRoot, "web", "src", "platform", "fengshui");
const SKINS_OUT = path.join(repoRoot, "web", "public", "fengshui", "skins");
const FIXTURE = path.join(repoRoot, "web", "tests", "fixtures", "fengshui-engine-liqi-original-source-oracle.json");

const sha256 = (buf) => crypto.createHash("sha256").update(buf).digest("hex");
const HEADER_BEGIN = "/* [vendored-fengshui]";
const BODY_MARK = "// ── vendored-body-begin ──\r\n";
const TEST_FILE = "web/tests/fengshui-engine-liqi-original-source-parity.test.ts";

const readOriginal = (rel) => fs.readFileSync(path.join(SRC, rel.split("/").join(path.sep)));
const occurrences = (text, needle) => {
  if (!needle) return 0;
  let n = 0;
  let at = text.indexOf(needle);
  while (at >= 0) { n += 1; at = text.indexOf(needle, at + needle.length); }
  return n;
};
const jsonStable = (value) => JSON.parse(JSON.stringify(value === undefined ? null : value));

// ─────────────────────── ① vendored：整文件逐字 + import 归一化 ───────────────────────
// LiqiWorkspace.js 实际 import 的本地模块（按原文件原文逐条归一化；其余 39 文件此前已随包）。
const LIQI_IMPORTS = [
  "xuankong", "xuankongLiufa", "mingli", "sanhe", "zibai", "qiankun", "bazhai", "jinsuo",
  "zeriDeep", "fengshuiLuopanData", "luopanTools", "fengshuiDeclinationData", "fengshuiDuanyuData",
  "fuxing", "jingyin", "dagua", "xingshi", "zeri", "fengshuiData", "liqiCore",
];
const CHART_FILES = [
  "LuoshuGrid", "TwentyFourShanRing", "EightPalaceDisk", "SixtyFourGuaRing",
  "LuopanDial", "XianfaRing", "SixtyFourGuaCircle", "XingshiFormGallery",
];
// 每张图实际存在的 import（按原文件原文逐条归一化；未 import 者不得凭空登记）。
const CHART_SUBS = {
  LuoshuGrid: [],
  TwentyFourShanRing: [["from '../fengshuiData'", "from '../fengshuiData.js'"]],
  EightPalaceDisk: [
    ["from '../../../utils/zoomDomain'", "from '../zoomDomain.js'"],
    ["from '../../../utils/shellZoom'", "from '../shellZoom.js'"],
  ],
  SixtyFourGuaRing: [],
  LuopanDial: [["from '../fengshuiData'", "from '../fengshuiData.js'"]],
  XianfaRing: [["from '../fengshuiData'", "from '../fengshuiData.js'"]],
  SixtyFourGuaCircle: [["from '../fengshuiData'", "from '../fengshuiData.js'"]],
  XingshiFormGallery: [["from '../fengshuiData'", "from '../fengshuiData.js'"]],
};
const LIQI_SCHOOL_FILES = ["daxuankongSchool", "shuilongSchool", "huashaSchool", "zhaiduanSchool"];
// 每个 registry 派模块实际存在的 import（按原文件原文逐条归一化）。
const LIQI_SCHOOL_SUBS = {
  daxuankongSchool: [
    ["from '../charts/EightPalaceDisk'", "from '../charts/EightPalaceDisk.jsx'"],
    ["from '../daxuankong'", "from '../daxuankong.js'"],
    ["from '../fengshuiData'", "from '../fengshuiData.js'"],
    ["from '../fengshuiLiqiDeepData'", "from '../fengshuiLiqiDeepData.js'"],
  ],
  shuilongSchool: [
    ["from '../shuilong'", "from '../shuilong.js'"],
    ["from '../fengshuiShuilongData'", "from '../fengshuiShuilongData.js'"],
  ],
  huashaSchool: [
    ["from '../huasha'", "from '../huasha.js'"],
    ["from '../fengshuiHuashaData'", "from '../fengshuiHuashaData.js'"],
    ["from '../fengshuiData'", "from '../fengshuiData.js'"],
    ["from '../charts/EightPalaceDisk'", "from '../charts/EightPalaceDisk.jsx'"],
  ],
  zhaiduanSchool: [
    ["from '../zhaiduan'", "from '../zhaiduan.js'"],
    ["from '../fengshuiZhaiduanData'", "from '../fengshuiZhaiduanData.js'"],
    ["from '../fengshuiData'", "from '../fengshuiData.js'"],
    ["from '../fengshuiDuanyuData'", "from '../fengshuiDuanyuData.js'"],
    ["from '../charts/EightPalaceDisk'", "from '../charts/EightPalaceDisk.jsx'"],
  ],
};

const VENDORED = [
  ["components/fengshui/fengshuiEngine.js", "fengshuiEngine.js", false, [
    ["from '../../utils/zoomDomain'", "from './zoomDomain.js'"],
  ]],
  ["utils/zoomDomain.js", "zoomDomain.js", false, []],
  ["components/fengshui/fengshuiRichText.js", "fengshuiRichText.js", false, []],
  ["components/fengshui/LiqiWorkspace.js", "LiqiWorkspace.jsx", true, [
    ["from '../xq-ui'", "from './liqiXqUi.jsx'"],
    ["from '../../utils/shellZoom'", "from './shellZoom.js'"],
    ["from '../../utils/moduleAiSnapshot'", "from './moduleAiSnapshot.js'"],
    ["from './fengshuiRichText'", "from './fengshuiRichText.js'"],
    ["from './liqi/registry'", "from './liqi/registry.js'"],
    ...CHART_FILES.map((n) => [`from './charts/${n}'`, `from './charts/${n}.jsx'`]),
    ...LIQI_IMPORTS.map((n) => [`from './${n}'`, `from './${n}.js'`]),
  ]],
];

const writeVendoredFiles = () => {
  const files = {};
  fs.mkdirSync(path.join(OUT_DIR, "charts"), { recursive: true });
  fs.mkdirSync(path.join(OUT_DIR, "liqi"), { recursive: true });
  const entries = VENDORED.slice();
  for (const n of CHART_FILES) {
    entries.push([`components/fengshui/charts/${n}.js`, `charts/${n}.jsx`, true, CHART_SUBS[n]]);
  }
  entries.push(["components/fengshui/liqi/registry.js", "liqi/registry.js", false,
    LIQI_SCHOOL_FILES.map((n) => [`from './${n}'`, `from './${n}.jsx'`])]);
  for (const n of LIQI_SCHOOL_FILES) {
    entries.push([`components/fengshui/liqi/${n}.js`, `liqi/${n}.jsx`, true, LIQI_SCHOOL_SUBS[n]]);
  }
  for (const [source, destName, jsx, subs] of entries) {
    const originalBytes = readOriginal(source);
    const originalSha = sha256(originalBytes);
    let body = originalBytes.toString("utf8");
    const ops = [];
    for (const [from, to] of subs) {
      const n = occurrences(body, from);
      if (n < 1) throw new Error(`${destName}: 归一化目标未找到: ${from}`);
      body = body.split(from).join(to);
      ops.push({ op: "sub", from, to, count: n });
    }
    const header = [
      `${HEADER_BEGIN} 星阙原版逐字移植（Windows Horosa-Web）`,
      ` * 原版路径: ${source}`,
      ` * 原版 sha256: ${originalSha}`,
      ` * 归一化 ${ops.length} 处声明变更（import 路径${jsx ? " / 模块格式 .js→.jsx" : ""}），逐条见`,
      ` *   web/tests/fixtures/fengshui-engine-liqi-original-source-oracle.json（meta.files["${destName}"].normalizations）`,
      ` * 正文与原版逐字一致；还原校验: ${TEST_FILE}`,
      ` */`,
    ].join("\r\n") + "\r\n" + BODY_MARK;
    const vendored = header + body;
    fs.writeFileSync(path.join(OUT_DIR, destName), Buffer.from(vendored, "utf8"));
    files[destName] = {
      source,
      kind: jsx ? "jsx-normalized" : "js",
      originalSha256: originalSha,
      vendoredSha256: sha256(Buffer.from(vendored, "utf8")),
      moduleFormat: jsx ? "原 .js 含 JSX → 改名 .jsx（内容逐字节不变，仅模块格式改动）" : "原样 ESM",
      normalizations: ops,
    };
  }
  return files;
};

// ─────────────────────── ② 移动端 shim（自证，不冒充原版副本） ───────────────────────
const SHIM_SOURCES = {
  "liqiXqUi.jsx": `/* [vendored-fengshui · 移动端 shim] 原版 components/xq-ui 的组件子集（XQSelect / XQSegmented）。
 * 星阙移动端未随包 xq-ui（antd 主题包）；这两个控件在原版里只做受控选择/分段输入，
 * 这里以原生 select / button 组落地同一 API 面：options 数组（保留原值类型，如元运为 number）或
 * Option/OptGroup 子节点、onChange 传事件对象（与原版调用点 ev.target.value 契约一致）。
 * 不含任何排盘/断事逻辑。**移动端实现，不是原版逐字副本。**
 */
import React from 'react';

export function XQSelect({ value, options, children, onChange, dropdownMatchSelectWidth, style, size, className, ...rest }) {
	const opts = Array.isArray(options) ? options : null;
	const handle = (ev) => {
		if (!onChange) { return; }
		const raw = ev.target.value;
		const hit = opts ? opts.find((o)=>String(o.value) === raw) : null;
		onChange({ target: { value: hit ? hit.value : raw } });
	};
	return (
		<select className={className} style={style} value={value === undefined || value === null ? '' : String(value)} onChange={handle} {...rest}>
			{opts ? opts.map((o)=><option key={String(o.value)} value={String(o.value)}>{o.label}</option>) : children}
		</select>
	);
}
XQSelect.Option = function XQSelectOption({ value, children }) { return <option value={value}>{children}</option>; };
XQSelect.OptGroup = function XQSelectOptGroup({ label, children }) { return <optgroup label={label}>{children}</optgroup>; };

export function XQSegmented({ value, options, onChange, className, style, size }) {
	return (
		<span className={className} style={style}>
			{(options || []).map((o)=>(
				<button key={String(o.value)} type="button" aria-pressed={o.value === value}
					style={{ fontWeight: o.value === value ? 600 : 400 }}
					onClick={()=>onChange && onChange({ target: { value: o.value } })}>{o.label}</button>
			))}
		</span>
	);
}
`,
  "shellZoom.js": `/* [vendored-fengshui · 移动端 shim] 原版 utils/shellZoom 的 getLayoutViewportHeight（布局视口高）。
 * 原版经 zoomDomain.measureLayoutViewport 实测 fixed inset:0 元素的布局高（CSS zoom 下 vh 不可靠）；
 * 移动端同法实测，量不到（未布局/SSR）回落 window.innerHeight。**移动端实现，不是原版逐字副本。**
 */
export function getLayoutViewportHeight() {
	try {
		const el = document.createElement('div');
		el.setAttribute('aria-hidden', 'true');
		el.style.cssText = 'position:fixed;left:0;top:0;right:0;bottom:0;visibility:hidden;pointer-events:none';
		document.body.appendChild(el);
		const h = el.offsetHeight;
		document.body.removeChild(el);
		if (h > 0) { return h; }
	} catch (e) { /* 走回落 */ }
	try { return Math.round(window.innerHeight) || 0; } catch (e) { return 0; }
}
`,
  "moduleAiSnapshot.js": `/* [vendored-fengshui · 移动端 shim] 原版 utils/moduleAiSnapshot 的模块快照存储（save/load）。
 * 原版把各技法的 AI 快照文本按模块键留存供 AI 导出读取；移动端由 web/src/ai/snapshotRegistry.ts
 * 承担同一角色 → 本 shim 在内存留文本（loadModuleAISnapshot 返回 { content, meta, savedAt }），
 * 并额外提供 subscribeModuleAISnapshot 订阅口供移动端面板把文本桥进快照注册表。
 * **移动端实现，不是原版逐字副本。**
 */
const store = new Map();
const listeners = new Set();
const emit = (key) => { listeners.forEach((cb)=>{ try { cb(key, store.get(key) || null); } catch (e) { /* noop */ } }); };

export function saveModuleAISnapshot(moduleKey, content, meta) {
	store.set(moduleKey, { content, meta: meta || null, savedAt: Date.now() });
	emit(moduleKey);
}
export function loadModuleAISnapshot(moduleKey) {
	return store.get(moduleKey) || null;
}
export function clearModuleAISnapshot(moduleKey) {
	store.delete(moduleKey);
	emit(moduleKey);
}
export function subscribeModuleAISnapshot(cb) {
	listeners.add(cb);
	return ()=>listeners.delete(cb);
}
`,
};

const writeShims = () => {
  const shims = {};
  for (const [name, text] of Object.entries(SHIM_SOURCES)) {
    fs.writeFileSync(path.join(OUT_DIR, name), Buffer.from(text, "utf8"));
    shims[name] = {
      source: null,
      kind: "mobile-shim",
      originalSha256: null,
      sha256: sha256(Buffer.from(text, "utf8")),
      note: "移动端实现（原版依赖 antd/xq-ui 主题包与桌面壳工具未随包）；不冒充原版逐字副本。",
    };
  }
  return shims;
};

// ─────────────────────── ④ 盘面皮肤 PNG 逐字节随包 ───────────────────────
const writeSkinAssets = () => {
  fs.mkdirSync(SKINS_OUT, { recursive: true });
  const out = {};
  for (const name of ["naqi-luopan.png", "bagua-24.png"]) {
    const bytes = fs.readFileSync(path.join(PUBLIC, "fengshui", "skins", name));
    fs.writeFileSync(path.join(SKINS_OUT, name), bytes);
    out[name] = {
      source: `public/fengshui/skins/${name}`,
      sha256: sha256(bytes),
      bytes: bytes.length,
      note: "原版盘面皮肤底图，逐字节随包（引擎 DISK_SKINS 以 /fengshui/skins/<name> 绝对路径加载）。",
    };
  }
  return out;
};

// ─────────────────────── ③ 原版直执行：esbuild harness ───────────────────────
const stubSource = (key) => {
  if (key.endsWith("xq-ui")) {
    return "export const XQSelect = () => null; XQSelect.Option = () => null; XQSelect.OptGroup = () => null;\nexport const XQSegmented = () => null;\n";
  }
  if (key.endsWith("utils/shellZoom")) {
    return "export function getLayoutViewportHeight(){ return 800; }\nexport function getLayoutViewportWidth(){ return 1200; }\n";
  }
  if (key.endsWith("utils/moduleAiSnapshot")) {
    return "export function saveModuleAISnapshot(){}\nexport function loadModuleAISnapshot(){ return null; }\n";
  }
  throw new Error("harness 未知 shim: " + key);
};

async function bundleOriginal(entrySource, entryName) {
  const plugin = {
    name: "fengshui-original-harness",
    setup(build) {
      build.onResolve({ filter: /(^|\/)(xq-ui|shellZoom|moduleAiSnapshot)$/ }, (args) => {
        if (args.path.endsWith("xq-ui") || args.path.includes("utils/shellZoom") || args.path.includes("utils/moduleAiSnapshot")) {
          return { path: args.path, namespace: "fengshuistub" };
        }
        return undefined;
      });
      build.onResolve({ filter: /utils\/(shellZoom|moduleAiSnapshot)$/ }, (args) => ({ path: args.path, namespace: "fengshuistub" }));
      build.onLoad({ filter: /.*/, namespace: "fengshuistub" }, (args) => ({ contents: stubSource(args.path), loader: "js" }));
      // 原版含 JSX 的 .js（LiqiWorkspace / charts/* / liqi/*School）按 jsx 解析（正文未改动；其余 .js 默认 loader）。
      build.onLoad({ filter: /[\\/](LiqiWorkspace\.js|[^\\/]+School\.js|charts[\\/][^\\/]+\.js|liqi[\\/][^\\/]+\.js)$/ }, (args) => ({
        contents: fs.readFileSync(args.path, "utf8"), loader: "jsx",
      }));
    },
  };
  const bundle = await esbuild.build({
    stdin: { contents: entrySource, resolveDir: SRC, sourcefile: entryName, loader: "jsx" },
    bundle: true, write: false, platform: "node", format: "cjs", target: "node20",
    nodePaths: [path.join(repoRoot, "web", "node_modules")],
    logLevel: "warning", plugins: [plugin],
  });
  const outPath = path.join(repoRoot, "scripts", `__${entryName}.cjs`);
  const mod = new Module(outPath);
  mod.filename = outPath;
  mod.paths = module.paths;
  mod._compile(bundle.outputFiles[0].text, outPath);
  return mod.exports;
}

async function loadOriginalEngine() {
  const entry = [
    "import FengShuiEngine, { MARKER_TYPES, BAGUA_MARKER_TYPES, DISK_SKINS, SECTORS } from './components/fengshui/fengshuiEngine.js';",
    "export { FengShuiEngine, MARKER_TYPES, BAGUA_MARKER_TYPES, DISK_SKINS, SECTORS };",
  ].join("\n");
  const mod = await bundleOriginal(entry, "fengshuiEngineOriginal");
  if (typeof mod.FengShuiEngine !== "function") throw new Error("原版引擎未能执行");
  return mod;
}

async function loadOriginalLiqi() {
  const entry = [
    "import LiqiWorkspace, { buildSnapshot, luopanReading, zuoShanYearCheck, SCHOOL_CN } from './components/fengshui/LiqiWorkspace.js';",
    "import * as xuankong from './components/fengshui/xuankong.js';",
    "import * as xuankongLiufa from './components/fengshui/xuankongLiufa.js';",
    "import * as mingli from './components/fengshui/mingli.js';",
    "import * as sanhe from './components/fengshui/sanhe.js';",
    "import * as zibai from './components/fengshui/zibai.js';",
    "import * as qiankun from './components/fengshui/qiankun.js';",
    "import * as bazhai from './components/fengshui/bazhai.js';",
    "import * as jinsuo from './components/fengshui/jinsuo.js';",
    "import * as fuxing from './components/fengshui/fuxing.js';",
    "import * as jingyin from './components/fengshui/jingyin.js';",
    "import * as dagua from './components/fengshui/dagua.js';",
    "import * as xingshi from './components/fengshui/xingshi.js';",
    "import * as zeri from './components/fengshui/zeri.js';",
    "import * as fengshuiData from './components/fengshui/fengshuiData.js';",
    "export { LiqiWorkspace, buildSnapshot, luopanReading, zuoShanYearCheck, SCHOOL_CN, xuankong, xuankongLiufa, mingli, sanhe, zibai, qiankun, bazhai, jinsuo, fuxing, jingyin, dagua, xingshi, zeri, fengshuiData };",
  ].join("\n");
  return bundleOriginal(entry, "fengshuiLiqiOriginal");
}

// ─────────────────────── ③a 引擎场景金标 ───────────────────────
const originalConst = (file, k) => {
  const content = fs.readFileSync(path.join(SRC, file.split("/").join(path.sep)), "utf8");
  const match = content.match(new RegExp("const " + k + " = ([\\s\\S]*?);\\r?\\n"));
  if (!match) throw new Error("source constant " + file + "/" + k + " signature changed");
  return Function("return (" + match[1] + ")")();
};

const NAQI_MARKERS = [
  { id: "door", mode: "naqi", type: "entryDoor", label: "入户门", short: "门", category: "wind", color: "#c34f3a", x: 300, y: 520 },
  { id: "window", mode: "naqi", type: "window", label: "窗户", short: "窗", category: "wind", color: "#b05445", x: 80, y: 300 },
  { id: "bed", mode: "naqi", type: "bed", label: "床", short: "床", category: "wind", color: "#a8615e", x: 300, y: 100 },
  { id: "stove", mode: "naqi", type: "stove", label: "灶台", short: "灶", category: "wind", color: "#d26a4e", x: 520, y: 300, facingAngle: 200 },
  { id: "sink", mode: "naqi", type: "sink", label: "水槽", short: "槽", category: "water", color: "#2b5ea0", x: 540, y: 320 },
  { id: "toilet", mode: "naqi", type: "toilet", label: "马桶", short: "厕", category: "water", color: "#2f5c88", x: 80, y: 80 },
  { id: "bath", mode: "naqi", type: "bathroom", label: "卫生间", short: "卫", category: "water", color: "#275783", x: 100, y: 520 },
  { id: "sofa", mode: "naqi", type: "sofa", label: "沙发", short: "沙", category: "wind", color: "#b76b58", x: 520, y: 520 },
  { id: "custom", mode: "naqi", type: "custom", label: "自定义", short: "标", category: "neutral", color: "#6b655a", x: 300, y: 300 },
  { id: "near", mode: "naqi", type: "drain", label: "下水管", short: "管", category: "water", color: "#2a5a93", x: 301.2, y: 300 },
];
const BAGUA_MARKERS = [
  { id: "m-fu", mode: "bagua", type: "m-fu", label: "父", short: "父", kind: "member", role: "父", benmingGua: "乾", feature: null, color: "#b5793a", x: 300, y: 100 },
  { id: "m-mu", mode: "bagua", type: "m-mu", label: "母", short: "母", kind: "member", role: "母", benmingGua: "坤", feature: null, color: "#c06aa0", x: 150, y: 450 },
  { id: "m-zhangzi", mode: "bagua", type: "m-zhangzi", label: "长子", short: "长子", kind: "member", role: "长子", benmingGua: "震", feature: null, color: "#3f8a6a", x: 500, y: 300 },
  { id: "m-cizi", mode: "bagua", type: "m-cizi", label: "次子", short: "次子", kind: "member", role: "次子", benmingGua: "坎", feature: null, color: "#3a6e9c", x: 300, y: 100.5 },
  { id: "m-sanzi", mode: "bagua", type: "m-sanzi", label: "三子", short: "三子", kind: "member", role: "三子", benmingGua: "艮", feature: null, color: "#6b8a3f", x: 450, y: 150 },
  { id: "m-zhangnv", mode: "bagua", type: "m-zhangnv", label: "长女", short: "长女", kind: "member", role: "长女", benmingGua: "巽", feature: null, color: "#1497a8", x: 450, y: 450 },
  { id: "m-cinv", mode: "bagua", type: "m-cinv", label: "次女", short: "次女", kind: "member", role: "次女", benmingGua: "离", feature: null, color: "#c0603a", x: 300, y: 500 },
  { id: "m-sannv", mode: "bagua", type: "m-sannv", label: "三女", short: "三女", kind: "member", role: "三女", benmingGua: "兑", feature: null, color: "#9a5aa0", x: 100, y: 300 },
  { id: "f-kitchen", mode: "bagua", type: "f-kitchen", label: "厨房灶", short: "灶", kind: "feature", role: null, benmingGua: null, feature: "kitchen", color: "#cf1322", x: 400, y: 100 },
  { id: "f-toilet", mode: "bagua", type: "f-toilet", label: "厕所", short: "厕", kind: "feature", role: null, benmingGua: null, feature: "toilet", color: "#8b5e3c", x: 200, y: 500 },
  { id: "f-living", mode: "bagua", type: "f-living", label: "客厅", short: "厅", kind: "feature", role: null, benmingGua: null, feature: "living", color: "#6b8aa0", x: 500, y: 500 },
  { id: "f-door", mode: "bagua", type: "f-door", label: "大门", short: "门", kind: "feature", role: null, benmingGua: null, feature: "door", color: "#c0883a", x: 150, y: 150 },
];
const GRID = [50, 150, 300, 450, 550];
const QUERY_POINTS = GRID.flatMap((x) => GRID.map((y) => [x, y]));

const scenario = (over) => ({
  techMode: "naqi",
  rect: { x: 0, y: 0, w: 600, h: 600, rotation: 0, active: true },
  unitAzimuth: 58.5,
  doorImageAngle: 120,
  periodMode: "current",
  diskCenterMode: "house",
  customCenter: null,
  selectedMarkerId: null,
  markers: NAQI_MARKERS,
  baguaOrient: null,
  queryPoints: QUERY_POINTS,
  snapSamples: [],
  ...over,
});

const ENGINE_SCENARIOS = [
  scenario({ name: "naqi-house-current" }),
  scenario({
    name: "naqi-door-center-reversed",
    periodMode: "reversed",
    diskCenterMode: "door",
    markers: [
      { id: "door", mode: "naqi", type: "entryDoor", label: "入户门", short: "门", category: "wind", color: "#c34f3a", x: 300, y: 300 },
      { id: "bed", mode: "naqi", type: "bed", label: "床", short: "床", category: "wind", color: "#a8615e", x: 300, y: 100 },
      { id: "toilet", mode: "naqi", type: "toilet", label: "马桶", short: "厕", category: "water", color: "#2f5c88", x: 300, y: 500 },
      { id: "bath", mode: "naqi", type: "bathroom", label: "卫生间", short: "卫", category: "water", color: "#275783", x: 100, y: 300 },
      { id: "sink", mode: "naqi", type: "sink", label: "水槽", short: "槽", category: "water", color: "#2b5ea0", x: 500, y: 300, },
    ],
  }),
  scenario({
    name: "naqi-marker-probe",
    diskCenterMode: "marker",
    selectedMarkerId: "bed",
    unitAzimuth: 0,
    doorImageAngle: 15,
    markers: [
      { id: "bed", mode: "naqi", type: "bed", label: "床", short: "床", category: "wind", color: "#a8615e", x: 300, y: 300 },
      { id: "desk", mode: "naqi", type: "desk", label: "书桌", short: "桌", category: "wind", color: "#9e5a6a", x: 500, y: 300 },
      { id: "sofa", mode: "naqi", type: "sofa", label: "沙发", short: "沙", category: "wind", color: "#b76b58", x: 100, y: 300 },
      { id: "stove", mode: "naqi", type: "stove", label: "灶台", short: "灶", category: "wind", color: "#d26a4e", x: 400, y: 300, facingAngle: 180 },
      { id: "sink", mode: "naqi", type: "sink", label: "水槽", short: "槽", category: "water", color: "#2b5ea0", x: 420, y: 300 },
      { id: "window", mode: "naqi", type: "window", label: "窗户", short: "窗", category: "wind", color: "#b05445", x: 300, y: 100 },
      { id: "door", mode: "naqi", type: "entryDoor", label: "入户门", short: "门", category: "wind", color: "#c34f3a", x: 300, y: 500 },
    ],
  }),
  scenario({
    name: "naqi-custom-rotated",
    rect: { x: 0, y: 0, w: 600, h: 600, rotation: 30, active: true },
    diskCenterMode: "custom",
    customCenter: { x: 150, y: 150 },
    unitAzimuth: 0,
    doorImageAngle: 0,
    markers: NAQI_MARKERS,
    snapSamples: [[300, 300], [303, 301], [303, 250], [150, 148], [450, 452], [10, 590]],
  }),
  scenario({
    name: "naqi-dragontiger",
    unitAzimuth: 170,
    doorImageAngle: 350,
    markers: [
      { id: "stove", mode: "naqi", type: "stove", label: "灶台", short: "灶", category: "wind", color: "#d26a4e", x: 300, y: 520, facingAngle: 90 },
      { id: "sink", mode: "naqi", type: "sink", label: "水槽", short: "槽", category: "water", color: "#2b5ea0", x: 330, y: 520 },
      { id: "door", mode: "naqi", type: "entryDoor", label: "入户门", short: "门", category: "wind", color: "#c34f3a", x: 300, y: 80 },
    ],
  }),
  scenario({
    name: "naqi-inactive-rect",
    rect: { x: 0, y: 0, w: 0, h: 0, rotation: 0, active: false },
  }),
  scenario({
    name: "bagua-members",
    techMode: "bagua",
    baguaOrient: 0,
    markers: BAGUA_MARKERS,
  }),
  scenario({
    name: "bagua-rotated",
    techMode: "bagua",
    baguaOrient: 33.5,
    markers: BAGUA_MARKERS,
  }),
  scenario({
    name: "bagua-inactive-rect",
    techMode: "bagua",
    baguaOrient: 120,
    rect: { x: 0, y: 0, w: 0, h: 0, rotation: 0, active: false },
  }),
];

const seedEngine = (Engine, sc) => {
  const eng = Object.create(Engine.prototype);
  eng.scale = 1;
  eng.viewScale = 1;
  eng.viewOffset = { x: 0, y: 0 };
  eng.rect = { ...sc.rect };
  eng.unitAzimuth = sc.unitAzimuth;
  eng.doorImageAngle = sc.doorImageAngle;
  eng.periodMode = sc.periodMode;
  eng.diskCenterMode = sc.diskCenterMode;
  eng.customCenter = sc.customCenter ? { ...sc.customCenter } : null;
  eng.selectedMarkerId = sc.selectedMarkerId;
  eng.markers = sc.markers.map((m) => ({ ...m }));
  eng.snapEnabled = true;
  eng.techMode = sc.techMode;
  eng.baguaOrient = sc.baguaOrient;
  eng.diskSkin = "draw";
  eng.globalAlpha = 0.3;
  eng.diskScale = 1;
  return eng;
};

const normalizeSnapshotText = (text) => text.replace(/^生成时间：.*$/m, "生成时间：__normalized__");

const recordEngineScenario = (Engine, sc) => {
  const eng = seedEngine(Engine, sc);
  const naqi = sc.techMode !== "bagua";
  const neiju = eng.buildNeijuGeoInput();
  const snapped = (sc.snapSamples || []).map(([x, y]) => {
    const p = eng.snapPointToRect({ x, y });
    return [p.x, p.y];
  });
  return {
    ...sc,
    expected: {
      sectorAtPoints: (sc.queryPoints || []).map(([x, y]) => {
        const s = eng.getSectorForPoint({ x, y });
        return s ? s.num : null;
      }),
      gongAtPoints: neiju ? (sc.queryPoints || []).map(([x, y]) => neiju.gongAt(x, y)) : null,
      markerEvaluations: sc.markers.map((m) => jsonStable(eng.evaluateMarker(m))),
      naqi: naqi ? jsonStable(eng.buildNaqiAnalysis()) : null,
      bagua: naqi ? null : jsonStable(eng.buildBaguaAnalysis()),
      neiju: jsonStable(neiju),
      naqiText: naqi ? normalizeSnapshotText(eng.buildNaqiSnapshotText()) : null,
      baguaText: naqi ? null : normalizeSnapshotText(eng.buildBaguaSnapshotText()),
      report: jsonStable(eng.reportSections()),
      snapped,
    },
  };
};

// ─────────────────────── ③b 理气工作台金标 ───────────────────────
const LIQI_ENGINE_CASES = [
  ["xuankong", "xuankong", [9, "午", { year: 2026, tiVariant: "shen", yinYangZhai: "yang", school: "shen", jianBoundary: 3, wuHuangSplit: "xiagua", shousha: {}, jian: false }]],
  ["sanhe", "sanhe", [{ shuiKou: "戌", waterFlow: "leftToRight", xiangFaType: "", zuoDeg: "", sands: {}, boshaVariant: "shuangshan", zuoShanForBosha: "子", laiLong: "" }]],
  ["zibai", "zibai", [{ year: 2026 }]],
  ["bazhai", "bazhai", [{ zuoGua: "坎", ming: { year: 1990, isMale: true }, mode: "zhai", zhaiType: "jing", faMai: "zuoshan", lunMing: true, yun: 9 }]],
  ["qiankun", "qiankun", [{ zuoGua: "乾", waters: {} }]],
  ["jinsuo", "jinsuo", [{ sectors: {}, yun: 9, year: 2026, shans: null, xings: {} }]],
  ["fuxing", "fuxing", [{ benGua: "坎", qiFrom: "xiang", waters: {} }]],
  ["jingyin", "jingyin", [{ long: "乾", xiang: "甲", water: "坤" }]],
  ["dagua", "dagua", [{ xiangLower: "乾", xiangUpper: "乾", yun: 9, yunScheme: "struct", chouYao: 0, year: 2026, showDeep: false, longLower: "", longUpper: "" }]],
  ["xingshi", "xingshi", [{ longSheng: true, longStar: "", boHuan: false, guoXiaGood: false, xueType: "", dingXue: "", zhengXue: [], daoZhang: "", shaYouQing: null, guiSha: [], xiongSha: [], shuiCheng: "", laiShuiKai: false, quShuiGuan: false, xiangChaoJi: false, xiangChongSha: false }]],
  ["liufa", "xuankongLiufa", [{ yun: 9, zuoShan: "子", xiangShan: "午", year: 2026 }]],
  ["mingli", "mingli", [{ mingYear: 1990, isMale: true, zhaiZuoGua: "坎" }]],
];
const LIQI_REGISTRY_CASES = [
  ["daxuankong", { zuoShan: "子", yun: 9, wuYunHalf: "first", zhaiType: "yang", envs: {}, year: 2026 }, null],
  ["shuilong", { dixing: "平原", pingGangJianShui: true, ji: "支龙", xuanwu: "rao", chanRao: 1, huanbao: 1, zhuanzhe: 0 }, null],
  ["huasha", { xiangShan: "子", yun: 9, year: 2026, zhaiType: "yang", wuYunHalf: undefined, xingSha: [] }, null],
  ["zhaiduan", { xiangShan: "子", yun: 9, isCity: true, waiJu: {}, qiaoGong: 0, neiJu: {}, xiongGe: [], neiXiong: {}, year: 2026 }, null],
];

const run = async () => {
  if (!fs.existsSync(SRC)) throw new Error(`原版源码目录未找到: ${SRC}`);
  const files = writeVendoredFiles();
  const shims = writeShims();
  const skinAssets = writeSkinAssets();
  console.log(`已写出 ${Object.keys(files).length} 个 vendored 文件 + ${Object.keys(shims).length} 个 shim + ${Object.keys(skinAssets).length} 个皮肤资产`);

  globalThis.localStorage = globalThis.localStorage || {
    getItem: () => null, setItem: () => {}, removeItem: () => {}, clear: () => {}, key: () => null, length: 0,
  };

  const EngineMod = await loadOriginalEngine();
  const engineScenarios = ENGINE_SCENARIOS.map((sc) => recordEngineScenario(EngineMod.FengShuiEngine, sc));
  const errors = engineScenarios.filter((s) => (s.techMode === "naqi"
    ? (!s.expected.naqi || !s.expected.naqiText || s.expected.bagua)
    : (!s.expected.bagua || !s.expected.baguaText || s.expected.naqi)));
  if (errors.length) throw new Error("引擎金标出现空产物: " + errors.map((e) => e.name).join(","));
  console.log(`引擎金标：${engineScenarios.length} 个场景（含扇区网格 ${QUERY_POINTS.length} 点）`);

  const LiqiMod = await loadOriginalLiqi();
  const engineFns = {
    xuankong: LiqiMod.xuankong.xuankong,
    sanhe: LiqiMod.sanhe.sanhe,
    zibai: LiqiMod.zibai.zibai,
    bazhai: LiqiMod.bazhai.bazhai,
    qiankun: LiqiMod.qiankun.qiankun,
    jinsuo: LiqiMod.jinsuo.jinsuo,
    fuxing: LiqiMod.fuxing.fuxing,
    jingyin: LiqiMod.jingyin.jingyin,
    dagua: LiqiMod.dagua.dagua,
    xingshi: LiqiMod.xingshi.xingshi,
    xuankongLiufa: LiqiMod.xuankongLiufa.xuankongLiufa,
    mingli: LiqiMod.mingli.mingli,
  };
  const liqiSnapshotCases = [];
  for (const [school, method, args] of LIQI_ENGINE_CASES) {
    const fn = engineFns[method];
    if (typeof fn !== "function") throw new Error(`原版缺少导出 ${method}`);
    const result = fn(...args);
    if (!result || result.available === false) throw new Error(`${school} 金标输入不可用`);
    liqiSnapshotCases.push({ school, kind: "engine", method, args, expected: LiqiMod.buildSnapshot(school, result) });
  }
  // 择日：组合同源对象（与 LiqiWorkspace 组件 zeri 分支同一构造）。
  {
    const yg = LiqiMod.zeri.yearGods(2026);
    const result = {
      available: true, isZeri: true, yg,
      course: LiqiMod.zeri.dayCourse(2026, 5, 18),
      zaoming: LiqiMod.zeri.zaoMing({ zuoShan: "子", y: 2026, m: 5, d: 18 }),
      zuoShan: "子",
      zuoShanCheck: LiqiMod.zuoShanYearCheck("子", yg),
    };
    liqiSnapshotCases.push({
      school: "zeri", kind: "zeri",
      args: jsonStable({ year: 2026, m: 5, d: 18, zuoShan: "子" }),
      expected: LiqiMod.buildSnapshot("zeri", result),
    });
  }
  // 综合罗经：luopanReading + reading 驱动的快照。
  const luopanInput = {
    deg: 172.5, layers: jsonStable(LiqiMod.fengshuiData.LUOPAN_DEFAULT_LAYERS), zuoShan: "子", xiangShan: "午",
    panType: "zonghe", jianShan: "", jianDeg: 0, jianSchool: "xuankong", city: "", trueDeg: "", decSource: "book",
    isDanyuan: false, hasWater: null, hasMingtang: null, mingtangDominant: null,
    fourSidesSimilar: null, innerOuterMatch: null, outerStrong: null,
  };
  const luopanReadingCase = {
    input: luopanInput,
    expectedReading: jsonStable(LiqiMod.luopanReading(luopanInput)),
    zuoShanYearCases: ["子", "午", "乾", "艮"].map((s) => [s, jsonStable(LiqiMod.zeri.yearGods(2026)), jsonStable(LiqiMod.zuoShanYearCheck(s, LiqiMod.zeri.yearGods(2026)))]),
  };
  liqiSnapshotCases.push({ school: "luopan", kind: "luopan", args: [luopanInput], expected: LiqiMod.buildSnapshot("luopan", LiqiMod.luopanReading(luopanInput)) });
  // registry 四派（geo=null：无画布时「未判」路径）。
  const registrySchools = {};
  const { LIQI_SCHOOL_IMPL, implOf: implOfOriginal } = await loadOriginalRegistry();
  for (const [school, params, geo] of LIQI_REGISTRY_CASES) {
    const impl = implOfOriginal(school);
    if (!impl) throw new Error(`原版 registry 缺 ${school}`);
    registrySchools[school] = { defaultsKeys: Object.keys(impl.defaults).sort() };
    const result = impl.compute({ ...impl.defaults, ...(params || {}) }, { geo });
    liqiSnapshotCases.push({ school, kind: "registry", params: jsonStable(params), geo: null, expected: LiqiMod.buildSnapshot(school, result) });
  }

  // 综合罗经 reading 金标中 layers 必须来自原版 fengshuiData（测试端以其校验输入可复现）。
  const LUOPAN_DEFAULT_LAYERS = jsonStable(LiqiMod.fengshuiData.LUOPAN_DEFAULT_LAYERS);

  const uiConstants = {
    LIQI_SCHOOLS: originalConst("components/fengshui/FengShuiMain.js", "LIQI_SCHOOLS"),
    SCHOOL_GROUPS: originalConst("components/fengshui/FengShuiMain.js", "SCHOOL_GROUPS"),
    MODE_OPTIONS: originalConst("components/fengshui/FengShuiMain.js", "MODE_OPTIONS"),
    TIPS: originalConst("components/fengshui/FengShuiMain.js", "TIPS"),
    BAGUA_TIPS: originalConst("components/fengshui/FengShuiMain.js", "BAGUA_TIPS"),
    MEMBER_RULE: originalConst("components/fengshui/FengShuiMain.js", "MEMBER_RULE"),
    BAGUA_METHODS: originalConst("components/fengshui/FengShuiMain.js", "BAGUA_METHODS"),
    FILTERS: originalConst("components/fengshui/FengShuiMain.js", "FILTERS"),
    CENTER_OPTIONS: originalConst("components/fengshui/FengShuiMain.js", "CENTER_OPTIONS"),
    PERIOD_OPTIONS: originalConst("components/fengshui/FengShuiMain.js", "PERIOD_OPTIONS"),
    TAG_LABEL: originalConst("components/fengshui/FengShuiMain.js", "TAG_LABEL"),
  };

  const payload = {
    schema: "horosa.fengshui-engine-liqi-original-source-oracle/1",
    meta: {
      basis: "原版 astrostudyui/src 未改动 fengshuiEngine.js / LiqiWorkspace.js（含 charts、liqi 子目录）经 esbuild 独立执行；"
        + "UI 依赖（xq-ui/shellZoom/moduleAiSnapshot）以最小 stub 暴露同 API 面，未改动原版文件。",
      originalRoot: "Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c/astrostudyui/src",
      headerBegin: HEADER_BEGIN,
      bodyMark: BODY_MARK,
      files,
      shims,
      skinAssets,
      engineConstants: {
        MARKER_TYPES: jsonStable(EngineMod.MARKER_TYPES),
        BAGUA_MARKER_TYPES: jsonStable(EngineMod.BAGUA_MARKER_TYPES),
        DISK_SKINS: jsonStable(EngineMod.DISK_SKINS),
        SECTORS: jsonStable(EngineMod.SECTORS),
        ADVICE: originalConst("components/fengshui/fengshuiEngine.js", "ADVICE"),
        TIPS: originalConst("components/fengshui/fengshuiEngine.js", "TIPS"),
      },
      luopanDefaultLayers: LUOPAN_DEFAULT_LAYERS,
      schoolCn: jsonStable(LiqiMod.SCHOOL_CN),
      registrySchools,
      uiConstants,
      counts: {
        fileCount: Object.keys(files).length,
        scenarioCount: engineScenarios.length,
        liqiCaseCount: liqiSnapshotCases.length,
      },
    },
    engineScenarios,
    liqiSnapshotCases,
    luopanReadingCase,
  };
  fs.mkdirSync(path.dirname(FIXTURE), { recursive: true });
  fs.writeFileSync(FIXTURE, JSON.stringify(payload) + "\n");
  const kb = (fs.statSync(FIXTURE).size / 1024).toFixed(0);
  console.log(`已写出 ${FIXTURE}（${kb} KB）：${engineScenarios.length} 场景 / ${liqiSnapshotCases.length} 理气快照金标`);

  async function loadOriginalRegistry() {
    const entry = [
      "export * from './components/fengshui/liqi/registry.js';",
      "import { implOf } from './components/fengshui/liqi/registry.js';",
      "import LIQI_SCHOOL_IMPL from './components/fengshui/liqi/registry.js';",
      "export { implOf, LIQI_SCHOOL_IMPL };",
    ].join("\n");
    return bundleOriginal(entry, "fengshuiLiqiRegistryOriginal");
  }
};

run().catch((error) => { console.error(error && error.stack ? error.stack : error); process.exit(1); });
