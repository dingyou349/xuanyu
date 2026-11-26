/** 临时探针：打印河洛 native 夹具结构（task-25 适配层用）。 */
import { readFileSync } from "node:fs";
const o = JSON.parse(readFileSync(new URL("../../web/tests/fixtures/heluo-native-period-original-ui.json", import.meta.url), "utf8"));
console.log("source keys", Object.keys(o.source || {}));
const snaps = o.snapshots;
console.log("snapshots:", Array.isArray(snaps) ? `array ${snaps.length}` : typeof snaps);
const s = Array.isArray(snaps) ? snaps[0] : snaps;
const keys = s ? Object.keys(s) : [];
console.log("snapshot[0] keys", keys);
for (const k of keys) {
  const v = s[k];
  if (typeof v === "string") {
    console.log(" -", k, "string len", v.length, "::", v.slice(0, 120).split("\n").join(" | "));
  } else if (v && typeof v === "object") {
    console.log(" -", k, "object keys:", Object.keys(v).slice(0, 14).join(","));
  } else {
    console.log(" -", k, "=", v);
  }
}
