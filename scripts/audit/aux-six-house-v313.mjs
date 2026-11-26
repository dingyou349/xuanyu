// Compare the values used by the six-framework panel against the reference service.
import { createReferenceClient } from './lib/reference-client.mjs';

const root = 'C:/Users/mi/Desktop/Horosa/Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c';
const reference = await createReferenceClient(root);
const local = process.env.HOROSA_AUDIT_LOCAL || 'http://127.0.0.1:8096';
const keys = ['meridian', 'ascendant', 'sun', 'moon', 'node', 'earth'];
const cases = [
  { id: '杭州回归黄道', lat: 30, lon: 120 },
  { id: '南半球', lat: -34, lon: 151 },
  { id: '西半球', lat: 41, lon: -74, hsys: 2 },
  { id: '恒星黄道', lat: 30, lon: 120, zodiacal: 1, siderealAyanamsa: 'lahiri' },
  { id: '美国对称派', lat: 30, lon: 120, school: 'uranian' },
  { id: '宇宙生物学', lat: 30, lon: 120, school: 'cosmo' },
];
const direction = (n, lat) => `${Math.abs(n)}${lat ? (n < 0 ? 's' : 'n') : (n < 0 ? 'w' : 'e')}00`;
let differences = 0;
for (const item of cases) {
  const { id, lat, lon, ...options } = item;
  const base = { date: '1990/01/01', time: '12:00:00', zone: '+08:00', hsys: 1, zodiacal: 0,
    tradition: false, predictive: 0, gpsLat: lat, gpsLon: lon, school: 'classic', frames: true, ...options };
  const refParams = { ...base, lat, lon };
  const localParams = { ...base, lat: direction(lat, true), lon: direction(lon, false) };
  const [ref, response] = await Promise.all([
    reference('/germany/midpoint', refParams),
    fetch(`${local}/api/v1/pc/operations`, { method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ version: 1, operation: 'astro.germany', params: localParams }) }),
  ]);
  if (!response.ok || ref.status !== 200 || ref.data?.ResultCode !== 0) throw Error(`${id}: response failed`);
  const native = await response.json();
  if (native.response?.ResultCode !== 0) throw Error(`${id}: local operation failed`);
  const expected = ref.data.Result, actual = native.response.Result;
  const errors = [];
  const compareNumber = (path, left, right) => {
    if (!Number.isFinite(left) || !Number.isFinite(right) || Math.abs(left - right) > 1e-7) errors.push({ path, expected: left, actual: right });
  };
  const leftTnp = Object.fromEntries((expected.tnp || []).map(point => [point.id, point.lon]));
  const rightTnp = Object.fromEntries((actual.tnp || []).map(point => [point.id, point.lon]));
  if (!Array.isArray(expected.tnp) || !Array.isArray(actual.tnp)) throw Error(`${id}: missing virtual-point data`);
  for (const point of new Set([...Object.keys(leftTnp), ...Object.keys(rightTnp)])) compareNumber(`tnp.${point}`, leftTnp[point], rightTnp[point]);
  for (const key of keys) {
    const a = expected.houseFrames?.frames?.[key], b = actual.houseFrames?.frames?.[key];
    if (!Array.isArray(a?.cusps) || a.cusps.length !== 12 || !Array.isArray(b?.cusps) || b.cusps.length !== 12)
      throw Error(`${id}: missing ${key} cusps`);
    for (let index = 0; index < 12; index++) compareNumber(`${key}.cusps.${index}`, a.cusps[index], b.cusps[index]);
    for (const point of new Set([...Object.keys(a.placements || {}), ...Object.keys(b.placements || {})])) {
      if (a.placements?.[point] !== b.placements?.[point]) errors.push({ path: `${key}.placements.${point}`, expected: a.placements?.[point], actual: b.placements?.[point] });
    }
  }
  differences += errors.length;
  console.log(JSON.stringify({ id, frames: keys.length, virtualPoints: Object.keys(leftTnp).length, differences: errors.length, examples: errors.slice(0, 5) }));
}
if (differences) process.exitCode = 1;
