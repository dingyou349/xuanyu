import assert from "node:assert/strict";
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
