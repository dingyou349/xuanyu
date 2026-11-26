// Compare complete automatic-mount results using equivalent synthetic inputs.
import { createReferenceClient } from './lib/reference-client.mjs';
const ref = await createReferenceClient('C:/Users/mi/Desktop/Horosa/Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c');
const base = { date: '1990/04/12', time: '08:30:00', zone: '+08:00', dirZone: '+08:00',
  lat: '39n54', lon: '116e24', gpsLat: 39.9, gpsLon: 116.4, hsys: 1, zodiacal: 0,
  datetime: '2026-10-18 12:00', asporb: 1, nodeRetrograde: false };
const cases = [base, { ...base, zone: '-05:00', dirZone: '-05:00', lat: '40n43', lon: '74w00', gpsLat: 40.71, gpsLon: -74,
  zodiacal: 1, siderealAyanamsa: 'lahiri', datetime: '2041-07-22 06:30', asporb: 2, nodeRetrograde: true }];
function compare(left, right, path, differences) {
  if (typeof left === 'number' && typeof right === 'number') {
    if (!Number.isFinite(left) || !Number.isFinite(right) || Math.abs(left - right) > 1e-8) differences.push(`${path}: ${left} != ${right}`);
  } else if (Array.isArray(left)) {
    if (!Array.isArray(right) || left.length !== right.length) { differences.push(`${path}: array length ${left.length} != ${right?.length}`); return; }
    left.forEach((value, i) => compare(value, right[i], `${path}[${i}]`, differences));
  } else if (left && typeof left === 'object') {
    if (!right || typeof right !== 'object' || Array.isArray(right)) { differences.push(`${path}: missing object`); return; }
    for (const key of Object.keys(left)) compare(left[key], right[key], `${path}.${key}`, differences);
    for (const key of Object.keys(right)) if (!Object.hasOwn(left, key)) differences.push(`${path}.${key}: extra field`);
  } else if (left !== right) differences.push(`${path}: ${JSON.stringify(left)} != ${JSON.stringify(right)}`);
}
for (const key of ['profection', 'solararc', 'solarreturn', 'lunarreturn', 'givenyear']) for (const [index, params] of cases.entries()) {
  const isReturn = ['solarreturn', 'lunarreturn', 'givenyear'].includes(key);
  const moved = index === 1 && isReturn;
  const returnParams = isReturn ? { dirLat: moved ? '34n03' : params.lat,
    dirLon: moved ? '118w15' : params.lon, dirZone: moved ? '-08:00' : params.zone } : {};
  const { status, data } = await ref(`/predict/${key}`, { ...params, ...returnParams, tmType: 'y' });
  const [targetDate, targetTime] = params.datetime.split(' ');
  const isSolarOrLunar = key === 'solarreturn' || key === 'lunarreturn';
  const nativeParams = { ...params, ...returnParams, ...(key === 'solararc' || isSolarOrLunar ? { targetDate, targetTime } : {}),
    ...(isSolarOrLunar ? { returnType: key === 'solarreturn' ? 'solar' : 'lunar',
      returnLat: returnParams.dirLat, returnLon: returnParams.dirLon, returnZone: returnParams.dirZone } : {}) };
  const response = await fetch('http://127.0.0.1:8090/api/v1/predict/native', { method: 'POST',
    headers: { 'content-type': 'application/json' }, body: JSON.stringify({ endpoint: 'astro_predictive_native',
      method: isSolarOrLunar ? 'solar_lunar_return' : key === 'givenyear' ? 'transits' : key === 'solararc' ? 'solar_arc' : 'profection',
      params: nativeParams }), signal: AbortSignal.timeout(60000) });
  const native = await response.json(), expected = data.Result || data;
  if (status !== 200 || !response.ok || Number(native.ResultCode) !== 0 || !expected.chart || !native.Result)
    throw Error(`${key} case ${index + 1}: calculation failed`);
  // The two wire APIs accept numeric and named zodiac modes; normalize only
  // that equivalent representation before comparing the actual result fields.
  for (const result of [expected, native.Result]) for (const chart of [result, result?.secLuneReturn]) {
    if (chart?.dirParams?.zodiacal === 0) chart.dirParams.zodiacal = 'Tropical';
    if (chart?.dirParams?.zodiacal === 1) chart.dirParams.zodiacal = 'Sidereal';
  }
  const differences = [];
  compare(expected, native.Result, 'result', differences);
  if (differences.length) {
    console.error(`${key} case ${index + 1}: ${differences.length} differences\n${differences.slice(0, 20).join('\n')}`);
    process.exitCode = 1;
  } else console.log(`${key} case ${index + 1}: complete response matched (numeric tolerance 1e-8)`);
}
