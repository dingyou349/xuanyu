/**
 * Import the exact original 星阙 Tarot UI registry (deck caps and spread groups).
 * Generated metadata only: the mobile runtime never executes original JS logic.
 */
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const source = process.argv[2]
  ? path.join(process.argv[2], 'engine')
  : path.join(root, '.data/pc-build-spike/src/components/tarot/engine');
const esbuild = createRequire(path.join(root, 'web/package.json'))('esbuild');
function load(file) {
  const { outputFiles } = esbuild.buildSync({
    entryPoints: [path.join(source, file)],
    platform: 'node', format: 'cjs', bundle: true, write: false,
    logLevel: 'silent',
  });
  const m = { exports: {} };
  new Function('module', 'exports', outputFiles[0].text)(m, m.exports);
  return m.exports;
}
const registry = load('deckRegistry.js');
const spreads = load('spreads.js');
const info = load('../decks/deckInfo.js');
const groups = registry.listDeckGroups().map(g => ({
  group: g.group,
  items: g.items.map(({value, label}) => {
    const deck = registry.getDeck(value);
    return {
      id: value, title: label, count: registry.getDeckCards(value).length,
      caps: deck.caps, usesReversals: Boolean(deck.usesReversals),
      dignities: Boolean(deck.dignities),
      variant: deck.variant ?? 'A',
      nameKey: deck.nameKey ?? 'rws',
      meaningDefault: deck.meaningDefault ?? 'manual',
      summary: String(deck.summary || deck.subtitle || ''),
    };
  }),
}));
const payload = {
  source: '星阙 Tarot engine/deckRegistry.js + spreads.js',
  groups,
  deckInfo: info.DECK_INFO,
  spreadGroups: spreads.SPREAD_GROUPS,
  spreads: Object.fromEntries(Object.entries(spreads.SPREADS).map(([key, value]) => [
    key, { label: value.label, count: (value.positions || []).length,
      ...(value.fixedCenter ? { fixedCenter: value.fixedCenter } : {}),
      positions: (value.positions || []).map(p => ({
        i: p.i, key: p.key, label: p.label, meaning: p.meaning,
        x: p.x, y: p.y, crossFixed: Boolean(p.crossFixed),
        alwaysUpright: Boolean(p.alwaysUpright),
      })),
    },
  ])),
};
const out = path.join(root, 'web/src/renderers/tarot/starqueRegistry.generated.json');
fs.writeFileSync(out, JSON.stringify(payload, null, 2) + '\n');
console.log('星阙原版牌组:', groups.reduce((n,g)=>n+g.items.length,0));
console.log('原版牌阵定义:', Object.keys(payload.spreads).length);
for(const g of groups) console.log(g.group, g.items.map(d => d.id+'('+d.count+')').join(', '));
