// Independently execute the untouched Windows 六爻 engine (astrostudyui/components/gua/*.js)
// to freeze original-source goldens. The mobile port must match these bytes-for-bytes.
//
// Only two dependency imports are intercepted (`utils/helper`, `utils/safeStorage`); those
// are reproduced here with the original bodies (helper) or a storage-free stub whose absence
// cannot affect analysis inputs. Engine files themselves are hashed and never modified.
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const Module = require("module");
const esbuild = require("../web/node_modules/esbuild");

const base = path.join(
  process.env.USERPROFILE,
  "Desktop",
  "Horosa",
  "Horosa-Web-App-comprehensively-improved-Windows",
  "local",
  "workspace",
  "Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c",
  "astrostudyui",
  "src",
  "components",
  "gua",
);

const ENGINE_FILES = [
  "GuaConst.js", "LiuYaoConst.js", "LiuYaoEngine.js", "liuyaoDongBian.js",
  "liuyaoLiuShen.js", "liuyaoShenSha.js", "liuyaoShenShaEx.js", "liuyaoYongShen.js",
  "liuyaoYingQi.js", "liuyaoTianshi.js", "liuyaoDuanJue.js", "liuyaoGuFa.js",
  "liuyaoReference.js", "liuyaoSchools.js", "liuyaoFacade.js",
  "data/tianjiShenSha.js", "data/tianjiGuaLore.js", "data/tianjiZhanleiCore.js",
  "data/liuyaoJiangRef.js", "data/liuyaoDoctrineCache.js",
];

const originalFiles = {};
const normalizedFiles = {};
const normalizeImports = (bytes) =>
  bytes
    .toString("utf8")
    .replace(/'..\/..\/utils\/helper'/g, "'./helper.js'")
    .replace(/'..\/..\/utils\/safeStorage'/g, "'./safeStorage.js'");
for (const name of ENGINE_FILES) {
  const bytes = fs.readFileSync(path.join(base, name));
  originalFiles[name] = crypto.createHash("sha256").update(bytes).digest("hex");
  // 移动端副本唯一允许的差异：两处外部依赖路径改写。归一化后必须逐字节一致。
  normalizedFiles[name] = crypto.createHash("sha256").update(normalizeImports(bytes)).digest("hex");
}

const helperShim = `
export function littleEndian(bits){let n=0;for(let i=0;i<bits.length;i++){let v=bits[i];if(v<0){return -1;}n=n|(v<<i);}return n;}
export function randomStr(len){const txt=['a','b','c','d','e','f','g','h','i','j','k','l','m','n','o','p','q','r','s','t','u','v','w','x','y','z','_0','_1','_2','_3','_4','_5','_6','_7','_8','_9'];let length=len?len:8;const res=[];for(let i=0;i<length;i++){let idx=Math.floor(Math.random()*1000)%txt.length;res.push(txt[idx]);}return res.join('');}
export function randomNum(exp){let expn=exp>0?exp:4;let p=Math.pow(10,expn);return Math.floor(Math.random()*p);}
export function formatDate(dt){return '';}
`;
const storageShim = `
export function safeLocalStorageGet(){return null;}
export function safeLocalStorageSet(){return false;}
export function safeLocalStorageRemove(){return false;}
`;

const plugin = {
  name: "liuyao-original-source-shims",
  setup(build) {
    build.onResolve({ filter: /utils\/helper$/ }, () => ({ path: "helper-shim", namespace: "liuyao" }));
    build.onResolve({ filter: /utils\/safeStorage$/ }, () => ({ path: "storage-shim", namespace: "liuyao" }));
    build.onLoad({ filter: /.*/, namespace: "liuyao" }, (args) => ({
      contents: args.path === "helper-shim" ? helperShim : storageShim,
      loader: "js",
    }));
  },
};

const CONTEXTS = [
  { dayGan: "甲", dayZhi: "子", monthGan: "丙", monthZhi: "寅", monthNum: 1, yearGan: "乙", yearZhi: "巳", hourZhi: "午", jieqiName: "立春" },
  { dayGan: "庚", dayZhi: "申", monthGan: "戊", monthZhi: "子", monthNum: 11, yearGan: "辛", yearZhi: "酉", hourZhi: "子", jieqiName: "大雪" },
  { dayGan: "丁", dayZhi: "卯", monthGan: "壬", monthZhi: "戌", monthNum: 9, yearGan: "癸", yearZhi: "亥", hourZhi: "酉", jieqiName: "霜降" },
  { dayGan: "甲", dayZhi: "戌", monthGan: "己", monthZhi: "卯", monthNum: 2, yearGan: "丙", yearZhi: "午", hourZhi: "辰", jieqiName: "雨水" },
];

const MOVING_SETS = [[], [1], [2, 5], [1, 3, 6]];
const SETTINGS_VARIANTS = [
  null,
  { sixGods: false },
  { shensha: { on: false } },
  { tuChangsheng: "fire" },
];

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

async function main() {
  const entry = `import * as F from "./liuyaoFacade.js";
import { Gua64, Gua8, ZiList, HourZi, randYao, getXunEmpty } from "./GuaConst.js";
import { yarrowYaoFromRoll } from "./LiuYaoConst.js";
module.exports = { F, Gua64, Gua8, ZiList, HourZi, randYao, getXunEmpty, yarrowYaoFromRoll };`;
  const bundle = await esbuild.build({
    stdin: { contents: entry, resolveDir: base, sourcefile: "original-liuyao-engine.js", loader: "js" },
    bundle: true,
    write: false,
    platform: "node",
    format: "cjs",
    target: "node20",
    plugins: [plugin],
  });
  const oraclePath = path.join(base, "__liuyao_oracle.cjs");
  const mod = new Module(oraclePath);
  mod.filename = oraclePath;
  mod.paths = module.paths;
  mod._compile(bundle.outputFiles[0].text, oraclePath);
  const { F, Gua64, Gua8, ZiList, HourZi, yarrowYaoFromRoll, getXunEmpty } = mod.exports;

  for (const name of ["guaFromLines", "analyzeLiuyao"]) {
    if (typeof F[name] !== "function") throw Error(`missing original export ${name}`);
  }
  if (!Array.isArray(Gua64) || Gua64.length === 0) throw Error("Gua64 table missing");
  if (!Array.isArray(Gua8) || Gua8.length !== 8) throw Error("Gua8 table missing");

  // 64 卦（按 Gua64 原始顺序）→ 六爻线值（初爻→上爻）
  const guas = Gua64
    .map((g, index) => (g && Array.isArray(g.value) && g.value.length === 6 ? { index, name: g.name, lines: g.value } : null))
    .filter(Boolean);

  const cases = [];
  const matrix = [];
  let fullQuota = 12;

  const push = (id, lines, moving, ctx, settings, full) => {
    const gua = F.guaFromLines(lines);
    if (!gua) throw Error(`original guaFromLines rejected ${id}`);
    const result = F.analyzeLiuyao(gua, moving, ctx, settings);
    if (!result || !Array.isArray(result.yaos) || result.yaos.length !== 6) {
      throw Error(`original analyzeLiuyao produced no six lines for ${id}`);
    }
    const payload = JSON.parse(JSON.stringify(result));
    const digest = crypto.createHash("sha256").update(canonical(payload)).digest("hex");
    const record = { id, lines, moving, ctx, settings, sha256: digest };
    matrix.push(record);
    if (full && fullQuota > 0) {
      fullQuota -= 1;
      cases.push({ ...record, expected: payload });
    }
  };

  guas.forEach((g, i) => {
    MOVING_SETS.forEach((moving, mi) => {
      CONTEXTS.forEach((ctx, ci) => {
        const settings = SETTINGS_VARIANTS[(i + mi + ci) % SETTINGS_VARIANTS.length];
        push(`gua-${g.index}-${mi}-${ci}`, g.lines, moving, ctx, settings, fullQuota > 0);
      });
    });
    // 每个卦至少覆盖一次第四个上下文与 settings 变体
    push(`gua-${g.index}-extra`, g.lines, [3, 6], CONTEXTS[3], SETTINGS_VARIANTS[1 + (i % 3)], false);
  });

  // 起卦公式金标（时间/数字/蓍草）
  const timeCases = [];
  const nongliSamples = [
    { year: "乙巳", yearJieqi: "乙巳", yearGanZi: "乙巳", monthGanZi: "丙寅", dayGanZi: "甲子", timeGanZi: "庚午", time: "庚午", monthInt: 1, dayInt: 5, jieqi: "立春" },
    { year: "丙午", yearJieqi: "丙午", yearGanZi: "丙午", monthGanZi: "癸巳", dayGanZi: "丁卯", timeGanZi: "己酉", time: "己酉", monthInt: 4, dayInt: 21, jieqi: "小满" },
    { year: "癸亥", yearJieqi: "癸亥", yearGanZi: "癸亥", monthGanZi: "壬戌", dayGanZi: "庚申", timeGanZi: "丙子", time: "丙子", monthInt: 9, dayInt: 12, jieqi: "霜降" },
  ];
  for (const nongli of nongliSamples) {
    const y = ZiList.indexOf(String(nongli.year).substr(1)) + 1;
    const t = ZiList.indexOf(String(nongli.time).substr(1)) + 1;
    let up = ((y + nongli.monthInt + nongli.dayInt) % 8) - 1;
    up = up < 0 ? 7 : up;
    let down = ((y + nongli.monthInt + nongli.dayInt + t) % 8) - 1;
    down = down < 0 ? 7 : down;
    let cyao = ((y + nongli.monthInt + nongli.dayInt + t) % 6) - 1;
    cyao = cyao < 0 ? 5 : cyao;
    const lines = [...Gua8[down].value, ...Gua8[up].value];
    timeCases.push({ nongli, up, down, moving: cyao + 1, lines, upName: Gua8[up].name, downName: Gua8[down].name });
  }

  const yarrowCases = Array.from({ length: 16 }, (_, roll) => ({ roll, ...yarrowYaoFromRoll(roll) }));
  const xunEmptyCases = [];
  for (const dayGan of ["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸"]) {
    for (const dayZhi of ["子", "戌", "申", "午", "辰", "寅"]) {
      xunEmptyCases.push({ dayGan, dayZhi, kong: getXunEmpty(dayGan, dayZhi) });
    }
  }

  const output = {
    schema: 1,
    meta: {
      basis: "Windows astrostudyui/src/components/gua untouched original JS executed via esbuild",
      sourceRoot: "astrostudyui/src/components/gua",
      originalFiles,
      normalizedFiles,
      allowedDelta: "仅 '../../utils/helper' 与 '../../utils/safeStorage' 两个导入路径改写为本地同构实现",
      contexts: CONTEXTS,
      movingSets: MOVING_SETS,
      settingsVariants: SETTINGS_VARIANTS,
      guaCount: guas.length,
      matrixCaseCount: matrix.length,
      fullCaseCount: cases.length,
      canonicalRule: "recursively sorted object keys, JSON.stringify",
    },
    cases,
    matrix,
    timeCasting: timeCases,
    yarrowCasting: yarrowCases,
    xunEmpty: xunEmptyCases,
    guaTable: guas.map((g) => ({ index: g.index, name: g.name, lines: g.lines })),
  };
  const outPath = path.join(__dirname, "..", "web", "tests", "fixtures", "liuyao-original-source-oracle.json");
  fs.writeFileSync(outPath, JSON.stringify(output, null, 2) + "\n", "utf8");
  const bytes = fs.statSync(outPath).size;
  console.log(`liuyao oracle: ${matrix.length} matrix cases, ${cases.length} full, ${timeCases.length} time casts, ${yarrowCases.length} yarrow rolls -> ${outPath} (${bytes} bytes)`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
