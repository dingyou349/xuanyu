/** 探针：germany 金标细节（task: contract/germany）。 */
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";

const json = JSON.parse(gunzipSync(readFileSync("rust/server-rs/tests/goldens/germany.json.gz")).toString("utf8"));
const cases = json.cases;
console.log("cases", cases.length, "statuses", [...new Set(cases.map((c) => c.status))]);
console.log("request params union:", [...new Set(cases.flatMap((c) => Object.keys(c.request.params || {})))].join(","));
console.log("cases with options:", cases.filter((c) => c.request.params && c.request.params.options).length);
const withOpts = cases.find((c) => c.request.params && c.request.params.options);
if (withOpts) console.log("options sample", JSON.stringify(withOpts.request.params.options));

const c = cases.find((x) => x.status === 200);
const r = c.response.result;
console.log("\nresult keys", Object.keys(r).join(","));
console.log("midpoints", r.midpoints.length, "first3", JSON.stringify(r.midpoints.slice(0, 3)));
const midIds = new Set(r.midpoints.flatMap((m) => [m.idA, m.idB]));
console.log("midpoint ids used:", [...midIds].sort().join(","));
console.log("tnp", r.tnp.length, JSON.stringify(r.tnp));
const aspKeys = Object.keys(r.aspects);
console.log("aspects keys", aspKeys.length, aspKeys.join(","));
console.log("aspects sample", JSON.stringify(r.aspects[aspKeys[0]]).slice(0, 300));
console.log("houseFrames keys", Object.keys(r.houseFrames).join(","));
console.log("frames keys", Object.keys(r.houseFrames.frames).join(","));
console.log("meridian", JSON.stringify(r.houseFrames.frames.meridian).slice(0, 700));
console.log("sun frame", JSON.stringify(r.houseFrames.frames.sun).slice(0, 700));
console.log("eastPoint/mc/asc/vertex", r.houseFrames.eastPoint, r.houseFrames.mc, r.houseFrames.asc, r.houseFrames.vertex);
console.log("declination keys", Object.keys(r.declination).join(","));
console.log("parallel", JSON.stringify(r.declination.parallel));
console.log("contraParallel", JSON.stringify(r.declination.contraParallel));
console.log("decls sample", JSON.stringify(r.declination.decls).slice(0, 500));
console.log("\nrequest", JSON.stringify(c.request));
