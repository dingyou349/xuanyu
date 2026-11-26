import assert from 'node:assert/strict';
import test from 'node:test';
import { buildSiteCss, buildTailwindColorCss, parseThemes, updateThemeBlocks } from '../audit/gen-tokens.mjs';

const themes = [
  { id: 'ink', colors: { bg: '#101312', text: '#F1EDE3' } },
  { id: 'paper', colors: { bg: '#F0F2EE', text: '#171B18' } },
];
const css = `/* Header stays. */
:root[data-theme="ink"] {
  --xy-bg: #000000;
  --xy-text: #F1EDE3;
  --xy-shadow-sheet: 0 24px 64px rgba(0, 0, 0, 0.55);
  /* Handwritten tabs stay. */
  --xy-tab-hover: rgba(255, 255, 255, 0.04);
}
:root[data-theme="paper"] {
  --xy-bg: #F0F2EE;
  --xy-text: #171B18;
  --xy-shadow-sheet: 0 24px 64px rgba(28, 22, 17, 0.16);
}
:root { --xy-radius: 8px; }
:root[data-theme="ink"] {
  --xy-season-winter: #7FA3B8;
}
`;

test('updates only managed theme values and preserves handwritten styles', () => {
  const updated = updateThemeBlocks(css, themes);
  assert.equal(updated, css.replace('--xy-bg: #000000;', '--xy-bg: #101312;'));
  assert.equal(updateThemeBlocks(updated, themes), updated);
});

test('adds missing managed values and rejects ambiguous duplicate declarations', () => {
  const missing = css.replace('  --xy-text: #F1EDE3;\n', '');
  assert.match(updateThemeBlocks(missing, themes), /--xy-text: #F1EDE3;/);
  const duplicate = css.replace('  --xy-bg: #000000;', '  --xy-bg: #000000;\n  --xy-bg: #123456;');
  assert.throws(() => updateThemeBlocks(duplicate, themes), /duplicate.*--xy-bg/i);
  const laterOverride = css.replace('  --xy-season-winter:', '  --xy-bg: #123456;\n  --xy-season-winter:');
  assert.throws(() => updateThemeBlocks(laterOverride, themes), /duplicate.*--xy-bg/i);
});

test('website uses shared colours for explicit and system themes', () => {
  const result = buildSiteCss(themes);
  assert.match(result, /:root,\n:root\[data-theme="paper"\] \{\n  --xy-bg: #F0F2EE;/);
  assert.match(result, /:root\[data-theme="ink"\] \{\n  --xy-bg: #101312;/);
  assert.match(result, /@media \(prefers-color-scheme: dark\) \{\n  :root:not\(\[data-theme\]\) \{\n    --xy-bg: #101312;/);
  assert.equal(result, buildSiteCss(themes));
});

test('Web and site utilities resolve colors in the active theme scope', () => {
  const output = buildTailwindColorCss(parseThemes());
  assert.match(output, /@theme inline\s*\{/);
  assert.match(output, /--color-xy-surface-raised: var\(--xy-surface-raised\);/);
  assert.match(output, /--color-xy-text: var\(--xy-text\);/);
  assert.match(output, /--color-xy-seal: var\(--xy-seal\);/);
  assert.equal([...output.matchAll(/--color-xy-[\w-]+:/g)].length, 22);
  assert.doesNotMatch(output, /#[\da-f]{3,8}\b/i);
});

test('website primary button remains legible in both themes and hover states', () => {
  const luminance = (hex) => {
    const rgb = [1, 3, 5].map((offset) => parseInt(hex.slice(offset, offset + 2), 16) / 255)
      .map((value) => value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
    return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
  };
  const ratio = (a, b) => {
    const values = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (values[0] + 0.05) / (values[1] + 0.05);
  };
  for (const { id, colors } of parseThemes()) {
    assert.ok(ratio(colors.accentFill, colors.accentContrast) >= 4.5, `${id} primary`);
    assert.ok(ratio(colors.accent, id === 'ink' ? colors.bgDeep : colors.accentContrast) >= 4.5, `${id} hover`);
  }
});
