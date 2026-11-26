const reference = process.env.HOROSA_REFERENCE_API || "http://127.0.0.1:8899";
const native = process.env.HOROSA_LOCAL_API || "http://127.0.0.1:8096";
const referenceUi = process.env.HOROSA_REFERENCE_UI || "http://127.0.0.1:8004";
const buildResponse = await fetch(`${referenceUi}/build-info.json`, { signal: AbortSignal.timeout(10000) });
if (!buildResponse.ok) throw new Error(`Reference build lookup failed: ${buildResponse.status}`);
const build = await buildResponse.json();
if (build.commit !== "7d09acb4b75bd1312a312fbee168497a3f59d70a") throw new Error("Unexpected reference build");
const inner = { date: "1990/01/01", time: "12:00:00", zone: "+08:00", lat: "26n04", lon: "119e19" };
const outer = { date: "1987/03/15", time: "12:00:00", zone: "+08:00", lat: "26n04", lon: "119e19" };
const base = { relative: 0, hsys: 9, zodiacal: 0, inner, outer };
const extra = { orbs: { Sun: 1, Moon: 1, Venus: 1 }, orbScale: 0.2, tradition: true };
async function post(baseUrl, path, body) {
  const response = await fetch(baseUrl + path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(120000) });
  const data = await response.json();
  if (!response.ok || data.err || (data.ResultCode !== undefined && Number(data.ResultCode) !== 0) || (data.response && Number(data.response.ResultCode) !== 0))
    throw Error(`${path}: ${response.status} ${JSON.stringify(data).slice(0, 500)}`);
  return data.response?.Result ?? data.Result ?? data;
}
const compareRef = input => post(reference, "/modern/relative", input);
const compareNative = input => post(native, "/api/v1/predict/native", { endpoint: "astro_predictive_native", method: "relative_compare", params: input });
const chartNative = input => post(native, "/api/v1/pc/operations", { version: 1, operation: "astro.relative.chart", params: input });
const ra = await compareRef(base);
const rb = await compareRef({ ...base, ...extra });
const rc = await compareRef({ ...base, inner: { ...inner, ...extra }, outer: { ...outer, ...extra } });
const na = await compareNative(base);
const nb = await compareNative({ ...base, ...extra });
const ca = await chartNative({ ...inner, hsys: 9, zodiacal: 0 });
const cb = await chartNative({ ...inner, hsys: 9, zodiacal: 0, ...extra });
const sameAspects = (a, b) => JSON.stringify(a.aspects) === JSON.stringify(b.aspects);
const sun = chart => chart.chart.objects.find(p => p.id === "Sun");
const result = {
  referenceTopLevelOverridesIgnored: sameAspects(ra.inner, rb.inner) && sameAspects(ra.outer, rb.outer),
  referenceNestedOverridesAffectAspects: !sameAspects(ra.inner, rc.inner) && !sameAspects(ra.outer, rc.outer),
  nativeCompareTopLevelOverridesIgnored: sameAspects(na.inner, nb.inner) && sameAspects(na.outer, nb.outer),
  directNativeOrbOverridesAffectAspects: !sameAspects(ca, cb),
  directNativeSameSunLongitude: sun(ca).lon === sun(cb).lon,
  directNativeTraditionForcedOff: cb.params.tradition === false,
  directNativeSunBefore: sun(ca).lon,
  directNativeSunAfter: sun(cb).lon,
};
console.log(JSON.stringify(result, null, 2));
if (Object.entries(result).some(([key, value]) => typeof value === "boolean" && !value)) process.exitCode = 1;
