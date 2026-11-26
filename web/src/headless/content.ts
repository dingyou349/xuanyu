import { triggerConflicts } from "../ai/commands";
import { buildExportDocxBlob } from "../platform/aiExportReference/aiExportDocRender.js";
import { buildExportPdfVectorBlob } from "../platform/aiExportReference/aiExportPdfVector.js";
import regular from "../assets/fonts/HorosaCJK-subset.ttf?inline";
import bold from "../assets/fonts/HorosaCJK-Bold-subset.ttf?inline";
import latin from "../assets/fonts/NotoSans-Regular.ttf?inline";
import hebrew from "../assets/fonts/NotoSansHebrew-Regular.ttf?inline";
import symbols from "../assets/fonts/NotoSansSymbols-Regular.ttf?inline";
import symbols2 from "../assets/fonts/NotoSansSymbols2-Regular.ttf?inline";

function fontReader(asset: string): () => Uint8Array {
  let bytes: Uint8Array | undefined;
  return () => {
    if (!bytes) {
      const separator = asset.indexOf(",");
      if (!asset.startsWith("data:") || !asset.slice(0, separator).endsWith(";base64")) throw Error("无法读取本机导出字体");
      const contents = atob(asset.slice(separator + 1));
      bytes = new Uint8Array(contents.length);
      for (let i = 0; i < contents.length; i++) bytes[i] = contents.charCodeAt(i);
    }
    return bytes;
  };
}

const fontSources = { regular: fontReader(regular), bold: fontReader(bold), fallback: [latin, hebrew, symbols, symbols2].map(fontReader) };

export function validateHeadlessSkillTriggers({ triggers }: { triggers: string[] }): { conflicts: string[] } {
  return { conflicts: triggerConflicts(triggers) };
}

export async function renderHeadlessDocument({ format, title, text }: { format: "docx" | "pdf"; title: string; text: string }): Promise<Uint8Array> {
  const payload = { tech: title, text };
  const blob: Blob = format === "docx"
    ? await buildExportDocxBlob(payload)
    : await buildExportPdfVectorBlob(payload, { fontSources });
  if (typeof blob.arrayBuffer === "function") return new Uint8Array(await blob.arrayBuffer());
  const bytes = await new Promise<ArrayBuffer>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(blob);
  });
  return new Uint8Array(bytes);
}
