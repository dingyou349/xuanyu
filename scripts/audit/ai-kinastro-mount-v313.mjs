// Compare the exact mounted snapshot emitted by reference and native services.
const samples = [
  { date: '1990-01-01', time: '12:00:00', zone: '+08:00', latitude: 39.9, longitude: 116.4, gender: 'male', hsys: 0, zodiacal: 0 },
  { date: '1988-05-20', time: '23:30:00', zone: '+08:00', latitude: 31.2, longitude: 121.5, gender: 'female', hsys: 0, zodiacal: 0 },
];
for (const key of ['fendjing', 'beiji', 'nanji', 'chunzi']) for (const [index, params] of samples.entries()) {
  const [year, month, day] = params.date.split('-').map(Number), [hour, minute, second] = params.time.split(':').map(Number);
  const payload = { ...params, year, month, day, hour, minute, second, lat: params.latitude, lon: params.longitude,
    gender: params.gender === 'female' ? '0' : '1', after23NewDay: 1, lateZiHourUseNextDay: 1, pos: '' };
  const options = key === 'beiji' ? { beijiSex: params.gender } : key === 'chunzi' ? { chunziSex: params.gender } : {};
  const [ref, local] = await Promise.all([
    fetch(`http://127.0.0.1:8899/${key}/pan`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload), signal: AbortSignal.timeout(60000) }),
    fetch('http://127.0.0.1:8090/api/v1/charts/calculate', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ kind: key, name: 'AI synthetic', params: { ...params, options } }), signal: AbortSignal.timeout(60000) }),
  ]);
  const reference = await ref.json(), native = await local.json();
  const a = reference?.Result ?? reference, b = native?.result;
  if (!ref.ok || !local.ok || typeof a?.snapshot !== 'string' || typeof b?.snapshot !== 'string') throw Error(`${key} case ${index + 1}: unavailable response`);
  const normalized = b.snapshot.replace(/^日界口径：.*\n/gm, '');
  if (a.snapshot !== normalized) {
    const expected = a.snapshot.split('\n'), actual = normalized.split('\n'), differences = [];
    for (let i = 0; i < Math.max(expected.length, actual.length); i++) if (expected[i] !== actual[i]) differences.push(`line ${i + 1}: ref=${expected[i] ?? ''}; local=${actual[i] ?? ''}`);
    console.error(`${key} case ${index + 1}: ${differences.length} differing lines\n${differences.slice(0, 8).join('\n')}`);
    process.exitCode = 1;
  } else console.log(`${key} case ${index + 1}: complete snapshot matched`);
}
