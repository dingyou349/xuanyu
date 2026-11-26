/**
 * beidou / beiji 两键：先从金标读字段集，再生成 Rust 实现并接入 chart_obj。
 * 字段集由金标决定（不猜），RA 沿用 flatlib 复刻；star 位用 Swiss。
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { gzipSync, gunzipSync } from 'node:zlib';

// 1) 读金标键集
const goldenPath = new URL('../../rust/server-rs/tests/goldens/astrology.json.gz', import.meta.url);
const gz = readFileSync(goldenPath);
const json = JSON.parse(gunzipSync(gz).toString());
const chart = json.cases.find((c) => c.status === 200).response.result.chart;
const beidouKeys = Object.keys(chart.beidou[0]);
const beijiKeys = Object.keys(chart.beiji[0]);
console.log('beidou keys:', beidouKeys.join(','));
console.log('beiji keys:', beijiKeys.join(','));
console.log('beidou[0]:', JSON.stringify(chart.beidou[0]).slice(0, 400));
console.log('beiji[0]:', JSON.stringify(chart.beiji[0]).slice(0, 400));
