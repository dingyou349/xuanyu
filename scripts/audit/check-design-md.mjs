#!/usr/bin/env node
// scripts/audit/check-design-md.mjs — Code-to-code design token truth-source verifier.
//
// Verifies without relying on duplicated Markdown prose:
//   1. Generated theme & UI contract CSS files stay synced with shared/design/tokens.ts (gen-tokens.mjs --check).
//   2. Tri-theme palettes (paper / snow / ink) in shared/design/tokens.ts and web/src/shell/appearance.ts
//      define complete valid color roles.
//   3. Required radii, self-hosted variable font families, component dimensions, and motion tokens match
//      across web/src/styles/v2/tokens.css, shared/design/ui-contract.json, and shared/design/motion-tokens.css.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseThemes } from './gen-tokens.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const R = (p) => path.join(ROOT, p);
const read = (p) => fs.readFileSync(R(p), 'utf8');

function parseSnowColors(paperColors) {
  const txt = read('web/src/shell/appearance.ts');
  const match = txt.match(/const SNOW_COLORS[\s\S]*?=\s*\{([\s\S]*?)\n\};/);
  if (!match) throw new Error('Cannot find SNOW_COLORS in web/src/shell/appearance.ts');
  const overrides = {};
  for (const m of match[1].matchAll(/(\w+):\s*"([^"]+)"/g)) {
    overrides[m[1]] = m[2];
  }
  return { ...paperColors, ...overrides };
}

function parseCssCustomProps(relPath) {
  const txt = read(relPath);
  const props = new Map();
  for (const m of txt.matchAll(/^\s*(--[a-z0-9-]+)\s*:\s*([^;\r\n]+);/gm)) {
    if (!props.has(m[1])) props.set(m[1], m[2].trim());
  }
  return props;
}

function main() {
  const failures = [];
  const check = (cond, msg) => {
    if (!cond) failures.push(msg);
  };

  // 1. Verify generated CSS tokens are strictly synced with shared/design/tokens.ts
  const genCheck = spawnSync(process.execPath, [path.join(HERE, 'gen-tokens.mjs'), '--check'], {
    cwd: ROOT,
    encoding: 'utf8',
    windowsHide: true,
  });
  check(
    !genCheck.error && genCheck.status === 0,
    `gen-tokens.mjs --check failed: ${(genCheck.stderr || genCheck.stdout || '').trim()}`,
  );

  // 2. Tri-theme color truth completeness (paper / snow / ink)
  const themes = Object.fromEntries(parseThemes().map((t) => [t.id, t.colors]));
  check(Boolean(themes.paper && themes.ink), 'shared/design/tokens.ts must define paper and ink themes');
  const snowColors = parseSnowColors(themes.paper ?? {});
  const paperKeys = Object.keys(themes.paper ?? {}).sort();
  const inkKeys = Object.keys(themes.ink ?? {}).sort();
  const snowKeys = Object.keys(snowColors).sort();
  check(
    JSON.stringify(paperKeys) === JSON.stringify(inkKeys),
    `paper vs ink token keys drifted (${paperKeys.length} vs ${inkKeys.length})`,
  );
  check(
    JSON.stringify(paperKeys) === JSON.stringify(snowKeys),
    `snow vs paper token keys drifted (${snowKeys.length} vs ${paperKeys.length})`,
  );

  // 3. Radii, self-hosted variable fonts, UI contract dimensions, and motion tokens
  const uiContract = JSON.parse(read('shared/design/ui-contract.json'));
  const v2Tokens = parseCssCustomProps('web/src/styles/v2/tokens.css');
  const v2ContractCss = parseCssCustomProps('web/src/styles/v2/ui-contract.css');
  const motionTokens = parseCssCustomProps('shared/design/motion-tokens.css');

  for (const rk of ['codex', 'sm', 'md', 'lg', 'xl', 'full']) {
    check(Boolean(v2Tokens.get(`--xy-radius-${rk}`)), `web/src/styles/v2/tokens.css missing --xy-radius-${rk}`);
  }
  check(
    (v2Tokens.get('--xy-font-display') ?? '').includes('LXGW WenKai Screen'),
    'tokens.css --xy-font-display must lead with self-hosted "LXGW WenKai Screen"',
  );
  check(
    (v2Tokens.get('--xy-font-prose') ?? '').includes('LXGW WenKai Screen'),
    'tokens.css --xy-font-prose must lead with self-hosted "LXGW WenKai Screen"',
  );
  check(
    (v2Tokens.get('--xy-font-ui') ?? '').includes('Noto Sans SC Variable') &&
      !(v2Tokens.get('--xy-font-ui') ?? '').trimStart().startsWith('"LXGW WenKai Screen"'),
    'tokens.css --xy-font-ui must lead with crisp UI sans-serif and include self-hosted "Noto Sans SC Variable"',
  );
  check(
    (v2Tokens.get('--xy-font-serif') ?? '').includes('Noto Serif SC Variable'),
    'tokens.css --xy-font-serif must include self-hosted "Noto Serif SC Variable"',
  );
  check(
    (v2Tokens.get('--xy-font-mono') ?? '').includes('JetBrains Mono Variable'),
    'tokens.css --xy-font-mono must include self-hosted "JetBrains Mono Variable"',
  );

  for (const [k, expected] of Object.entries(uiContract.dimensions ?? {})) {
    const actual = v2ContractCss.get(`--xy-${k}`) ?? v2Tokens.get(`--xy-${k}`);
    check(actual === expected, `UI contract dimension --xy-${k}: expected "${expected}", got "${actual ?? '<missing>'}"`);
  }
  for (const mk of ['--xy-fast', '--xy-base', '--xy-tab-motion', '--xy-reduced-fade']) {
    check(Boolean(motionTokens.get(mk)), `shared/design/motion-tokens.css missing ${mk}`);
  }
  for (const ek of ['--xy-ease-snap', '--xy-ease-spring']) {
    check(Boolean(v2Tokens.get(ek)), `web/src/styles/v2/tokens.css missing ${ek}`);
  }

  if (failures.length > 0) {
    console.error('CHECK FAIL design token truth-source verification:');
    for (const msg of failures) console.error(' - ' + msg);
    process.exit(1);
  }
  console.log(
    `CHECK PASS design token truth sources aligned (${paperKeys.length * 3} tri-theme colors, 6 radii, 4 self-hosted font tracks, UI contract & motion tokens).`,
  );
}

main();
