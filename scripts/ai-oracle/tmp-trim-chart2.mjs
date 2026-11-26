import { readFileSync, writeFileSync } from 'node:fs';
const p = new URL('../../scripts/ai-oracle/wire-contract-chart2.mjs', import.meta.url);
let t = readFileSync(p, 'utf8');
t = t.replace(
  "    '    let mut life_master_args = args.clone();',\n    '    life_master_args[\"nongli\"] = nongli.clone();',\n    '    inject_life_master_deg(&mut chart, &life_master_args)?;',\n",
  '',
);
writeFileSync(p, t, 'utf8');
console.log('[patch] drop life master for now');
