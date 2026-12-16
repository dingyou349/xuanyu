import type JSZip from "jszip";

const format = "horosa-dianji-figures";
const namePattern = /^figures\/[a-z0-9][a-z0-9-]{0,80}\/[0-9a-f]{8,64}\.(?:png|jpe?g|gif|webp)$/;
const maxImageBytes = 8 * 1024 * 1024;

interface FigurePack {
  entries: { book: string; img: string; entry: JSZip.JSZipObject }[];
  missing: number;
}

export async function readDianjiFigurePack(bytes: ArrayBuffer): Promise<FigurePack> {
  const { default: Zip } = await import("jszip");
  const zip = await Zip.loadAsync(bytes).catch(() => { throw new Error("读不开图版压缩包"); });
  const manifestFile = zip.file("manifest.json");
  if (!manifestFile) throw new Error("图版压缩包缺少图版目录清单文件");
  const manifest = JSON.parse(await manifestFile.async("string"));
  if (manifest?.format !== format || !Array.isArray(manifest.files)) throw new Error("图版清单格式有误");
  if (Number(manifest.version) > 1) throw new Error("请更新软件后再安装这一版本的图版包");

  const entries: FigurePack["entries"] = [];
  const seen = new Set<string>();
  let missing = 0;
  for (const file of manifest.files) {
    const { book, img } = file || {};
    if (typeof book !== "string" || typeof img !== "string") continue;
    const path = `figures/${book}/${img}`;
    if (!namePattern.test(path) || seen.has(path)) continue;
    seen.add(path);
    const entry = zip.file(path);
    if (entry && entry.unsafeOriginalName === path) entries.push({ book, img, entry });
    else missing++;
  }
  if (!entries.length) throw new Error("图版包里没有可安装的图版");
  return { entries, missing };
}

export async function installDianjiFigurePack(
  pack: FigurePack,
  put: (book: string, img: string, bytes: Uint8Array<ArrayBuffer>, signal: AbortSignal) => Promise<{ written: boolean }>,
  signal: AbortSignal,
  onProgress: (done: number, total: number) => void,
) {
  const result = { written: 0, skipped: 0, failed: 0, missing: pack.missing, cancelled: false };
  let next = 0;
  let done = 0;
  const install = async () => {
    while (!signal.aborted && next < pack.entries.length) {
      const { book, img, entry } = pack.entries[next++];
      try {
        const bytes = await entry.async("uint8array");
        if (signal.aborted) return;
        if (!bytes.length || bytes.byteLength > maxImageBytes) throw new Error("图版大小超出限制");
        const response = await put(book, img, Uint8Array.from(bytes), signal);
        if (response.written) result.written++;
        else result.skipped++;
      } catch {
        if (signal.aborted) return;
        result.failed++;
      }
      onProgress(++done, pack.entries.length);
    }
  };
  await Promise.all(Array.from({ length: Math.min(4, pack.entries.length) }, install));
  result.cancelled = signal.aborted;
  return result;
}
