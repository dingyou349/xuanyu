// Compare the actual harmonic=1 source used by the SuZhan panel against 3.13.2.
import assert from "node:assert/strict";

const build = await (await fetch("http://127.0.0.1:8004/build-info.json")).json();
assert.equal(build.commit, "0f9053c7d07c2a779599cad58c823d83652e61bb");
const base = { date: "1990/01/01", time: "12:00:00", zone: "+08:00", lat: "30n00", lon: "120e00",
  hsys: 3, zodiacal: 1, harmonic: 1, doubingSu28: 0 };
const cases = [
  { id: "lahiri", siderealAyanamsa: "lahiri" },
  { id: "raman", siderealAyanamsa: "raman" },
  { id: "user", siderealAyanamsa: "user", userAyanT0: 2451545, userAyanDeg: 24.5 },
];
async function post(url, body) {
  const response = await fetch(url, { method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify(body), signal: AbortSignal.timeout(60000) });
  if (!response.ok) throw Error(`${url}: HTTP ${response.status}`);
  return response.json();
}
const angularDifference = (a, b) => Math.abs((((a - b) + 540) % 360) - 180);
const longitudes = [];
for (const { id, ...options } of cases) {
  const params = { ...base, ...options };
  const reference = await post("http://127.0.0.1:8899/astroextra/harmonic", params);
  const envelope = await post("http://127.0.0.1:8096/api/v1/predict/native", { endpoint: "astro_predictive_native", method: "harmonic", params });
  assert.equal(envelope.ResultCode, 0, `${id}: local calculation failed`);
  const expected = reference?.chart?.chart;
  const actual = envelope.Result?.chart?.chart;
  assert.equal(expected?.siderealAyanamsa, id);
  assert.equal(actual?.siderealAyanamsa, id);
  let maxDifference = 0;
  for (const key of ["objects", "fixedStarSu28"]) {
    assert.equal(actual?.[key]?.length, expected?.[key]?.length, `${id}: ${key} count`);
    for (const item of expected[key]) {
      const identity = key === "objects" ? "id" : "name";
      const found = actual[key].find(row => row[identity] === item[identity]);
      assert.ok(found, `${id}: missing ${key} ${item[identity]}`);
      for (const field of ["lon", "ra"]) {
        assert.ok(Number.isFinite(item[field]) && Number.isFinite(found[field]), `${id}: ${item[identity]} ${field} missing`);
        maxDifference = Math.max(maxDifference, angularDifference(found[field], item[field]));
      }
      if (key === "objects") assert.equal(found.su28, item.su28, `${id}: ${item.id} 入宿`);
    }
  }
  assert.ok(maxDifference < 0.0003, `${id}: maximum angular difference ${maxDifference}`);
  const sunLongitude = actual.objects.find(item => item.id === "Sun").lon;
  longitudes.push(sunLongitude);
  console.log(JSON.stringify({ id, objects: actual.objects.length, mansions: actual.fixedStarSu28.length, maxDifference, sunLongitude }));
}
assert.ok(new Set(longitudes.map(value => value.toFixed(5))).size === cases.length, "岁差设置未影响黄经");
