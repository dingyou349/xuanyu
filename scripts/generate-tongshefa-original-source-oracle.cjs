// 统摄法（原版单文件技法）金标 + 逐字提取段生成器。
//
// 原版链路（星阙 Windows astrostudyui）：
//   ① src/components/tongshefa/TongSheFaMain.js 第 26-1086 行为本技法全部纯计算：
//      常量与文本表（三十二观/三界/八卦详注/纳甲筮法文案）→ 八卦表派生 BAGUA_LIST/BAGUA_MAP →
//      起局 buildTongSheFaModel（本卦/互潜/错亲三盘 × 左右六爻、五行关系、世应、五友、
//      六合六穿大局、升降、爻变）→ 快照/推演文本 buildTongSheFaSnapshot +
//      buildShiYingSection / buildWuXingRelationSection。不取时间、不取随机、不访问后端。
//   ② 依赖仅两处：utils/helper 的 littleEndian；components/gua/GuaConst 的 Gua8/Gua64/getGua64。
//
// 本脚本做两件事（都只依赖上面两个原版文件）：
//   1) 把 26-1086 行逐字节提取为移动端随包模块 web/src/platform/tongshefa/tongshefaReference.js
//      （文件头注明来源与 sha256；正文两处 import 归一化到移动端同源副本，其余零改动）。
//   2) 在 node 里用 esbuild 打包并直接执行**原版未改动代码**（原版 GuaConst.js 逐字节 +
//      逐行提取的 26-1086 段；utils/helper 以原版函数体 shim），冻结金标：
//        - 8^4=4096 全组合：model / snapshot 摘要全量；
//        - 256 组（默认起局 + 全同 + 太阴×少阳 / 太阳×少阴 两轴 8×8 网格 + 确定性抽样）：
//          全字段 + 快照全文逐字。
//
// 运行：node scripts/generate-tongshefa-original-source-oracle.cjs
// 产出：web/src/platform/tongshefa/tongshefaReference.js
//       web/tests/fixtures/tongshefa-original-source-oracle.json
const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");
const Module = require("module");
const esbuild = require("../web/node_modules/esbuild");

const repoRoot = path.join(__dirname, "..");
const VENDORED = path.join(repoRoot, "web", "src", "platform", "tongshefa", "tongshefaReference.js");
const FIXTURE = path.join(repoRoot, "web", "tests", "fixtures", "tongshefa-original-source-oracle.json");

const wsRoot = path.join(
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
const TONGSHEFA_MAIN = path.join(wsRoot, "components", "tongshefa", "TongSheFaMain.js");
const GUA_CONST = path.join(wsRoot, "components", "gua", "GuaConst.js");

const BLOCK_START = 26; // 1-based，含
const BLOCK_END = 1086; // 1-based，含

const sha256 = (value) => crypto.createHash("sha256").update(value).digest("hex");

const canonical = (value) => {
  const seen = new WeakSet();
  const walk = (v) => {
    if (v === null || typeof v !== "object") return v;
    if (seen.has(v)) return "[circular]";
    seen.add(v);
    if (Array.isArray(v)) return v.map(walk);
    const out = {};
    for (const key of Object.keys(v).sort()) out[key] = walk(v[key]);
    return out;
  };
  return JSON.stringify(walk(value));
};
const shaOf = (value) => sha256(canonical(value));

// ── 1. 逐字提取 26-1086 段 ────────────────────────────────────────────────
const mainBytes = fs.readFileSync(TONGSHEFA_MAIN);
const mainText = mainBytes.toString("utf8");
const mainLines = mainText.split(/(?<=\n)/);
if (mainLines.length !== 2055) throw new Error(`原版 TongSheFaMain.js 行数应为 2055，实际 ${mainLines.length}`);
if (!mainLines[BLOCK_START - 1].startsWith("const BAGUA_SYMBOL = {")) {
  throw new Error("提取段起点（第 26 行）不是 BAGUA_SYMBOL 常量声明，原版源码形态已变");
}
if (mainLines[BLOCK_END - 1].trim() !== "}") {
  throw new Error("提取段终点（第 1086 行）不是 buildBigPatternChangeSection 收尾，原版源码形态已变");
}
if (!/^class TongSheFaMain\b/.test(mainLines[BLOCK_END + 1] || "")) {
  throw new Error("提取段终点之后不是组件类声明，原版源码形态已变");
}
const block = mainLines.slice(BLOCK_START - 1, BLOCK_END).join("");
const blockLines = mainLines.slice(BLOCK_START - 1, BLOCK_END).length;
const blockLf = block.replace(/\r\n/g, "\n");
// 段内只允许存在原版自带的两个 export（世应/五行关系段）；不得含 import。
const exportInside = block.match(/export function (\w+)/g) || [];
if (exportInside.join(",") !== "export function buildShiYingSection,export function buildWuXingRelationSection") {
  throw new Error(`提取段内 export 集合与预期不符：${exportInside.join(",")}`);
}
if (/^import /m.test(block)) throw new Error("提取段内出现 import，纯计算段假设被破坏");

// ── 2. 组装随包模块（头注明来源与 sha256；正文逐字节） ─────────────────────
const vendoredHeader = `/**
 * 统摄法 纯计算层（原版 \`components/tongshefa/TongSheFaMain.js\` 行 ${BLOCK_START}-${BLOCK_END} 逐字提取）。
 *
 * 来源：星阙 Windows astrostudyui/src/components/tongshefa/TongSheFaMain.js
 *       原始文件 SHA256 ${sha256(mainBytes)}
 *       提取段 SHA256（行尾按 LF 归一化） ${sha256(blockLf)}
 * 本文件为生成产物（scripts/generate-tongshefa-original-source-oracle.cjs），请勿手改。
 *
 * 段内含本技法全部纯计算：常量/文本表、起局 buildTongSheFaModel（本卦/互潜/错亲、
 * 世应、五行关系、五友、六合六穿大局、升降、爻变）、快照文本 buildTongSheFaSnapshot、
 * buildShiYingSection / buildWuXingRelationSection。起局不取时间、不取随机、不访问后端。
 *
 * 与原版仅有的差异：两处依赖导入路径归一化到移动端同源副本
 * （utils/helper → ../liuyao/helper.js；components/gua/GuaConst → ../liuyao/GuaConst.js，
 * 该两文件此前已逐字节随包并有独立 sha256 验收），段内一个字节不改。
 */
import { littleEndian } from "../liuyao/helper.js";
import { Gua8, Gua64, getGua64 } from "../liuyao/GuaConst.js";

// @vendored-body-below
`;

// 段内除 buildShiYingSection/buildWuXingRelationSection 已具名导出外，其余全部经尾部清单导出，
// 供渲染层与计算层共用同一份常量/函数（单一真值来源）。
const EXPORTS = [
  "BAGUA_SYMBOL", "BAGUA_LIST", "BAGUA_MAP", "DEFAULT_SELECTION",
  "POSITION_META", "POSITION_KEYS", "BAGUA_SANJIE_ORDER",
  "ZHI_ELEM_MAP", "SHENG_MAP", "KE_MAP", "KIN_TO_REL", "MAIN_RELATION_LABEL",
  "LIUHE_SET", "LIUCHUAN_SET",
  "YAO_ORIGIN", "LEFT_YAO_META", "RIGHT_YAO_META", "MATRIX_PANEL_META",
  "FIVE_FRIEND_EXPLANATIONS", "OBSERVE_32", "SANJIE_TEXT", "BAGUA_DETAIL", "HOUSE_CHANGE_CN",
  "arrEq", "safeText", "normalizeSelection", "getBagua", "getBaguaByLines", "shortGuaName",
  "linePattern", "linePolarity", "lineAdmit", "lineVerb",
  "buildHexByLines", "buildHex", "buildMutualHex", "buildOppositeHex",
  "parseYaoName", "relationByElem", "buildLineInfos", "getHexElem", "getHouseChangeLabel",
  "getMainRelationCode", "analyzeBigPattern", "analyzeRise", "analyzeYaoChanges", "uniqBagua",
  "buildTongSheFaModel", "formatHexName", "formatBaguaLabel",
  "buildHexSnapshotSection", "buildYaoRowsByMain", "buildSixYaoMainSection", "buildYaoWeiSection",
  "buildTongSheFaSnapshot", "fmtRise", "fmtPatternDetail",
  "groupFiveFriendItems", "fiveFriendDynamicText", "patternExplanation", "buildObserve32Section",
  "buildShiYingSideLines", "buildFiveFriendSection", "buildBigPatternChangeSection",
];
const vendoredTail = `// @vendored-body-end
export {
${EXPORTS.map((name) => `\t${name},`).join("\n")}
};
`;

const vendoredText = `${vendoredHeader}${block}${vendoredTail}`;
fs.mkdirSync(path.dirname(VENDORED), { recursive: true });
fs.writeFileSync(VENDORED, vendoredText, "utf8");

// ── 3. 直接执行原版未改动代码（原版 GuaConst.js + 逐行提取段） ──────────────
const helperShim = `
export function littleEndian(bits){let n=0;for(let i=0;i<bits.length;i++){let v=bits[i];if(v<0){return -1;}n=n|(v<<i);}return n;}
export function randomNum(exp){let expn=exp>0?exp:4;let p=Math.pow(10,expn);return Math.floor(Math.random()*p);}
export function randomStr(len){const txt=['a','b','c','d','e','f','g','h','i','j','k','l','m','n','o','p','q','r','s','t','u','v','w','x','y','z','_0','_1','_2','_3','_4','_5','_6','_7','_8','_9'];let length=len?len:8;const res=[];for(let i=0;i<length;i++){let idx=Math.floor(Math.random()*1000)%txt.length;res.push(txt[idx]);}return res.join('');}
export function formatDate(dt){return '';}
`;
const plugin = {
  name: "tongshefa-original-source-shims",
  setup(build) {
    // 仅拦截原版 utils/helper（其本体依赖 antd/umi 等，无法整体执行）；
    // littleEndian 用原版函数体逐字 shim，本技法只用到它。
    build.onResolve({ filter: /utils\/helper$/ }, () => ({ path: "helper-shim", namespace: "tongshefa" }));
    build.onResolve({ filter: /^tongshefa-helper$/ }, () => ({ path: "helper-shim", namespace: "tongshefa" }));
    build.onLoad({ filter: /.*/, namespace: "tongshefa" }, () => ({ contents: helperShim, loader: "js" }));
  },
};

const BAGUA = ["乾", "兑", "离", "震", "巽", "坎", "艮", "坤"];
const DEFAULT_SELECTION = { taiyin: "巽", taiyang: "坤", shaoyang: "震", shaoyin: "震" };

function buildDetailedSelections() {
  const out = [];
  const seen = new Set();
  const push = (selection) => {
    const key = [selection.taiyin, selection.taiyang, selection.shaoyang, selection.shaoyin].join("");
    if (seen.has(key)) return;
    seen.add(key);
    out.push(selection);
  };
  push({ ...DEFAULT_SELECTION });
  // 全同起局 8 组
  for (const a of BAGUA) push({ taiyin: a, taiyang: a, shaoyang: a, shaoyin: a });
  // 太阴×少阳 8×8 网格（太阳/少阴取默认）
  for (const a of BAGUA) {
    for (const c of BAGUA) push({ taiyin: a, taiyang: DEFAULT_SELECTION.taiyang, shaoyang: c, shaoyin: DEFAULT_SELECTION.shaoyin });
  }
  // 太阳×少阴 8×8 网格（太阴/少阳取默认）
  for (const b of BAGUA) {
    for (const d of BAGUA) push({ taiyin: DEFAULT_SELECTION.taiyin, taiyang: b, shaoyang: DEFAULT_SELECTION.shaoyang, shaoyin: d });
  }
  // 确定性等距抽样补足到 256（对 8^4 全枚举按与 4096 互质的步长 17 取模遍历，保证四位置覆盖均匀）
  for (let k = 0; out.length < 256; k++) {
    let idx = (k * 17) % 4096;
    const d = idx % 8; idx = (idx - d) / 8;
    const c = idx % 8; idx = (idx - c) / 8;
    const b = idx % 8; idx = (idx - b) / 8;
    const a = idx % 8;
    push({ taiyin: BAGUA[a], taiyang: BAGUA[b], shaoyang: BAGUA[c], shaoyin: BAGUA[d] });
    if (k > 8192) throw new Error("确定性抽样未能补足 256 组");
  }
  if (out.length !== 256) throw new Error(`详细样例应为 256 组，实际 ${out.length}`);
  return out;
}

function buildAllSelections() {
  const out = [];
  for (const a of BAGUA) {
    for (const b of BAGUA) {
      for (const c of BAGUA) {
        for (const d of BAGUA) out.push({ taiyin: a, taiyang: b, shaoyang: c, shaoyin: d });
      }
    }
  }
  if (out.length !== 4096) throw new Error(`全组合应为 4096，实际 ${out.length}`);
  return out;
}

function hexField(hex) {
  return {
    name: hex && hex.gua ? hex.gua.name : "—",
    house: hex && hex.gua && hex.gua.house ? `${hex.gua.house.name}宫${hex.gua.house.elem}` : "—",
    upper: hex && hex.upper ? hex.upper.name : "—",
    lower: hex && hex.lower ? hex.lower.name : "—",
    lines: hex ? hex.lines.slice(0) : [],
  };
}
function lineField(info) {
  return {
    line: info.line, value: info.value, pattern: info.pattern, branch: info.branch,
    elem: info.elem, kin: info.kin, ownRel: info.ownRel, shiYing: info.shiYing,
  };
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "horosa-tongshefa-"));
const entryPath = path.join(tmp, "original-entry.js");
fs.writeFileSync(
  entryPath,
  `import { littleEndian } from "tongshefa-helper";
import { Gua8, Gua64, getGua64 } from ${JSON.stringify(GUA_CONST)};
${block}
export { buildTongSheFaModel, buildTongSheFaSnapshot };
`,
  "utf8",
);

(async () => {
  const bundle = await esbuild.build({
    entryPoints: [entryPath],
    bundle: true,
    write: false,
    platform: "node",
    format: "cjs",
    target: "node20",
    plugins: [plugin],
  });
  const oraclePath = path.join(tmp, "tongshefa-oracle.cjs");
  const mod = new Module(oraclePath);
  mod.filename = oraclePath;
  mod.paths = module.paths;
  mod._compile(bundle.outputFiles[0].text, oraclePath);
  const { buildTongSheFaModel, buildTongSheFaSnapshot, buildShiYingSection, buildWuXingRelationSection } = mod.exports;
  for (const [name, fn] of Object.entries({ buildTongSheFaModel, buildTongSheFaSnapshot, buildShiYingSection, buildWuXingRelationSection })) {
    if (typeof fn !== "function") throw new Error(`原版提取段缺少导出函数 ${name}`);
  }

  const pipeline = (selection) => {
    const model = buildTongSheFaModel(selection);
    const snapshot = `${buildTongSheFaSnapshot(model) || ""}`;
    const shiYing = (buildShiYingSection(model) || []).join("\n");
    const wuXing = (buildWuXingRelationSection(model) || []).join("\n");
    if (!snapshot.trim()) throw new Error(`快照为空：${JSON.stringify(selection)}`);
    return { model, snapshot, shiYing, wuXing };
  };

  const cases = buildDetailedSelections().map((selection, idx) => {
    const { model, snapshot, shiYing, wuXing } = pipeline(selection);
    return {
      id: `c${String(idx + 1).padStart(3, "0")}`,
      selection,
      shas: {
        model: shaOf(model),
        snapshot: sha256(snapshot),
        shiYing: sha256(shiYing),
        wuXing: sha256(wuXing),
      },
      fields: {
        baseLeft: hexField(model.baseLeft),
        baseRight: hexField(model.baseRight),
        mutualLeft: hexField(model.mutualLeft),
        mutualRight: hexField(model.mutualRight),
        oppositeLeft: hexField(model.oppositeLeft),
        oppositeRight: hexField(model.oppositeRight),
        leftElem: model.leftElem,
        rightElem: model.rightElem,
        leftHouseLabel: model.leftHouseLabel,
        rightHouseLabel: model.rightHouseLabel,
        mainRelation: model.mainRelation,
        mainRelationLabel: model.mainRelationLabel,
        leftBigPattern: model.leftBigPattern,
        rightBigPattern: model.rightBigPattern,
        leftRise: model.leftRise,
        rightRise: model.rightRise,
        yaoChanges: model.yaoChanges,
        baguaPicked: model.baguaPicked.map((item) => item.key),
        leftLines: model.leftLines.map(lineField),
        rightLines: model.rightLines.map(lineField),
      },
      snapshot,
    };
  });

  const allCombos = buildAllSelections().map((selection) => {
    const { model, snapshot } = pipeline(selection);
    return {
      s: [selection.taiyin, selection.taiyang, selection.shaoyang, selection.shaoyin].join(""),
      m: shaOf(model),
      t: sha256(snapshot),
    };
  });

  const fixture = {
    meta: {
      source: "astrostudyui/src/components/tongshefa/TongSheFaMain.js",
      sourceSha256: sha256(mainBytes),
      block: {
        start: BLOCK_START,
        end: BLOCK_END,
        lines: blockLines,
        shaRaw: sha256(block),
        shaLf: sha256(blockLf),
      },
      guaConst: {
        source: "astrostudyui/src/components/gua/GuaConst.js",
        sha256: sha256(fs.readFileSync(GUA_CONST)),
      },
      helper: { source: "astrostudyui/src/utils/helper.js", kind: "littleEndian 原版函数体 shim（本技法只用 littleEndian）" },
      vendoredFile: {
        path: "web/src/platform/tongshefa/tongshefaReference.js",
        bodyMarker: "// @vendored-body-below",
        bodyEndMarker: "// @vendored-body-end",
        imports: "utils/helper → ../liuyao/helper.js；components/gua/GuaConst → ../liuyao/GuaConst.js（唯一差异）",
      },
      cases: { detailed: cases.length, allCombos: allCombos.length },
      note: "金标由 node 直接执行原版未改动代码生成：原版 GuaConst.js 逐字节 + TongSheFaMain.js 行 26-1086 逐行提取段；256 组全字段+快照全文，4096 全组合 model/snapshot 摘要。",
    },
    cases,
    allCombos,
  };
  fs.mkdirSync(path.dirname(FIXTURE), { recursive: true });
  fs.writeFileSync(FIXTURE, `${JSON.stringify(fixture)}\n`, "utf8");
  fs.rmSync(tmp, { recursive: true, force: true });

  console.log(
    JSON.stringify(
      {
        vendored: path.relative(repoRoot, VENDORED),
        fixture: path.relative(repoRoot, FIXTURE),
        fixtureKB: Math.round(fs.statSync(FIXTURE).size / 1024),
        detailedCases: cases.length,
        allCombos: allCombos.length,
        block: { start: BLOCK_START, end: BLOCK_END, lines: blockLines, shaLf: sha256(blockLf) },
      },
      null,
      2,
    ),
  );
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
