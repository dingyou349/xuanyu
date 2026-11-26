// Capture and compare synthetic influence charts against the installed 3.13 service.
import { writeFile } from "node:fs/promises";

const reference = process.env.HOROSA_REFERENCE_API || "http://127.0.0.1:8899";
const local = process.env.HOROSA_LOCAL_API || "http://127.0.0.1:8090";
const a = { date: "1990/01/01", time: "12:00:00", zone: "+08:00", lat: "26n04", lon: "119e19" };
const b = { date: "1987/03/15", time: "12:00:00", zone: "+08:00", lat: "26n04", lon: "119e19" };
const request = { relative: 2, hsys: 1, zodiacal: 0, inner: a, outer: b };
const post = async (url, body) => {
  const response = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(120000) });
  if (!response.ok) throw new Error(`${url} ${response.status}: ${await response.text()}`);
  return response.json();
};
const source = await post(`${reference}/modern/relative`, request);
const result = await post(`${local}/api/v1/calculate`, { kind: "synastry", name: "synthetic", params: {
  date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 26 + 4 / 60, longitude: 119 + 19 / 60,
  gender: "male", hsys: 1, zodiacal: 0, options: { secondDate: "1987-03-15", secondTime: "12:00:00", secondZone: "+08:00", secondLatitude: 26 + 4 / 60, secondLongitude: 119 + 19 / 60, secondGender: "male" }
} });
const localResult = result.result;
const pick = (result, side) => {
  const data = result[side];
  return { params: data.params, hsys: data.chart.hsys, houses: data.chart.houses, objects: data.chart.objects,
    orgAngles: data.orgAngles, aspects: data.aspects, receptions: data.receptions, mutuals: data.mutuals };
};
const report = { request, source: { inner: pick(source, "inner"), outer: pick(source, "outer") },
  local: { inner: pick(localResult, "inner"), outer: pick(localResult, "outer") } };
await writeFile(".data/relative-influence-v313.json", JSON.stringify(report, null, 2) + "\n");
for (const side of ["inner", "outer"]) {
  const s = report.source[side], l = report.local[side];
  const sourceHouse = s.houses.find(row => row.id === "House1");
  const localHouse = l.houses.find(row => row.id === "House1");
  const sourceAsc = s.objects.find(row => row.id === "Asc");
  const localAsc = l.objects.find(row => row.id === "Asc");
  console.log(side, JSON.stringify({ sourceHouse, localHouse, sourceAsc, localAsc }));
}
