// 辅助菜单·八字规则 的原版金标。
//
// 原版面板（components/commtools/BaziPithy.js）自身的逻辑只有两件事：
//   ① 从 /common/pithy 取 bazipithy.json（服务端 BaZiPithyHelper 就是原样回吐该文件）；
//   ② 用 utils/helper.twoTextOneLine 把断语数组按行合并后铺版。
// 本脚本把 twoTextOneLine 的函数体从原版 helper.js 里【逐字提取】后在真实 JS 引擎里执行，
// 覆盖原版断语表里的每一个数组 + 若干边界长度，冻结成金标；同时记录两份原版文件的 sha256，
// 供移动端测试核对随包副本是否逐字节一致。
//
// 运行：node scripts/generate-bazi-pithy-original-source-oracle.cjs
// 产出：web/tests/fixtures/bazi-pithy-original-source-oracle.json
const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");

const repoRoot = path.join(__dirname, "..");
const OUT = path.join(repoRoot, "web", "tests", "fixtures", "bazi-pithy-original-source-oracle.json");

const uiRoot = path.join(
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
const srvHelper = path.join(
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
  "spacex",
  "astrostudy",
  "helper",
);

const helperBytes = fs.readFileSync(path.join(uiRoot, "utils", "helper.js"));
const pithyBytes = fs.readFileSync(path.join(srvHelper, "bazipithy.json"));
const sha256 = (buf) => crypto.createHash("sha256").update(buf).digest("hex");

const helperSrc = helperBytes.toString("utf8");
const match = helperSrc.match(/export function twoTextOneLine\(ary, howmanyLines\)\{[\s\S]*?\n\}/);
if (!match) throw new Error("无法从原版 helper.js 逐字提取 twoTextOneLine（源码形态已变）");

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "horosa-pithy-"));
const modulePath = path.join(tmp, "twoTextOneLine.mjs");
// 原版函数自带 export，直接作为模块写入（函数体逐字未改）
fs.writeFileSync(modulePath, `${match[0]}\n`);

// eslint-disable-next-line
const original = require("url").pathToFileURL(modulePath).href;

(async () => {
  const { twoTextOneLine } = await import(original);
  const pithy = JSON.parse(pithyBytes.toString("utf8"));

  const cases = [];
  const push = (ary, howmanyLines) => {
    cases.push({ ary, howmanyLines: howmanyLines === undefined ? null : howmanyLines, out: twoTextOneLine(ary, howmanyLines) });
  };

  // 原版断语表里的每一个数组，按面板实际使用的行数（genCol：仅子息/格局/顺逆/清浊为 2）
  const TWO_LINE_SECTIONS = ["子息", "格局", "顺逆", "清浊"];
  for (const [section, value] of Object.entries(pithy)) {
    if (section === "三字诀" || section === "四字诀" || section === "纳音断运") continue;
    if (section === "五行颠倒") {
      // 五行颠倒的值是数组，但面板用 join('，') 而非 twoTextOneLine；仍纳入以固定口径
      for (const item of Object.values(value)) push(item, 1);
      continue;
    }
    if (!Array.isArray(value)) continue;
    // 面板对每个顶层段落调用 genCol(key, pithy[key], howmanylines)
    push(value, TWO_LINE_SECTIONS.includes(section) ? 2 : 1);
  }
  for (const sub of Object.values(pithy["从格"] || {})) push(sub, undefined);

  // 边界长度：0/1/2/3/5/7 项 × 行数 1/2/3/未传
  for (const n of [0, 1, 2, 3, 5, 7]) {
    const ary = Array.from({ length: n }, (_, i) => `断语${i + 1}`);
    for (const lines of [undefined, 1, 2, 3]) push(ary, lines);
  }

  fs.writeFileSync(
    OUT,
    `${JSON.stringify(
      {
        source: {
          helper: "astrostudyui/src/utils/helper.js",
          pithy: "astrostudysrv/astrostudy/src/main/java/spacex/astrostudy/helper/bazipithy.json",
          sha256: { "helper.js": sha256(helperBytes), "bazipithy.json": sha256(pithyBytes) },
          note: "twoTextOneLine 函数体逐字提取后由 node 执行；断语表数组取自原版 bazipithy.json 全文",
        },
        cases,
      },
      null,
      1,
    )}\n`,
    "utf8",
  );
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log(JSON.stringify({ out: path.relative(repoRoot, OUT), cases: cases.length, sha256: { "helper.js": sha256(helperBytes), "bazipithy.json": sha256(pithyBytes) } }, null, 2));
})();
