/** 探针：哪些 kind 的金标里出现 PerChart 26 键（su28Adjust / beidou / signsRA / sunRiseTime）。 */
import { readFileSync, readdirSync } from "node:fs";
import { gunzipSync } from "node:zlib";

const dir = "rust/server-rs/tests/goldens";
const markers = ["su28Adjust", "beidou", "signsRA", "sunRiseTime", "timerStar", "fixedStarSu28"];
for (const name of readdirSync(dir).filter((f) => f.endsWith(".json.gz"))) {
  let json;
  try {
    json = JSON.parse(gunzipSync(readFileSync(`${dir}/${name}`)).toString("utf8"));
  } catch {
    continue;
  }
  const hitCounts = {};
  const text = JSON.stringify(json.cases || []);
  for (const m of markers) if (text.includes(m)) hitCounts[m] = (text.split(m).length - 1);
  if (Object.keys(hitCounts).length) {
    console.log(name.replace(".json.gz", ""), JSON.stringify(hitCounts));
  }
}
