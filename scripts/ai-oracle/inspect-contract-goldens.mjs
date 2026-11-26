/** 探针：打印 4 个金标的 request/response 结构（contract 迁移用）。 */
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";

const dir = "rust/server-rs/tests/goldens";
const kinds = ["harmonic", "draconic", "relocation", "germany"];
const brief = (v, depth = 0) => {
  if (v === null || v === undefined) return String(v);
  if (Array.isArray(v)) return `[${v.length}]${v.length ? ` of ${JSON.stringify(v[0]).slice(0, 160)}` : ""}`;
  if (typeof v === "object") return `{${Object.keys(v).slice(0, 24).join(",")}}`;
  return JSON.stringify(v).slice(0, 120);
};

for (const kind of kinds) {
  const buf = readFileSync(`${dir}/${kind}.json.gz`);
  const json = JSON.parse(gunzipSync(buf).toString("utf8"));
  const cases = json.cases || [];
  console.log(`\n=== ${kind}: ${cases.length} cases; top keys=${Object.keys(json).join(",")}`);
  const statuses = {};
  for (const c of cases) statuses[c.status] = (statuses[c.status] || 0) + 1;
  console.log("statuses", JSON.stringify(statuses));
  const c = cases.find((x) => x.status === 200) || cases[0];
  console.log("case id", c.id, "status", c.status);
  console.log("request keys", Object.keys(c.request || {}).join(","));
  console.log("request", JSON.stringify(c.request).slice(0, 700));
  const res = c.response || {};
  console.log("response keys", Object.keys(res).join(","));
  const result = res.result;
  if (result && typeof result === "object") {
    for (const k of Object.keys(result)) console.log("  result." + k, "=", brief(result[k]));
  } else {
    console.log("result", JSON.stringify(result).slice(0, 400));
  }
}
