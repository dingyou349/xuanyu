import { afterEach, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { Buffer } from "node:buffer";
import { resolve } from "node:path";
import ts from "typescript";

afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers(); });

it("finishes actual Harmony archive reads without passing empty EOF bytes to the SDK encoder", async () => {
  vi.useFakeTimers();
  const bytes = new TextEncoder().encode("中文🙂 complete file");
  let offset = 0;
  const close = vi.fn(async () => {});
  const encode = vi.fn(async (value: Uint8Array) => {
    // Installed ArkTS util.Base64Helper rejects zero bytes with SDK code 401.
    if (!value.byteLength) throw Object.assign(new Error("Parameter error"), { code: 401 });
    return Buffer.from(value).toString("base64");
  });
  class Base64Helper { encodeToString = encode; }
  class DocumentViewPicker { async select() { return ["file://owned-fixture.json"]; } }
  const mocks: Record<string, unknown> = {
    "@ohos.util": { Base64Helper, generateRandomUUID: () => "owned-transfer" },
    "@ohos.file.picker": { DocumentViewPicker },
    "@ohos.systemDateTime": { TimeType: { STARTUP: 0 }, getUptime: () => 100 },
    "@ohos.file.fs": { OpenMode: { READ_ONLY: 0 }, open: async () => ({ fd: 7 }),
      stat: async () => ({ size: bytes.length }), close,
      read: async (_fd: number, target: ArrayBuffer) => {
        const remaining = bytes.subarray(offset, offset + target.byteLength);
        new Uint8Array(target).set(remaining);
        offset += remaining.length;
        return remaining.length;
      } },
  };
  const source = readFileSync(resolve(process.cwd(), "../apps/harmony/entry/src/main/ets/archive/ArchiveFiles.ets"), "utf8");
  const compiled = ts.transpileModule(source, { compilerOptions: {
    target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true,
  } }).outputText;
  const exports: Record<string, any> = {};
  new Function("require", "exports", compiled)((name: string) => {
    if (!(name in mocks)) throw new Error(`Unexpected native SDK import: ${name}`);
    return { __esModule: true, default: mocks[name] };
  }, exports);
  const archive = new exports.ArchiveFiles({}, () => "https://xuanyu.local/web/index.html#history");
  try {
    const selected = await archive.request("own-import", "archiveImportStart", {});
    expect(selected.data).toMatchObject({ bytes: bytes.length, byteCountVerified: true });
    const first = await archive.request("read-0", "archiveRead", { handle: selected.data.handle, index: 0 });
    expect(first.data).toMatchObject({ bytes: bytes.length, done: false, index: 0 });
    expect(Buffer.from(first.data.base64, "base64")).toEqual(Buffer.from(bytes));
    expect(close).not.toHaveBeenCalled();
    const eof = await archive.request("read-1", "archiveRead", { handle: selected.data.handle, index: 1 });
    expect(eof.data).toEqual({ index: 1, base64: "", bytes: bytes.length, done: true });
    expect(encode).toHaveBeenCalledTimes(1);
    expect(close).toHaveBeenCalledTimes(1);
    expect(eof.current()).toBe(true);
  } finally { archive.destroy(); }
});
