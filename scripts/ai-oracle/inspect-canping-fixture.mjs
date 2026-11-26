/** 探针：打印参评 oracle 的 expected/request 结构（task-25 适配层对齐用）。 */
import { readFileSync } from "node:fs";
const o = JSON.parse(readFileSync(new URL("../../web/src-tauri/test-data/shusuan-canping-source-oracle.json", import.meta.url), "utf8"));
console.log("top keys", Object.keys(o));
console.log("cases", o.cases.length);
const c = o.cases[4];
console.log("case keys", Object.keys(c));
console.log("request", JSON.stringify(c.request).slice(0, 400));
const e = c.expected;
console.log("expected keys", Object.keys(e));
for (const k of Object.keys(e)) {
  const v = e[k];
  const t = Array.isArray(v) ? `array(${v.length})` : typeof v;
  let extra = "";
  if (v && typeof v === "object" && !Array.isArray(v)) extra = ` keys=${Object.keys(v).slice(0, 10).join(",")}`;
  console.log(" -", k, t, extra);
}
