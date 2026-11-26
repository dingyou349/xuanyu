// 占星地图 / ACG（astrocartography）整技法移植：vendored 文件生成 + 原版金标冻结。
//
// 原版链路（星阙 Windows astrostudyui）：
//   components/acg/{AstroAcg,AcgD3Map,AcgCompassDial,AcgPointPanel,AcgReferencePanel,AstroLinesSelector,AcgHelper}.js
//     → components/acg/interpretations.zh.js（各线解读文案）+ components/acg/world.geo.json（世界底图）
//     → utils/{acgSnapshot,zoomDomain,chartDrawGuard,appearance,safeStorage,pageSettingsStore}.js
//     → components/astro/AstroHelper.js（convertLatStrToDegree / convertLonStrToDegree，逐字提取）
//     → constants/{AstroConst,AstroText}.js（已由 astroClassical 批次逐字随包，本脚本复用其路径）
//
// 【线数据来源 · 关键事实】ACG 行星线（上升/下降/天顶/天底四线、地理参考线、parans…）**不是前端计算**：
//   原版前端 AstroAcg 请求 `${ServerRoot}/location/acg` → astrostudysrv AcgController → AstroHelper.getAcg
//   → Python astropy/astrostudy/acg/ACGraph.py（flatlib + Swiss Ephemeris）→ 响应 jsonpickle 回前端渲染。
//   本仓未移植该 Python/Rust 引擎 → 移动端面板一律 fail-closed 显式「未取数」，绝不以近似算法冒充。
//   本脚本因此分两段冻结金标：
//     ① JS 段（esbuild 执行**未改动原版文件**）：图面纯函数（splitAtDateline / buildCurveLUT / lineVisible /
//        投影 / GeoJSON path / 线选集 / settings schema / 解读表 / CCG 参数 / 快照文本…）；
//     ② Python 段（python 直接 import **未改动原版 ACGraph.py**）：≥200 组出生时刻 × 经纬度 × 黄道制的
//        真实线数值（mc/ic 经度、asc/desc 纬度序列、geo 参考线），供面板测试以真实数值渲染。
//
// 运行：node scripts/generate-acg-oracle.cjs
// 产出：① web/src/platform/acg/*（vendored 逐字副本 + 移动端 shim + 生成期元数据）
//      ② web/tests/fixtures/acg-original-source-oracle.json（sha256 + JS 金标 + Python 线数据金标）
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const Module = require("node:module");
const { spawnSync } = require("node:child_process");
const esbuild = require("../web/node_modules/esbuild");

const repoRoot = path.join(__dirname, "..");
const wsRoot = path.join(
  process.env.USERPROFILE,
  "Desktop",
  "Horosa",
  "Horosa-Web-App-comprehensively-improved-Windows",
  "local",
  "workspace",
  "Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c",
);
const SRC = path.join(wsRoot, "astrostudyui", "src");
const ASTROPY = path.join(wsRoot, "astropy");
const OUT_DIR = path.join(repoRoot, "web", "src", "platform", "acg");
const FIXTURE = path.join(repoRoot, "web", "tests", "fixtures", "acg-original-source-oracle.json");

const sha256 = (buf) => crypto.createHash("sha256").update(buf).digest("hex");
const HEADER_BEGIN = "/* [vendored-acg]";
const BODY_MARK = "// ── vendored-body-begin ──\r\n";
const TEST_FILE = "web/tests/acg-original-source-parity.test.ts";

const readOriginal = (rel) => fs.readFileSync(path.join(SRC, rel.split("/").join(path.sep)));
const occurrences = (text, needle) => {
  if (!needle) return 0;
  let n = 0;
  let at = text.indexOf(needle);
  while (at >= 0) { n += 1; at = text.indexOf(needle, at + needle.length); }
  return n;
};

// ─────────────────────── ① 整文件 vendored：仅改写 import 说明符 ───────────────────────
// 展平到 platform/acg/ 后：同目录引用一律 './X.js(x)'；AstroConst/AstroText 走已随包的 astroClassical 副本。
// 含 JSX 的文件扩展名 .js → .jsx（模块格式改动，正文逐字节不变；仓库内既有先例 LRSanChuanRelationMini.jsx）。
const ASTRO_CONST = "../../renderers/astroClassical/astroConst.js";
const ASTRO_TEXT = "../../renderers/astroClassical/astroText.js";
const VENDORED = [
  ["components/acg/AstroAcg.js", "AstroAcg.jsx", true, [
    ["from 'antd'", "from './antd.jsx'"],
    ["from 'moment'", "from './moment.js'"],
    ["from './AcgD3Map'", "from './AcgD3Map.jsx'"],
    ["from './AcgCompassDial'", "from './AcgCompassDial.jsx'"],
    ["from './AcgPointPanel'", "from './AcgPointPanel.jsx'"],
    ["from './AcgReferencePanel'", "from './AcgReferencePanel.jsx'"],
    ["from './AcgHelper'", "from './AcgHelper.js'"],
    ["from './AstroLinesSelector'", "from './AstroLinesSelector.jsx'"],
    ["from '../../utils/request'", "from './request.js'"],
    ["from '../../utils/acgSnapshot'", "from './acgSnapshot.js'"],
    ["from '../../utils/perfMark'", "from './perfMark.js'"],
    ["from '../comp/DateTimeInfo'", "from './dateTimeInfo.jsx'"],
    ["from '../../utils/constants'", "from './constants.js'"],
    ["from '../../utils/pageSettingsStore'", "from './pageSettingsStore.js'"],
    ["from '../astro/AstroHelper'", "from './astroHelper.js'"],
    ["from '../../utils/timezone'", "from './timezone.js'"],
    ["from '../../constants/AstroConst'", `from '${ASTRO_CONST}'`],
    ["from '../xq-ui'", "from './xq-ui.jsx'"],
  ]],
  ["components/acg/AcgD3Map.js", "AcgD3Map.jsx", true, [
    ["from '../../utils/chartDrawGuard'", "from './chartDrawGuard.js'"],
    ["from '../../utils/zoomDomain'", "from './zoomDomain.js'"],
    ["from '../../constants/AstroConst'", `from '${ASTRO_CONST}'`],
    ["from '../../constants/AstroText'", `from '${ASTRO_TEXT}'`],
  ]],
  ["components/acg/AcgCompassDial.js", "AcgCompassDial.jsx", true, [
    ["from '../../constants/AstroConst'", `from '${ASTRO_CONST}'`],
    ["from '../../constants/AstroText'", `from '${ASTRO_TEXT}'`],
  ]],
  ["components/acg/AcgPointPanel.js", "AcgPointPanel.jsx", true, [
    ["from 'antd'", "from './antd.jsx'"],
    ["from '../xq-ui'", "from './xq-ui.jsx'"],
    ["from './interpretations.zh'", "from './interpretations.zh.js'"],
    ["from '../../constants/AstroConst'", `from '${ASTRO_CONST}'`],
    ["from '../../constants/AstroText'", `from '${ASTRO_TEXT}'`],
  ]],
  ["components/acg/AcgReferencePanel.js", "AcgReferencePanel.jsx", true, [
    ["from '../xq-ui'", "from './xq-ui.jsx'"],
    ["from '../../constants/AstroConst'", `from '${ASTRO_CONST}'`],
  ]],
  ["components/acg/AstroLinesSelector.js", "AstroLinesSelector.jsx", true, [
    ["from '../xq-ui'", "from './xq-ui.jsx'"],
    ["from './AcgHelper'", "from './AcgHelper.js'"],
    ["from '../../constants/AstroConst'", `from '${ASTRO_CONST}'`],
    ["from '../../constants/AstroText'", `from '${ASTRO_TEXT}'`],
  ]],
  ["components/acg/AcgHelper.js", "AcgHelper.js", false, [
    ["from '../../constants/AstroConst'", `from '${ASTRO_CONST}'`],
  ]],
  ["components/acg/interpretations.zh.js", "interpretations.zh.js", false, []],
  ["utils/acgSnapshot.js", "acgSnapshot.js", false, []],
  ["utils/zoomDomain.js", "zoomDomain.js", false, []],
  ["utils/chartDrawGuard.js", "chartDrawGuard.js", false, [
    ["from './appearance'", "from './appearance.js'"],
    ["from '../constants/AstroConst'", `from '${ASTRO_CONST}'`],
  ]],
  ["utils/appearance.js", "appearance.js", false, [
    ["from './safeStorage'", "from './safeStorage.js'"],
    ["from '../constants/AstroConst'", `from '${ASTRO_CONST}'`],
  ]],
  ["utils/safeStorage.js", "safeStorage.js", false, [
    ["from './storageKeyRegistry'", "from '../../renderers/astroClassical/storageKeyRegistry.js'"],
  ]],
  ["utils/pageSettingsStore.js", "pageSettingsStore.js", false, [
    ["from './safeStorage'", "from './safeStorage.js'"],
  ]],
];

function writeVendoredFiles() {
  const files = {};
  fs.mkdirSync(OUT_DIR, { recursive: true });
  for (const [source, destName, jsx, subs] of VENDORED) {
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
    const normalizations = ops.map((op) => ({ op: op.op, from: op.from, to: op.to, count: op.count }));
    const header = [
      `${HEADER_BEGIN} 星阙原版逐字移植（Windows Horosa-Web）`,
      ` * 原版路径: ${source}`,
      ` * 原版 sha256: ${originalSha}`,
      ` * 归一化 ${ops.length} 处声明变更（import 路径${jsx ? " / 模块格式 .js→.jsx" : ""}），逐条见`,
      ` *   web/tests/fixtures/acg-original-source-oracle.json（meta.files["${destName}"].normalizations）`,
      ` * 正文与原版逐字一致；还原校验: ${TEST_FILE}`,
      ` */`,
    ].join("\r\n") + "\r\n" + BODY_MARK;
    const vendored = Buffer.from(header, "utf8").toString("utf8") + body;
    fs.writeFileSync(path.join(OUT_DIR, destName), Buffer.from(vendored, "utf8"));
    files[destName] = {
      source,
      kind: jsx ? "jsx-normalized" : "js",
      originalSha256: originalSha,
      vendoredSha256: sha256(Buffer.from(vendored, "utf8")),
      moduleFormat: jsx ? "原 .js 含 JSX → 改名 .jsx（内容逐字节不变，仅模块格式改动）" : "原样 ESM",
      normalizations,
    };
  }
  return files;
}

// world.geo.json：逐字节随包（不加头），sha256 + 要素数 + bbox 记入 meta。
function writeWorldGeo() {
  const bytes = readOriginal("components/acg/world.geo.json");
  fs.writeFileSync(path.join(OUT_DIR, "world.geo.json"), bytes);
  const geo = JSON.parse(bytes.toString("utf8"));
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  const walk = (coords) => {
    if (typeof coords[0] === "number") {
      minX = Math.min(minX, coords[0]); maxX = Math.max(maxX, coords[0]);
      minY = Math.min(minY, coords[1]); maxY = Math.max(maxY, coords[1]);
      return;
    }
    coords.forEach(walk);
  };
  geo.features.forEach((f) => walk(f.geometry.coordinates));
  return {
    source: "components/acg/world.geo.json",
    originalSha256: sha256(bytes),
    vendoredSha256: sha256(fs.readFileSync(path.join(OUT_DIR, "world.geo.json"))),
    featureCount: geo.features.length,
    bbox: [minX, minY, maxX, maxY],
  };
}

// ─────────────────────── ② 逐字提取（函数体一字不改） ───────────────────────
/** 与 web/tests/acg-original-source-parity.test.ts 的 extractFunctionText 完全同式。 */
function extractFunctionText(text, name) {
  const lines = text.split(/\r?\n/);
  let start = -1;
  for (let i = 0; i < lines.length; i += 1) {
    if (new RegExp(`^(export )?function ${name}\\s*\\(`).test(lines[i])) { start = i; break; }
  }
  if (start < 0) throw new Error(`原版缺少函数 ${name}`);
  let depth = 0;
  for (let i = start; i < lines.length; i += 1) {
    for (const ch of lines[i]) {
      if (ch === "{") depth += 1;
      else if (ch === "}") depth -= 1;
    }
    if (depth === 0 && i > start) return { text: lines.slice(start, i + 1).join("\n"), startLine: start + 1, endLine: i + 1 };
  }
  throw new Error(`原版函数未闭合 ${name}`);
}

const astroHelperSlices = {};
const astroHelperTexts = {};
function writeAstroHelperShim() {
  const source = "components/astro/AstroHelper.js";
  const originalBytes = readOriginal(source);
  const originalText = originalBytes.toString("utf8");
  const parts = [];
  const slices = {};
  for (const name of ["convertLatStrToDegree", "convertLonStrToDegree"]) {
    const fn = extractFunctionText(originalText, name);
    slices[name] = {
      source, sourceSha256: sha256(originalBytes),
      startLine: fn.startLine, endLine: fn.endLine, sha256: sha256(Buffer.from(fn.text, "utf8")),
    };
    astroHelperTexts[name] = fn.text;
    parts.push(fn.text);
  }
  Object.assign(astroHelperSlices, slices);
  const head = [
    "/* [vendored-acg · 移动端 shim] 原版 components/astro/AstroHelper.js 的两个经纬字符串换算函数逐字提取",
    " * （原版 AstroHelper.js 其余 1400 余行依赖 divination/data/hellenisticData 与 antd 组件，ACG 闭包不引用）。",
    ` * 原版路径: ${source}`,
    ` * 原版 sha256: ${sha256(originalBytes)}`,
    " * 函数体一字未改（含 `export ` 前缀，与逐字复核同式）；复核见 " + TEST_FILE + "。",
    " */",
    "",
  ].join("\n");
  const fileText = head + parts.join("\n\n") + "\n";
  fs.writeFileSync(path.join(OUT_DIR, "astroHelper.js"), Buffer.from(fileText, "utf8"));
  return {
    source,
    kind: "extracted-shim",
    originalSha256: sha256(originalBytes),
    sha256: sha256(Buffer.from(fileText, "utf8")),
    slices,
  };
}

// ─────────────────────── ③ 移动端 shim（自证，不冒充原版副本） ───────────────────────
const SHIM_SOURCES = {
  "xq-ui.jsx": `/* [vendored-acg · 移动端 shim] 原版 components/xq-ui 的组件子集（XQButton/XQCheckItem/XQCheckList/
 * XQDatePicker/XQDrawer/XQPanel/XQSegmented/XQSelect/XQSwitch/XQToolbar）。
 * 星阙移动端未随包 xq-ui（依赖 antd/主题包）；这里以最简等价 DOM 落地布局与受控交互，
 * 不含任何排盘/线数值逻辑（原版这些组件也只做布局与受控输入）。**移动端实现，不是原版逐字副本。**
 */
import React from 'react';

const style = (...parts) => Object.assign({}, ...parts.filter(Boolean));

export function XQPanel({ children, className, style: s, ...rest }) {
	return <div className={className} style={s} {...rest}>{children}</div>;
}
export function XQToolbar({ children, className, style: s }) {
	return <div className={className} style={style({ display: 'flex', gap: 6, flexWrap: 'wrap' }, s)}>{children}</div>;
}
export function XQButton({ children, onClick, size, type, style: s, ...rest }) {
	const small = size === 'small';
	return <button type="button" onClick={onClick} style={style({ fontSize: small ? 12 : 14 }, s)} {...rest}>{children}</button>;
}
export function XQSwitch({ checked, onChange, size }) {
	return <button type="button" role="switch" aria-checked={!!checked} style={{ fontSize: size === 'small' ? 12 : 14 }}
		onClick={() => onChange && onChange(!checked)}>{checked ? '开' : '关'}</button>;
}
export function XQCheckItem({ children, checked, onClick }) {
	return <button type="button" role="checkbox" aria-checked={!!checked} onClick={onClick}
		style={{ display: 'flex', alignItems: 'center', gap: 6, opacity: checked ? 1 : 0.55 }}>{children}</button>;
}
export function XQCheckList({ children, columns, style: s }) {
	return <div style={style({ display: 'grid', gridTemplateColumns: 'repeat(' + (columns || 1) + ', minmax(0, 1fr))', gap: 4 }, s)}>{children}</div>;
}
export function XQSegmented({ value, options, onChange }) {
	return <span style={{ display: 'inline-flex', gap: 2 }}>{(options || []).map((o) => (
		<button key={String(o.value)} type="button" aria-pressed={o.value === value}
			style={{ fontWeight: o.value === value ? 600 : 400 }}
			onClick={() => onChange && onChange({ target: { value: o.value } })}>{o.label}</button>
	))}</span>;
}
export function XQSelect({ value, onChange, children, size, style: s, dropdownMatchSelectWidth, ...rest }) {
	return <select value={value === undefined || value === null ? '' : value} style={s}
		onChange={(e) => onChange && onChange(e.target.value)} {...rest}>{children}</select>;
}
XQSelect.Option = function XQSelectOption({ value, children }) { return <option value={value}>{children}</option>; };
export function XQDatePicker({ value, onChange, placeholder, allowClear, style: s }) {
	// 移动端未随包日期弹出层：只暴露受控文本位；原版交互(日历弹层)不在此 shim 内伪造。
	return <input readOnly value={value && typeof value.format === 'function' ? value.format('YYYY-MM-DD') : ''}
		placeholder={placeholder} style={s} />;
}
export function XQDrawer({ open, onClose, children, title, width, placement, maskClosable, style: s }) {
	if (!open) return null;
	return <div className="xq-drawer" style={style({ padding: 8, border: '1px solid rgba(148,163,184,0.4)' }, s)}>
		<div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
			<strong>{title}</strong><button type="button" onClick={onClose}>关闭</button>
		</div>
		{children}
	</div>;
}
`,
  "antd.jsx": `/* [vendored-acg · 移动端 shim] 原版依赖的 antd 组件子集（Row/Col/Input/Slider/Spin/Empty）。
 * 星阙移动端未随包 antd；这些组件在原版里只做布局/受控输入，此处以最简等价 DOM 落地，
 * **不含任何排盘逻辑，也不是原版逐字副本。**
 */
import React from 'react';

export function Row({ children, align, style, ...rest }) { return <div style={style} {...rest}>{children}</div>; }
export function Col({ children, span, style, ...rest }) { return <div style={style} {...rest}>{children}</div>; }
export function Input({ value, onChange, onBlur, placeholder, size, style, title }) {
	return <input value={value === undefined || value === null ? '' : value} onChange={onChange} onBlur={onBlur}
		placeholder={placeholder} style={style} title={title} />;
}
export function Slider({ min, max, step, value, onChange, onAfterChange, style }) {
	return <input type="range" min={min} max={max} step={step} value={value}
		onChange={(e) => onChange && onChange(Number(e.target.value))}
		onMouseUp={() => onAfterChange && onAfterChange()} style={style} />;
}
export function Spin() { return <span className="acg-spin">…</span>; }
export function Empty({ description }) { return <div className="acg-empty">{description || '暂无数据'}</div>; }
`,
  "moment.js": `/* [vendored-acg · 移动端 shim] 原版依赖 moment（仅 CCG 时间地图/日期选择用）。
 * 移动端未随包 moment：这里实现 ACG 实际用到的极小 API 面（构造 / format / clone / add / isValid）。
 * **不参与任何 ACG 线数值计算**；也不移植 moment 的时区语义（时刻一律按钟面原样交给后端）。
 * 移动端实现，不是原版逐字副本。
 */
const pad = (v) => String(v).padStart(2, '0');

class AcgMomentShim {
	constructor(input) {
		if (input instanceof AcgMomentShim) { this.date = new Date(input.date.getTime()); return; }
		if (input instanceof Date) { this.date = new Date(input.getTime()); return; }
		const text = String(input === undefined ? '' : input).trim().replace(/\\//g, '-');
		this.date = text ? new Date(text) : new Date(NaN);
	}
	isValid() { return !Number.isNaN(this.date.getTime()); }
	clone() { return new AcgMomentShim(this.date); }
	add(n, unit) {
		const d = new Date(this.date.getTime());
		if (unit === 'month' || unit === 'months') d.setMonth(d.getMonth() + n);
		else if (unit === 'year' || unit === 'years') d.setFullYear(d.getFullYear() + n);
		else if (unit === 'day' || unit === 'days') d.setDate(d.getDate() + n);
		else d.setTime(d.getTime() + n * 3600000);
		this.date = d;
		return this;
	}
	format(fmt) {
		if (Number.isNaN(this.date.getTime())) return '';
		const d = this.date;
		const map = {
			YYYY: String(d.getFullYear()).padStart(4, '0'), MM: pad(d.getMonth() + 1), DD: pad(d.getDate()),
			HH: pad(d.getHours()), mm: pad(d.getMinutes()), ss: pad(d.getSeconds()),
		};
		return String(fmt).replace(/YYYY|MM|DD|HH|mm|ss/g, (k) => map[k]);
	}
	valueOf() { return this.date.getTime(); }
	toDate() { return new Date(this.date.getTime()); }
}

export default function moment(input) { return new AcgMomentShim(input); }
export { AcgMomentShim };
`,
  "request.js": `/* [vendored-acg · 移动端 shim] 原版 utils/request.js（后端 HTTP 客户端）。
 * ACG 线数据来自后端 /location/acg（Python astrostudy/acg/ACGraph.py + Swiss Ephemeris），
 * 本仓未移植该引擎、也未接入该通道 → 本 shim **一律 fail-closed 抛错**，
 * 绝不以近似算法、示例或估算数据冒充后端响应。移动端实现，不是原版逐字副本。
 */
export class AcgBackendUnavailableError extends Error {
	constructor(url) {
		super('占星地图需要后端 /location/acg（原版 Python ACGraph.py + Swiss Ephemeris）计算线数据；'
			+ '本仓未接入该通道 → 未取数，拒绝以近似算法冒充。请求地址: ' + url);
		this.name = 'AcgBackendUnavailableError';
		this.url = url;
	}
}

export default async function request(url) {
	throw new AcgBackendUnavailableError(url);
}
`,
  "constants.js": `/* [vendored-acg · 移动端 shim] 原版 utils/constants.js 的 ACG 用到的两个导出。
 * ResultKey 与原版逐字相同；ServerRoot 原版按 host 解析远端/本地根（依赖 conf 服务），
 * 移动端不解析任何根地址（无后端通道）→ 空串。移动端实现，不是原版逐字副本。
 */
export const ServerRoot = '';
export const ResultKey = 'Result';
`,
  "perfMark.js": `/* [vendored-acg · 移动端 shim] 原版 utils/perfMark.js 的 markPanelReady（面板就绪埋点）。
 * 移动端无该性能采集子系统；markPanelReady 为 no-op（不伪造任何指标）。移动端实现，不是原版逐字副本。
 */
export function markPanelReady(_technique) {}
`,
  "dateTimeInfo.jsx": `/* [vendored-acg · 移动端 shim] 原版 components/comp/DateTimeInfo.js（出生日期时刻条）。
 * 原版经 antd Row/Col + DateTime 格式化同一行文本；移动端去掉 antd 依赖，直接渲染格式化文本。
 * 移动端实现，不是原版逐字副本。
 */
import { Component } from 'react';

class DateTimeInfo extends Component {
	render() {
		const dt = this.props.value;
		return <div className="acg-datetime-info">{dt && typeof dt.format === 'function' ? dt.format('YYYY-MM-DD HH:mm:ss') : null}</div>;
	}
}

export default DateTimeInfo;
`,
  "timezone.js": `/* [vendored-acg · 移动端 shim] 原版 utils/timezone.js 的 dstAwareZoneAt（按经纬+日期推断含夏令时的 UTC 偏移）。
 * 原版依赖 tz-lookup 时区库，移动端未随包 → 本 shim **不推断**，恒返回 null。
 * 语义与「推断失败」一致（原版调用方 resolveRelZone 在拿不到 offset 时回退宿主的时区），
 * 不伪造任何偏移量。移动端实现，不是原版逐字副本。
 */
export function dstAwareZoneAt(_lat, _lon, _dateStr) {
	return null;
}
`,
};

function writeShims() {
  const shims = {};
  for (const [name, text] of Object.entries(SHIM_SOURCES)) {
    fs.writeFileSync(path.join(OUT_DIR, name), Buffer.from(text, "utf8"));
    shims[name] = {
      source: null,
      kind: "mobile-shim",
      originalSha256: null,
      sha256: sha256(Buffer.from(text, "utf8")),
      note: "移动端实现（原版依赖 antd/xq-ui/moment/tz-lookup/后端 request 未随包）；不冒充原版逐字副本。",
    };
  }
  shims["astroHelper.js"] = writeAstroHelperShim();
  return shims;
}

// ─────────────────────── ④ JS 金标：esbuild 直执行未改动原版 ───────────────────────
function stubSource(key) {
  if (key === "antd") {
    return "const C=()=>null; export const Row=C, Col=C, Input=C, Slider=C, Spin=C, Empty=C;\n";
  }
  if (key === "moment") {
    return "export default function moment(){ return { format: () => '', clone(){ return this; }, add(){ return this; }, isValid: () => true }; }\n";
  }
  if (key === "tz-lookup") {
    return "export default function tzLookup(){ return 'UTC'; }\n";
  }
  if (key.endsWith("utils/request")) {
    return "export default async function request(url){ throw new Error('harness: 后端 /location/acg 未接入（' + url + '）'); }\n";
  }
  if (key.endsWith("utils/perfMark")) {
    return "export function markPanelReady(){}\n";
  }
  if (key.endsWith("utils/constants")) {
    return "export const ServerRoot='';\nexport const ResultKey='Result';\n";
  }
  if (key.endsWith("utils/timezone")) {
    // 与移动端 shim 同口径：tz-lookup 未随包 → 不推断（null）→ resolveRelZone 回退宿主时区。
    return "export function dstAwareZoneAt(){ return null; }\n";
  }
  if (key.endsWith("comp/DateTimeInfo")) {
    return "export default function DateTimeInfo(){ return null; }\n";
  }
  if (key.endsWith("xq-ui")) {
    const names = ["XQButton", "XQCheckItem", "XQCheckList", "XQDatePicker", "XQDrawer", "XQPanel", "XQSegmented", "XQSelect", "XQSwitch", "XQToolbar"];
    return names.map((n) => `export const ${n} = () => null;`).join("\n") + "\n";
  }
  if (key.endsWith("astro/AstroHelper")) {
    return Object.values(astroHelperSlices).map((s) => s.extracted || "").join("\n\n")
      + "\n// 原版 AstroHelper 仅按需提取上面两个函数（与移动端 shim 同源）。\n";
  }
  throw new Error("harness 未知 shim: " + key);
}

async function bundleOriginal(entrySource, entryName) {
  const plugin = {
    name: "acg-original-harness",
    setup(build) {
      // UI/工具依赖：以最小 stub 暴露同一 API 面（harness 只执行纯逻辑，不渲染）。
      build.onResolve({ filter: /^(antd|moment|tz-lookup)$/ }, (args) => ({ path: args.path, namespace: "acgshim" }));
      build.onResolve({ filter: /(utils\/request|utils\/perfMark|utils\/constants|utils\/timezone|comp\/DateTimeInfo|xq-ui|astro\/AstroHelper)$/ }, (args) => ({ path: args.path, namespace: "acgshim" }));
      build.onLoad({ filter: /.*/, namespace: "acgshim" }, (args) => ({ contents: stubSource(args.path), loader: "js" }));
      // 原版含 JSX 的文件按 jsx 解析（正文未改动；其余 .js 走默认 js loader）。
      build.onLoad({ filter: /[\\/]acg[\\/][^\\/]+\.js$/ }, (args) => ({
        contents: fs.readFileSync(args.path, "utf8"),
        loader: "jsx",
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

const jsonStable = (value) => JSON.parse(JSON.stringify(value === undefined ? null : value, (_k, v) => {
  if (typeof v === "number" && !Number.isFinite(v)) return Number.isNaN(v) ? "__NaN__" : (v > 0 ? "__Infinity__" : "__-Infinity__");
  return v;
}));

function makeRng(seed) {
  let s = (seed >>> 0) || 0x9e3779b9;
  return function () {
    s ^= s << 13; s >>>= 0;
    s ^= s >> 17;
    s ^= s << 5; s >>>= 0;
    return (s >>> 0) / 0xffffffff;
  };
}

function buildJsCases(ORIG, backend) {
  const cases = [];
  const push = (fn, label, input, invoke) => {
    let expected;
    try {
      expected = jsonStable(invoke());
    } catch (error) {
      expected = { __error: String((error && error.message) || error) };
    }
    cases.push({ fn, label, input, expected });
  };

  const all = ORIG.getAllLines();
  const asteroids = ORIG.getAsteroidLines();

  push("getAllLines", "全部主体线", null, () => ORIG.getAllLines());
  push("getAsteroidLines", "小行星线", null, () => ORIG.getAsteroidLines());
  const asteroidSets = [
    ["空", []], ["全主体线", all.slice()], ["仅小行星", asteroids.slice()],
    ["一个谷神线", ["Ceres:MC"]], ["混选", all.slice(0, 3).concat(asteroids.slice(0, 4))],
    ["未知线", ["Sun:ZZ"]], ["小行星未选中", all.concat(["Pallas:Desc"]).filter((l) => !/^(Ceres|Pallas|Juno|Vesta|Eris):/.test(l))],
  ];
  for (const [label, value] of asteroidSets) {
    push("hasAsteroidLine", label, value, () => ORIG.hasAsteroidLine(value));
  }

  // 解读文案（原版 154 行数据 + 7 个取值函数）
  const planets = [].concat(ORIG.getAllLines().map((l) => l.split(":")[0])).filter((v, i, a) => a.indexOf(v) === i);
  const angles = ["Asc", "Desc", "MC", "IC"];
  for (const p of planets) {
    for (const a of angles) push("getInterp", `${p}/${a}`, [p, a], () => ORIG.Interp.getInterp(p, a));
    push("planetAngle", `${p}/入职`, [p, "Asc"], () => ORIG.Interp.planetAngle(p, "Asc"));
    push("lsDirection", `${p}`, p, () => ORIG.Interp.lsDirection(p));
  }
  for (const a of angles) push("paranStage", a, a, () => ORIG.Interp.paranStage(a));
  for (const name of Object.keys(ORIG.InterpTables.STAR_MEANING)) push("starMeaning", name, name, () => ORIG.Interp.starMeaning(name));
  for (const key of Object.keys(ORIG.InterpTables.SENSITIVE_MEANING)) push("sensitiveMeaning", key, key, () => ORIG.Interp.sensitiveMeaning(key));
  for (const key of Object.keys(ORIG.InterpTables.ZONE_MEANING)) push("zoneMeaning", key, key, () => ORIG.Interp.zoneMeaning(key));
  push("getInterp", "未知天体", ["Nibiru", "Asc"], () => ORIG.Interp.getInterp("Nibiru", "Asc"));
  push("getInterp", "未知角", ["Sun", "ZZ"], () => ORIG.Interp.getInterp("Sun", "ZZ"));

  // splitAtDateline（模块私有函数，逐字提取后执行）
  const dateline = [
    ["单点", [{ lat: 10, lon: 20 }]],
    ["空", []],
    ["不跨日界线", [{ lat: -20, lon: -30 }, { lat: 10, lon: 40 }, { lat: 30, lon: 120 }]],
    ["东向跨日界线", [{ lat: 10, lon: 170 }, { lat: 12, lon: -170 }]],
    ["西向跨日界线", [{ lat: -5, lon: -170 }, { lat: -8, lon: 170 }]],
    ["两次跨越", [{ lat: 0, lon: 175 }, { lat: 5, lon: -175 }, { lat: 9, lon: -178 }, { lat: 12, lon: 178 }]],
    ["恰在 ±180", [{ lat: 0, lon: 180 }, { lat: 1, lon: -180 }]],
    ["极点带", [{ lat: 89, lon: 100 }, { lat: 88, lon: 110 }]],
    ["非数字索引字段", [{ lat: 1, lon: 2, extra: "x" }, { lat: 3, lon: 4 }]],
  ];
  for (const [label, points] of dateline) push("splitAtDateline", label, { points }, () => ORIG.splitAtDateline(points));
  const rng = makeRng(20261017);
  for (let i = 0; i < 27; i += 1) {
    const n = 3 + Math.floor(rng() * 36);
    const points = [];
    let lon = -180 + rng() * 360;
    for (let j = 0; j < n; j += 1) {
      lon += (rng() - 0.3) * 200;   // 偏向东向漂移，制造大量跨线
      points.push({ lat: -85 + rng() * 170, lon: ((lon + 180) % 360 + 360) % 360 - 180 });
    }
    push("splitAtDateline", `随机#${i + 1}(n=${n})`, { points }, () => ORIG.splitAtDateline(points));
  }

  // buildCurveLUT（寻宝图热力 LUT）：真曲线取自 Python 金标，权重复制 AcgD3Map.drawTreasure
  const realCurves = [];
  for (const item of backend.full) {
    Object.keys(item.data.planets).slice(0, 3).forEach((pid) => realCurves.push([`${item.input.date}/${pid}`, item.data.planets[pid].lines.asc]));
  }
  const weights = [1, 2, -2, 0.75, -1.5, -0.5];
  const lutCases = realCurves.map(([label, pts], i) => [label, pts, weights[i % weights.length]]);
  lutCases.push(["短曲线(1 点)", [{ lat: 10, lon: 20 }], 1]);
  lutCases.push(["空曲线", [], 1]);
  lutCases.push(["跨日界线曲线", [{ lat: -30, lon: 178 }, { lat: 30, lon: -178 }], -2]);
  for (const [label, pts, w] of lutCases) {
    push("buildCurveLUT", `${label} w=${w}`, { pts, w }, () => {
      const map = new ORIG.AcgD3MapCtor({ value: null, lines: null, mapStyle: "classic" });
      return jsonStable(Array.from(map.buildCurveLUT(pts, w).lut));
    });
  }

  // lineVisible（线集过滤）
  const lineSets = [
    ["全可见(null)", null],
    ["全选", all.slice()],
    ["空集", []],
    ["仅太阳", all.filter((l) => l.startsWith("Sun:"))],
    ["含小行星", all.slice(0, 5).concat(asteroids.slice(0, 2))],
  ];
  for (const [label, lines] of lineSets) {
    for (const [planet, field] of [["Sun", "mc"], ["Sun", "asc"], ["Ceres", "MC"], ["Eris", "desc"], ["Moon", "ZZ"]]) {
      push("lineVisible", `${label}·${planet}/${field}`, { lines, planet, field }, () => {
        const map = new ORIG.AcgD3MapCtor({ value: null, lines: lines === null ? null : new Set(lines), mapStyle: "classic" });
        return map.lineVisible(planet, field);
      });
    }
  }

  // 投影（makeProjection）与 GeoJSON path：与原版同一 d3 调用链
  const projPoints = [[0, 0], [116.4, 39.9], [-74, 40.7], [180, 0], [-180, 0], [0, 89], [0, -89], [10, -10]];
  for (const projection of ["equirect", "mercator", "orthographic"]) {
    for (const [w, h] of [[960, 480], [640, 360], [1200, 600]]) {
      push("makeProjection", `${projection} ${w}x${h}`, { projection, w, h, points: projPoints }, () => {
        const map = new ORIG.AcgD3MapCtor({ value: null, lines: null, mapStyle: "classic", projection });
        const proj = map.makeProjection(w, h);
        return projPoints.map((pt) => {
          const xy = proj(pt);
          return xy && Number.isFinite(xy[0]) && Number.isFinite(xy[1])
            ? [Number(xy[0].toFixed(6)), Number(xy[1].toFixed(6))]
            : null;
        });
      });
    }
    push("geoPath", `${projection} 960x480 世界要素`, { projection, w: 960, h: 480 }, () => {
      const map = new ORIG.AcgD3MapCtor({ value: null, lines: null, mapStyle: "classic", projection });
      const proj = map.makeProjection(960, 480);
      const p = ORIG.d3.geoPath(proj);
      const ds = ORIG.world.features.map((f) => p(f) || "");
      return { featureCount: ORIG.world.features.length, dLenTotal: ds.join("").length, dSha: sha256(ds.join("|")), firstFeatureD: ds[0] };
    });
  }

  // 设置项校验（原版 pageSettingsStore.validateSettingValue 的承重分支）
  const VS = [
    [{ type: "list", def: [], oneOf: all }, []],
    [{ type: "list", def: [], oneOf: all }, ["Sun:MC", "Sun:MC", "Moon:Asc"]],
    [{ type: "list", def: [], oneOf: all }, ["Nibiru:MC"]],
    [{ type: "list", def: [], oneOf: all }, "x"],
    [{ def: 2, type: "number", min: 0.5, max: 6 }, 3],
    [{ def: 2, type: "number", min: 0.5, max: 6 }, 0.4],
    [{ def: 2, type: "number", min: 0.5, max: 6 }, 7],
    [{ def: 2, type: "number", min: 0.5, max: 6 }, "2"],
    [{ def: 2, type: "number", min: 0.5, max: 6 }, null],
    [{ def: true }, true],
    [{ def: true }, false],
    [{ def: true }, "true"],
    [{ def: "equirect", oneOf: ["equirect", "mercator", "orthographic"] }, "mercator"],
    [{ def: "equirect", oneOf: ["equirect", "mercator", "orthographic"] }, "globe"],
    [{ def: "", type: "string", maxLen: 12 }, "1234567890123"],
    [{ type: "map", keys: { a: { def: 1 }, b: { def: "x" } } }, { a: 2 }],
    [{ type: "map", keys: { a: { def: 1 }, b: { def: "x" } } }, { a: "bad", b: "y", c: 9 }],
    [{ type: "map", keys: { a: { def: 1 }, b: { def: "x" } } }, "x"],
    [{ type: "map", sparse: true, keys: { a: { def: 1 }, b: { def: "x" } } }, { a: 5 }],
    [{ type: "map", sparse: true, keys: { a: { def: 1 }, b: { def: "x" } } }, {}],
  ];
  VS.forEach(([spec, value], i) => push("validateSettingValue", `#${i + 1}`, { spec, value }, () => ORIG.validateSettingValue(spec, value)));

  push("acgPageSettings", "schema 字段与出厂值", null, () => ({
    key: ORIG.ACG_PAGE_SETTINGS.key,
    fields: ORIG.ACG_PAGE_SETTINGS.fields.slice().sort(),
    defaults: ORIG.ACG_PAGE_SETTINGS.defaults(),
  }));

  // B 盘时区推断（resolveRelZone）+ 请求参数（fieldsToParams / genParams）
  const relCases = [
    ["手填偏移优先", { relZone: "-05:00", relPos: "40n43 74w00", fallbackZone: "+08:00" }],
    ["手填带空格", { relZone: "  +05:30  ", relPos: "", fallbackZone: "+08:00" }],
    ["无手填按经纬推断(移动端不可用→回退)", { relZone: "", relPos: "40n43 74w00", fallbackZone: "+08:00" }],
    ["经纬非法回退", { relZone: "", relPos: "zzz", fallbackZone: "-11:00" }],
    ["经纬越界回退", { relZone: "", relPos: "91n00 200e00", fallbackZone: "+08:00" }],
    ["全空", { relZone: "", relPos: "", fallbackZone: "+09:00" }],
  ];
  for (const [label, input] of relCases) {
    push("resolveRelZone", label, input, () => ORIG.resolveRelZone(input.relZone, input.relPos, null, input.fallbackZone));
  }

  const fieldsPlain = (over) => ({
    date: "2026-07-18", time: "08:20:00", zone: "+08:00", ad: 1,
    lat: "39n54", lon: "116e24", gpsLat: "39n54", gpsLon: "116e24", name: "测试", pos: "北京", ...over,
  });
  const fFields = [
    ["默认盘", fieldsPlain({})],
    ["公元前(ad=0)", fieldsPlain({ date: "0001-03-05", ad: 0, zone: "-05:00" })],
    ["无 GPS", fieldsPlain({ gpsLat: "", gpsLon: "" })],
  ];
  for (const [label, fields] of fFields) {
    push("fieldsToParams", label, { fields }, () => ORIG.fieldsToParams(ORIG.rehydrateFields(fields)));
  }

  const statePatches = [
    ["默认(mundo/geo/apparent)", {}],
    ["黄道度", { mode: "zodiac" }],
    ["日心", { coord: "helio" }],
    ["宫尖线(整宫)", { showCuspLines: true, hsys: "whole" }],
    ["CCG 时间地图", { ccgDate: "2027/03/01", ccgTime: "06:30:00", ccgMix: "prog" }],
    ["关系盘-叠加", { relMode: "synastry", relDate: "1990/05/18", relTime: "23:30:00", relPos: "40n43 74w00", relZone: "-05:00" }],
    ["含小行星线", { linesSet: ["Ceres:MC", "Sun:MC"] }],
    ["固定星+振动线+谐波", { showStars: true, showVibration: true, harmonic: 5, ayanamsa: "lahiri" }],
    ["地理等价自定义", { geodetic: "johndro", geodeticVar: "ra", geodeticZero: "12.5" }],
  ];
  for (const [label, state] of statePatches) {
    const fields = fFields[0][1];
    push("genParams", label, { fields, state }, () => {
      const page = new ORIG.AstroAcg({ fields: ORIG.rehydrateFields(fields) });
      page.state = { ...page.state, ...ORIG.rehydrateState(state) };
      return page.genParams();
    });
  }

  // AI 快照文本（【占星地图】段）：真实线数据驱动（按 fullIndex 引用完整盘，不重复内嵌）
  const uiStates = [
    ["默认 uiState", {}],
    ["本地空间+地理等价", { showLS: true, showGeodetic: true, geodeticZero: "12.5" }],
    ["交映全开", { paranMode: "all", showStarParans: true }],
  ];
  for (const [label, uiState] of uiStates) {
    const fullIndex = 0;
    push("acgSnapshotText", label, { fullIndex, uiState }, () => ORIG.buildAcgSnapshotText(backend.full[fullIndex].data, uiState));
  }

  for (const dark of [false, true]) push("acgArgs", dark ? "暗色" : "亮色", { dark }, () => ({ colors: ORIG.acgColors(dark), styles: Object.keys(ORIG.STYLES) }));

  return cases;
}

// ─────────────────────── ⑤ Python 金标（原版后端引擎实算） ───────────────────────
function runPythonGolden() {
  const outJson = path.join(require("node:os").tmpdir(), "horosa_acg_backend_oracle.json");
  const driver = path.join(__dirname, "generate-acg-oracle.py");
  const res = spawnSync("python", [driver, ASTROPY, outJson], { stdio: ["ignore", "inherit", "inherit"] });
  if (res.error) throw res.error;
  if (res.status !== 0) throw new Error(`python 金标执行失败（exit ${res.status}）`);
  const payload = JSON.parse(fs.readFileSync(outJson, "utf8"));
  fs.rmSync(outJson, { force: true });
  return payload;
}

// ─────────────────────── main ───────────────────────
async function main() {
  if (!fs.existsSync(SRC)) throw new Error(`原版源码目录未找到: ${SRC}`);
  const files = writeVendoredFiles();
  const worldGeo = writeWorldGeo();
  const shims = writeShims();
  console.log(`已写出 ${Object.keys(files).length} 个 vendored 文件 + ${Object.keys(shims).length} 个 shim + world.geo.json → ${OUT_DIR}`);

  const backend = runPythonGolden();
  backend.engine.sourceFrom = "Horosa-Web-App-comprehensively-improved-Windows/local/workspace/.../astropy/astrostudy/acg/ACGraph.py";

  const mapText = readOriginal("components/acg/AcgD3Map.js").toString("utf8");
  const pageText = readOriginal("components/acg/AstroAcg.js").toString("utf8");
  const splitAtDateline = extractFunctionText(mapText, "splitAtDateline").text;
  const fieldsToParams = extractFunctionText(pageText, "fieldsToParams").text;
  // 提取段回填到 harness：从写盘 shim 的正文重新抠出，sha 与登记一致才放行（防两处漂移）。
  const shimText = fs.readFileSync(path.join(OUT_DIR, "astroHelper.js"), "utf8");
  for (const [name, slice] of Object.entries(astroHelperSlices)) {
    const fn = extractFunctionText(shimText, name);
    if (sha256(Buffer.from(fn.text, "utf8")) !== slice.sha256) throw new Error(`astroHelper 提取段漂移: ${name}`);
    slice.extracted = fn.text;
    astroHelperTexts[name] = fn.text;
  }

  const entry = [
    "import AcgD3Map, { STYLES, acgColors } from './components/acg/AcgD3Map.js';",
    "import { getAllLines, getAsteroidLines, hasAsteroidLine } from './components/acg/AcgHelper.js';",
    "import * as Interp from './components/acg/interpretations.zh.js';",
    "import AstroAcg, { ACG_PAGE_SETTINGS, resolveRelZone } from './components/acg/AstroAcg.js';",
    "import { validateSettingValue } from './utils/pageSettingsStore.js';",
    "import { setAcgSnapshot, buildAcgSectionText, clearAcgSnapshot } from './utils/acgSnapshot.js';",
    "import * as d3 from 'd3';",
    "import world from './components/acg/world.geo.json';",
    splitAtDateline,
    fieldsToParams,
    `export function buildAcgSnapshotText(data, uiState){
	setAcgSnapshot(data, uiState || {});
	const text = buildAcgSectionText();
	clearAcgSnapshot();
	return text;
}`,
    `export function rehydrateFields(plain){
	const out = {};
	for (const key of Object.keys(plain)) {
		const value = plain[key];
		if (key === 'date') {
			out[key] = { value: { ad: plain.ad === undefined ? 1 : plain.ad, zone: plain.zone, format: (fmt) => (fmt === 'YYYY/MM/DD' ? value : String(value)) } };
		} else if (key === 'time') {
			out[key] = { value: { format: (fmt) => (fmt === 'HH:mm:ss' ? value : String(value)) } };
		} else {
			out[key] = { value };
		}
	}
	return out;
}`,
    `export function rehydrateState(plain){
	const out = { ...plain };
	const momentLike = (text) => {
		const m = { format: () => text };
		m.clone = () => m; m.add = () => m;
		return m;
	};
	if (typeof plain.ccgDate === 'string') { out.ccgDate = momentLike(plain.ccgDate); }
	if (typeof plain.relDate === 'string') { out.relDate = momentLike(plain.relDate); }
	return out;
}`,
    `export const AcgD3MapCtor = AcgD3Map;`,
    `export const InterpTables = {
	PLANET_THEME: Interp.PLANET_THEME, ANGLE_THEME: Interp.ANGLE_THEME, ANGLE_NAME: Interp.ANGLE_NAME,
	PLANET_ANGLE: Interp.PLANET_ANGLE, LS_DIRECTION: Interp.LS_DIRECTION, PARAN_STAGE: Interp.PARAN_STAGE,
	STAR_MEANING: Interp.STAR_MEANING, ANGLE_EXTRA: Interp.ANGLE_EXTRA, SENSITIVE_MEANING: Interp.SENSITIVE_MEANING,
	SPECIAL_MEANING: Interp.SPECIAL_MEANING, ZONE_MEANING: Interp.ZONE_MEANING,
};`,
    `export { getAllLines, getAsteroidLines, hasAsteroidLine, Interp, AstroAcg, ACG_PAGE_SETTINGS, resolveRelZone, validateSettingValue, d3, world, STYLES, acgColors, splitAtDateline, fieldsToParams };`,
  ].join("\n");

  globalThis.localStorage = globalThis.localStorage || {
    getItem: () => null, setItem: () => {}, removeItem: () => {}, clear: () => {}, key: () => null, length: 0,
  };
  const ORIG = await bundleOriginal(entry, "acgOriginal");
  for (const name of ["getAllLines", "getInterp", "splitAtDateline", "fieldsToParams", "buildAcgSnapshotText", "validateSettingValue"]) {
    if (typeof (name === "getInterp" ? ORIG.Interp.getInterp : ORIG[name]) !== "function") throw new Error("原版函数未能执行: " + name);
  }
  const jsCases = buildJsCases(ORIG, backend);
  const errors = jsCases.filter((c) => c.expected && c.expected.__error);
  if (errors.length) {
    errors.slice(0, 6).forEach((c) => console.log(`  ! ${c.fn} ${c.label} ${c.expected.__error}`));
    throw new Error(`JS 金标出现 ${errors.length} 例执行错误（不允许）`);
  }

  const interpTables = jsonStable(ORIG.InterpTables);
  const payload = {
    schema: "horosa.acg-original-source-oracle/1",
    meta: {
      basis: "原版 astrostudyui/src 未改动 JS 经 esbuild 独立执行（UI 依赖以最小 stub 暴露同 API 面，未改动原版文件）；"
        + "ACG 线数值由原版后端 Python astrostudy/acg/ACGraph.py 直接执行产出（本仓未移植该引擎 → 面板 fail-closed 未取数）。",
      originalRoot: "Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c/astrostudyui/src",
      astropyRoot: "…/astropy（同一 workspace）",
      headerBegin: HEADER_BEGIN,
      bodyMark: BODY_MARK,
      files,
      shims,
      worldGeo,
      golden: {
        jsCaseCount: jsCases.length,
        jsFunctions: Array.from(new Set(jsCases.map((c) => c.fn))).sort(),
        backendCaseCount: backend.caseCount,
        backendFullCount: backend.full.length,
      },
    },
    interpTables,
    jsCases,
    acgBackend: backend,
  };
  fs.mkdirSync(path.dirname(FIXTURE), { recursive: true });
  fs.writeFileSync(FIXTURE, JSON.stringify(payload) + "\n");
  const kb = (p) => (fs.statSync(p).size / 1024).toFixed(0);
  console.log(`已写出 ${FIXTURE}（${kb(FIXTURE)} KB）：JS 金标 ${jsCases.length} 例 / 后端线数据 ${backend.caseCount} 组（完整盘 ${backend.full.length}）`);
}

main().catch((error) => { console.error(error && error.stack ? error.stack : error); process.exit(1); });
