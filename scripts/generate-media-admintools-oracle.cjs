// 星阙直播/媒体（multimedia）+ 管理工具（admintools）逐字随包 + 原版金标冻结。
//
// 原版链路（星阙 Windows astrostudyui）：
//   components/multimedia/{MediaMain,LivePlayer,StreamPlayer,RtspPlayer,MediaPlayer,LiveStreamsModal,LiveMgmt}.js
//     ← utils/constants（ServerRoot/RtmpPlayServer/RtmpPushServer/HasRtspPlayer/ResultKey/TableOddRowBgColor）
//     ← utils/request（后端 /live/getstreams、/live/playpath、/astroreader/{livepublishpath,flvurl,restartlive,removelive}）
//     ← utils/helper（randomStr / startWith / endWith）、utils/shellZoom、components/xq-ui、antd、flv.js、video.js
//   components/admintools/{AdminToolsMain,BackupTool}.js
//     ← 5 个未移植子面板（logqry/statis/deeplearn/reader/user）+ multimedia/LiveMgmt
//     ← 后端 /bak/list、/bak/backup、/bak/delete（服务端目录备份）
//
// 本脚本做两件事：
//   ① 把上述原版文件按「正文逐字 + 仅声明变更（import 路径 / .js→.jsx 模块格式）」写入
//      web/src/platform/media/ 与 web/src/platform/admintools/；不可用的依赖（antd / xq-ui / xq-icons /
//      DragModal / flv.js / video.js / videojs-flash / request / constants / shellZoom / 未移植子面板）
//      以**移动端 shim** 落地并在 fixture meta.shims / meta.adminShims 单独登记，绝不冒充原版逐字副本。
//      utils/helper 的 randomStr/startWith/endWith 按函数逐字提取（extracted-shim，含原版 export 前缀）。
//   ② 用 esbuild 直执行**未改动的原版文件**（UI 依赖以最小 stub 暴露同 API 面，不渲染）冻结金标：
//      播放器协议/状态机（innerCreatePlayer 分支、genVideoDom 属性、genFlv 调用、render 类名）、
//      取播放地址的后端参数与 URL 拼接、频道过滤谓词、选择/清除状态迁移；
//      管理侧：备份列表/目录列格式/尺寸显示（toLocaleString）/页签结构与默认页签。
//
// 运行：node scripts/generate-media-admintools-oracle.cjs
// 产出：① web/src/platform/media/*（vendored + 生成期 shim；手写 .ts 适配层不在此生成）
//      ② web/src/platform/admintools/*（同上）
//      ③ web/tests/fixtures/media-admintools-original-source-oracle.json（sha256 + 金标；被 .gitignore 覆盖）
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const Module = require("module");
const esbuild = require("../web/node_modules/esbuild");

const repoRoot = path.join(__dirname, "..");
const MEDIA_DIR = path.join(repoRoot, "web", "src", "platform", "media");
const ADMIN_DIR = path.join(repoRoot, "web", "src", "platform", "admintools");
const FIXTURE = path.join(repoRoot, "web", "tests", "fixtures", "media-admintools-original-source-oracle.json");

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

const sha256 = (buf) => crypto.createHash("sha256").update(buf).digest("hex");
const HEADER_BEGIN = "/* [vendored-media]";
const ADMIN_HEADER_BEGIN = "/* [vendored-admintools]";
const BODY_MARK = "// ── vendored-body-begin ──\r\n";
const TEST_FILE = "web/tests/media-original-source-parity.test.ts";
const ADMIN_TEST_FILE = "web/tests/admintools-original-source-parity.test.ts";
const eol = (s) => String(s).replace(/\r\n/g, "\n").replace(/\n/g, "\r\n");

const readOriginal = (rel) => fs.readFileSync(path.join(SRC, rel.split("/").join(path.sep)));
const readOriginalText = (rel) => readOriginal(rel).toString("utf8").replace(/\r\n/g, "\n");

function occurrences(text, needle) {
  if (!needle) return 0;
  let n = 0;
  let at = text.indexOf(needle);
  while (at >= 0) { n += 1; at = text.indexOf(needle, at + needle.length); }
  return n;
}

function applyOps(originalText, ops, label) {
  let text = originalText;
  ops.forEach((op, i) => {
    if (op.op !== "sub") throw new Error(`${label} op#${i} 未知 op ${op.op}`);
    const from = eol(op.from);
    const to = eol(op.to);
    const n = occurrences(text, from);
    if (n !== op.count) throw new Error(`${label} op#${i} 期望 ${op.count} 处 ${JSON.stringify(op.from)}，实得 ${n}`);
    text = text.split(from).join(to);
  });
  return text;
}

/** 逐行花括号计数取函数（与 acg astroHelper 同一手法；区间为原版文件字面子串）。 */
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

function headerFor({ source, ops, moduleFormat }, originalSha, testFile, headerBegin, extraLine) {
  const lines = [
    `${headerBegin} 星阙原版逐字移植（Windows Horosa-Web）`,
    ` * 原版路径: ${source}`,
    ` * 原版 sha256: ${originalSha}`,
    ` * 归一化 ${ops.length} 处声明变更（import 路径${moduleFormat ? " / 模块格式 .js→.jsx" : ""}），逐条见`,
    ` *   web/tests/fixtures/media-admintools-original-source-oracle.json`,
    ` * 正文与原版逐字一致；还原校验: ${testFile}`,
  ];
  if (extraLine) lines.push(` * ${extraLine}`);
  lines.push(` */`);
  return eol(lines.join("\n"));
}

// ─────────────────────── ① vendored 文件表（media） ───────────────────────
const MEDIA_FILES = [
  { name: "StreamPlayer.jsx", source: "components/multimedia/StreamPlayer.js", ops: [
    { op: "sub", from: "from 'flv.js'", to: "from './flvjs.js'", count: 1 },
    { op: "sub", from: "from 'video.js'", to: "from './videojs.js'", count: 1 },
    { op: "sub", from: "from 'videojs-flash'", to: "from './videojsflash.js'", count: 1 },
    { op: "sub", from: "'../../utils/helper'", to: "'./mediaHelper.js'", count: 1 },
  ] },
  { name: "LivePlayer.jsx", source: "components/multimedia/LivePlayer.js", ops: [
    { op: "sub", from: "from 'antd'", to: "from './antd.jsx'", count: 1 },
    { op: "sub", from: "'../xq-ui'", to: "'./xq-ui.jsx'", count: 1 },
    { op: "sub", from: "'../../utils/constants'", to: "'./constants'", count: 1 },
    { op: "sub", from: "'../../utils/request'", to: "'./request'", count: 1 },
    { op: "sub", from: "'./LiveStreamsModal'", to: "'./LiveStreamsModal.jsx'", count: 1 },
    { op: "sub", from: "'./StreamPlayer'", to: "'./StreamPlayer.jsx'", count: 1 },
    { op: "sub", from: "'../../utils/shellZoom'", to: "'./shellZoom'", count: 1 },
  ] },
  { name: "RtspPlayer.jsx", source: "components/multimedia/RtspPlayer.js", ops: [
    { op: "sub", from: "from 'antd'", to: "from './antd.jsx'", count: 1 },
    { op: "sub", from: "'../xq-ui'", to: "'./xq-ui.jsx'", count: 1 },
    { op: "sub", from: "'../../utils/constants'", to: "'./constants'", count: 1 },
    { op: "sub", from: "'../../utils/request'", to: "'./request'", count: 1 },
    { op: "sub", from: "'./StreamPlayer'", to: "'./StreamPlayer.jsx'", count: 1 },
    { op: "sub", from: "'../../utils/shellZoom'", to: "'./shellZoom'", count: 1 },
  ] },
  { name: "MediaPlayer.jsx", source: "components/multimedia/MediaPlayer.js", ops: [
    { op: "sub", from: "from 'antd'", to: "from './antd.jsx'", count: 1 },
    { op: "sub", from: "'../xq-ui'", to: "'./xq-ui.jsx'", count: 1 },
    { op: "sub", from: "'./StreamPlayer'", to: "'./StreamPlayer.jsx'", count: 1 },
    { op: "sub", from: "'../../utils/shellZoom'", to: "'./shellZoom'", count: 1 },
  ] },
  { name: "MediaMain.jsx", source: "components/multimedia/MediaMain.js", ops: [
    { op: "sub", from: "from 'antd'", to: "from './antd.jsx'", count: 1 },
    { op: "sub", from: "'../xq-ui'", to: "'./xq-ui.jsx'", count: 1 },
    { op: "sub", from: "'../../utils/helper'", to: "'./mediaHelper.js'", count: 1 },
    { op: "sub", from: "'../../utils/constants'", to: "'./constants'", count: 1 },
    { op: "sub", from: "'./LivePlayer'", to: "'./LivePlayer.jsx'", count: 1 },
    { op: "sub", from: "'./MediaPlayer'", to: "'./MediaPlayer.jsx'", count: 1 },
    { op: "sub", from: "'./RtspPlayer'", to: "'./RtspPlayer.jsx'", count: 1 },
  ] },
  { name: "LiveStreamsModal.jsx", source: "components/multimedia/LiveStreamsModal.js", ops: [
    { op: "sub", from: "'../comp/DragModal'", to: "'./DragModal.jsx'", count: 1 },
    { op: "sub", from: "'../xq-ui'", to: "'./xq-ui.jsx'", count: 1 },
    { op: "sub", from: "'../xq-icons'", to: "'./xq-icons.jsx'", count: 1 },
    { op: "sub", from: "'../../utils/constants'", to: "'./constants'", count: 1 },
    { op: "sub", from: "'../../utils/request'", to: "'./request'", count: 1 },
  ] },
  { name: "LiveMgmt.jsx", source: "components/multimedia/LiveMgmt.js", ops: [
    { op: "sub", from: "from 'flv.js'", to: "from './flvjs.js'", count: 1 },
    { op: "sub", from: "from 'antd'", to: "from './antd.jsx'", count: 1 },
    { op: "sub", from: "'../comp/DragModal'", to: "'./DragModal.jsx'", count: 1 },
    { op: "sub", from: "'../xq-ui'", to: "'./xq-ui.jsx'", count: 1 },
    { op: "sub", from: "'../xq-icons'", to: "'./xq-icons.jsx'", count: 1 },
    { op: "sub", from: "'../../utils/constants'", to: "'./constants'", count: 1 },
    { op: "sub", from: "'../../utils/helper'", to: "'./mediaHelper.js'", count: 1 },
    { op: "sub", from: "'../../utils/request'", to: "'./request'", count: 1 },
    { op: "sub", from: "'../../utils/shellZoom'", to: "'./shellZoom'", count: 1 },
  ] },
];

// ─────────────────────── ① vendored 文件表（admintools） ───────────────────────
const ADMIN_UNPORTED = [
  ["LogQryMain", "../logqry/LogQryMain"],
  ["Statis", "../statis/Statis"],
  ["DLStatis", "../deeplearn/DLStatis"],
  ["BookMain", "../reader/BookMain"],
  ["UserMgmt", "../user/UserMgmt"],
];
const ADMIN_FILES = [
  { name: "AdminToolsMain.jsx", source: "components/admintools/AdminToolsMain.js", ops: [
    { op: "sub", from: "from 'antd'", to: "from '../media/antd.jsx'", count: 1 },
    { op: "sub", from: "'../xq-ui'", to: "'../media/xq-ui.jsx'", count: 1 },
    { op: "sub", from: "'../../utils/helper'", to: "'../media/mediaHelper.js'", count: 1 },
    { op: "sub", from: "'../../utils/shellZoom'", to: "'../media/shellZoom'", count: 1 },
    { op: "sub", from: "'./BackupTool'", to: "'./BackupTool.jsx'", count: 1 },
    { op: "sub", from: "'../multimedia/LiveMgmt'", to: "'../media/LiveMgmt.jsx'", count: 1 },
    ...ADMIN_UNPORTED.map(([local, spec]) => ({
      op: "sub", from: `import ${local} from '${spec}';`, to: `import { ${local} } from './unportedPanels.jsx';`, count: 1,
    })),
  ] },
  { name: "BackupTool.jsx", source: "components/admintools/BackupTool.js", ops: [
    { op: "sub", from: "from 'antd'", to: "from '../media/antd.jsx'", count: 1 },
    { op: "sub", from: "'../xq-ui'", to: "'../media/xq-ui.jsx'", count: 1 },
    { op: "sub", from: "'../xq-icons'", to: "'../media/xq-icons.jsx'", count: 1 },
    { op: "sub", from: "'../../utils/constants'", to: "'../media/constants'", count: 1 },
    { op: "sub", from: "'../../utils/request'", to: "'./request'", count: 1 },
    { op: "sub", from: "'../../utils/shellZoom'", to: "'../media/shellZoom'", count: 1 },
  ] },
];

// ─────────────────────── ② 常量真值（录自原版 utils/constants.js） ───────────────────────
function extractConstants() {
  const source = "utils/constants.js";
  const bytes = readOriginal(source);
  const text = bytes.toString("utf8");
  const grab = (name, pattern) => {
    const m = pattern.exec(text);
    if (!m) throw new Error(`原版 constants.js 缺少 ${name}`);
    return m[1];
  };
  const literal = (name) => {
    const raw = grab(name, new RegExp(`export const ${name} = ('[^']*'|"[^"]*"|false|true);`));
    if (raw === "true") return true;
    if (raw === "false") return false;
    return raw.slice(1, -1);
  };
  const values = {
    extractedFrom: source,
    originalSha256: sha256(bytes),
    ServerRoot: grab("ServerRoot", /: '(https:\/\/srv\.horosa\.com)'/),
    RtmpPushServer: literal("RtmpPushServer"),
    RtmpPlayServer: literal("RtmpPlayServer"),
    HasRtspPlayer: literal("HasRtspPlayer"),
    ResultKey: literal("ResultKey"),
    TableOddRowBgColor: literal("TableOddRowBgColor"),
  };
  values.literals = {
    ServerRoot: values.ServerRoot,
    RtmpPushServer: values.RtmpPushServer,
    RtmpPlayServer: values.RtmpPlayServer,
    HasRtspPlayer: String(values.HasRtspPlayer),
    ResultKey: values.ResultKey,
    TableOddRowBgColor: values.TableOddRowBgColor,
  };
  return { values, text };
}

// ─────────────────────── ③ 移动端 shim（自证，不冒充原版副本） ───────────────────────
const SHIM_HEAD = (what, deps) => `/* [vendored-media · 移动端 shim] ${what}。
 * 星阙移动端未随包 ${deps}；本文件为**移动端实现**（不是原版逐字副本），只落地等价 DOM/占位，
 * 不含任何播放、协议或数据逻辑；调用账本仅供测试核对原版调用参数。
 * 登记见 web/tests/fixtures/media-admintools-original-source-oracle.json（meta.shims）。
 */`;

const SHIM_SOURCES = {
  "antd.jsx": `${SHIM_HEAD("原版依赖的 antd 组件子集（Row/Col/Modal/Popconfirm）", "antd")}
import React from 'react';

const elementText = (node) => {
  if (node === null || node === undefined || node === true || node === false) return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(elementText).join('');
  return elementText(node.props ? node.props.children : null);
};

export const modalCalls = [];
export function modalReset(){ modalCalls.length = 0; }
export function modalCapture(){ return modalCalls.map((call) => ({ kind: call.kind, title: call.title, text: elementText(call.content) })); }

export const Modal = {
  info(cfg){ modalCalls.push({ kind: 'info', title: cfg && cfg.title, content: cfg && cfg.content }); },
  error(cfg){ modalCalls.push({ kind: 'error', title: cfg && cfg.title, content: cfg && cfg.content }); },
  confirm(){},
  destroyAll(){},
};

export function Row(props){ return <div style={props.style} gutter={props.gutter}>{props.children}</div>; }
export function Col(props){ return <div style={props.style}>{props.children}</div>; }
export function Popconfirm(props){ return <span data-popconfirm="1" title={props.title} onClick={props.onConfirm}>{props.children}</span>; }
`,
  "xq-ui.jsx": `${SHIM_HEAD("原版 components/xq-ui 的组件子集（XQButton/XQInput/XQTable/XQTabs）", "xq-ui（依赖 antd 与主题包）")}
import React from 'react';

export function XQButton(props){
  const { children, onClick, type, size, iconName, disabled, style } = props;
  return <button type="button" onClick={onClick} disabled={disabled} data-type={type || 'default'} data-size={size || 'default'} style={style}>{children}</button>;
}
export function XQInput(props){
  const { value, onChange, placeholder, readOnly } = props;
  return <input value={value === undefined || value === null ? '' : value} onChange={onChange} placeholder={placeholder} readOnly={!!readOnly} />;
}
XQInput.Search = function Search(props){
  return <input value={props.value === undefined || props.value === null ? '' : props.value} placeholder={props.placeholder} readOnly={!!props.readOnly} />;
};
export function XQTable(props){
  const rows = Array.isArray(props.dataSource) ? props.dataSource : [];
  return (
    <table className="xq-table" data-row-key={props.rowKey || ''} data-empty={rows.length ? '0' : '1'}>
      <tbody>{rows.map((row, index) => <tr key={String(row && row[props.rowKey] !== undefined ? row[props.rowKey] : index)} />)}</tbody>
    </table>
  );
}
export function XQTabs(props){ return <div className="xq-tabs">{props.children}</div>; }
XQTabs.TabPane = function TabPane(props){ return <div className="xq-tabpane" data-tab={props.tab}>{props.children}</div>; };
export default { XQButton, XQInput, XQTable, XQTabs };
`,
  "xq-icons.jsx": `${SHIM_HEAD("原版 xq-icons 的图标占位", "xq-icons")}
import React from 'react';
export default function XQIcon(props){ return <i className={'xq-icon-' + String(props.name || 'none')} style={props.style} />; }
`,
  "DragModal.jsx": `${SHIM_HEAD("原版 components/comp/DragModal 的移动端等价", "DragModal（依赖 antd Modal 与拖拽）")}
import React from 'react';
export default function DragModal(props){
  if (!props.open) return null;
  return <div role="dialog" aria-label={props.title || 'dialog'} data-modal="1">{props.children}</div>;
}
`,
  "flvjs.js": `/* [vendored-media · 移动端 shim] 原版 flv.js 的移动端占位。
 * 星阙移动端未随包 flv.js：**本文件不播放任何流**，只按原版调用形记录参数（供测试核对
 * 「原版决定走 flv.js 时用的是哪个 url/type」），返回的播放器对象不含解码能力。
 * 需要 FLV/RTMP 播放时必须由原生能力（未随包）承接 —— 面板据此显式「需原生能力」。
 * 登记见 web/tests/fixtures/media-admintools-original-source-oracle.json（meta.shims）。
 */
export const Events = { ERROR: 'error' };
export const flvCalls = { createPlayer: [], attachedId: null, load: 0, play: 0, errorHandlers: 0, destroyed: 0 };
export function flvReset(){
  flvCalls.createPlayer.length = 0;
  flvCalls.attachedId = null;
  flvCalls.load = 0;
  flvCalls.play = 0;
  flvCalls.errorHandlers = 0;
  flvCalls.destroyed = 0;
}
export function flvCapture(){ return JSON.parse(JSON.stringify(flvCalls)); }
export function createPlayer(config){
  flvCalls.createPlayer.push({ isLive: !!config.isLive, type: config.type, url: config.url });
  return {
    on(event){ if (event === Events.ERROR) flvCalls.errorHandlers += 1; },
    attachMediaElement(element){ flvCalls.attachedId = element && element.id ? element.id : null; },
    load(){ flvCalls.load += 1; },
    play(){ flvCalls.play += 1; },
    destroy(){ flvCalls.destroyed += 1; },
  };
}
export default { createPlayer, Events };
`,
  "videojs.js": `/* [vendored-media · 移动端 shim] 原版 video.js 的移动端占位。
 * 星阙移动端未随包 video.js（原版用于 HLS/RTMP/SWF 技术栈）—— 调用即 fail-closed 抛错，
 * 面板据此显式「需原生能力」，绝不假装已播放。
 * 登记见 web/tests/fixtures/media-admintools-original-source-oracle.json（meta.shims）。
 */
export const VIDEO_JS_UNAVAILABLE = '需原生能力：原版 video.js 未随包（HLS/RTMP 播放不可用）';
export default function videojs(){
  throw new Error(VIDEO_JS_UNAVAILABLE);
}
`,
  "videojsflash.js": `/* [vendored-media · 移动端 shim] 原版 videojs-flash（Flash 播放技术栈）的移动端占位。
 * Flash 早已停止支持，移动端亦未随包 —— 本模块导入即无副作用，不注册任何技术栈。
 * 登记见 web/tests/fixtures/media-admintools-original-source-oracle.json（meta.shims）。
 */
export default { name: 'videojs-flash（移动端未随包）' };
`,
};

/** 手写适配层（.ts）：本脚本不生成，只核验存在并登记 sha256。 */
const HAND_WRITTEN = {
  media: ["constants.ts", "request.ts", "shellZoom.ts", "streamSource.ts", "mediaBackend.ts", "index.ts"],
  admintools: ["constants.ts", "request.ts", "index.ts"],
};

// 管理工具侧 shim（复用 media 的布局 shim，只有未移植子面板占位自成一档）。
const ADMIN_SHIM_SOURCES = {
  "unportedPanels.jsx": `/* [vendored-admintools · 移动端 shim] 原版未移植的 5 个管理子面板占位
 * （logqry/LogQryMain、statis/Statis、deeplearn/DLStatis、reader/BookMain、user/UserMgmt）。
 * 星阙移动端未移植这些模块；占位组件**不渲染任何数据**，只声明「未接入」，
 * 面板据此显式提示，绝不摆假表格。登记见 meta.adminShims。
 */
import React from 'react';

const NOTE = '未接入：原版该管理模块未移植到移动端';

const unported = (label) => function Unported(){
  return <div data-unported={label}>{NOTE}</div>;
};

export const LogQryMain = unported('logqry');
export const Statis = unported('statis');
export const DLStatis = unported('deeplearn');
export const BookMain = unported('bookmain');
export const UserMgmt = unported('usermgmt');
export default { LogQryMain, Statis, DLStatis, BookMain, UserMgmt };
`,
};

// ─────────────────────── ④ 落盘 ───────────────────────
function writeVendored(dir, entry, headerBegin, testFile) {
  const originalBytes = readOriginal(entry.source);
  const originalText = originalBytes.toString("utf8");
  const body = applyOps(originalText, entry.ops, entry.name);
  const vendored = headerFor({ ...entry, moduleFormat: true }, sha256(originalBytes), testFile, headerBegin)
    + BODY_MARK + eol(body);
  fs.writeFileSync(path.join(dir, entry.name), Buffer.from(vendored, "utf8"));
  return {
    source: entry.source,
    kind: "jsx-normalized",
    moduleFormat: "原 .js 含 JSX → 改名 .jsx（内容逐字节不变，仅模块格式改动）",
    originalSha256: sha256(originalBytes),
    vendoredSha256: sha256(Buffer.from(vendored, "utf8")),
    normalizations: entry.ops.map((op) => ({ op: "sub", from: eol(op.from), to: eol(op.to), count: op.count })),
  };
}

function writeHelperShim() {
  const source = "utils/helper.js";
  const originalBytes = readOriginal(source);
  const originalText = originalBytes.toString("utf8");
  const names = ["randomStr", "startWith", "endWith"];
  const slices = {};
  const parts = [];
  for (const name of names) {
    const fn = extractFunctionText(originalText, name);
    slices[name] = { source, sourceSha256: sha256(originalBytes), startLine: fn.startLine, endLine: fn.endLine, sha256: sha256(Buffer.from(eol(fn.text), "utf8")) };
    parts.push(fn.text);
  }
  const head = [
    "/* [vendored-media · 移动端 shim] 原版 utils/helper.js 的 randomStr / startWith / endWith 逐字提取",
    " *（原版 helper.js 其余部分依赖 node-forge / antd / umi / print-js / GPS 等，播放器闭包不引用）。",
    ` * 原版路径: ${source}`,
    ` * 原版 sha256: ${sha256(originalBytes)}`,
    " * 三个函数体一字未改（含原版 `export ` 前缀）；handleError 为移动端实现（原版走 antd message + 全局错误上报）。",
    ` * 复核见 ${TEST_FILE}。`,
    " */",
    "",
  ].join("\n");
  const tail = [
    "",
    "/* [移动端] 原版 handleError 的等价：不弹窗、不静默吞错，只留一条告警供诊断。 */",
    "export function handleError(err){",
    "\tconsole.warn(err);",
    "}",
    "",
  ].join("\n");
  const fileText = head + parts.join("\n\n") + tail;
  fs.writeFileSync(path.join(MEDIA_DIR, "mediaHelper.js"), Buffer.from(fileText, "utf8"));
  return {
    source,
    kind: "extracted-shim",
    originalSha256: sha256(originalBytes),
    sha256: sha256(Buffer.from(fileText, "utf8")),
    slices,
  };
}

function writeShims(dir, sources, existing) {
  const meta = {};
  for (const [name, text] of Object.entries(sources)) {
    if (existing[name]) { meta[name] = existing[name]; continue; }
    const full = name.endsWith(".js") || name.endsWith(".jsx") ? text : eol(text);
    const written = name.endsWith(".js") || name.endsWith(".jsx") ? full : full;
    if (!written.includes("移动端")) throw new Error(`shim ${name} 必须自证为移动端实现（含「移动端」字样）`);
    fs.writeFileSync(path.join(dir, name), Buffer.from(written, "utf8"));
    meta[name] = { source: null, kind: "mobile-shim", sha256: sha256(Buffer.from(written, "utf8")) };
  }
  for (const name of HAND_WRITTEN[dir === MEDIA_DIR ? "media" : "admintools"]) {
    const file = path.join(dir, name);
    if (!fs.existsSync(file)) throw new Error(`缺手写适配层 ${name}（本脚本不生成 .ts 适配层）`);
    const text = fs.readFileSync(file, "utf8");
    if (!text.includes("移动端") && !text.includes("mobile")) throw new Error(`适配层 ${name} 必须自证为移动端实现`);
    meta[name] = { source: null, kind: "mobile-shim", sha256: sha256(Buffer.from(text, "utf8")) };
  }
  return meta;
}

function loadMeta() {
  if (!fs.existsSync(FIXTURE)) return {};
  try {
    const prior = JSON.parse(fs.readFileSync(FIXTURE, "utf8"));
    return prior.meta || {};
  } catch { return {}; }
}

function writeOnce(dir, files, headerBegin, testFile) {
  const meta = {};
  for (const entry of files) meta[entry.name] = writeVendored(dir, entry, headerBegin, testFile);
  return meta;
}

// ─────────────────────── ⑤ 金标：esbuild 直执行未改动原版 ───────────────────────
const HELPER_TEXT = (() => {
  const text = readOriginalText("utils/helper.js");
  const names = ["randomStr", "startWith", "endWith"];
  return names.map((name) => extractFunctionText(text, name).text).join("\n\n");
})();

function harnessStubSource(key, constants) {
  if (key === "antd") {
    return `
const elementText = (node) => {
  if (node === null || node === undefined || node === true || node === false) return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(elementText).join('');
  return elementText(node.props ? node.props.children : null);
};
export const modalCalls = [];
export function modalReset(){ modalCalls.length = 0; }
export function modalCapture(){ return modalCalls.map((call) => ({ kind: call.kind, title: call.title, text: elementText(call.content) })); }
export const Modal = {
  info(cfg){ modalCalls.push({ kind: 'info', title: cfg && cfg.title, content: cfg && cfg.content }); },
  error(cfg){ modalCalls.push({ kind: 'error', title: cfg && cfg.title, content: cfg && cfg.content }); },
  confirm(){}, destroyAll(){},
};
export const Row = function Row(){ return null; };
export const Col = function Col(){ return null; };
export const Popconfirm = function Popconfirm(){ return null; };
`;
  }
  if (key === "xq-ui") {
    const names = ["XQButton", "XQInput", "XQTable", "XQTabs"];
    return names.map((n) => `export const ${n} = function ${n}(){ return null; };\n`).join("")
      + "XQInput.Search = function Search(){ return null; };\nXQTabs.TabPane = function TabPane(){ return null; };\n"
      + "export default { XQButton, XQInput, XQTable, XQTabs };\n";
  }
  if (key === "xq-icons") return "export default function XQIcon(){ return null; }\n";
  if (key === "comp/DragModal") return "export default function DragModal(){ return null; }\n";
  if (key === "flv.js") {
    return `
export const Events = { ERROR: 'error' };
export const flvCalls = { createPlayer: [], attachedId: null, load: 0, play: 0, errorHandlers: 0, destroyed: 0 };
export function flvReset(){ flvCalls.createPlayer.length = 0; flvCalls.attachedId = null; flvCalls.load = 0; flvCalls.play = 0; flvCalls.errorHandlers = 0; flvCalls.destroyed = 0; }
export function flvCapture(){ return JSON.parse(JSON.stringify(flvCalls)); }
export function createPlayer(config){
  flvCalls.createPlayer.push({ isLive: !!config.isLive, type: config.type, url: config.url });
  return {
    on(event){ if (event === Events.ERROR) flvCalls.errorHandlers += 1; },
    attachMediaElement(element){ flvCalls.attachedId = element && element.id ? element.id : null; },
    load(){ flvCalls.load += 1; },
    play(){ flvCalls.play += 1; },
    destroy(){ flvCalls.destroyed += 1; },
  };
}
export default { createPlayer, Events };
`;
  }
  if (key === "video.js") return "export default function videojs(){ throw new Error('harness: video.js 未随包'); }\n";
  if (key === "videojs-flash") return "export default {};\n";
  if (key === "utils/helper") return HELPER_TEXT + "\nexport function handleError(err){ console.warn(err); }\n";
  if (key === "utils/shellZoom") return "export function getLayoutViewportHeight(){ return globalThis.__horosaHarnessViewport || 800; }\n";
  if (key === "utils/request") {
    return `
export default async function request(url, init){
  const hook = globalThis.__horosaHarnessRequest;
  if (typeof hook !== 'function') throw new Error('harness: 未安装 request 记录器（' + url + '）');
  return hook(url, init);
}
`;
  }
  if (key === "utils/constants") {
    return [
      `export const ServerRoot = ${JSON.stringify(constants.ServerRoot)};`,
      `export const RtmpPushServer = ${JSON.stringify(constants.RtmpPushServer)};`,
      `export const RtmpPlayServer = ${JSON.stringify(constants.RtmpPlayServer)};`,
      `export const HasRtspPlayer = ${JSON.stringify(constants.HasRtspPlayer)};`,
      `export const ResultKey = ${JSON.stringify(constants.ResultKey)};`,
      `export const TableOddRowBgColor = ${JSON.stringify(constants.TableOddRowBgColor)};`,
      "",
    ].join("\n");
  }
  if (key.startsWith("unported:")) {
    const name = key.slice("unported:".length);
    return `const ${name} = function ${name}(){ return null; };\nexport { ${name} };\nexport default ${name};\n`;
  }
  throw new Error(`harness 未知 shim: ${key}`);
}

const HARNESS_RESOLVE = [
  { filter: /^(antd|flv\.js|video\.js|videojs-flash)$/, key: (p) => p },
  { filter: /utils[\\/]helper$/, key: () => "utils/helper" },
  { filter: /utils[\\/]shellZoom$/, key: () => "utils/shellZoom" },
  { filter: /utils[\\/]request$/, key: () => "utils/request" },
  { filter: /utils[\\/]constants$/, key: () => "utils/constants" },
  { filter: /xq-ui$/, key: () => "xq-ui" },
  { filter: /xq-icons$/, key: () => "xq-icons" },
  { filter: /comp[\\/]DragModal$/, key: () => "comp/DragModal" },
  { filter: /logqry[\\/]LogQryMain$/, key: () => "unported:LogQryMain" },
  { filter: /statis[\\/]Statis$/, key: () => "unported:Statis" },
  { filter: /deeplearn[\\/]DLStatis$/, key: () => "unported:DLStatis" },
  { filter: /reader[\\/]BookMain$/, key: () => "unported:BookMain" },
  { filter: /user[\\/]UserMgmt$/, key: () => "unported:UserMgmt" },
];

async function bundleOriginal(entrySource, entryName, constants) {
  const plugin = {
    name: "media-admintools-harness",
    setup(build) {
      for (const rule of HARNESS_RESOLVE) {
        build.onResolve({ filter: rule.filter }, (args) => ({ path: rule.key(args.path), namespace: "mediahim" }));
      }
      build.onLoad({ filter: /.*/, namespace: "mediahim" }, (args) => ({ contents: harnessStubSource(args.path, constants), loader: "js" }));
      // 原版含 JSX 的 .js 按 jsx 解析（正文未改动）。
      build.onLoad({ filter: /(multimedia|admintools)[\\/][^\\/]+\.js$/ }, (args) => ({
        contents: fs.readFileSync(args.path, "utf8"),
        loader: "jsx",
      }));
    },
  };
  const bundle = await esbuild.build({
    stdin: { contents: entrySource, resolveDir: SRC, sourcefile: entryName, loader: "jsx" },
    bundle: true, write: false, platform: "node", format: "cjs", target: "node20",
    jsx: "automatic",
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

async function loadMediaOriginals(constants) {
  return bundleOriginal(
    `import * as StreamPlayer from "./components/multimedia/StreamPlayer.js";
import * as LivePlayer from "./components/multimedia/LivePlayer.js";
import * as RtspPlayer from "./components/multimedia/RtspPlayer.js";
import * as MediaPlayer from "./components/multimedia/MediaPlayer.js";
import * as MediaMain from "./components/multimedia/MediaMain.js";
import * as LiveStreamsModal from "./components/multimedia/LiveStreamsModal.js";
import * as LiveMgmt from "./components/multimedia/LiveMgmt.js";
import * as Antd from "antd";
import * as Flv from "flv.js";
module.exports = { StreamPlayer, LivePlayer, RtspPlayer, MediaPlayer, MediaMain, LiveStreamsModal, LiveMgmt, Antd, Flv };`,
    "mediaOriginal", constants,
  );
}

async function loadAdminOriginals(constants) {
  return bundleOriginal(
    `import * as AdminToolsMain from "./components/admintools/AdminToolsMain.js";
import * as BackupTool from "./components/admintools/BackupTool.js";
module.exports = { AdminToolsMain, BackupTool };`,
    "admintoolsOriginal", constants,
  );
}

// 最小 fake document：只暴露原版用到的 API（getElementById / createElement），
// 元素形制与 jsdom 对齐（tagName 大写、属性同名、style.width/height 可写）。
function installFakeDocument() {
  const registry = new Map();
  const parentStub = { removeChild(child) { child.parentNode = null; return child; } };
  const makeElement = (tag, id) => {
    const el = { tagName: String(tag).toUpperCase(), id: id || "", className: "", controls: false, autoplay: false, poster: "", style: { width: "", height: "" }, children: [], parentNode: null };
    el.getAttribute = (name) => (name === "poster" ? el.poster : name === "class" ? el.className : name === "id" ? el.id : null);
    el.appendChild = (child) => { child.parentNode = el; el.children.push(child); return child; };
    el.removeChild = (child) => { const at = el.children.indexOf(child); if (at >= 0) el.children.splice(at, 1); child.parentNode = null; return child; };
    return el;
  };
  globalThis.document = {
    createElement(tag) { return makeElement(tag); },
    getElementById(id) {
      const key = String(id);
      if (!key.startsWith("div_") && !key.startsWith("media")) return null;
      if (!registry.has(key)) registry.set(key, makeElement(key.startsWith("div_") ? "div" : "video", key));
      const el = registry.get(key);
      // 与测试端 containerFor/mediaElementFor 同式：同 id 元素在用例开始时由 resetFakeDocument 重建；
      // 媒体元素保持可摘除的父节点（原版 genVideoDom 会 removeChild 旧元素）。
      if (!key.startsWith("div_")) el.parentNode = parentStub;
      return el;
    },
  };
  return () => registry.clear();
}
const resetFakeDocument = installFakeDocument();

function installFakeWindow() {
  globalThis.window = { location: { search: "" }, localStorage: null };
}

function jsonStable(value) {
  return JSON.parse(JSON.stringify(value === undefined ? null : value, (_k, v) => {
    if (typeof v === "number" && !Number.isFinite(v)) return Number.isNaN(v) ? "__NaN__" : (v > 0 ? "__Infinity__" : "__-Infinity__");
    return v;
  }));
}

const CASES = { media: [], admin: [] };

async function push(bucket, fn, label, input, invoke) {
  let expected;
  try {
    let value = invoke();
    if (value && typeof value.then === "function") value = await value;
    expected = jsonStable(value);
  } catch (error) {
    expected = { __error: String((error && error.message) || error) };
  }
  CASES[bucket].push({ fn, label, input: jsonStable(input), expected });
}

function stateful(target, props) {
  target.props = props || {};
  if (!target.state) target.state = {};
  target.setState = (patch, callback) => {
    Object.assign(target.state, typeof patch === "function" ? patch(target.state, target.props) : patch);
    if (callback) callback();
  };
  return target;
}

function findAll(node, match, out) {
  out = out || [];
  if (!node || typeof node !== "object") return out;
  if (Array.isArray(node)) { for (const item of node) findAll(item, match, out); return out; }
  if (match(node)) out.push(node);
  findAll(node.props ? node.props.children : null, match, out);
  return out;
}

function elementText(node) {
  if (node === null || node === undefined || node === true || node === false) return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(elementText).join("");
  return elementText(node.props ? node.props.children : null);
}

function pathOnly(url) {
  const text = String(url);
  const at = text.indexOf("/", text.indexOf("://") + 3);
  return at < 0 ? text : text.slice(at);
}

function videoDomSnapshot(el) {
  if (!el) return null;
  const attr = (name) => (typeof el.getAttribute === "function" ? el.getAttribute(name) : null);
  return {
    tag: String(el.tagName || "").toUpperCase(),
    className: String(el.className || ""),
    controls: !!el.controls,
    autoplay: !!el.autoplay,
    // poster 经 getAttribute 取原始值（jsdom 会把属性值解析成绝对 URL，原版写的就是原始串）。
    poster: String(attr("poster") === null || attr("poster") === undefined ? el.poster || "" : attr("poster")),
    width: el.style ? el.style.width : "",
    height: el.style ? el.style.height : "",
  };
}

/** 固定探针 id（生成器与测试同式；两端的 fake/jsdom 都在用前重建同名元素）。 */
function numberedProbe(Ctor, index, props) {
  const probe = stateful(new Ctor(props || {}), props || {});
  probe.state = Object.assign({}, probe.state, { divId: "div_case", mediaId: "media_case" });
  return probe;
}

function makeTransport(requests, response) {
  return async (url, init) => {
    requests.push({ path: pathOnly(url), params: JSON.parse(init.body) });
    return response;
  };
}

async function buildMediaCases(ORIG, views) {
  const { StreamPlayer, LivePlayer, RtspPlayer, MediaPlayer, MediaMain, LiveStreamsModal, LiveMgmt } = ORIG;
  const { Antd, Flv } = ORIG;
  const urls = [
    ["rtmp 直播流", "rtmp://live.horosa.com/app/room1"],
    ["rtmp 裸地址", "rtmp://a/b"],
    ["hls 协议", "hls://cdn.example.com/live/room"],
    ["m3u8 扩展名", "https://cdn.example.com/live/room.m3u8"],
    ["mp4", "https://cdn.example.com/media/a.mp4"],
    ["mp4 大写扩展名", "https://cdn.example.com/media/a.MP4"],
    ["mp4 带查询串", "https://cdn.example.com/media/a.mp4?token=abc"],
    ["mkv", "https://cdn.example.com/media/a.mkv"],
    ["wmv", "https://cdn.example.com/media/a.wmv"],
    ["webm", "https://cdn.example.com/media/a.webm"],
    ["ogv", "https://cdn.example.com/media/a.ogv"],
    ["mp3 音频", "https://cdn.example.com/audio/a.mp3"],
    ["ogg", "https://cdn.example.com/media/a.ogg"],
    ["flv 流", "https://cdn.example.com/live/a.flv"],
    ["无扩展名", "https://cdn.example.com/media/mystery"],
    ["相对路径", "/media/a.mp4"],
    ["空串", ""],
    ["非法 scheme", "ftp://cdn.example.com/a.mp4"],
  ];
  const types = [null, "flv", "video/mp4", "rtmp/flv", "application/x-mpegURL", "video/webm", "audio/mp3"];

  let index = 0;
  for (const [urlLabel, url] of urls) {
    for (const type of types) {
      const label = `${urlLabel} / type=${type === null ? "未声明" : type}`;
      await push("media", "streamInnerCreatePlayer", label, { url, type }, () => {
        const probe = Object.create(StreamPlayer.default.prototype);
        const calls = [];
        probe.genVideo = (u, t) => calls.push({ engine: "genVideo", url: u, type: t });
        probe.genFlv = (u, t) => calls.push({ engine: "genFlv", url: u, type: t });
        probe.innerCreatePlayer(url, type);
        return calls[0] || null;
      });
      index += 1;
    }
  }

  const renderInputs = [
    { url: null, type: null, poster: null, autoplay: true },
    { url: null, type: "flv", poster: "https://cdn.example.com/p.jpg", autoplay: false },
    { url: null, type: "rtmp/flv", poster: null, autoplay: true },
    { url: "rtmp://live.example.com/app/r1", type: "flv", poster: null, autoplay: true },
    { url: "https://cdn.example.com/live/a.m3u8", type: "flv", poster: null, autoplay: true },
    { url: "https://cdn.example.com/a.mp4", type: null, poster: null, autoplay: true },
    { url: "https://cdn.example.com/a.flv", type: null, poster: "poster.png", autoplay: false },
    { url: "hls://cdn.example.com/live", type: "flv", poster: null, autoplay: true },
  ];
  index = 0;
  for (const props of renderInputs) {
    index += 1;
    await push("media", "streamRenderTree", JSON.stringify(props), { props }, () => {
      const probe = numberedProbe(StreamPlayer.default, index, props);
      probe.disposed = false;
      probe.genPlayer = () => {};
      const tree = probe.render();
      const video = findAll(tree, (el) => el.type === "video")[0];
      return {
        divId: tree.props.id,
        divStyle: tree.props.style,
        video: video ? { id: video.props.id, className: video.props.className, poster: video.props.poster, controls: !!video.props.controls, style: video.props.style } : null,
      };
    });
  }

  const domInputs = [
    { type: null, autoplay: true, poster: null },
    { type: "flv", autoplay: false, poster: null },
    { type: "rtmp/flv", autoplay: true, poster: null },
    { type: "rtmp", autoplay: true, poster: "https://cdn.example.com/p.jpg" },
    { type: "application/x-mpegURL", autoplay: false, poster: null },
    { type: "video/mp4", autoplay: true, poster: null },
    { type: "x-mpegURL", autoplay: true, poster: null },
    { type: "flv", autoplay: true, poster: "p.png" },
  ];
  index = 0;
  for (const props of domInputs) {
    index += 1;
    await push("media", "streamGenVideoDom", JSON.stringify(props), { props }, () => {
      resetFakeDocument();
      const probe = numberedProbe(StreamPlayer.default, index, props);
      const returned = probe.genVideoDom();
      const container = globalThis.document.getElementById(probe.state.divId);
      return Object.assign({ returned, parentId: container ? container.id : null }, videoDomSnapshot(container ? container.children[0] : null));
    });
  }

  const flvInputs = [
    { url: "https://cdn.example.com/live/a.flv", type: "flv", autoplay: true },
    { url: "https://cdn.example.com/a.mp4", type: "video/mp4", autoplay: false },
    { url: "https://cdn.example.com/a.webm", type: "video/webm", autoplay: true },
    { url: "https://cdn.example.com/a.ogg", type: "video/ogg", autoplay: true },
    { url: "https://cdn.example.com/mystery", type: "flv", autoplay: false },
  ];
  index = 0;
  for (const input of flvInputs) {
    index += 1;
    await push("media", "streamGenFlv", input.url, input, () => {
      resetFakeDocument();
      const probe = numberedProbe(StreamPlayer.default, index, { autoplay: input.autoplay });
      Flv.flvReset();
      probe.genFlv(input.url, input.type);
      return Flv.flvCapture();
    });
  }

  const playInputs = [
    { label: "选中的频道", stream: { Key: "k1", Stream: "room1", User: "alice" }, response: { Result: { Path: "/live/room1.flv" } } },
    { label: "第二频道", stream: { Key: "k2", Stream: "room2", User: "bob" }, response: { Result: { Path: "/live/room2.flv" } } },
    { label: "未选频道", stream: null, response: { Result: { Path: "/live/room3.flv" } } },
  ];
  for (const input of playInputs) {
    await push("media", "livePlayerPlayUrl", input.label, input, async () => {
      const probe = stateful(new LivePlayer.default({}), {});
      probe.state.stream = input.stream;
      const requests = [];
      globalThis.__horosaHarnessRequest = makeTransport(requests, input.response);
      Antd.modalReset();
      await probe.requestPlayUrl();
      return { url: probe.state.url, requests, modal: Antd.modalCapture() };
    });
  }
  for (const input of [
    { label: "推送直播名", liveName: "我的直播", response: { Result: { Path: "/push/room9" } } },
    { label: "空直播名", liveName: "", response: { Result: { Path: "/push/room0" } } },
  ]) {
    await push("media", "livePlayerPushUrl", input.label, input, async () => {
      const probe = stateful(new LivePlayer.default({}), {});
      probe.state.liveName = input.liveName;
      const requests = [];
      globalThis.__horosaHarnessRequest = makeTransport(requests, input.response);
      Antd.modalReset();
      await probe.requestPushUrl();
      return { requests, modal: Antd.modalCapture() };
    });
  }
  for (const input of [
    { label: "播放中清除", url: "https://rtmp.horosa.com/live/room1.flv", stream: { Key: "k1", Stream: "room1" } },
    { label: "空状态清除", url: null, stream: null },
  ]) {
    await push("media", "livePlayerDispose", input.label, input, () => {
      const probe = stateful(new LivePlayer.default({}), {});
      probe.state.url = input.url;
      probe.state.stream = input.stream;
      let cleared = 0;
      probe.doClear = { fun: () => { cleared += 1; } };
      probe.clickDispose();
      return { url: probe.state.url, stream: probe.state.stream, cleared };
    });
  }
  for (const input of [
    { label: "选中即播放", record: { Key: "k7", Stream: "room7", User: "carol" }, response: { Result: { Path: "/live/room7.flv" } } },
  ]) {
    await push("media", "livePlayerSelectStream", input.label, input, async () => {
      const probe = stateful(new LivePlayer.default({}), {});
      const requests = [];
      globalThis.__horosaHarnessRequest = makeTransport(requests, input.response);
      probe.selectStream(input.record);
      await new Promise((resolve) => setTimeout(resolve, 0));
      await new Promise((resolve) => setTimeout(resolve, 0));
      return { record: probe.state.stream, url: probe.state.url, requests, modal: Antd.modalCapture() };
    });
  }

  const filterRecords = [
    { Key: "k1", Stream: "Horosa Live", User: "alice" },
    { Key: "k2", Stream: "room-2", User: "Bob" },
    { Key: "k3", Stream: "中文频道", User: "张三" },
    { Key: "k4", Stream: 42, User: "num" },
    { Key: "k5", User: "no-stream" },
    { Key: "k6", Stream: "", User: "empty" },
  ];
  const filterValues = ["", "horosa", "HOROSA", "room", "42", "中文", "zzz", "o", "b"];
  for (const record of filterRecords) {
    for (const value of filterValues) {
      await push("media", "liveStreamsFilter", `${record.Key} ~ ${JSON.stringify(value)}`, { value, record }, () => {
        const probe = stateful(new LiveStreamsModal.default({}), {});
        return probe.genStreamColFilter("Stream").onFilter(value, record);
      });
    }
  }
  for (const rows of [[{ Key: "k1", Stream: "a" }], [{ Key: "k2", Stream: "b" }, { Key: "k3", Stream: "c" }], []]) {
    await push("media", "liveStreamsSelectRow", `${rows.length} 行`, { rows }, () => {
      const probe = stateful(new LiveStreamsModal.default({}), {});
      probe.selectRow([], rows);
      return { record: probe.state.record, selectedRowKeys: probe.state.selectedRowKeys };
    });
  }
  for (const record of [null, { Key: "k1", Stream: "room1", User: "alice" }, { Stream: "nokey", User: "bob" }, { Key: 7, Stream: "numkey" }]) {
    await push("media", "liveStreamsClickOk", record ? JSON.stringify(record.Key) : "未选", { record }, () => {
      const probe = stateful(new LiveStreamsModal.default({}), {});
      let received = "none";
      probe.props = { onOk: (rec) => { received = rec; } };
      probe.state.record = record;
      probe.state.selectedRowKeys = record ? [record.Key] : [];
      probe.state.visible = true;
      probe.clickOk();
      return { onOk: received, record: probe.state.record, selectedRowKeys: probe.state.selectedRowKeys, visible: probe.state.visible };
    });
  }

  const mediaPlayerInputs = [
    { url: "https://cdn.example.com/a.mp4" },
    { url: "rtmp://live.example.com/app/key" },
    { url: "" },
  ];
  for (const input of mediaPlayerInputs) {
    await push("media", "mediaPlayerFlow", input.url || "(空)", input, () => {
      const probe = stateful(new MediaPlayer.default({}), {});
      let cleared = 0;
      probe.doClear = { fun: () => { cleared += 1; } };
      probe.changeUrl({ target: { value: input.url } });
      probe.clickPlay();
      const playing = { url: probe.state.url, realUrl: probe.state.realUrl };
      probe.clickDispose();
      return { playing, after: { url: probe.state.url, realUrl: probe.state.realUrl, cleared } };
    });
  }

  const rtspInputs = [
    { index: 1, response: { Result: { Url: "http://spacex.f3322.net:8888/live/1.flv" } } },
    { index: 2, response: { Result: { Url: "http://zyqspace.7766.org:8888/live/2.flv" } } },
    { index: 2, response: { Result: { Url: "https://cdn.example.com/other.flv" } } },
  ];
  for (const input of rtspInputs) {
    await push("media", "rtspUrlRewrite", `index=${input.index}`, input, async () => {
      const probe = stateful(new RtspPlayer.default({}), {});
      const requests = [];
      globalThis.__horosaHarnessRequest = makeTransport(requests, input.response);
      await probe.requestUrl(input.index);
      return { url: probe.state.url, requests };
    });
  }

  for (const input of [
    { admin: false, height: null, label: "非管理员默认高" },
    { admin: true, height: 760, label: "管理员 760" },
  ]) {
    await push("media", "mediaMainRender", input.label, { admin: input.admin, height: input.height }, () => {
      const probe = numberedProbe(MediaMain.default, 1, { admin: input.admin, height: input.height });
      probe.props.hook = undefined;
      const tree = probe.render();
      const panes = findAll(tree, (el) => el.props && el.props.tab !== undefined);
      return {
        divIdPrefix: String(tree.props.id || "").slice(0, 4),
        tabPosition: tree.props.tabPosition,
        defaultActiveKey: tree.props.defaultActiveKey,
        tabs: panes.map((pane) => ({ key: pane.key, tab: pane.props.tab })),
        hasBaobaoVideo: probe.hasBaobaoVideo,
        paneHeights: panes.map((pane) => findAll(pane, (el) => el.props && el.props.height !== undefined).map((el) => el.props.height)),
        defaultTabAfterGate: probe.state.currentTab,
      };
    });
  }
  for (const input of [
    { admin: false, tab: "player", label: "非管理员切播放器", fields: { name: "f1" } },
    { admin: true, tab: "live", label: "管理员切直播", fields: { name: "f2" } },
  ]) {
    await push("media", "mediaMainChangeTab", input.label, input, () => {
      const probe = stateful(new MediaMain.default({ admin: input.admin }), { admin: input.admin });
      const dispatched = [];
      const hooked = [];
      probe.props = { admin: input.admin, fields: input.fields, dispatch: (action) => dispatched.push(action) };
      probe.state.hook = {
        baobao: { fun: (fields) => hooked.push(["baobao", fields]) },
        live: { fun: (fields) => hooked.push(["live", fields]) },
        player: { fun: (fields) => hooked.push(["player", fields]) },
      };
      probe.changeTab(input.tab);
      return { currentTab: probe.state.currentTab, dispatched, hooked };
    });
  }

  const mgmtInputs = [
    { key: "k1", response: { Result: { Path: "/live/room1.flv" } } },
    { key: 7, response: { Result: { Path: "/live/room7.flv" } } },
  ];
  for (const input of mgmtInputs) {
    index += 1;
    await push("media", "liveMgmtPlayUrl", `key=${input.key}`, input, async () => {
      resetFakeDocument();
      const probe = numberedProbe(LiveMgmt.default, index);
      const requests = [];
      globalThis.__horosaHarnessRequest = makeTransport(requests, input.response);
      Flv.flvReset();
      await probe.requestPlayUrl(input.key);
      return { requests, flv: Flv.flvCapture() };
    });
  }
  for (const input of [{ key: "k1" }, { key: 7 }]) {
    await push("media", "liveMgmtRemove", `key=${input.key}`, input, async () => {
      const probe = numberedProbe(LiveMgmt.default, index);
      const requests = [];
      globalThis.__horosaHarnessRequest = makeTransport(requests, { Result: { List: [] } });
      await probe.requestRemoveLive(input.key);
      return { requests };
    });
  }
  for (const record of filterRecords.slice(0, 4)) {
    for (const value of ["", "room", "中文", "42"]) {
      await push("media", "liveMgmtFilter", `${record.Key} ~ ${JSON.stringify(value)}`, { value, record }, () => {
        const probe = stateful(new LiveMgmt.default({}), {});
        return probe.genStreamColFilter("Stream").onFilter(value, record);
      });
    }
  }
  for (const record of [{ Key: "k1", Stream: "room1" }, { Key: "k2", Stream: "中文频道" }]) {
    await push("media", "liveMgmtActionCol", record.Stream, { record }, () => {
      const probe = stateful(new LiveMgmt.default({}), {});
      const tree = probe.renderActionCol(null, record, 0);
      const popconfirm = findAll(tree, (el) => el.props && el.props.onConfirm)[0];
      return {
        deleteTitle: popconfirm ? popconfirm.props.title : null,
        anchorCount: findAll(tree, (el) => el.type === "a").length,
        icons: findAll(tree, (el) => el.props && el.props.name !== undefined).map((el) => el.props.name),
      };
    });
  }
  void views;
}

async function buildAdminCases(ORIG) {
  const { AdminToolsMain, BackupTool } = ORIG;
  const listResponse = { Result: { List: [{ Dir: "bak/2026-01-01", Size: 1234567 }, { Dir: "bak/2026-01-02", Size: 0 }] } };
  const searchInputs = [
    { label: "正常列表", response: listResponse, initial: [] },
    { label: "单行列表", response: { Result: { List: [{ Dir: "bak/only", Size: 42 }] } }, initial: [] },
    { label: "保留既有列表（响应缺 Result）", response: {}, initial: [{ Dir: "bak/old", Size: 10 }] },
    { label: "Result 缺 List", response: { Result: {} }, initial: [{ Dir: "bak/old", Size: 10 }] },
    { label: "List 非数组", response: { Result: { List: "nope" } }, initial: [{ Dir: "bak/old", Size: 10 }] },
    { label: "请求抛错", response: { __throw: "backend down" }, initial: [{ Dir: "bak/old", Size: 10 }] },
    { label: "未挂载不写状态", response: listResponse, initial: [], mounted: false },
    { label: "空列表", response: { Result: { List: [] } }, initial: [] },
  ];
  for (const input of searchInputs) {
    await push("admin", "backupSearch", input.label, input, async () => {
      const probe = stateful(new BackupTool.default({}), {});
      probe.state.dataSource = input.initial || [];
      probe._mounted = input.mounted !== false;
      const requests = [];
      const warnings = [];
      const originalWarn = console.warn;
      console.warn = (...args) => warnings.push(args.length);
      try {
        globalThis.__horosaHarnessRequest = async (url, init) => {
          requests.push({ path: pathOnly(url), params: JSON.parse(init.body) });
          if (input.response && input.response.__throw) throw new Error(input.response.__throw);
          return input.response;
        };
        await probe.search();
      } finally { console.warn = originalWarn; }
      return { requests, dataSource: probe.state.dataSource, warned: warnings.length };
    });
  }

  await push("admin", "backupCreate", "立即备份后重取列表", {}, async () => {
    const probe = stateful(new BackupTool.default({}), {});
    probe._mounted = true;
    const requests = [];
    const delays = [];
    const originalSetTimeout = globalThis.setTimeout;
    globalThis.__horosaHarnessRequest = async (url, init) => {
      requests.push({ path: pathOnly(url), params: JSON.parse(init.body) });
      return { Result: { List: [] } };
    };
    globalThis.setTimeout = (handler, ms) => {
      delays.push(Number(ms));
      return originalSetTimeout(() => { Promise.resolve().then(() => handler()); }, 0);
    };
    try {
      await probe.clickBackup();
      await new Promise((resolve) => originalSetTimeout(resolve, 0));
      await new Promise((resolve) => originalSetTimeout(resolve, 0));
    } finally { globalThis.setTimeout = originalSetTimeout; }
    return { requests, delays, searches: requests.filter((r) => r.path === "/bak/list").length };
  });

  for (const record of [{ Dir: "bak/2026-01-01", Size: 1 }, { Dir: "中文目录", Size: 2 }, { Dir: "", Size: 0 }, { Dir: "bak/with space", Size: 9 }]) {
    await push("admin", "backupDelete", record.Dir, { record }, async () => {
      const probe = stateful(new BackupTool.default({}), {});
      probe._mounted = true;
      const requests = [];
      const delays = [];
      const originalSetTimeout = globalThis.setTimeout;
      globalThis.__horosaHarnessRequest = async (url, init) => {
        requests.push({ path: pathOnly(url), params: JSON.parse(init.body) });
        return { Result: { List: [] } };
      };
      globalThis.setTimeout = (handler, ms) => {
        delays.push(Number(ms));
        return originalSetTimeout(() => { Promise.resolve().then(() => handler()); }, 0);
      };
      try {
        await probe.clickDelete(record);
        await new Promise((resolve) => originalSetTimeout(resolve, 0));
        await new Promise((resolve) => originalSetTimeout(resolve, 0));
      } finally { globalThis.setTimeout = originalSetTimeout; }
      return { requests, delays };
    });
  }

  const sizes = [0, 1, 999, 1000, 1234567, 1234567890, "0", "4096", "", null, "abc", 3.5, -1234, 1e21];
  for (const height of [null, 640, 800, 1080]) {
    await push("admin", "backupColumns", `列格式（height=${height === null ? "未给" : height}）`, { height, sizes }, () => {
      const probe = stateful(new BackupTool.default({}), { height });
      probe.state.dataSource = [];
      return columnSnapshot(probe.render(), sizes);
    });
  }
  for (const size of sizes) {
    await push("admin", "backupSizeText", `尺寸 ${JSON.stringify(size)}`, { sizes: [size] }, () => {
      const probe = stateful(new BackupTool.default({}), { height: 800 });
      const tree = probe.render();
      const table = findAll(tree, (el) => el.props && Array.isArray(el.props.columns))[0];
      const sizeColumn = table.props.columns.find((column) => column.dataIndex === "Size");
      return [sizeColumn.render(size, { Dir: "d", Size: size }, 0)];
    });
  }
  await push("admin", "backupSizeText", "尺寸全量", { sizes }, () => {
    const probe = stateful(new BackupTool.default({}), { height: 800 });
    const tree = probe.render();
    const table = findAll(tree, (el) => el.props && Array.isArray(el.props.columns))[0];
    const sizeColumn = table.props.columns.find((column) => column.dataIndex === "Size");
    return sizes.map((size) => sizeColumn.render(size, { Dir: "d", Size: size }, 0));
  });

  for (const input of [{ height: null, label: "默认高度" }, { height: 640, label: "height=640" }]) {
    await push("admin", "adminToolsRender", input.label, input, () => {
      const probe = stateful(new AdminToolsMain.default({ height: input.height }), { height: input.height });
      const tree = probe.render();
      const tabs = findAll(tree, (el) => el.props && el.props.tabPosition !== undefined)[0];
      const panes = findAll(tree, (el) => el.props && el.props.tab !== undefined);
      return {
        divIdPrefix: String(tree.props.id || "").slice(0, 4),
        tabPosition: tabs.props.tabPosition,
        defaultActiveKey: tabs.props.defaultActiveKey,
        tabs: panes.map((pane) => ({ key: pane.key, tab: pane.props.tab })),
      };
    });
  }
  for (const input of [
    { tab: "backup", fields: { name: "f1" }, label: "切数据备份" },
    { tab: "livemgmt", fields: { name: "f2" }, label: "切回直播管理" },
    { tab: "deeplearn", fields: null, label: "切深度学习" },
    { tab: "usermgmt", fields: { name: "f3" }, label: "切用户管理" },
    { tab: "bookmgmt", fields: { name: "f4" }, label: "切书籍管理" },
    { tab: "logqry", fields: { name: "f5" }, label: "切日志查询" },
    { tab: "statis", fields: { name: "f6" }, label: "切统计" },
  ]) {
    await push("admin", "adminToolsChangeTab", input.label, input, () => {
      const probe = stateful(new AdminToolsMain.default({}), {});
      const dispatched = [];
      const hooked = [];
      probe.props = { fields: input.fields, dispatch: (action) => dispatched.push(action) };
      probe.state.hook = Object.fromEntries(["statis", "logqry", "deeplearn", "bookmgmt", "livemgmt", "usermgmt", "backup"]
        .map((key) => [key, { fun: (fields) => hooked.push([key, fields]) }]));
      probe.changeTab(input.tab);
      return { currentTab: probe.state.currentTab, dispatched, hooked };
    });
  }
}

function columnSnapshot(tree, sizes) {
  const table = findAll(tree, (el) => el.props && Array.isArray(el.props.columns))[0];
  if (!table) return null;
  const columns = table.props.columns.map((column, index) => ({
    index,
    title: column.title,
    dataIndex: column.dataIndex === undefined ? null : column.dataIndex,
    key: column.key === undefined ? null : column.key,
    width: column.width === undefined ? null : column.width,
    sizeTexts: column.render && column.dataIndex ? sizes.map((size) => column.render(size, { Dir: "d", Size: size }, 0)) : null,
    actionTitles: column.render && !column.dataIndex
      ? [{ Dir: "bak/2026-01-02" }, { Dir: "备份甲" }].map((record) => {
        const popconfirm = findAll(column.render(null, record, 1), (el) => el.props && el.props.onConfirm)[0];
        return popconfirm ? elementText(popconfirm.props.title) : null;
      })
      : null,
  }));
  return {
    rowKey: table.props.rowKey,
    bordered: !!table.props.bordered,
    size: table.props.size,
    scrollX: table.props.scroll ? table.props.scroll.x : null,
    scrollY: table.props.scroll ? table.props.scroll.y : null,
    columns,
  };
}

// ─────────────────────── ⑥ 主流程 ───────────────────────
async function main() {
  fs.mkdirSync(MEDIA_DIR, { recursive: true });
  fs.mkdirSync(ADMIN_DIR, { recursive: true });
  fs.mkdirSync(path.dirname(FIXTURE), { recursive: true });

  const { values: constants, text: constantsText } = extractConstants();

  const prior = loadMeta();
  const mediaFiles = writeOnce(MEDIA_DIR, MEDIA_FILES, HEADER_BEGIN, TEST_FILE);
  const adminFiles = writeOnce(ADMIN_DIR, ADMIN_FILES, ADMIN_HEADER_BEGIN, ADMIN_TEST_FILE);
  const helperShim = writeHelperShim();
  const mediaShims = writeShims(MEDIA_DIR, SHIM_SOURCES, {});
  mediaShims["mediaHelper.js"] = helperShim;
  const adminShims = writeShims(ADMIN_DIR, ADMIN_SHIM_SOURCES, {});
  void prior;

  installFakeWindow();
  const mediaOriginals = await loadMediaOriginals(constants);
  const adminOriginals = await loadAdminOriginals(constants);
  await buildMediaCases(mediaOriginals, {});
  await buildAdminCases(adminOriginals);

  const fixture = {
    schema: "horosa-media-admintools-original-source-oracle@1",
    meta: {
      basis: "原版 astrostudyui/src 未改动 JS（multimedia 7 个组件 + admintools 2 个组件）经 esbuild 独立执行；"
        + "antd/xq-ui/xq-icons/DragModal/flv.js/video.js/request/constants/shellZoom 与 5 个未移植管理子面板"
        + "以最小 stub 暴露同 API 面（不渲染、不播放），仅执行纯逻辑。",
      originalRoot: "Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c/astrostudyui/src",
      headerBegin: HEADER_BEGIN,
      adminHeaderBegin: ADMIN_HEADER_BEGIN,
      bodyMark: BODY_MARK,
      files: mediaFiles,
      shims: mediaShims,
      adminFiles,
      adminShims,
      constants,
      originalConstantsText: constantsText,
      backendEndpoints: {
        media: ["/live/getstreams", "/live/playpath", "/astroreader/livepublishpath", "/astroreader/flvurl", "/astroreader/restartlive", "/astroreader/removelive"],
        admintools: ["/bak/list", "/bak/backup", "/bak/delete"],
      },
    },
    mediaCases: CASES.media,
    adminCases: CASES.admin,
  };
  fs.writeFileSync(FIXTURE, JSON.stringify(fixture, null, 1), "utf8");

  console.log(`media vendored: ${Object.keys(mediaFiles).length}，shims: ${Object.keys(mediaShims).length}`);
  console.log(`admintools vendored: ${Object.keys(adminFiles).length}，shims: ${Object.keys(adminShims).length}`);
  console.log(`金标：media ${CASES.media.length} 例 + admintools ${CASES.admin.length} 例 → ${path.relative(repoRoot, FIXTURE)}`);
}

main().catch((error) => { console.error(error); process.exit(1); });
