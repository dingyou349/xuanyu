import assert from 'node:assert/strict';
import test from 'node:test';
import { APP_THEMES, contrastRatio } from '../../../shared/design/tokens.ts';
import { ink, paper } from '../src/palette.ts';

test('native palettes follow shared theme colors while preserving native-specific roles', () => {
  for (const [id, palette] of Object.entries({ ink, paper })) {
    const colors = APP_THEMES[id].colors;
    assert.equal(palette.bg, colors.bg);
    assert.equal(palette.surface, colors.surface);
    assert.equal(palette.text, colors.text);
    assert.equal(palette.secondary, colors.textSecondary);
    assert.equal(palette.muted, colors.textMuted);
    assert.equal(palette.accent, colors.accent);
    assert.equal(palette.warning, colors.warning);
    assert.equal(palette.danger, colors.danger);
  }
  assert.equal(paper.border, APP_THEMES.paper.colors.border);
  assert.equal(ink.border, '#3F4942');
  assert.equal(paper.onAccent, '#F7EFE2');
  assert.equal(ink.onAccent, APP_THEMES.ink.colors.bg);
});

test('native text and primary buttons retain accessible contrast in both themes', () => {
  for (const palette of [ink, paper]) {
    assert.ok(contrastRatio(palette.text, palette.bg) >= 7);
    assert.ok(contrastRatio(palette.text, palette.surface) >= 7);
    assert.ok(contrastRatio(palette.onAccent, palette.accent) >= 4.5);
  }
});
