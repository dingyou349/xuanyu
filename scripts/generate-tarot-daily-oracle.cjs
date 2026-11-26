// Independently execute the untouched Windows tarot daily-course engine
// (astrostudyui/src/components/tarot/engine/{dailyCourse,reading,cardSchema,timingMethods,spreads}.js
//  + decks/core78.js) to freeze goldens for the port's 日课 (daily card) wiring.
//
// node-forge is bridged to node:crypto sha256 (the original only uses forge.md.sha256),
// exactly as scripts/import-tarot-meaning-oracle.mjs does; every other original module runs untouched.
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const vm = require("vm");
const Module = require("module");
const esbuild = require("../web/node_modules/esbuild");

const workspace = path.join(
  process.env.USERPROFILE, "Desktop", "Horosa",
  "Horosa-Web-App-comprehensively-improved-Windows", "local", "workspace",
  "Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c", "astrostudyui", "src",
);
const tarot = path.join(workspace, "components", "tarot");

const cryptoShim = "import {createHash} from 'node:crypto';" +
  "export const md={sha256:{create:()=>{let input='';return {update:v=>{input+=v;}," +
  "digest:()=>({toHex:()=>createHash('sha256').update(input,'utf8').digest('hex')})};}}};";
const bridge = {
  name: "forge-crypto-bridge",
  setup(b) {
    b.onResolve({ filter: /^node-forge$/ }, () => ({ path: "crypto", namespace: "original-bridge" }));
    b.onLoad({ filter: /.*/, namespace: "original-bridge" }, () => ({ contents: cryptoShim, loader: "js" }));
  },
};

async function loadOriginal() {
  const entry = `import * as DC from "./engine/dailyCourse.js";
import * as R from "./engine/reading.js";
import * as CS from "./engine/cardSchema.js";
import * as TM from "./engine/timingMethods.js";
import * as SP from "./engine/spreads.js";
import * as CORE from "./decks/core78.js";
import * as DR from "./engine/deckRegistry.js";
module.exports = { DC, R, CS, TM, SP, CORE, DR };`;
  const bundle = await esbuild.build({
    stdin: { contents: entry, resolveDir: tarot, sourcefile: "original-tarot-daily.js", loader: "js" },
    bundle: true, write: false, platform: "node", format: "cjs", target: "node20",
    nodePaths: [path.resolve(__dirname, "../web/node_modules")], plugins: [bridge], logLevel: "silent",
  });
  const outPath = path.join(tarot, "__tarot_daily_oracle.cjs");
  const mod = new Module(outPath);
  mod.filename = outPath;
  mod.paths = module.paths;
  mod._compile(bundle.outputFiles[0].text, outPath);
  return mod.exports;
}

const json = (v) => (v === undefined ? null : JSON.parse(JSON.stringify(v)));

async function main() {
  const { DC, R, CS, TM, SP, CORE, DR } = await loadOriginal();
  const sha = (p) => crypto.createHash("sha256").update(fs.readFileSync(path.join(tarot, p))).digest("hex");
  const shaExternal = (p) => crypto.createHash("sha256")
    .update(fs.readFileSync(path.join(workspace, p))).digest("hex");

  const dates = ["2026-10-17", "2026-01-01", "2000-02-29", "1999-12-31", "2043-12-21",
    "2024-02-04", "1988-11-28", "2010-03-06", "2033-07-07", "2026-12-31"];
  const seeds = ["", "42", "星阙-日课", "daily-seed-甲子", "2003-11-28 16:30:25|黄浦区"];
  const decks = ["rws", "tdm", "thoth", "golden_dawn"];

  const cases = [];
  for (const dateStr of dates) {
    for (const baseSeed of seeds) {
      for (const deckId of decks) {
        const seed = DC.buildDailySeed(dateStr, baseSeed, deckId);
        for (const reversals of [true, false]) {
          const reading = R.buildReading(deckId, "single", seed, { reversals });
          const d = reading.draws && reading.draws[0];
          if (!d || !d.card) { cases.push({ dateStr, baseSeed, deckId, reversals, seed, expected: null }); continue; }
          const mode = reading.settings && reading.settings.reversalMode;
          const card = d.card;
          cases.push({
            dateStr, baseSeed, deckId, reversals, seed,
            expected: {
              cardId: card.id,
              sid: card.sid,
              // 与原版 TarotMain.cardLabel 同口径：readingMethod=tarot 时按牌组显示名，否则用牌面 name_cn
              nameCn: (() => { try { return CS.displayNameCn(card, DR.getDeck(deckId)) || card.name_cn || null; } catch { return card.name_cn || null; } })(),
              isReversed: !!d.isReversed,
              orientation: SP.orientationLabel(!!d.isReversed),
              reversalMode: mode || null,
              mirrors: {
                manual: CS.cardMeaning(card, !!d.isReversed, "manual", mode),
                waite: CS.cardMeaning(card, !!d.isReversed, "waite", mode),
                degrees: CS.cardMeaning(card, !!d.isReversed, "degrees", mode),
              },
              timing: TM.decanTimingOf(card),
            },
          });
        }
      }
    }
  }

  // 日志纯函数：覆盖（同日同牌组覆盖）/排序/上限裁剪/统计（元素与花色分布、大牌占比、高频牌、逆位比）
  const appendCases = [];
  const base = [
    { d: "2026-10-01", deck: "rws", sid: "wands_01", rev: false },
    { d: "2026-10-03", deck: "rws", sid: "cups_05", rev: true },
    { d: "2026-10-02", deck: "tdm", sid: "major_00", rev: false },
  ];
  appendCases.push({ name: "append-new", list: base, entry: { d: "2026-10-04", deck: "rws", sid: "pentacles_10", rev: true }, expected: DC.appendDailyLog(base, { d: "2026-10-04", deck: "rws", sid: "pentacles_10", rev: true }) });
  appendCases.push({ name: "append-overwrite-same-day-deck", list: base, entry: { d: "2026-10-01", deck: "rws", sid: "swords_09", rev: true }, expected: DC.appendDailyLog(base, { d: "2026-10-01", deck: "rws", sid: "swords_09", rev: true }) });
  appendCases.push({ name: "append-cap-3", list: base, entry: { d: "2026-10-09", deck: "rws", sid: "major_21", rev: false }, cap: 3, expected: DC.appendDailyLog(base, { d: "2026-10-09", deck: "rws", sid: "major_21", rev: false }, 3) });
  appendCases.push({ name: "append-empty-list", list: [], entry: { d: "2026-10-05", deck: "rws", sid: "major_01", rev: false }, expected: DC.appendDailyLog([], { d: "2026-10-05", deck: "rws", sid: "major_01", rev: false }) });
  appendCases.push({ name: "append-null-list", list: null, entry: { d: "2026-10-06", deck: "rws", sid: "major_02", rev: true }, expected: DC.appendDailyLog(null, { d: "2026-10-06", deck: "rws", sid: "major_02", rev: true }) });

  const statsCases = [];
  const statInputs = [
    [],
    base,
    [...Array(30)].map((_, i) => ({ d: `2026-09-${String(i + 1).padStart(2, "0")}`, deck: "rws", sid: CORE.CORE78[i % 78].sid, rev: i % 3 === 0 })),
    [{ d: "2026-08-01", deck: "rws", sid: "not-a-card", rev: false }, base[2]],
  ];
  for (const list of statInputs) statsCases.push({ list, expected: DC.dailyStats(list) });

  const payload = {
    schema: 1,
    meta: {
      basis: "Windows astrostudyui/src/components/tarot/engine/{dailyCourse,reading,cardSchema,timingMethods,spreads}.js + decks/core78.js executed via esbuild; node-forge bridged to node:crypto sha256 (original only uses forge.md.sha256)",
      originalFiles: {
        "engine/dailyCourse.js": sha("engine/dailyCourse.js"),
        "engine/reading.js": sha("engine/reading.js"),
        "engine/cardSchema.js": sha("engine/cardSchema.js"),
        "engine/timingMethods.js": sha("engine/timingMethods.js"),
        "engine/spreads.js": sha("engine/spreads.js"),
        "decks/core78.js": sha("decks/core78.js"),
        "utils/safeStorage.js": shaExternal("utils/safeStorage.js"),
        "utils/storageKeyRegistry.js": shaExternal("utils/storageKeyRegistry.js"),
      },
      caseCount: cases.length,
      dailyLogCap: DC.DAILY_LOG_CAP,
      dailyLogKey: DC.DAILY_LOG_KEY,
    },
    cases,
    dailyLog: { appendCases: appendCases.map((c) => ({ ...c, expected: json(c.expected) })), statsCases: statsCases.map((c) => ({ list: json(c.list), expected: json(c.expected) })) },
  };

  const target = path.join(__dirname, "..", "web", "tests", "fixtures", "tarot-daily-original-source-oracle.json");
  fs.writeFileSync(target, JSON.stringify(payload) + "\n", "utf8");
  const nonNull = cases.filter((c) => c.expected).length;
  console.log(`tarot daily oracle: ${cases.length} cases (${nonNull} draws) + ${appendCases.length} append + ${statsCases.length} stats -> ${target} (${fs.statSync(target).size} bytes)`);
}

main().catch((e) => { console.error(e); process.exit(1); });
