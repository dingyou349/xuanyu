// Independently execute the untouched Windows 风水 school modules
// (astrostudyui/src/components/fengshui/*.js, 39 pure files) to freeze goldens.
// The mobile port vendors these files byte-identically; this script hashes them
// and records real outputs for every exported school function.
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
  "fengshui",
);

const PURE_FILES = fs
  .readdirSync(base)
  .filter((f) => f.endsWith(".js"))
  .filter((f) => {
    const text = fs.readFileSync(path.join(base, f), "utf8");
    const external = text.split("\n").filter((l) => l.startsWith("import") && !l.includes("'./") && !l.includes('"./'));
    return !external.some((l) => /react|antd|xq-ui|utils\/|graph\/|comp\//.test(l));
  })
  .sort();

const hashes = {};
for (const f of PURE_FILES) {
  hashes[f] = crypto.createHash("sha256").update(fs.readFileSync(path.join(base, f))).digest("hex");
}

const MODULES = [
  "fengshuiData", "liqiCore", "fengshuiGeom", "fengshuiDaguaDeepData", "fengshuiDeclinationData",
  "fengshuiDuanyuData", "fengshuiHuashaData", "fengshuiJinsuoDuanjue", "fengshuiLiqiDeepData",
  "fengshuiLuopanData", "fengshuiSanheShuifa", "fengshuiShuilongData", "fengshuiStanceData",
  "fengshuiXingshiData", "fengshuiZeriDeepData", "fengshuiZhaiduanData", "baguaData",
  "baguaCore", "bazhai", "dagua", "daxuankong", "fuxing", "huasha", "jingyin", "jinsuo",
  "luopanTools", "mingli", "naqiRules", "neijuGeometry", "qiankun", "sanhe", "shuilong",
  "xingshi", "xuankong", "xuankongLiufa", "zeri", "zeriDeep", "zhaiduan", "zibai",
];

async function main() {
  const entry = MODULES.filter((m) => PURE_FILES.includes(`${m}.js`))
    .map((m) => `import * as ${m} from "./${m}.js";`)
    .join("\n") + "\nmodule.exports={" + MODULES.filter((m) => PURE_FILES.includes(`${m}.js`)).join(",") + "};";
  const bundle = await esbuild.build({
    stdin: { contents: entry, resolveDir: base, sourcefile: "original-fengshui-remainder.js", loader: "js" },
    bundle: true, write: false, platform: "node", format: "cjs", target: "node20",
    nodePaths: [path.resolve(__dirname, "../web/node_modules")],
  });
  const out = path.join(base, "__fengshui_remainder_oracle.cjs");
  const mod = new Module(out);
  mod.filename = out;
  mod.paths = module.paths;
  mod._compile(bundle.outputFiles[0].text, out);
  const M = mod.exports;

  const SHANS = Object.keys(M.fengshuiData.SHAN_24);
  const GUAS = ["乾", "兑", "离", "震", "巽", "坎", "艮", "坤"];
  const GONGS = [1, 2, 3, 4, 6, 7, 8, 9];

  const cases = [];
  const add = (fn, args, invoke) => {
    let expected;
    try {
      expected = invoke();
      if (expected === undefined) expected = null;
      else expected = JSON.parse(JSON.stringify(expected));
    } catch (error) {
      expected = { __error: String(error && error.message ? error.message : error) };
    }
    cases.push({ fn, args, expected });
  };

  // 乾坤国宝
  for (const zuoGua of GUAS) {
    add("qiankun", [{ zuoGua }], () => M.qiankun.qiankun({ zuoGua }));
    add("qiankun", [{ zuoGua, waters: { 1: "lai", 2: "qu", 6: "ju" } }],
      () => M.qiankun.qiankun({ zuoGua, waters: { 1: "lai", 2: "qu", 6: "ju" } }));
  }

  // 金锁玉关
  for (const yun of [8, 9]) {
    for (const sectorKind of [null, "good", "bad"]) {
      const sectors = {};
      if (sectorKind === "good") GONGS.forEach((g) => (sectors[g] = "sha"));
      if (sectorKind === "bad") GONGS.forEach((g) => (sectors[g] = "shui"));
      add("jinsuo", [{ yun, sectors }], () => M.jinsuo.jinsuo({ yun, sectors }));
    }
  }
  for (const shan of ["子", "午", "卯", "酉", "乾", "巽"]) {
    add("jinsuoXingOptionsFor", [shan, true], () => M.jinsuo.jinsuoXingOptionsFor(shan, true));
    add("jinsuoXingOptionsFor", [shan, false], () => M.jinsuo.jinsuoXingOptionsFor(shan, false));
  }

  // 紫白飞星
  for (const year of [1950, 1984, 2000, 2024, 2026, 2043]) for (const month of [1, 6, 12]) {
    add("monthCenter", [year, month], () => M.zibai.monthCenter(year, month));
  }
  for (const [y, m, d] of [[2026, 1, 1], [2026, 5, 18], [2000, 2, 29], [1999, 12, 31]]) {
    add("dayCenter", [y, m, d], () => M.zibai.dayCenter(y, m, d));
    for (const hour of [0, 6, 12, 18, 23]) add("hourCenter", [y, m, d, hour], () => M.zibai.hourCenter(y, m, d, hour));
    add("zibai", [{ year: y, month: m, date: d }], () => M.zibai.zibai({ year: y, month: m, date: d }));
  }

  // 辅星水法
  for (const benGua of GUAS) for (const qiFrom of ["xiang", "zuo"]) {
    add("fuxing", [{ benGua, qiFrom }], () => M.fuxing.fuxing({ benGua, qiFrom }));
  }
  add("fuxing", [{ benGua: "坎", qiFrom: "xiang", waters: { 1: "lai", 2: "qu", 6: "ju", 9: "ju" } }],
    () => M.fuxing.fuxing({ benGua: "坎", qiFrom: "xiang", waters: { 1: "lai", 2: "qu", 6: "ju", 9: "ju" } }));

  // 净阴净阳
  for (const long of ["乾", "坤", "艮", "巽"]) for (const xiang of ["甲", "乙", "丙", "丁"]) {
    add("jingyin", [{ long, xiang, water: "坤" }], () => M.jingyin.jingyin({ long, xiang, water: "坤" }));
  }

  // 玄空大卦
  for (const yun of [1, 5, 9]) for (const yunScheme of ["struct", "input"]) {
    add("dagua", [{ xiangLower: "乾", xiangUpper: "乾", yun, yunScheme }],
      () => M.dagua.dagua({ xiangLower: "乾", xiangUpper: "乾", yun, yunScheme }));
    add("dagua", [{ xiangLower: "坎", xiangUpper: "离", yun, yunScheme, deg: 12.5 }],
      () => M.dagua.dagua({ xiangLower: "坎", xiangUpper: "离", yun, yunScheme, deg: 12.5 }));
  }
  add("dagua", [{ xiangLower: "乾", xiangUpper: "乾", yun: 9, showDeep: true }],
    () => M.dagua.dagua({ xiangLower: "乾", xiangUpper: "乾", yun: 9, showDeep: true }));

  // 形势峦头
  const xingshiCases = [
    {}, { longSheng: true, boHuan: true, guoXiaGood: true },
    { longSheng: false, longStar: M.fengshuiData.XINGSHI_9STAR[0].name },
    { xueType: true, dingXue: true, zhengXue: ["a", "b", "c", "d"] },
    { guiSha: ["a", "b"], xiongSha: ["c"], shaYouQing: true },
    { shuiCheng: M.fengshuiData.SHUICHENG_5[0].name },
  ];
  for (const sel of xingshiCases) add("xingshi", [sel], () => M.xingshi.xingshi(sel));

  // 择日（年神/日课/造命）
  for (const year of [1950, 2000, 2026, 2043]) add("yearGods", [year], () => M.zeri.yearGods(year));
  for (const [y, m, d] of [[2026, 1, 1], [2026, 6, 21], [1999, 12, 31]]) {
    add("dayCourse", [y, m, d], () => M.zeri.dayCourse(y, m, d));
    add("zaoMing", [{ zuoShan: "子", y, m, d }], () => M.zeri.zaoMing({ zuoShan: "子", y, m, d }));
    add("zaoMing", [{ zuoShan: "午", y, m, d, laiLong: "坤" }], () => M.zeri.zaoMing({ zuoShan: "午", y, m, d, laiLong: "坤" }));
  }

  // 化煞
  for (const year of [2026, 2025]) for (const xiangShan of ["子", "午", "卯", "酉"]) {
    add("huasha", [{ xiangShan, yun: 9, year }], () => M.huasha.huasha({ xiangShan, yun: 9, year }));
    add("huasha", [{ xiangShan, yun: 9, year, xingSha: [{ key: M.fengshuiHuashaData.XINGSHA_20[0].key }] }],
      () => M.huasha.huasha({ xiangShan, yun: 9, year, xingSha: [{ key: M.fengshuiHuashaData.XINGSHA_20[0].key }] }));
  }

  // 阳宅判断
  for (const xiangShan of ["子", "午"]) for (const isCity of [true, false]) {
    add("zhaiduan", [{ xiangShan, yun: 9, isCity }], () => M.zhaiduan.zhaiduan({ xiangShan, yun: 9, isCity }));
  }
  for (const year of [2026, 2025]) for (const yearZhi of ["巳", "午"]) {
    add("feiTaiSui", [year, yearZhi], () => M.zhaiduan.feiTaiSui(year, yearZhi));
  }

  // 水龙平洋
  for (const dixing of ["平原", "山地"]) for (const pingGangJianShui of [null, true, false]) {
    add("fenPai", [dixing, pingGangJianShui], () => M.shuilong.fenPai(dixing, pingGangJianShui));
  }
  for (const opts of [{}, { dixing: "平原", ji: "干龙", xuanwu: "rao", chanRao: 2 },
    { dixing: "平原", ji: "支龙", xuanwu: "fan", xueXing: "窝", huanbao: 1, zhuanzhe: 1 }]) {
    add("shuilong", [opts], () => M.shuilong.shuilong(opts));
  }

  // 命理派
  for (const mingYear of [1950, 1984, 1990, 2000, 2010]) for (const isMale of [true, false]) {
    add("mingli", [{ mingYear, isMale, zhaiZuoGua: "坎" }], () => M.mingli.mingli({ mingYear, isMale, zhaiZuoGua: "坎" }));
  }

  // 玄空飞星（沈氏）
  for (const yun of [1, 5, 8, 9]) for (const xiangShan of ["子", "午", "卯", "酉"]) {
    add("xuankong", [yun, xiangShan], () => M.xuankong.xuankong(yun, xiangShan));
  }
  // 玄空六法
  for (const yun of [8, 9]) {
    add("xuankongLiufa", [{ yun, zuoShan: "子", xiangShan: "午", year: 2026 }],
      () => M.xuankongLiufa.xuankongLiufa({ yun, zuoShan: "子", xiangShan: "午", year: 2026 }));
  }

  // 三合水法
  for (const shuiKou of ["子", "午", "卯", "酉", "乾", "坤"]) {
    add("juByShuiKou", [shuiKou], () => M.sanhe.juByShuiKou(shuiKou));
    add("sanhe", [{ shuiKou }], () => M.sanhe.sanhe({ shuiKou }));
    add("sanhe", [{ shuiKou, waterFlow: "rightToLeft" }], () => M.sanhe.sanhe({ shuiKou, waterFlow: "rightToLeft" }));
  }

  // 八宅/大玄空（已在 Rust 移植，但 JS 源同样生成金标以便 Web 端复用）
  for (const g of GUAS) {
    add("bazhai.dayouNian", [g], () => M.bazhai.dayouNian(g));
    for (const h of GUAS) add("bazhai.guaRelation", [g, h], () => M.bazhai.guaRelation(g, h));
  }
  for (const y of [1, 5, 9]) for (const half of ["first", "second"]) {
    add("daxuankong.yuanOf", [y, half], () => M.daxuankong.yuanOf(y, half));
  }

  // 八卦阳宅核心
  for (const gua of GUAS) {
    add("computeRankShift", [gua, "坎"], () => M.baguaCore.computeRankShift(gua, "坎"));
    add("namePositionRelation", ["乾", gua], () => M.baguaCore.namePositionRelation("乾", gua));
  }
  for (let n = 0; n < 9; n++) add("guaBySectorNum", [n], () => M.baguaCore.guaBySectorNum(n));
  for (const dir of ["正北", "正南", "东北", "西南"]) add("guaByDir", [dir], () => M.baguaCore.guaByDir(dir));
  for (let deg = 0; deg < 360; deg += 15) add("degreeToGua", [deg], () => M.baguaCore.degreeToGua(deg));

  // 罗盘工具
  for (const shan of SHANS) {
    add("fenjinPick", [shan], () => M.luopanTools.fenjinPick(shan));
    add("chuanshanPick", [shan], () => M.luopanTools.chuanshanPick(shan));
  }
  for (let deg = 0; deg < 360; deg += 7.5) add("degToShan", [deg], () => M.luopanTools.degToShan(deg));
  for (const school of ["xuankong", "sanhe"]) for (const jianShan of ["子", "午"]) {
    add("jianCheck", ["子", jianShan, 3, school], () => M.luopanTools.jianCheck("子", jianShan, 3, school));
  }
  for (const opts of [{}, { hasWater: true, hasMingtang: true, mingtangDominant: true }]) {
    add("panxiangWizard", [opts], () => M.luopanTools.panxiangWizard(opts));
  }
  for (const opts of [{ trueDeg: 0 }, { trueDeg: 120, decOverride: -3 }, { trueDeg: 200, source: "book" }]) {
    add("magneticWizard", [opts], () => M.luopanTools.magneticWizard(opts));
  }

  const payload = {
    schema: 1,
    meta: {
      basis: "Windows astrostudyui/src/components/fengshui untouched pure modules executed via esbuild",
      originalFiles: hashes,
      fileCount: PURE_FILES.length,
      caseCount: cases.length,
      functions: Array.from(new Set(cases.map((c) => c.fn))).sort(),
    },
    cases,
  };
  const outPath = path.join(__dirname, "..", "web", "tests", "fixtures", "fengshui-remainder-original-source-oracle.json");
  fs.writeFileSync(outPath, JSON.stringify(payload) + "\n", "utf8");
  console.log(`fengshui remainder oracle: ${cases.length} cases / ${payload.meta.functions.length} functions / ${PURE_FILES.length} files -> ${outPath} (${fs.statSync(outPath).size} bytes)`);
}

main().catch((e) => { console.error(e); process.exit(1); });
