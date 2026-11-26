// Refresh immutable card display facts and test-only report expectations from
// the checked-out StarQue reference. The application never runs this script.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = process.argv[2];
if (!root) throw new Error('Pass the reference tarot source directory');
const esbuild = createRequire(import.meta.url)('../web/node_modules/esbuild');
const shim = "import {createHash} from 'node:crypto';export const md={sha256:{create:()=>{let s='';return {update:v=>{s+=v;},digest:()=>({toHex:()=>createHash('sha256').update(s).digest('hex')})};}}};";
const plugin = { name: 'sha256-bridge', setup(b) {
  b.onResolve({ filter: /^node-forge$/ }, () => ({ path: 'hash', namespace: 'hash' }));
  b.onLoad({ filter: /.*/, namespace: 'hash' }, () => ({ contents: shim, loader: 'js' }));
} };
async function load(rel) {
  const abs = path.join(root, rel);
  const built = await esbuild.build({ entryPoints: [abs], bundle: true, platform: 'node',
    format: 'cjs', target: 'node22', write: false, logLevel: 'silent', plugins: [plugin] });
  const mod = { exports: {} };
  vm.runInNewContext(built.outputFiles[0].text, { module: mod, exports: mod.exports, require: createRequire(import.meta.url) }, { filename: abs, timeout: 20000 });
  return mod.exports;
}
const [registry, schema, reading, report, core, reversal, verdict, timing] = await Promise.all([
  load('engine/deckRegistry.js'), load('engine/cardSchema.js'),
  load('engine/reading.js'), load('engine/reportText.js'), load('decks/core78.js'),
  load('engine/reversalModes.js'), load('engine/verdict.js'), load('engine/timingMethods.js'),
]);
const ids = registry.listDeckIds();
const facts = {};
const cases = [];
const settings = [
  {},
  { showCorrespondences: false, variant: 'B', astroModern: true, courtElementSystem: 'alt', courtZodiacSystem: 'simple' },
  { showCorrespondences: true, variant: 'B', astroModern: true, courtElementSystem: 'alt', courtZodiacSystem: 'simple' },
  { showCorrespondences: true, variant: 'C', meaningSystem: 'degrees', reversalMode: 'blocked', birth: { year: '1990', month: '5', day: '17', refYear: '2026' } },
];
// A compact independent oracle for the actual draws and special cards. This
// catches state changes that may not appear in the human-readable report.
function readingFacts(r) {
  const special = value => value?.card ? { cardId: value.card.id, isReversed: !!value.isReversed } : null;
  return {
    draws: r.draws.map(d => ({ cardId: d.cardId, isReversed: !!d.isReversed,
      crossed: !!d.crossed, dignity: d.dignity ?? null, overlay: special(d.overlay) })),
    significator: r.significator ? { cardId: r.significator.cardId, sid: r.significator.sid } : null,
    bottomCard: special(r.bottomCard), cutCard: special(r.cutCard), firstReversal: r.firstReversal ?? null,
  };
}
for (const id of ids) {
  const deck = registry.getDeck(id);
  const cards = registry.getDeckCards(id).slice();
  if (deck.caps.blank) cards.push(core.makeBlankCard(cards.length));
  facts[id] = cards.map(card => {
    const cells = {};
    for (const on of [false, true]) for (const variant of ['A', 'B', 'C'])
      for (const modern of [false, true]) for (const element of ['gd', 'alt'])
        for (const zodiac of ['gd_span', 'simple']) {
          const key = [Number(on), variant, Number(modern), element, zodiac].join('|');
          cells[key] = schema.correspondenceCell(card, deck, { showCorrespondences: on,
            variant, astroModern: modern, courtElementSystem: element, courtZodiacSystem: zodiac }, deck.caps);
        }
    return { name: schema.displayName(card, deck), nameCn: schema.displayNameCn(card, deck),
      nameEn: schema.displayNameEn(card, deck), cells };
  });
  for (const spread of ['single', 'three', 'celtic'].filter(s => deck.caps.spreads.includes(s)))
    for (let i = 0; i < settings.length; i++) {
      const opts = settings[i];
      const seed = `current-${id}-${spread}-${i}`;
      const r = reading.buildReading(id, spread, seed, opts);
      cases.push({ deckId: id, spreadType: spread, seed, settings: opts,
        clarifier: i % 2 === 1, expected: report.buildReadingText(r, null, { clarifier: i % 2 === 1 }) });
    }
  // Exercise every selectable spread as well, including matrix, long and
  // special layouts, with a fixed seed and settings that expose report tails.
  for (const spread of deck.caps.spreads.filter(s => !['single', 'three', 'celtic'].includes(s))) {
    const opts = { showCorrespondences: Boolean(deck.caps.variant),
      timingMethod: 'major_number', timingUnit: '月', quintMode: 'fool22',
      birth: { year: '1990', month: '5', day: '17', refYear: '2026' } };
    const seed = `current-all-${id}-${spread}`;
    const r = reading.buildReading(id, spread, seed, opts);
    cases.push({ deckId: id, spreadType: spread, seed, settings: opts,
      clarifier: true, expected: report.buildReadingText(r, null, { clarifier: true }) });
  }
  // Exercise every user-selectable setting with the appropriate deck gates.
  // The UI permits these options independently; use a stable seed for each
  // setting so differences are attributable to that option.
  const spread = deck.caps.spreads.includes('three') ? 'three'
    : deck.caps.spreads.includes('lenormand_3') ? 'lenormand_3' : deck.caps.spreads[0];
  const choices = [{ name: 'question', value: { question: '这个问题如何发展？' } }];
  if (deck.caps.readingMethod === 'tarot') {
    for (const value of ['manual', 'waite', 'degrees']) choices.push({name: `meaning-${value}`, value: {meaningSystem: value}});
    for (const value of [false, true]) choices.push({name: `swap-${value}`, value: {suitElementSwap: value}});
    choices.push({name: 'bottom', value: {showBottomCard: true}}, {name: 'cut', value: {showCutCard: true}},
      {name: 'birth', value: {birth: {year: '1990', month: '5', day: '17', refYear: '2026'}}});
    if (deck.caps.reversals !== false) {
      for (const value of reversal.REVERSAL_MODES) choices.push({name: `reversal-${value}`, value: {reversals: true, reversalMode: value}});
      for (const value of ['shuffle', 'fingers3', 'all']) choices.push({name: `generation-${value}`, value: {reversals: true, reversalGen: value}});
    }
    if (deck.caps.variant) {
      for (const value of ['A', 'B', 'C']) choices.push({name: `variant-${value}`, value: {showCorrespondences: true, variant: value}});
      choices.push({name: 'modern', value: {showCorrespondences: true, astroModern: true}},
        {name: 'court-element', value: {showCorrespondences: true, courtElementSystem: 'alt'}},
        {name: 'court-zodiac', value: {showCorrespondences: true, courtZodiacSystem: 'simple'}});
    }
    if (deck.caps.dignities) choices.push({name: 'dignities-modern', value: {dignities: true, edVersion: 'modern'}},
      {name: 'dignities-mathers', value: {dignities: true, edVersion: 'mathers'}});
    if (deck.caps.blank) choices.push({name: 'blank', value: {includeBlank: true}});
    if (deck.caps.significator) {
      choices.push({name: 'sig-none', value: {sig: {mode:'none'}}},
        {name: 'sig-unselected-sign', value: {sig:{mode:'auto',gender:'male',age:30,sign:''}}},
        {name: 'sig-unset-age', value: {sig:{mode:'auto',gender:'male',age:null,sign:'Aries'}}});
      for (const sign of ['Aries','Taurus','Gemini','Cancer','Leo','Virgo',
        'Libra','Scorpio','Sagittarius','Capricorn','Aquarius','Pisces'])
        choices.push({name:`sig-sign-${sign}`,value:{sig:{mode:'auto',gender:'male',age:30,sign}}});
      for (const age of [0,17,18,34,35,120])
        choices.push({name:`sig-age-${age}`,value:{sig:{mode:'auto',gender:'male',age,sign:'Aries'}}});
      for (const age of [17,18])
        choices.push({name:`sig-female-${age}`,value:{sig:{mode:'auto',gender:'female',age,sign:'Cancer'}}});
      for (const suit of ['wands','cups','swords','pentacles'])
        for (const rank of ['page','knight','queen','king']) {
          const manualId = `${suit}_${rank}`;
          choices.push({name:`sig-manual-${manualId}`,value:{sig:{mode:'manual',manualId}}});
        }
      if (deck.caps.etteillaDual) for (const gender of ['male','female'])
        choices.push({name:`sig-etteilla-${gender}`,value:{sig:{mode:'etteilla',gender}}});
    }
    if (deck.caps.dummett) for (const value of ['A', 'B', 'C']) choices.push({name:`order-${value}`,value:{dummettOrder:value}});
    if (deck.caps.spreads.includes('celtic')) {
      choices.push({name:'crossing', spread:'celtic', value:{crossingUpright:false, reversals:deck.caps.reversals !== false}},
        {name:'overlay', spread:'celtic', value:{majorsOverlay:true}});
    }
    if (deck.caps.ook) choices.push({name:'opening',spread:'opening_of_key',
      value:{ookTable:'sephira',sig:{mode:'manual',manualId:'cups_queen'}}});
  }
  if (deck.caps.readingMethod !== 'lenormand') {
    for (const value of verdict.YESNO_MODES) choices.push({name:`verdict-${value}`,value:{verdictMode:value}});
    for (const value of ['standard','fool22']) choices.push({name:`quint-${value}`,value:{quintMode:value}});
    for (const value of timing.TIMING_METHODS) choices.push({name:`timing-${value}`,value:{timingMethod:value}});
    for (const value of ['天','周','月']) choices.push({name:`unit-${value}`,value:{timingMethod:'major_number',timingUnit:value}});
  }
  for (const choice of choices) {
    const chosenSpread = choice.spread || spread;
    const baseSeed = `options-${id}-${choice.name}`;
    // A switch that never affects the drawn cards is not a useful oracle for
    // that switch. Find a deterministic seed which really exercises it.
    const exercised = r => {
      if (choice.name.startsWith('reversal-')) return r.draws.some(d => d.isReversed);
      if (choice.name === 'blank') return r.draws.some(d => d.card?.sid === 'blank');
      if (choice.name === 'overlay' && cards.some(c => c.arcana === 'minor'))
        return r.draws.some(d => d.overlay?.card);
      return true;
    };
    let seed, r;
    for (let attempt = 0; attempt < 512; attempt++) {
      seed = attempt ? `${baseSeed}-${attempt}` : baseSeed;
      r = reading.buildReading(id, chosenSpread, seed, choice.value);
      if (exercised(r)) break;
    }
    if (!r || !exercised(r)) throw new Error(`No exercising seed for ${baseSeed}`);
    cases.push({ deckId:id, spreadType:chosenSpread, seed, scenario:choice.name, settings:choice.value,
      clarifier:true, expected:report.buildReadingText(r, choice.value.question || null, {clarifier:true}),
      readingFacts:readingFacts(r) });
  }
}
const hashes = Object.fromEntries(['engine/reading.js', 'engine/reportText.js', 'engine/cardSchema.js']
  .map(f => [f, createHash('sha256').update(fs.readFileSync(path.join(root, f))).digest('hex')]));
fs.writeFileSync(path.join(here, '../rust/horosa-tarot/src/tarot_current_display_facts.json'), JSON.stringify({ hashes, facts }) + '\n');
fs.writeFileSync(path.join(here, '../rust/horosa-tarot/test-data/tarot-current-reference-oracle.json'), JSON.stringify({ hashes, cases }, null, 2) + '\n');
if (process.argv.includes('--sync-ui-registry')) {
  const file = path.join(here, '../web/src/renderers/tarot/starqueRegistry.generated.json');
  const ui = JSON.parse(fs.readFileSync(file, 'utf8'));
  for (const group of ui.groups) for (const deck of group.items)
    deck.nameKey = registry.getDeck(deck.id).nameKey || 'rws';
  fs.writeFileSync(file, JSON.stringify(ui, null, 2) + '\n');
}
// Preserve the existing broad regression matrices, while refreshing their
// report strings to the reference's current correspondence visibility rules.
if (process.argv.includes('--refresh-older-report-goldens')) {
  const specs = [
    ['tarot-complete-overview-original-oracle.json', 'overview'],
    ['tarot-report-detail-original-oracle.json', 'detail'],
    ['tarot-report-tail-original-oracle.json', 'full'],
    ['tarot-etteilla-full-report-original-oracle.json', 'full'],
    ['tarot-etteilla-report-settings-original-oracle.json', 'full'],
    ['tarot-structured-original-oracle.json', 'bota'],
  ];
  for (const [filename, type] of specs) {
    const file = path.join(here, '../rust/horosa-tarot/test-data', filename);
    const fixture = JSON.parse(fs.readFileSync(file, 'utf8'));
    for (const row of fixture.cases) {
      if (type === 'bota' && !row.expectedFull) continue;
      const fullReading = JSON.parse(JSON.stringify(reading.buildReading(row.deckId, row.spreadType, row.seed, row.settings)));
      if (type === 'overview') assert.deepStrictEqual(fullReading, row.expected, `${filename}: source reading changed`);
      if (row.reading) assert.deepStrictEqual(fullReading, row.reading, `${filename}: source reading changed`);
      const full = report.buildReadingText(fullReading, null, { clarifier: Boolean(row.clarifier) });
      if (type === 'overview') row.overview = full.split('\n[逐牌详解]')[0];
      else if (type === 'detail') {
        const start = full.indexOf('[逐牌详解]');
        const body = start < 0 ? '' : full.slice(start);
        const limit = body.indexOf('\n[定局]');
        row.expectedDetail = limit < 0 ? body : body.slice(0, limit);
      } else row.expectedFull = full;
    }
    if (fixture.hashes) for (const key of Object.keys(fixture.hashes)) {
      const filePath = path.join(root, key);
      if (fs.existsSync(filePath)) fixture.hashes[key] = createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
    }
    fs.writeFileSync(file, JSON.stringify(fixture, null, 2) + '\n');
    console.log(`Refreshed ${filename}`);
  }
}
console.log(`Imported ${ids.length} decks and ${cases.length} current reference reports`);
