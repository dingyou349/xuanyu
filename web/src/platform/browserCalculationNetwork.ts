/**
 * Streaming HTTP byte reader with optional `response.body.tee()` parallel
 * `WebAssembly.compileStreaming` for cold `.wasm` downloads.
 */
import type { BrowserAsset } from "./browserCalculationAssets";
import { ensureActive, type Bytes } from "./browserCalculationCacheStore";

async function readBoundedStream(
  reader: ReadableStreamDefaultReader<Uint8Array>,
  expectedSize: number,
  onBytes: (bytes: number) => void,
  signal?: AbortSignal,
): Promise<Bytes> {
  const bytes = new Uint8Array(expectedSize);
  let received = 0;
  let finished = false;
  try {
    while (true) {
      ensureActive(signal);
      const next = await reader.read();
      if (next.done) {
        finished = true;
        break;
      }
      if (received + next.value.byteLength > bytes.byteLength) {
        throw new Error("计算资源大小校验失败。");
      }
      bytes.set(next.value, received);
      received += next.value.byteLength;
      onBytes(received);
    }
  } finally {
    if (!finished) await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
  if (received !== bytes.byteLength) throw new Error("计算资源下载不完整，请继续下载。");
  return bytes;
}

export async function downloadAssetStream(
  key: string,
  asset: BrowserAsset,
  onBytes: (bytes: number) => void,
  signal: AbortSignal | undefined,
  enableStreamingCompile: boolean,
): Promise<{ bytes: Bytes; compiledModule?: WebAssembly.Module }> {
  // Older app shells owned these URLs. The fixed query bypasses that worker
  // so it can't buffer the response before the progress bar sees any bytes.
  const url = new URL(key);
  url.searchParams.set("asset", "1");
  const response = await fetch(url.href, {
    credentials: "omit",
    redirect: "error",
    referrerPolicy: "no-referrer",
    signal,
  });
  if (!response.ok) throw new Error("计算资源下载失败，请检查网络后重试。");

  const contentType = response.headers.get("Content-Type")?.split(";", 1)[0].trim().toLowerCase();
  const canStreamCompile =
    enableStreamingCompile &&
    contentType === "application/wasm" &&
    typeof WebAssembly?.compileStreaming === "function" &&
    Boolean(response.body) &&
    typeof response.body?.tee === "function";

  if (!canStreamCompile) {
    const reader = response.body?.getReader();
    if (!reader) {
      const bytes = new Uint8Array(await response.arrayBuffer());
      onBytes(bytes.byteLength);
      return { bytes };
    }
    const bytes = await readBoundedStream(reader, asset.size, onBytes, signal);
    return { bytes };
  }

  const [compileStream, verifyStream] = response.body!.tee();
  const compilePromise = WebAssembly.compileStreaming(
    new Response(compileStream, {
      status: 200,
      headers: { "Content-Type": "application/wasm" },
    }),
  ).then(
    (module) => ({ ok: true as const, module }),
    () => ({ ok: false as const, module: undefined }),
  );

  const reader = verifyStream.getReader();
  const bytes = await readBoundedStream(reader, asset.size, onBytes, signal);
  const compiled = await compilePromise;
  return { bytes, compiledModule: compiled.ok ? compiled.module : undefined };
}
