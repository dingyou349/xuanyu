/** 接线 chart_obj 模块 + 键名修正 + lib.rs 头部 india/astrology 双 builder 说明。 */
import { readFileSync, writeFileSync } from 'node:fs';

const base = new URL('../../rust/kinperchart/src/', import.meta.url);
const p = new URL('lib.rs', base);
let t = readFileSync(p, 'utf8');

// 1) 模块声明
if (!t.includes('pub mod chart_obj;')) {
  t = t.replace('pub mod chinese;', 'pub mod chart_obj;\npub mod chinese;');
}

// 2) CHART_OBJ_KEYS 键名修正
t = t.replace('"signsDoubingSu28"', '"signsRaDoubingSu28"');

// 3) 头部说明：india 与 PerChart 家族是两个 builder
const marker = '//! ## 口径判定表';
if (t.includes(marker) && !t.includes('INDIAN builder')) {
  t = t.replace(
    marker,
    [
      '//! ## 两个不同 builder（勿混用）',
      '//! - **PerChart 家族**（`astrology`/`synastry`/`composite`/`solarreturn`/`lunarreturn`）：',
      '//!   `chart_obj()` 出 26 键（`getChartObj@2091`）；`astrology` 的第 27 键 `nongli` 由契约层用',
      '//!   `astrostudycn::shared_bazi::java_nongli` 注入，**不属本 crate**。',
      '//! - **INDIAN builder**（`india`）：`india_chart_kernel.py` 另一套 29 键（无 `nakshatras/',
      '//!   siderealAyanamsa/displayCoord`，多 `moonRiseTime/moonSetTime/riseSet/sunrise/sunset/',
      '//!   moonrise/moonset`），由 `legacy_at`/`india_engine` 那条线负责，**不要复用 `chart_obj()`**。',
      '//!',
      marker,
    ].join('\n'),
  );
}

// 4) chart_obj() 委托
const start = t.indexOf('    pub fn chart_obj(&self) -> Result<Value, String> {');
if (start < 0) {
  console.error('[miss] chart_obj fn');
  process.exit(1);
}
const end = t.indexOf('\n    }\n', start);
if (end < 0) {
  console.error('[miss] chart_obj end');
  process.exit(1);
}
const delegate = [
  '    pub fn chart_obj(&self) -> Result<Value, String> {',
  '        chart_obj::chart_obj(self)',
].join('\n');
t = t.slice(0, start) + delegate + t.slice(end);

writeFileSync(p, t);
console.log('[ok] chart_obj wired');
