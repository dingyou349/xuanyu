import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  buildSiteCss,
  buildTailwindColorCss,
  buildTailwindDesignTokensCss,
  parseSnowColors,
  parseThemes,
  updateThemeBlocks,
} from '../audit/gen-tokens.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

const themes = [
  { id: 'ink', colors: { bg: '#101312', text: '#F1EDE3' } },
  { id: 'paper', colors: { bg: '#F0F2EE', text: '#171B18' } },
];
const snowColors = { bg: '#F5F5F7', text: '#1D1D1F' };
const css = `/* Header stays. */
:root[data-theme="ink"] {
  --xy-bg: #000000;
  --xy-text: #F1EDE3;
  --xy-shadow-sheet: 0 0 0 1px rgba(255, 255, 255, 0.12), 0 24px 64px rgba(0, 0, 0, 0.62), 0 4px 16px rgba(0, 0, 0, 0.36);
  /* Handwritten tabs stay. */
  --xy-tab-hover: rgba(255, 255, 255, 0.04);
}
:root[data-theme="paper"] {
  --xy-bg: #F0F2EE;
  --xy-text: #171B18;
  --xy-shadow-sheet: 0 16px 44px rgba(20, 26, 24, 0.10), 0 4px 12px rgba(20, 26, 24, 0.05);
}
:root[data-theme="paper"][data-xuanyu-tone="snow"] {
  --xy-bg: #FFFFFF;
  --xy-text: #1D1D1F;
  --xy-shadow-sheet: 0 16px 44px rgba(29, 29, 31, 0.10), 0 4px 12px rgba(29, 29, 31, 0.045);
}
:root { --xy-radius: 8px; }
:root[data-theme="ink"] {
  --xy-season-winter: #7FA3B8;
}
`;

test('updates only managed theme values and preserves handwritten styles across ink, paper, and snow', () => {
  const updated = updateThemeBlocks(css, themes, snowColors);
  assert.equal(
    updated,
    css.replace('--xy-bg: #000000;', '--xy-bg: #101312;').replace('--xy-bg: #FFFFFF;', '--xy-bg: #F5F5F7;'),
  );
  assert.equal(updateThemeBlocks(updated, themes, snowColors), updated);
});

test('adds missing managed values and rejects ambiguous duplicate declarations', () => {
  const missing = css.replace('  --xy-text: #F1EDE3;\n', '');
  assert.match(updateThemeBlocks(missing, themes, snowColors), /--xy-text: #F1EDE3;/);
  const duplicate = css.replace('  --xy-bg: #000000;', '  --xy-bg: #000000;\n  --xy-bg: #123456;');
  assert.throws(() => updateThemeBlocks(duplicate, themes, snowColors), /duplicate.*--xy-bg/i);
  const laterOverride = css.replace('  --xy-season-winter:', '  --xy-bg: #123456;\n  --xy-season-winter:');
  assert.throws(() => updateThemeBlocks(laterOverride, themes, snowColors), /duplicate.*--xy-bg/i);
});

test('website defaults to ink (松墨) and keeps explicit paper and snow overrides', () => {
  const result = buildSiteCss(themes, snowColors);
  assert.match(result, /:root,\n:root\[data-theme="ink"\] \{\n  --xy-bg: #101312;/);
  assert.match(result, /:root\[data-theme="paper"\] \{\n  --xy-bg: #F0F2EE;/);
  assert.match(result, /:root\[data-theme="paper"\]\[data-xuanyu-tone="snow"\] \{\n  --xy-bg: #F5F5F7;/);
  assert.doesNotMatch(result, /prefers-color-scheme/);
  assert.equal(result, buildSiteCss(themes, snowColors));
});

test('Web and site utilities resolve colors in the active theme scope including surfaceSubtle and info', () => {
  const output = buildTailwindColorCss(parseThemes());
  assert.match(output, /@theme inline\s*\{/);
  assert.match(output, /--color-xy-surface-raised: var\(--xy-surface-raised\);/);
  assert.match(output, /--color-xy-surface-subtle: var\(--xy-surface-subtle\);/);
  assert.match(output, /--color-xy-info: var\(--xy-info\);/);
  assert.match(output, /--color-xy-text: var\(--xy-text\);/);
  assert.match(output, /--color-xy-seal: var\(--xy-seal\);/);
  assert.equal([...output.matchAll(/--color-xy-[\w-]+:/g)].length, 24);
  assert.doesNotMatch(output, /#[\da-f]{3,8}\b/i);
});

test('Web and site share design token mappings for typography, radii, shadows and layers', () => {
  const output = buildTailwindDesignTokensCss();
  assert.match(output, /@theme inline\s*\{/);
  assert.match(output, /--font-display: var\(--xy-font-display\);/);
  assert.match(output, /--radius-md: var\(--xy-radius-md\);/);
  assert.match(output, /--shadow-instrument: var\(--xy-shadow-instrument\);/);
  assert.match(output, /--spacing-xy-touch: var\(--xy-touch\);/);
  assert.match(output, /--z-xy-modal: var\(--xy-z-modal\);/);
});

test('all three themes (ink, paper, snow) keep primary, hover, and info contrast legible', () => {
  const luminance = (hex) => {
    const rgb = [1, 3, 5].map((offset) => parseInt(hex.slice(offset, offset + 2), 16) / 255)
      .map((value) => value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
    return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
  };
  const ratio = (a, b) => {
    const values = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (values[0] + 0.05) / (values[1] + 0.05);
  };
  const all = [...parseThemes(), { id: 'snow', colors: parseSnowColors() }];
  for (const { id, colors } of all) {
    assert.ok(ratio(colors.accentFill, colors.accentContrast) >= 4.5, `${id} primary`);
    assert.ok(ratio(colors.accent, id === 'ink' ? colors.bgDeep : colors.accentContrast) >= 4.5, `${id} hover`);
    assert.ok(ratio(colors.info, colors.surface) >= 4.5, `${id} info on surface`);
  }
});

test('appearance.ts SNOW_COLORS stays strictly synced with shared/design/tokens.ts PAPER_SNOW_COLORS', () => {
  const txt = fs.readFileSync(path.join(ROOT, 'web/src/shell/appearance.ts'), 'utf8');
  const match = txt.match(/const SNOW_COLORS[\s\S]*?=\s*\{([\s\S]*?)\n\};/);
  assert.ok(match, 'SNOW_COLORS block missing from appearance.ts');
  const parsed = {};
  for (const m of match[1].matchAll(/(\w+):\s*"([^"]+)"/g)) parsed[m[1]] = m[2];
  assert.deepEqual(parsed, parseSnowColors());
});
