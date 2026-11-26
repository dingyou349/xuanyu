/** 探针：打印金标 result.chart 的完整字段树（contract 迁移用）。 */
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";

const dir = "rust/server-rs/tests/goldens";
const kinds = ["harmonic", "draconic", "relocation", "germany"];

function shape(v, depth, maxDepth, prefix) {
  if (depth > maxDepth) return;
  if (Array.isArray(v)) {
    console.log(`${prefix}[${v.length}]`);
    if (v.length) shape(v[0], depth + 1, maxDepth, `${prefix}[0].`);
    return;
  }
  if (v && typeof v === "object") {
    const keys = Object.keys(v);
    console.log(`${prefix}{${keys.length}} ${keys.join(",")}`);
    for (const k of keys) {
      if (["chart", "aspects", "params", "lots"].includes(k) || depth === 0) {
        shape(v[k], depth + 1, maxDepth, `${prefix}${k}.`);
      }
    }
    return;
  }
  console.log(`${prefix}${typeof v} ${JSON.stringify(v).slice(0, 60)}`);
}

for (const kind of kinds) {
  const json = JSON.parse(gunzipSync(readFileSync(`${dir}/${kind}.json.gz`)).toString("utf8"));
  const c = json.cases.find((x) => x.status === 200);
  console.log(`\n======== ${kind} case ${c.id}`);
  const result = c.response.result;
  console.log("result keys:", Object.keys(result).join(","));
  if (result.chart) {
    console.log("result.chart keys:", Object.keys(result.chart).join(","));
    shape(result.chart, 1, 3, "  ");
  }
  if (result.positions) {
    console.log("positions[0]:", JSON.stringify(result.positions[0]));
    console.log("positions ids:", result.positions.map((p) => p.id).join(","));
  }
  if (result.conjunctions) console.log("conjunctions[0]:", JSON.stringify(result.conjunctions[0]));
  if (kind === "germany") {
    console.log("midpoints[0]:", JSON.stringify(result.midpoints[0]));
    console.log("tnp[0]:", JSON.stringify(result.tnp[0]));
    console.log("houseFrames keys:", Object.keys(result.houseFrames || {}).join(","));
    console.log("declination keys:", Object.keys(result.declination || {}).join(","));
    const aspKeys = Object.keys(result.aspects || {});
    console.log("aspects top keys:", aspKeys.slice(0, 5).join(","), "... count", aspKeys.length);
    console.log("aspects.Sun:", JSON.stringify(result.aspects.Sun).slice(0, 400));
  }
}
