// Collect independent reference outputs for the two auxiliary chart methods.
import { writeFile } from "node:fs/promises";

const reference = process.env.HOROSA_REFERENCE_API || "http://127.0.0.1:8899";
const referenceWeb = process.env.HOROSA_REFERENCE_WEB || "http://127.0.0.1:8004";
const build = await (await fetch(`${referenceWeb}/build-info.json`)).json();
if (build.commit !== "7d09acb4b75bd1312a312fbee168497a3f59d70a") {
  throw new Error("Unexpected reference build");
}

const inputs = [
  { id: "beijing-tropical", date: "1987/03/15", time: "12:00:00", zone: "+08:00", lat: "39n54", lon: "116e24", hsys: 3, zodiacal: 0, ad: 1 },
  { id: "new-york-sidereal", date: "1992/07/01", time: "08:35:12", zone: "-04:00", lat: "40n43", lon: "74w00", hsys: 1, zodiacal: 1, siderealAyanamsa: "lahiri", ad: 1 },
];
const cases = [];
for (const input of inputs) {
  for (const method of ["chart13", "chart12"]) {
    const { id, ...params } = input;
    const response = await fetch(`${reference}/${method}`, {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify(params), signal: AbortSignal.timeout(120000),
    });
    if (!response.ok) throw new Error(`${method}/${id}: HTTP ${response.status}`);
    const data = await response.json();
    if (!Array.isArray(data?.chart?.objects) || !Array.isArray(data?.chart?.houses)) {
      throw new Error(`${method}/${id}: missing reference chart`);
    }
    const select = (items) => items.map(({ id: pointId, lon, sign, signlon, house, size, hsysDerived }) =>
      Object.fromEntries(Object.entries({ id: pointId, lon, sign, signlon, house, size, hsysDerived })
        .filter(([, value]) => value !== undefined)));
    cases.push({ id: `${id}-${method}`, method, params,
      objects: select(data.chart.objects), houses: select(data.chart.houses) });
  }
}
const file = "rust/horosa-western/test-data/aux-derived-reference-v313.json";
await writeFile(file, JSON.stringify({ sourceCommit: build.commit, cases }, null, 2) + "\n");
console.log(`Saved ${cases.length} reference cases to ${file}`);
