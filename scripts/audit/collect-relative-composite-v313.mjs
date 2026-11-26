// Capture reproducible, synthetic combination charts from the installed reference.
import { writeFile } from "node:fs/promises";

const api = process.env.HOROSA_REFERENCE_API || "http://127.0.0.1:8899";
const web = process.env.HOROSA_REFERENCE_WEB || "http://127.0.0.1:8004";
const build = await (await fetch(`${web}/build-info.json`)).json();
if (build.commit !== "7d09acb4b75bd1312a312fbee168497a3f59d70a") throw new Error("Unexpected reference build");

const a = { date: "1990/01/01", time: "12:00:00", zone: "+08:00", lat: "26n04", lon: "119e19" };
const b = { date: "1987/03/15", time: "12:00:00", zone: "+08:00", lat: "26n04", lon: "119e19" };
const cases = [
  ...[0, 1, 2, 3, 9, 24].map(hsys => ({ id: `same-place-${hsys}`, inner: a, outer: b, hsys })),
  { id: "polar-b-placidus", inner: a, outer: { ...b, lat: "75n00" }, hsys: 3 },
  { id: "polar-a-placidus", inner: { ...a, lat: "75n00" }, outer: b, hsys: 3 },
  { id: "different-hemispheres", inner: { ...a, lat: "33s52", lon: "151e12" }, outer: { ...b, lat: "51n30", lon: "0w08", zone: "+00:00" }, hsys: 1 },
];
const select = list => list.map(({ id, lon, sign, signlon, house, size, hsys, hsysDerived, hsysFallback }) =>
  Object.fromEntries(Object.entries({ id, lon, sign, signlon, house, size, hsys, hsysDerived, hsysFallback }).filter(([, value]) => value !== undefined)));
const output = [];
for (const input of cases) {
  const { id, ...parts } = input;
  const params = { ...parts, relative: 1, zodiacal: 0, siderealAyanamsa: "" };
  const response = await fetch(`${api}/modern/relative`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(params), signal: AbortSignal.timeout(120000) });
  const data = await response.json();
  if (!response.ok || !Array.isArray(data?.chart?.houses) || !Array.isArray(data?.chart?.objects)) throw new Error(`${id}: ${response.status} ${JSON.stringify(data)}`);
  output.push({ id, params, note: data.compositeHouseNote ?? null, chartHsys: data.chart.hsys,
    houses: select(data.chart.houses), objects: select(data.chart.objects), angles: Array.isArray(data.chart.angles) ? select(data.chart.angles) : null });
  console.log(id, data.chart.hsys, data.compositeHouseNote || "");
}
const file = "rust/horosa-contract/test-data/relative-composite-v313.json";
await writeFile(file, JSON.stringify({ sourceCommit: build.commit, cases: output }, null, 2) + "\n");
console.log(`Saved ${output.length} cases to ${file}`);
