// Compare synthetic time-space and Marks charts with the installed 3.13 service.
import { writeFile } from "node:fs/promises";

const reference = process.env.HOROSA_REFERENCE_API || "http://127.0.0.1:8899";
const local = process.env.HOROSA_LOCAL_API || "http://127.0.0.1:8090";
const web = process.env.HOROSA_REFERENCE_WEB || "http://127.0.0.1:8004";
const build = await (await fetch(`${web}/build-info.json`)).json();
if (build.commit !== "7d09acb4b75bd1312a312fbee168497a3f59d70a") throw new Error("Unexpected reference build");
const a = { date: "1990/01/01", time: "12:00:00", zone: "+08:00", lat: "26n04", lon: "119e19" };
const b = { date: "1987/03/15", time: "12:00:00", zone: "+08:00", lat: "26n04", lon: "119e19" };
const post = async (url, body) => {
  const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(120000) });
  if (!res.ok) throw new Error(`${url} ${res.status}: ${await res.text()}`);
  return res.json();
};
const reports = [];
for (const [relative, localDates] of [[3, [["1988-08-08", "00:00:00"]]], [4, [["1989-04-20", "18:00:00"], ["1987-11-26", "06:00:00"]]]]) {
  const source = await post(`${reference}/modern/relative`, { relative, inner: a, outer: b, hsys: 1, zodiacal: 0 });
  const sourceCharts = relative === 3 ? [source] : [source.inner, source.outer];
  for (let i = 0; i < sourceCharts.length; i++) {
    const [date, time] = localDates[i];
    const envelope = await post(`${local}/api/v1/pc/operations`, { version: 1, operation: "astro.relative.chart", params: {
      date, time, zone: "+08:00", lat: "26n04", lon: "119e19", hsys: 1, zodiacal: 0,
    } });
    const current = envelope.response.Result;
    const original = sourceCharts[i];
    const maxDifference = (field) => Math.max(...(original.chart[field] || []).map((item) => {
      const candidate = (current.chart[field] || []).find((row) => row.id === item.id);
      return candidate ? Math.abs(item.lon - candidate.lon) : Infinity;
    }));
    reports.push({ relative, side: i === 0 ? "A" : "B", source: original, local: current });
    console.log(JSON.stringify({ relative, side: i === 0 ? "A" : "B", sourceBirth: original.params?.birth,
      localBirth: current.params?.birth, maxObjectDifference: maxDifference("objects"), maxHouseDifference: maxDifference("houses"),
      sourceSurround: original.surround?.besiegement?.length, localSurround: current.surround?.besiegement?.length,
      sourceReceptions: original.receptions?.normal?.length, localReceptions: current.receptions?.normal?.length,
      sourceMutuals: original.mutuals?.normal?.length, localMutuals: current.mutuals?.normal?.length }));
  }
}
await writeFile(".data/relative-derived-v313.json", JSON.stringify({ sourceCommit: build.commit, reports }, null, 2) + "\n");
const cases = reports.map(({ relative, side, source }) => ({
  id: `${relative}-${side}`,
  params: { ...source.params, date: source.params.birth.split(" ")[0], time: source.params.birth.split(" ")[1], hsys: 1, zodiacal: 0 },
  objects: source.chart.objects.map(({ id, lon, sign, house }) => ({ id, lon, sign, house })),
  houses: source.chart.houses.map(({ id, lon, sign }) => ({ id, lon, sign })),
  receptions: source.receptions, mutuals: source.mutuals,
}));
await writeFile("rust/horosa-contract/test-data/relative-derived-v313.json", JSON.stringify({ sourceCommit: build.commit, cases }, null, 2) + "\n");
