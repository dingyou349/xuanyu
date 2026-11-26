#!/usr/bin/env node
// task-91 真值包脚本 2/3：pd3d —— 参考纯函数 node 复算 + 端点金标对账（确定性输出）。
// 复跑：node scripts/parity/c-truth/pd3d-probe.mjs
// 只读：读参考工程 astrostudyui/src 与 rust/server-rs/tests/endpoints/predict-native.json.gz。
// 依赖垫片复用 scripts/parity/d-ref-shared.mjs 的 registerHooks（参考 .js 省略扩展名、强制 ESM）。
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { installHooks, REF } from '../d-ref-shared.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..', '..');
const GOLDEN = path.join(ROOT, 'rust/server-rs/tests/endpoints/predict-native.json.gz');
const n6 = (x) => Number(Number(x).toFixed(6));
const arcsec = (a, b) => Number((Math.abs(((a - b) % 360 + 540) % 360 - 180) * 3600).toFixed(6));
const nearOpposite = (a, b, tol) => Math.abs(Math.abs(((a - b) % 360 + 540) % 360 - 180) - 180) < tol;

installHooks();
const refUrl = (rel) => pathToFileURL(path.join(REF, rel)).href;
const hc = await import(refUrl('components/astro3d/pdHouseCusps.js'));
const sm = await import(refUrl('components/astro3d/pdSphereMath.js'));

const golden = JSON.parse(zlib.gunzipSync(fs.readFileSync(GOLDEN)).toString('utf8'));
const pd = golden.cases.filter((c) => (c.request.body || {}).method === 'pd_sky_geometry');
const picked = pd.filter((c) => c.id === 'b01-pd_sky_geometry' || c.id === 'b04-pd_sky_geometry');

const out = { script: 'pd3d', golden: path.basename(GOLDEN), pdSkyGeometryCases: pd.length, samples: [] };
for (const c of picked) {
  const res = c.response.Result;
  const f = res.frame;
  const pts = res.points;
  const rows = res.rows;
  const cir = res.circles;
  const ascJs = hc.ascLon(f.armc, f.phi, f.eps);
  const ascMean = hc.ascLon(f.armc, f.phi, f.epsMean);
  const mcJs = hc.mcLon(f.armc, f.eps);
  const cuspEps = hc.houseCusps(f.pdMethod, f.armc, f.phi, f.eps).cusps;
  const cuspMean = hc.houseCusps(f.pdMethod, f.armc, f.phi, f.epsMean).cusps;
  const kinds = {};
  for (const k of Object.keys(pts)) { kinds[pts[k].kind] = (kinds[pts[k].kind] || 0) + 1; }
  const cirKinds = {};
  for (const k of Object.keys(cir)) { cirKinds[cir[k].type] = (cirKinds[cir[k].type] || 0) + 1; }
  const unresolved = rows.filter((r) => !pts[r.prom] || !pts[r.sig]).length;
  const row0 = rows[0];
  const promEff = sm.effectiveEq(pts[row0.prom], row0.cat);
  const eqAtMean = (p) => sm.eclToEqTrue(p.lon, p.lat, f.epsMean);
  const eqAtTrue = (p) => sm.eclToEqTrue(p.lon, p.lat, f.eps);
  const zAtMean = (p) => hc.eclLonToEq(p.lon, f.epsMean);
  const rowsAsc = rows.filter((r) => r.sig === 'N_Asc_0').length;
  const rowsMc = rows.filter((r) => r.sig === 'N_MC_0').length;
  out.samples.push({
    case: c.id,
    frame: f,
    shape: { points: Object.keys(pts).length, rows: rows.length, circles: Object.keys(cir).length },
    pointKinds: Object.fromEntries(Object.entries(kinds).sort()),
    circleKinds: Object.fromEntries(Object.entries(cirKinds).sort()),
    rowsUnresolvedJoin: unresolved,
    rowsPerSig: { 'N_Asc_0': rowsAsc, 'N_MC_0': rowsMc },
    asc: { backendLon: n6(pts['N_Asc_0'].lon), jsAtFrameEps: n6(ascJs), residualArcsec: arcsec(ascJs, pts['N_Asc_0'].lon), jsAtEpsMean: n6(ascMean) },
    mc: { backendLon: n6(pts['N_MC_0'].lon), jsAtFrameEps: n6(mcJs), residualArcsec: arcsec(mcJs, pts['N_MC_0'].lon) },
    cuspCheck: {
      atFrameEps: { ascArcsec: arcsec(cuspEps[0], pts['N_Asc_0'].lon), mcArcsec: arcsec(cuspEps[9], pts['N_MC_0'].lon), oppositeInvariant: cuspEps.every((v, i) => nearOpposite(cuspEps[(i + 6) % 12], v, 1e-6)) },
      atEpsMean: { ascArcsec: arcsec(cuspMean[0], pts['N_Asc_0'].lon), mcArcsec: arcsec(cuspMean[9], pts['N_MC_0'].lon) },
      maxAbsDeltaEpsVsMeanDeg: Number(Math.max(...cuspEps.map((v, i) => Math.abs(((v - cuspMean[i]) % 360 + 540) % 360 - 180))).toFixed(6)),
    },
    obliquitySourceOfPoints: {
      note: 'ra/decl 全点用 frame.epsMean 复算 vs 用 frame.eps 复算的最大偏差（度）',
      maxAbsRaDiffAtEpsMean: Number(Math.max(...Object.values(pts).map((p) => Math.abs(eqAtMean(p).ra - p.ra))).toFixed(12)),
      maxAbsDeclDiffAtEpsMean: Number(Math.max(...Object.values(pts).map((p) => Math.abs(eqAtMean(p).decl - p.decl))).toFixed(12)),
      maxAbsRaDiffAtEps: Number(Math.max(...Object.values(pts).map((p) => Math.abs(eqAtTrue(p).ra - p.ra))).toFixed(9)),
      maxAbsDeclDiffAtEps: Number(Math.max(...Object.values(pts).map((p) => Math.abs(eqAtTrue(p).decl - p.decl))).toFixed(9)),
      maxAbsRaZDiffAtEpsMean: Number(Math.max(...Object.values(pts).map((p) => Math.abs(zAtMean(p).ra - p.raZ))).toFixed(12)),
      maxAbsDeclZDiffAtEpsMean: Number(Math.max(...Object.values(pts).map((p) => Math.abs(zAtMean(p).decl - p.declZ))).toFixed(12)),
    },
    horizonSelfCheck: sm.horizonSelfCheck(f, 1e-6),
    row0: { i: row0.i, arc: n6(row0.arc), prom: row0.prom, sig: row0.sig, cat: row0.cat, date: row0.date },
    row0EffectiveEq: {
      backend: { raZ: n6(pts[row0.prom].raZ), declZ: n6(pts[row0.prom].declZ) },
      js: { ra: n6(promEff.ra), decl: n6(promEff.decl) },
    },
    frameUnits: { armcIn0_360: f.armc >= 0 && f.armc < 360, phiIn90: Math.abs(f.phi) <= 90, epsIn30: f.eps > 0 && f.eps < 30, jdIsUt: f.jd > 2000000 },
  });
}
console.log(JSON.stringify(out, null, 1));