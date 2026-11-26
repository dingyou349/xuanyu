// 辅助菜单·八卦类象 的原版金标 + 原版数据随包。
//
// 原版链路（星阙 Windows）：
//   ① 前端 `components/gua/DoubleMeiyiGuaSym.js::requestGuaDesc` 由上下两个三爻卦推
//      本卦/互卦/上1/上2/下1/下2/通卦/伏卦与它们的「反卦」，共 16 个六爻串；
//   ② 服务端 `astrostudycn` 的 `GuaController./gua/desc`（GuaHelper.getGua）与
//      `./gua/meiyi`（GuaHelper.getMeiyiGua）只是按名取 `resources/gua/*.json`（64 个）
//      与 `resources/meihuayi/*.json`（8 个）里的对象。
// 本脚本：把 ①②两处的原版文件逐字节复制到移动端随包目录，并把 ① 的爻变推导在真实 JS
// 引擎里对 8×8 三爻卦组合全量执行，冻结成金标（含爻变片段的 sha256 供复核）。
//
// 运行：node scripts/generate-gua-symbolize-original-source-oracle.cjs
// 产出：web/public/data/auxiliary/gua/*.json、web/public/data/auxiliary/meihuayi/*.json
//       web/tests/fixtures/gua-symbolize-original-source-oracle.json
const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");

const repoRoot = path.join(__dirname, "..");
const publicRoot = path.join(repoRoot, "web", "public", "data", "auxiliary");
const FIXTURE = path.join(repoRoot, "web", "tests", "fixtures", "gua-symbolize-original-source-oracle.json");

const wsRoot = path.join(
  process.env.USERPROFILE,
  "Desktop",
  "Horosa",
  "Horosa-Web-App-comprehensively-improved-Windows",
  "local",
  "workspace",
  "Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c",
);
const guaDir = path.join(wsRoot, "astrostudysrv", "astrostudycn", "src", "main", "resources", "gua");
const meiyiDir = path.join(wsRoot, "astrostudysrv", "astrostudycn", "src", "main", "resources", "meihuayi");
const doubleMeiyiJs = path.join(wsRoot, "astrostudyui", "src", "components", "gua", "DoubleMeiyiGuaSym.js");

const sha256 = (buf) => crypto.createHash("sha256").update(buf).digest("hex");

// ── ① 原版数据逐字节随包 ─────────────────────────────────────────────
const hashes = { gua: {}, meihuayi: {} };
function copyDir(from, to, hashes) {
  fs.mkdirSync(to, { recursive: true });
  const names = fs.readdirSync(from).filter((n) => n.endsWith(".json")).sort();
  for (const name of names) {
    const bytes = fs.readFileSync(path.join(from, name));
    hashes[name] = sha256(bytes);
    fs.writeFileSync(path.join(to, name), bytes);
  }
  return names;
}
const guaFiles = copyDir(guaDir, path.join(publicRoot, "gua"), hashes.gua);
const meiyiFiles = copyDir(meiyiDir, path.join(publicRoot, "meihuayi"), hashes.meihuayi);
if (guaFiles.length !== 64) throw new Error(`原版 gua 数据应为 64 个，实际 ${guaFiles.length}`);
if (meiyiFiles.length !== 8) throw new Error(`原版 meihuayi 数据应为 8 个，实际 ${meiyiFiles.length}`);

// ── ② 从前端逐字提取爻变推导并真实执行 ────────────────────────────────
const jsBytes = fs.readFileSync(doubleMeiyiJs);
const jsSrc = jsBytes.toString("utf8");
// 原版文件是 CRLF 行尾，锚点必须容忍 \r
const block = jsSrc.match(/let huUpYao = \[[\s\S]*?fuyaoInverse\.join\(''\)\r?\n {12}\],\r?\n {8}\};/);
if (!block) throw new Error("无法从原版 DoubleMeiyiGuaSym.js 逐字提取爻变推导块（源码形态已变）");

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "horosa-guasym-"));
const modPath = path.join(tmp, "deriveYao.mjs");
fs.writeFileSync(
  modPath,
  `export function deriveYao(upyao, downyao){
${block[0]}
        return params;
}
`,
);

(async () => {
  const { deriveYao } = await import(require("url").pathToFileURL(modPath).href);

  const meiyi = {};
  for (const name of meiyiFiles) {
    meiyi[name] = JSON.parse(fs.readFileSync(path.join(meiyiDir, name), "utf8"));
  }
  const meiyiList = Object.entries(meiyi).map(([file, value]) => ({ file, ...value }));

  const cases = [];
  for (const up of meiyiList) {
    for (const down of meiyiList) {
      const params = deriveYao(up.yao, down.yao);
      cases.push({
        up: { file: up.file, abrname: up.abrname, name: up.name, yao: up.yao },
        down: { file: down.file, abrname: down.abrname, name: down.name, yao: down.yao },
        guaNames: params.name,
      });
    }
  }
  if (cases.length !== 64) throw new Error(`上下卦组合应为 64，实际 ${cases.length}`);

  // 互卦用的两个三爻串（原版 huUpYao/huDownYao 单独走 /gua/meiyi）
  const huCases = meiyiList.flatMap((up) =>
    meiyiList.map((down) => ({
      up: up.file,
      down: down.file,
      huUp: [down.yao[2], up.yao[0], up.yao[1]].join(""),
      huDown: [down.yao[1], down.yao[2], up.yao[0]].join(""),
    })),
  );

  fs.writeFileSync(
    FIXTURE,
    `${JSON.stringify(
      {
        source: {
          data: {
            gua: "astrostudysrv/astrostudycn/src/main/resources/gua/*.json",
            meihuayi: "astrostudysrv/astrostudycn/src/main/resources/meihuayi/*.json",
          },
          deriveBlock: "astrostudyui/src/components/gua/DoubleMeiyiGuaSym.js::requestGuaDesc 爻变段",
          sha256: {
            "DoubleMeiyiGuaSym.js": sha256(jsBytes),
            deriveBlock: sha256(block[0]),
            gua: hashes.gua,
            meihuayi: hashes.meihuayi,
          },
          note: "数据为原版文件逐字节副本；爻变推导由原版函数体逐字提取后经 node 执行，8×8 组合全量冻结",
        },
        cases,
        huCases,
      },
      null,
      1,
    )}\n`,
    "utf8",
  );

  fs.rmSync(tmp, { recursive: true, force: true });
  console.log(
    JSON.stringify(
      {
        gua: guaFiles.length,
        meihuayi: meiyiFiles.length,
        cases: cases.length,
        fixture: path.relative(repoRoot, FIXTURE),
      },
      null,
      2,
    ),
  );
})();
