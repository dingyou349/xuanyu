import { bridgeCall, hasNative } from "../bridge";
import { MAX_IMPORT_BYTES } from "./types";

const CHUNK_BYTES = 24576;
type NativeReply = { handle?: string; cancelled?: boolean; saved?: boolean; bytes?: number; byteCountVerified?: boolean; index?: number; base64?: string; done?: boolean };
const cancelled = () => new Error("备份操作已取消。");

/** The scope owns file IO only. A deliberately started DB import retains its commit semantics. */
function pageScope(owner?: AbortSignal) {
  const controller = new AbortController();
  const page = window.location.href;
  const abort = () => controller.abort();
  owner?.addEventListener("abort", abort, { once: true });
  for (const event of ["pagehide", "hashchange", "popstate"]) window.addEventListener(event, abort);
  if (owner?.aborted) abort();
  return {
    signal: controller.signal,
    check() { if (controller.signal.aborted || window.location.href !== page) { abort(); throw cancelled(); } },
    dispose() {
      owner?.removeEventListener("abort", abort);
      for (const event of ["pagehide", "hashchange", "popstate"]) window.removeEventListener(event, abort);
    },
  };
}
async function capability(action: string, signal: AbortSignal) {
  const value = await bridgeCall("getPlatform", {}, { signal }) as { archive?: { version?: number; actions?: string[]; chunkBytes?: number; maxBytes?: number } };
  const info = value?.archive;
  if (info?.version !== 1 || !info.actions?.includes(action) || info.maxBytes !== MAX_IMPORT_BYTES || info.chunkBytes !== CHUNK_BYTES)
    throw new Error("当前原生版本不支持备份文件，请升级应用后重试。");
}
function encode(bytes: Uint8Array) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}
function decode(raw: unknown) {
  if (typeof raw !== "string" || raw.length > 32768 || raw.length % 4 !== 0 || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(raw))
    throw new Error("备份文件数据异常或已损坏，请重新选择文件。");
  const bytes = Uint8Array.from(atob(raw), (c) => c.charCodeAt(0));
  if (encode(bytes) !== raw) throw new Error("备份文件数据异常或已损坏，请重新选择文件。");
  return bytes;
}
function decoder() {
  try {
    const value = new TextDecoder("utf-8", { fatal: true });
    if (!value.fatal) throw new Error("unsupported");
    return value;
  }
  catch { throw new Error("当前应用或浏览器不支持该文件编码读取，请升级后重试。"); }
}
function decodeText(value: TextDecoder, bytes?: Uint8Array, stream = false) {
  try { return bytes === undefined ? value.decode() : value.decode(bytes, { stream }); }
  catch { throw new Error("文件编码不支持或已损坏，请重新选择有效的原始备份。"); }
}
async function release(handle: string | undefined) {
  if (handle) { try { await bridgeCall("archiveCancel", { handle }, { timeoutMs: 3000 }); } catch {} }
}
function selected(reply: NativeReply) {
  if (reply?.cancelled) throw cancelled();
  if (!reply?.handle || typeof reply.handle !== "string" || reply.handle.length > 128) throw new Error("无法选择备份文件，请重试。");
  return reply.handle;
}
export async function exportTextFile(
  text: string,
  filename: string,
  mimeType: string,
  owner?: AbortSignal,
): Promise<"saved" | "download"> {
  const scope = pageScope(owner);
  let handle: string | undefined;
  try {
    scope.check();
    const bytes = new TextEncoder().encode(text);
    if (bytes.length > MAX_IMPORT_BYTES) throw new Error("导出文件超过 50 MB，请减少记录后重试。");
    const safeName = filename.replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_").trim().slice(0, 120) || "xuanyu-export.txt";
    if (!hasNative()) {
      const url = URL.createObjectURL(new Blob([text], { type: mimeType }));
      const link = document.createElement("a");
      link.href = url;
      link.download = safeName;
      scope.check();
      link.click();
      const revoke = URL.revokeObjectURL.bind(URL);
      setTimeout(() => revoke(url), 1000);
      return "download";
    }
    await capability("export", scope.signal);
    scope.check();
    handle = selected(
      (await bridgeCall("archiveExportStart", { filename: safeName, bytes: bytes.length }, { signal: scope.signal })) as NativeReply,
    );
    scope.check();
    for (let offset = 0, index = 0; offset < bytes.length; offset += CHUNK_BYTES, index++) {
      scope.check();
      const chunk = bytes.subarray(offset, offset + CHUNK_BYTES);
      const reply = (await bridgeCall(
        "archiveWrite",
        { handle, index, base64: encode(chunk) },
        { signal: scope.signal },
      )) as NativeReply;
      if (reply?.bytes !== offset + chunk.length) throw new Error("文件写入不完整，请重新导出。");
    }
    scope.check();
    const result = (await bridgeCall("archiveFinish", { handle }, { signal: scope.signal })) as NativeReply;
    scope.check();
    if (result?.saved !== true) throw new Error("导出文件未保存，请重试。");
    handle = undefined;
    return "saved";
  } finally {
    await release(handle);
    scope.dispose();
  }
}
export async function exportArchiveFile(backup: unknown, owner?: AbortSignal, suggestedFilename?: string): Promise<"saved" | "download"> {
  const scope = pageScope(owner);
  let handle: string | undefined;
  try {
    scope.check();
    const text = JSON.stringify(backup);
    if (typeof text !== "string") throw new Error("备份数据整理失败，请重新导出。");
    const bytes = new TextEncoder().encode(text);
    if (bytes.length > MAX_IMPORT_BYTES) throw new Error("备份超过 50 MB，请减少档案后重试。");
    const filename = suggestedFilename && /^[A-Za-z0-9_-]{1,100}\.json$/.test(suggestedFilename)
      ? suggestedFilename : `xuanyu-archive-${new Date().toISOString().slice(0, 10)}.json`;
    if (!hasNative()) {
      const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
      const link = document.createElement("a"); link.href = url; link.download = filename;
      scope.check(); link.click();
      const revoke = URL.revokeObjectURL.bind(URL);
      setTimeout(() => revoke(url), 1000);
      return "download";
    }
    await capability("export", scope.signal); scope.check();
    handle = selected(await bridgeCall("archiveExportStart", { filename, bytes: bytes.length }, { signal: scope.signal }) as NativeReply);
    scope.check();
    for (let offset = 0, index = 0; offset < bytes.length; offset += CHUNK_BYTES, index++) {
      scope.check();
      const chunk = bytes.subarray(offset, offset + CHUNK_BYTES);
      const reply = await bridgeCall("archiveWrite", { handle, index, base64: encode(chunk) }, { signal: scope.signal }) as NativeReply;
      if (reply?.bytes !== offset + chunk.length) throw new Error("备份写入不完整，请重新导出。");
    }
    scope.check();
    const result = await bridgeCall("archiveFinish", { handle }, { signal: scope.signal }) as NativeReply;
    scope.check();
    if (result?.saved !== true) throw new Error("备份文件未保存，请重试。");
    handle = undefined; return "saved";
  } finally { await release(handle); scope.dispose(); }
}
function readBlob(blob: Blob, signal: AbortSignal): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    const abort = () => { reader.abort(); reject(cancelled()); };
    const cleanup = () => signal.removeEventListener("abort", abort);
    reader.onload = () => { cleanup(); resolve(reader.result as ArrayBuffer); };
    reader.onerror = () => { cleanup(); reject(new Error("无法读取文件，请重新选择原始备份。")); };
    reader.onabort = () => { cleanup(); reject(cancelled()); };
    signal.addEventListener("abort", abort, { once: true });
    if (signal.aborted) abort(); else reader.readAsArrayBuffer(blob);
  });
}
export async function readArchiveFile(file?: File, owner?: AbortSignal): Promise<string> {
  const scope = pageScope(owner);
  let handle: string | undefined;
  try {
    scope.check();
    const utf8 = decoder(), pieces: string[] = [];
    if (!hasNative()) {
      if (!file) throw cancelled();
      if (file.size > MAX_IMPORT_BYTES) throw new Error("备份超过 50 MB，请选择较小文件。");
      for (let offset = 0; offset < file.size; offset += CHUNK_BYTES) {
        scope.check();
        pieces.push(decodeText(utf8, new Uint8Array(await readBlob(file.slice(offset, offset + CHUNK_BYTES), scope.signal)), true));
      }
    } else {
      await capability("import", scope.signal); scope.check();
      const selection = await bridgeCall("archiveImportStart", {}, { signal: scope.signal }) as NativeReply;
      handle = selected(selection); scope.check();
      const declared = selection.bytes;
      if (declared !== undefined && (!Number.isSafeInteger(declared) || declared < 0 || declared > MAX_IMPORT_BYTES))
        throw new Error("备份超过 50 MB，请选择较小文件。");
      // Android providers publish an optional size hint. Harmony v1 can
      // additionally confirm the size of the opened file descriptor.
      const expected = selection.byteCountVerified === true ? declared : undefined;
      if (selection.byteCountVerified === true && expected === undefined)
        throw new Error("备份文件缺少已确认的大小，请重新选择原始备份。");
      let total = 0;
      for (let index = 0; ; index++) {
        scope.check();
        const reply = await bridgeCall("archiveRead", { handle, index }, { signal: scope.signal }) as NativeReply;
        if (reply.index !== index || typeof reply.done !== "boolean") throw new Error("备份文件读取异常，请重试。");
        const bytes = decode(reply.base64); total += bytes.length;
        if (total > MAX_IMPORT_BYTES) throw new Error("备份超过 50 MB，请选择较小文件。");
        if (reply.bytes !== total || (!reply.done && bytes.length === 0)
          || (expected !== undefined && (total > expected || (reply.done && total !== expected))))
          throw new Error("备份文件读取不完整，请重新选择原始备份。");
        pieces.push(decodeText(utf8, bytes, true));
        if (reply.done) { handle = undefined; break; }
      }
    }
    pieces.push(decodeText(utf8)); scope.check();
    return pieces.join("");
  } finally { await release(handle); scope.dispose(); }
}
