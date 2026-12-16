import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { assertAvailabilityMatchesCapability, featureNote } from "./feature-availability.mjs";

test("availability does not claim a native calculation is unbundled", () => {
  assert.throws(
    () => assertAvailabilityMatchesCapability("needs-backend", { kind: "jinkou", nativeBuild: true }, "cnyibu/jinkou"),
    /cnyibu\/jinkou.*jinkou.*bundled native calculation/,
  );
  assert.doesNotThrow(() => assertAvailabilityMatchesCapability("partial", { kind: "jinkou", nativeBuild: true }, "cnyibu/jinkou"));
  assert.doesNotThrow(() => assertAvailabilityMatchesCapability("needs-backend", { kind: "qizheng", nativeEntry: "none" }, "zeri/qizheng"));
  assert.doesNotThrow(() => assertAvailabilityMatchesCapability("upcoming", { kind: "germany", nativeEntry: "none" }, "auxchart/hellenastro"));
});

test("shared notes have both translations and reject ambiguous or unknown references", () => {
  const capability = { kind: "jinkou", nativeBuild: true };
  const note = featureNote({ noteRef: "native-calculation" }, "cnyibu/jinkou", capability);
  assert.match(note.zh, /原生计算/);
  assert.match(note.en, /Native calculation/);
  assert.deepEqual(featureNote({ noteZh: "本机", noteEn: "Local" }, "example"), { zh: "本机", en: "Local" });
  assert.throws(() => featureNote({ noteRef: "typo" }, "example"), /unknown shared note/);
  assert.throws(() => featureNote({ noteRef: "native-calculation", noteZh: "覆盖" }, "example", capability), /mixes a shared note/);
  assert.throws(() => featureNote({ noteRef: "native-calculation" }, "example"), /without a native build capability/);
});

test("catalogue describes the working thirteenth-parts chart and Vedic election scan", () => {
  const meta = JSON.parse(readFileSync(new URL("../src/content/feature-meta.json", import.meta.url), "utf8"));
  const generated = JSON.parse(readFileSync(new URL("../src/content/features.json", import.meta.url), "utf8"));
  for (const [menu, id, zh, en] of [
    ["auxchart", "hellenastro", /专用盘/, /dedicated chart/],
    ["zeri", "indiazeri", /本机.*扫描/, /local.*scan/],
  ]) {
    const source = meta.items[menu].subtabs[id];
    const published = generated.items.find(item => item.id === menu).subtabs.find(subtab => subtab.id === id);
    assert.equal(source.status, "ready");
    assert.equal(published.status, source.status);
    assert.equal(published.note, source.noteZh);
    assert.equal(published.noteEn, source.noteEn);
    assert.match(source.noteZh, zh);
    assert.match(source.noteEn, en);
    assert.match(source.noteZh, /首次.*星历/);
    assert.match(source.noteEn, /ephemeris on first use/);
  }
});
