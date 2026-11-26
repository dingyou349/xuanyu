// A menu can expose several subfeatures through a single kind, so only reject
// the strongest contradiction: saying the whole entry needs an unbundled
// backend when that exact kind is already built by the native runtime.
export function assertAvailabilityMatchesCapability(status, capability, where) {
  if (status === "needs-backend" && capability?.nativeBuild === true) {
    throw new Error(`${where} is marked needs-backend but kind ${capability.kind} has a bundled native calculation; review its availability and limitations`);
  }
}

const SHARED_NOTES = {
  "native-calculation": {
    zh: "本机原生计算已接入；浏览器需连接计算服务，具体结果以客户端为准。",
    en: "Native calculation is bundled; the browser needs a calculation service. Details follow the current client.",
  },
};

export function featureNote(metadata, where, capability) {
  if (!metadata.noteRef) return { zh: metadata.noteZh || "", en: metadata.noteEn || "" };
  const note = SHARED_NOTES[metadata.noteRef];
  if (!note) throw new Error(`${where} has unknown shared note ${metadata.noteRef}`);
  if (metadata.noteZh || metadata.noteEn) throw new Error(`${where} mixes a shared note with explicit notes`);
  if (metadata.noteRef === "native-calculation" && capability?.nativeBuild !== true) {
    throw new Error(`${where} uses a native-calculation note without a native build capability`);
  }
  return note;
}
