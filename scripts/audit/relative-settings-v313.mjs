// Compare selected real chart fields for synthetic partners against the installed 3.13 service.
import { mkdir, writeFile } from "node:fs/promises";

const reference = process.env.HOROSA_REFERENCE_API || "http://127.0.0.1:8899";
const local = process.env.HOROSA_LOCAL_API || "http://127.0.0.1:8090";
const inner = { date: "1990/01/01", time: "12:00:00", zone: "+08:00", lat: "26n04", lon: "119e19" };
const outer = { date: "1987/03/15", time: "12:00:00", zone: "+08:00", lat: "26n04", lon: "119e19" };
const options = [
  { id: "default", hsys: 1, zodiacal: 0 },
  { id: "egyptian", hsys: 9, zodiacal: 0, termsVariant: 0 },
  { id: "ptolemy", hsys: 9, zodiacal: 0, termsVariant: 1, triplicity: "Ptolemaic", lotReversal: 0, sectBuffer: "ptolemy5", lotsDocReverse: 1 },
  { id: "request-orbs", hsys: 9, zodiacal: 0, termsVariant: 1, orbs: { Venus: 7 }, orbScale: 0.5 },
  { id: "lilly", hsys: 2, zodiacal: 0, termsVariant: 2 },
  { id: "sidereal", hsys: 3, zodiacal: 1, siderealAyanamsa: "fagan_bradley" },
];
async function post(url, body) {
  const response = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(120000) });
  if (!response.ok) throw Error(`${url}: ${response.status} ${await response.text()}`);
  return response.json();
}
const cases = [];
for (const relative of [1, 2]) for (const option of options) {
  const { id, ...fields } = option;
  const params = { ...fields, relative, inner, outer };
  const source = await post(`${reference}/modern/relative`, params);
  const localResult = (await post(`${local}/api/v1/pc/operations`, { version: 1, operation: "astro.relative", params })).response.Result;
  const errors = [];
  for (const side of relative === 1 ? [null] : ["inner", "outer"]) {
    const a = side ? source[side] : source;
    const b = side ? localResult[side] : localResult;
    for (const section of ["objects", "houses"]) for (const row of a.chart[section]) {
      if (section === "objects" && !["Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Asc", "MC"].includes(row.id)) continue;
      const other = b.chart[section].find(item => item.id === row.id);
      if (!other) { errors.push(`${side || "chart"}.${section}.${row.id} missing`); continue; }
      if (typeof row.lon === "number" && typeof other.lon === "number") {
        const raw = Math.abs(row.lon - other.lon); const delta = Math.min(raw, Math.abs(360 - raw));
        if (delta > 0.0003) errors.push(`${side || "chart"}.${row.id}.lon difference ${delta}`);
      }
      if (row.dignities?.term !== undefined && row.dignities.term !== other.dignities?.term) {
        errors.push(`${side || "chart"}.${row.id}.term reference=${row.dignities.term} local=${other.dignities?.term}`);
      }
    }
    const aspectKeys = chart => {
      const keys = [];
      for (const [bucket, bodies] of Object.entries(chart.aspects || {})) {
        for (const [body, categories] of Object.entries(bodies || {})) {
          for (const [category, contacts] of Object.entries(categories || {})) {
            if (!Array.isArray(contacts)) continue;
            for (const contact of contacts) keys.push(`${bucket}|${body}|${category}|${contact.id}|${contact.asp}`);
          }
        }
      }
      return keys.sort();
    };
    const expectedAspects = aspectKeys(a);
    const actualAspects = aspectKeys(b);
    for (const key of expectedAspects) if (!actualAspects.includes(key)) errors.push(`${side || "chart"} missing aspect ${key}`);
    for (const key of actualAspects) if (!expectedAspects.includes(key)) errors.push(`${side || "chart"} extra aspect ${key}`);
  }
  cases.push({ id, relative, params, errors });
  console.log(`relative=${relative} ${id}: ${errors.length ? errors.join("; ") : "matched"}`);
}
await mkdir(".artifacts/relative-settings-v313", { recursive: true });
await writeFile(".artifacts/relative-settings-v313/report.json", JSON.stringify({ cases }, null, 2) + "\n");
if (cases.some(item => item.errors.length)) process.exitCode = 1;
