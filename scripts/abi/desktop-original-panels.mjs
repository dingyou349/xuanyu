import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { isAbsolute, join, relative, resolve } from "node:path";

const digest = bytes => createHash("sha256").update(bytes).digest("hex");
const gong12Source = "astrostudysrv/astrostudy/src/main/java/spacex/astrostudy/helper/gong12Su.json";
const gong12Helper = "astrostudysrv/astrostudy/src/main/java/spacex/astrostudy/helper/Gong12Helper.java";
const baziElements = { Metal: "金", Water: "水", Wood: "木", Fire: "火", Earth: "土" };
const branches = [..."子丑寅卯辰巳午未申酉戌亥"];
const groups = [
  { kind: "bazi", file: "web/src-tauri/test-data/bazi-ui-oracle.json",
    modules: { bazi: "utils/baziLunarLocal.js", wuxing: "utils/baziWuxing.js" } },
  { kind: "lingqijing", file: "web/src-tauri/test-data/lingqi-original-oracle.json", endpoint: "lingqijing/pan",
    modules: { cast: "components/lingqi/core/lingqiCast.js", corpus: "components/lingqi/data/lingqiJing.js" } },
  { kind: "canping", file: "rust/xuanyu-shusuan/test-data/shusuan-canping-source-oracle.json",
    modules: { canping: "utils/canpingLocal.js" } },
  { kind: "heluo", file: "web/tests/fixtures/heluo-native-auto-birth-original-ui.json",
    endpoint: "shusuan/heluo-from-birth",
    modules: { birth: "utils/baziLunarLocal.js", reading: "utils/heluoLocal.js", year: "utils/ganzhiYearBase.js" } },
  { kind: "fengshui", file: "rust/xuanyu-western/test-data/fengshui-three-techniques-original-oracle.json",
    endpoint: "fengshui/three-original-native", familyField: "tech",
    modules: { bazhai: "components/fengshui/bazhai.js", daxuankong: "components/fengshui/daxuankong.js",
      shuifa: "components/fengshui/fengshuiSanheShuifa.js" } },
  { kind: "tarot", file: "rust/xuanyu-tarot/test-data/tarot-current-reference-oracle.json",
    modules: { reading: "components/tarot/engine/reading.js", report: "components/tarot/engine/reportText.js" } },
  { kind: "zhengchuan", file: "rust/xuanyu-shusuan/test-data/shusuan-zhengchuan-dading-source-oracle.json",
    modules: { dading: "utils/zhengchuanDadingLocal.js" } },
  { kind: "xiaoliuren", file: "rust/xuanyu-cnyibu/test-data/guice-xiaoliuren-original-source-oracle.json",
    endpoint: "cnyibu/interpretation-history", modules: { xiaoliuren: "components/xiaoliuren/core/xiaoliurenKe.js" } },
  { kind: "feigong", file: "rust/xuanyu-cnyibu/test-data/feigong-original-source-oracle.json",
    endpoint: "cnyibu/feigong-original-native",
    modules: { ju: "components/feigong/core/feigongJu.js", duan: "components/feigong/core/feigongDuan.js",
      snapshot: "components/feigong/FeiGongMain.js" } },
  { kind: "guice", file: "rust/xuanyu-cnyibu/test-data/guice-full-remainder-original-source-oracle.json",
    endpoint: "cnyibu/guice-full-pan-native", modules: { duanfa: "components/guice/core/guiceDuanfa.js",
      shiying: "components/guice/core/guiceShiYing.js", shifang: "components/guice/core/guiceShiFang.js",
      settings: "components/guice/guiceSchools.js", pan: "components/guice/core/guicePan.js", snapshot: "components/guice/guiceSnapshot.js" } },
];
export const desktopPanelKinds = () => groups.map(group => group.kind);

function* lingqiCases(plan, group, inputs, sha256) {
  const cast = plan.panels.modules.lingqijing_cast;
  const corpus = plan.panels.modules.lingqijing_corpus;
  const targetId = "runtime:lingqijing/tauri";
  for (const collection of ["seededCases", "structuralCases"]) {
    for (const [index, fixture] of inputs[collection].entries()) {
      const seeded = collection === "seededCases";
      const payload = seeded ? { seed: fixture.seed } : { counts: fixture.counts };
      const { counts, faces } = seeded ? cast.castLingqi(fixture.seed) : { counts: fixture.counts, faces: cast.facesFromCounts(fixture.counts) };
      const gua = corpus.findLingqiGua(...counts), args = { endpoint: group.endpoint, payload };
      const reading = { counts, faces, gua, sanCai: cast.sanCaiOf(counts), index: gua.id, name: gua.name,
        xiang: gua.xiang, attr: gua.attr, note: gua.note, yaoci: gua.yao, pattern: "上" + counts[0] + "中" + counts[1] + "下" + counts[2],
        yanzhu: gua.zhu.yan, hezhu: gua.zhu.he, chenjie: gua.zhu.chen, liuzhu: gua.zhu.liu, keduan: gua.ke,
        duanshi: gua.shi, shiEx: gua.shiEx, shiLines: cast.splitVerse(gua.shi), shiExLines: cast.splitVerse(gua.shiEx),
        wuDayWarning: cast.isWuDay(null), ...(seeded ? { seed: fixture.seed } : {}) };
      const requestText = JSON.stringify(payload), decodedText = JSON.stringify(reading), referenceCaseId = collection + "/" + index;
      yield { info: { id: targetId + "/" + referenceCaseId, targetId, command: "universal_backend_rpc",
        sourceId: "astrostudyui/src/components/lingqi/LingQiMain.js", referenceCaseId,
        recording: { type: "live-original-module", path: group.file, sha256, collection, index },
        requestSha256: digest(JSON.stringify(args)), referenceSha256: digest(decodedText), referenceRequestSha256: digest(requestText),
        projection: { referencePointer: "", candidatePointer: "/Result", adapterMetadata: ["source"] } },
        args, row: { httpStatus: 200, requestText, decodedText } };
    }
  }
}

function dadingArguments(input) {
  const { operation, gz, birthGz, candidateGz, yearGan, dayGan, month, zhiIndex } = input;
  switch (operation) {
    case "ce": return ["dadingCe", [gz]];
    case "pair": return ["dadingPairChain", [birthGz, candidateGz]];
    case "year": return ["dadingDeathYear", [input]];
    case "month": return ["dadingDeathMonth", [birthGz, yearGan]];
    case "hour": return ["dadingDeathHour", [birthGz, dayGan]];
    case "monthGz": return ["monthGzOf", [yearGan, month]];
    case "hourGz": return ["hourGzOf", [dayGan, zhiIndex]];
    default: throw Error("Unexpected original Dading operation " + operation);
  }
}

function heluoBirthCase(plan, group, input, sha256) {
  const targetId = "runtime:heluo/tauri";
  const { heluo_birth: birth, heluo_reading: reading, heluo_year: year } = plan.panels.modules;
  const columns = birth.buildLocalBaziResult(input).bazi.fourColumns;
  const fourPillars = Object.fromEntries(Object.entries({ ...columns, hour: columns.time })
    .filter(([key]) => ["year", "month", "day", "hour"].includes(key))
    .map(([key, column]) => [key, column.ganzi ?? column.ganZhi]));
  const birthYear = year.ganzhiYearBase(Number(input.date.split("-")[0]), fourPillars.year);
  const result = reading.calculate({ fourPillars, birthYear, gender: input.gender === 1 ? "男" : "女",
    monthZhi: fourPillars.month[1], hourZhi: fourPillars.hour[1], opts: input.opts });
  const daYun = reading.daYun(result.xian, result.hou, birthYear);
  const args = { action: group.endpoint, payload: { params: input } };
  const command = "chart_rpc";
  const requestText = JSON.stringify(input), decodedText = JSON.stringify({ fourPillars, reading: result, daYun });
  return { info: { id: targetId + "/birth-reading", targetId, command,
    sourceId: "astrostudyui/src/utils/heluoLocal.js", referenceCaseId: "birth-reading",
    recording: { type: "live-original-module", path: group.file, sha256 },
    requestSha256: digest(JSON.stringify(args)), referenceSha256: digest(decodedText), referenceRequestSha256: digest(requestText),
    projection: { referencePointer: "", candidatePointer: "/Result",
      candidateFields: { fourPillars: "/birth/fourPillars", reading: "/reading", daYun: "/daYun" } } },
    args, row: { httpStatus: 200, requestText, decodedText } };
}

function tarotReportCase(plan, group, fixture, index, sha256) {
  const targetId = "runtime:tarot/tauri";
  const { deckId, spreadType, seed, settings, clarifier } = fixture;
  const { tarot_reading: reading, tarot_report: report } = plan.panels.modules;
  const options = { clarifier };
  const current = reading.buildReading(deckId, spreadType, seed, structuredClone(settings));
  const expected = report.buildReadingText(current, settings.question || null, options);
  const payload = { deckId, spreadType, seed, settings, reportOptions: options };
  const args = { endpoint: plan.tarotEndpoint(deckId), payload };
  const referenceCaseId = deckId + "/" + spreadType + "/" + index;
  const requestText = JSON.stringify(payload), decodedText = JSON.stringify(expected);
  return { info: { id: targetId + "/" + referenceCaseId, targetId, command: "universal_backend_rpc", scope: "report-preview",
    sourceId: "astrostudyui/src/components/tarot/engine/reportText.js#buildReadingText", referenceCaseId,
    recording: { type: "live-original-module", path: group.file, sha256, index },
    requestSha256: digest(JSON.stringify(args)), referenceSha256: digest(decodedText), referenceRequestSha256: digest(requestText),
    projection: { referencePointer: "", candidatePointer: "/Result/reportPreview" } },
    args, row: { httpStatus: 200, requestText, decodedText } };
}

export async function loadDesktopOriginalPanels(root, sourceRoot) {
  const require = createRequire(join(root, "web/package.json"));
  const { build } = createRequire(require.resolve("vite"))("esbuild");
  const src = join(sourceRoot, "astrostudyui/src");
  const modules = Object.fromEntries(groups.flatMap(group => Object.entries(group.modules)
    .map(([family, file]) => [group.kind + "_" + family, file])));
  // The snapshot is a named pure export in a JSX view. Load its original
  // declaration and original calculation imports without mounting the view.
  const ts = require("typescript");
  const viewExport = { name: "desktop-original-panel-exports", setup(compiler) {
    compiler.onLoad({ filter: /[\\/]feigong[\\/]FeiGongMain\.js$/ }, ({ path }) => {
      const file = ts.createSourceFile(path, readFileSync(path, "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.JSX);
      const imports = file.statements.filter(n => ts.isImportDeclaration(n) && n.moduleSpecifier.text.startsWith("./core/feigong"));
      const body = file.statements.find(n => ts.isFunctionDeclaration(n) && n.name?.text === "buildFeiGongSnapshotText");
      assert.ok(imports.length && body, "Original FeiGong snapshot entry");
      return { contents: [...imports, body].map(n => n.getText(file)).join("\n"), loader: "js" };
    });
    compiler.onLoad({ filter: /[\\/]utils[\\/]baziWuxing\.js$/ }, ({ path }) => ({
      contents: readFileSync(path, "utf8") + "\nexport { BRANCH_SEASON, SEASON_STATE, KU_ZHI };",
      loader: "js",
    }));
  } };
  const code = await build({ absWorkingDir: src, stdin: { resolveDir: src,
    contents: Object.entries(modules).map(([key, file]) => "export * as " + key + " from " + JSON.stringify("./" + file)).join("\n") },
    bundle: true, format: "cjs", platform: "node", packages: "external", loader: { ".js": "jsx", ".less": "empty", ".css": "empty" },
    plugins: [viewExport], write: false, metafile: true, logLevel: "silent" });
  const sourceFiles = {};
  for (const file of Object.keys(code.metafile.inputs).filter(name => name !== "<stdin>")) {
    const fromRoot = relative(sourceRoot, resolve(src, file));
    assert.ok(fromRoot && !isAbsolute(fromRoot) && !fromRoot.startsWith(".."), "Desktop reference module outside designated tree");
    sourceFiles[fromRoot.replaceAll("\\", "/")] = digest(readFileSync(resolve(src, file)));
  }
  const loaded = { exports: {} };
  const sourceRequire = createRequire(join(sourceRoot, "astrostudyui/package.json"));
  for (const file of ["lunar-javascript/index.js", "lunar-javascript/lunar.js", "lunar-javascript/package.json",
    "node-forge/lib/index.js", "node-forge/lib/sha256.js", "node-forge/lib/util.js", "node-forge/package.json"]) {
    const path = sourceRequire.resolve(file);
    const fromRoot = relative(sourceRoot, path);
    assert.ok(!fromRoot.startsWith("..") && !isAbsolute(fromRoot), "Original calculation dependency outside reference tree");
    sourceFiles[fromRoot.replaceAll("\\", "/")] = digest(readFileSync(path));
  }
  const gong12Bytes = readFileSync(join(sourceRoot, gong12Source));
  sourceFiles[gong12Source] = digest(gong12Bytes);
  sourceFiles[gong12Helper] = digest(readFileSync(join(sourceRoot, gong12Helper)));
  new Function("module", "exports", "require", code.outputFiles[0].text)(loaded, loaded.exports, sourceRequire);
  return { modules: loaded.exports, sourceFiles, gong12: JSON.parse(gong12Bytes), localYear: new Date().getFullYear() };
}

function baziExtensions(plan, { bazi }, input) {
  const four = bazi.fourColumns;
  const { BRANCH_SEASON, SEASON_STATE, KU_ZHI } = plan.panels.modules.bazi_wuxing;
  const month = four.month.branch.cell;
  const seasonName = four.day.stem.element === "Earth" && KU_ZHI.has(month) ? "siji" : BRANCH_SEASON[month];
  const states = SEASON_STATE[seasonName] ?? {};
  const season = buildBaziSeason(states);
  const localSeconds = field => Date.parse(bazi.nongli[field]?.replace(" ", "T") + "Z") / 1000;
  const offset = localSeconds("solarTime") - localSeconds("clockTime");
  const timeOffset = Number.isFinite(offset) ? offset : null;
  const expected = {
    "/bazi/fourColumns/tianyiSchool": input.tianyiSchool === "ziping" ? "ziping" : "xieji",
    "/bazi/timeOffset": timeOffset,
    "/bazi/timeOffsetJDN": timeOffset === null ? null : timeOffset / 86400,
    "/bazi/nongliMonth": bazi.nongli.monthNum,
    "/bazi/timezi": branches.indexOf(four.time.branch.cell),
    "/bazi/ad": bazi.nongli.ad ?? 1,
    "/bazi/adjustJieqi": input.adjustJieqi ?? false,
    "/bazi/season": season,
    // These compatibility fields retain their nullable timestamp and birth
    // age. The original workbench uses directInfo for the actual start age.
    "/bazi/directTimeJdn": null,
    "/bazi/directAge": 1,
  };
  const { ganTongZi, stars } = plan.panels.gong12;
  for (const [index, row] of bazi.direction.entries()) {
    const rolePillars = { 年: four.year, 月: four.month, 日: four.day, 时: four.time,
      胎: four.tai, 命: four.ming, 身: four.shen, 运: row.mainDirect };
    expected["/bazi/direction/" + index + "/gong12God"] = row.subDirect.map(({ branch: { cell } }) => {
      const start = branches.indexOf(cell);
      assert.ok(start >= 0, "Original BaZi annual branch");
      const god = target => {
        const branch = branches.indexOf(target);
        assert.ok(branch >= 0, "Original Gong12 branch");
        return stars[(branch - start + branches.length) % branches.length];
      };
      return Object.fromEntries(Object.entries(rolePillars).map(([role, pillar]) => [
        role, { 干: god(ganTongZi[pillar.stem.cell]), 支: god(pillar.branch.cell) },
      ]));
    });
  }
  return expected;
}

function buildBaziSeason(states) {
  return Object.fromEntries(Object.entries(baziElements).map(([element, label]) => [
    label, element === "Earth" || states[element] === "旺" ? "王" : states[element] ?? "",
  ]));
}

export function* desktopOriginalPanelCases(plan) {
  for (const group of groups) {
    const bytes = readFileSync(join(plan.root, group.file));
    const inputFile = JSON.parse(bytes);
    const sha256 = digest(bytes);
    if (group.kind === "lingqijing") {
      yield* lingqiCases(plan, group, inputFile, sha256);
      continue;
    }
    if (group.kind === "heluo") {
      yield heluoBirthCase(plan, group, inputFile.request, sha256);
      continue;
    }
    const cases = group.kind === "bazi" ? [...inputFile.cases, {
      params: { ...inputFile.cases.find(row => row.id === "baseline").params, withoutLuck: true },
    }] : inputFile.cases;
    for (const [index, fixture] of cases.entries()) {
      if (group.kind === "tarot") {
        yield tarotReportCase(plan, group, fixture, index, sha256);
        continue;
      }
      // The old fixtures supply inputs only. Obtain every expected value from
      // the exports actually loaded from the designated, verified revision.
      let command, args, family, method, input, argv, candidatePointer;
      if (group.kind === "bazi") {
        // The ordinary desktop command uses the machine's civil year for its
        // enrichment. Re-evaluate the original with the same clock and input.
        if (fixture.error) continue;
        if (plan.targetProjectionSha256 && fixture.id === "clock-overflow" && fixture.params.time === "24:00:00") continue;
        family = "bazi"; method = "buildLocalBaziResult"; input = fixture.params; argv = [input];
        command = "calculate_chart"; args = { kind: group.kind, name: "WebView IPC", params: input };
        candidatePointer = "/result";
        assert.equal(new Date().getFullYear(), plan.panels.localYear);
      } else if (group.kind === "canping") {
        family = "canping"; method = "calculate"; input = fixture.request; argv = [input];
        command = "calculate_chart"; args = { kind: group.kind, name: "WebView IPC", params: input };
        candidatePointer = "/result";
      } else if (group.kind === "zhengchuan") {
        family = "dading"; input = fixture.request;
        [method, argv] = dadingArguments(input);
        command = "chart_rpc"; args = { action: "shusuan/zhengchuan-dading", payload: { params: input } };
        candidatePointer = "/Result/value";
      } else {
        const familyField = group.familyField ?? "family";
        family = fixture[familyField];
        if (!Object.hasOwn(group.modules, family)) continue;
        ({ method, args: argv } = fixture);
        input = { [familyField]: family, method, args: argv };
        command = "universal_backend_rpc"; args = { endpoint: group.endpoint, payload: input }; candidatePointer = "/Result";
      }
      const result = plan.panels.modules[group.kind + "_" + family][method](...structuredClone(argv));
      const decodedText = JSON.stringify(result === undefined ? null : result);
      const requestText = JSON.stringify(argv);
      const extensions = group.kind === "bazi" ? baziExtensions(plan, result, input) : undefined;
      const sourceId = "astrostudyui/src/" + group.modules[family] + "#" + method;
      const targetId = "runtime:" + group.kind + "/tauri";
      const referenceCaseId = family + "/" + method + "/" + index;
      yield { info: { id: targetId + "/" + referenceCaseId, targetId, command, sourceId, referenceCaseId,
        recording: { type: "live-original-module", path: group.file, sha256, index },
        requestSha256: digest(JSON.stringify(args)), referenceSha256: digest(decodedText), referenceRequestSha256: digest(requestText),
        projection: { referencePointer: "", candidatePointer,
          ...(extensions && { extensionChecks: { sha256: digest(JSON.stringify(extensions)), paths: Object.keys(extensions) } }) },
      }, args, row: { httpStatus: 200, requestText, decodedText }, extensions };
    }
  }
}
