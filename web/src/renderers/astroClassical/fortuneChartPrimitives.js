/* [vendored-astro-classical] 星阙原版逐字移植（Windows Horosa-Web）
 * 原版路径: utils/fortuneChartPrimitives.js
 * 原版 sha256: ce7b98f7cb3700bf2bde9dc2d1977cf6a4537eabbd28da97be10e3a325210376
 * 归一化 1 处声明变更（import 路径 / require→import / JSX 扩展名），逐条见
 *   web/tests/fixtures/astro-classical-original-source-oracle.json（meta.files["fortuneChartPrimitives.js"].normalizations）
 * 正文与原版逐字一致；还原校验: web/tests/astro-classical-vendored-sha256.test.tsx
 */// ── vendored-body-begin ──
// [WP-34] 盘面原语单源(只移不改):getObjectsMap/sect/dignityScore 此前散落在多个消费方里,各自一份逐字节同语义的副本。
// 收敛为单源;adapters 的 WeakMap 缓存层保留在其本地(性能包装,核走此处纯函数)。
import * as AstroConst from './astroConst';

/** {chart:{objects},lots} → {id: obj}(lots 覆盖同 id)。纯函数无缓存。 */
export function getObjectsMapPure(chartObj){
  const map = {};
  const chart = chartObj && chartObj.chart ? chartObj.chart : null;
  if(chart && chart.objects){ for(let i = 0; i < chart.objects.length; i++){ const o = chart.objects[i]; map[o.id] = o; } }
  if(chartObj && chartObj.lots){ for(let i = 0; i < chartObj.lots.length; i++){ const o = chartObj.lots[i]; map[o.id] = o; } }
  return map;
}

/** 昼夜区分(sect):昼=木吉土凶(区内)火凶(区外);夜=金吉火凶土凶(区外)。 */
export function sect(chart){
  const day = !!(chart && chart.isDiurnal);
  return { day, benefic: day ? AstroConst.JUPITER : AstroConst.VENUS, malefic: day ? AstroConst.SATURN : AstroConst.MARS, outMalefic: day ? AstroConst.MARS : AstroConst.SATURN };
}

/** 必然尊贵计分:庙+5 旺+4 三分+3 界+2 面+1;陷−5 落−4。 */
export function dignityScore(obj){
  const d = (obj && obj.selfDignity) || []; let s = 0;
  if(d.includes('ruler')) s += 5; if(d.includes('exalt')) s += 4; if(d.includes('triplicity')) s += 3; if(d.includes('term')) s += 2; if(d.includes('face')) s += 1;
  if(d.includes('exile')) s -= 5; if(d.includes('fall')) s -= 4; return s;
}
