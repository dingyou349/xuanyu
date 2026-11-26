import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { exportArchiveFile, readArchiveFile } from "../src/archive/files";
import { bridgeCall } from "../src/bridge";
import { createElement } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { IDBFactory } from "fake-indexeddb";
import { ArchivePanel } from "../src/archive/ArchivePanel";
import { archiveRepository } from "../src/archive/repository";

const capabilities = { platform: "android", archive: { version: 1, actions: ["import", "export"], maxBytes: 52428800, chunkBytes: 24576 } };
let requests: any[];
function native(handler: (request: any) => unknown | Promise<unknown>) {
  vi.stubGlobal("HorosaNative", { postMessage(raw: string) {
    const request = JSON.parse(raw); requests.push({ ...request, wireLength: raw.length });
    Promise.resolve().then(() => handler(request)).then((data) => {
      if (data === undefined) return;
      (window as any).horosaReceive({ id: request.id, ok: true, data });
    }, (error) => (window as any).horosaReceive({ id: request.id, ok: false, error: { message: error.message } }));
  } });
}
beforeEach(() => { requests = []; window.history.replaceState(null, "", "/#archive"); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });
it("exports ordered bounded byte chunks preserving Unicode and waits for native close", async () => {
  const backup = { text: "甲😀".repeat(13000) };
  let bytes: number[] = [], closed = false;
  native(({ type, payload }) => {
    if (type === "getPlatform") return capabilities;
    if (type === "archiveExportStart") return { handle: "picked" };
    if (type === "archiveWrite") {
      expect(payload.index).toBe(requests.filter((r) => r.type === "archiveWrite").length - 1);
      bytes.push(...Uint8Array.from(atob(payload.base64), (c) => c.charCodeAt(0)));
      return { bytes: bytes.length };
    }
    if (type === "archiveFinish") { closed = true; return { saved: true }; }
    return {};
  });
  expect(await exportArchiveFile(backup)).toBe("saved");
  expect(closed).toBe(true);
  expect(new TextDecoder().decode(new Uint8Array(bytes))).toBe(JSON.stringify(backup));
  expect(requests.filter((r) => r.type === "archiveWrite").length).toBeGreaterThan(1);
  expect(requests.every((r) => r.wireLength < 65536)).toBe(true);
});
it("uses a safe suggested JSON filename for other exports", async () => {
  native(({ type, payload }) => type === "getPlatform" ? capabilities : type === "archiveExportStart" ? { handle: "picked" } :
    type === "archiveWrite" ? { bytes: atob(payload.base64).length } : type === "archiveFinish" ? { saved: true } : {});
  await exportArchiveFile({ sessions: [] }, undefined, "horosa-ai-conversations-2026-11-09.json");
  expect(requests.find(request => request.type === "archiveExportStart").payload.filename).toBe("horosa-ai-conversations-2026-11-09.json");
});
it("strictly decodes a Unicode codepoint split between import chunks", async () => {
  native(({ type, payload }) => {
    if (type === "getPlatform") return capabilities;
    if (type === "archiveImportStart") return { handle: "picked", bytes: 9 };
    if (type === "archiveRead") return payload.index === 0
      ? { index: 0, base64: "IueU", done: false, bytes: 3 }
      : { index: 1, base64: "svCfmIAi", done: true, bytes: 9 };
    return {};
  });
  expect(await readArchiveFile()).toBe('"甲😀"');
});
it("flushes UTF-8 without explicit undefined for older WebView decoders", async () => {
  const Decoder = TextDecoder;
  vi.stubGlobal("TextDecoder", class extends Decoder {
    decode(input?: AllowSharedBufferSource, options?: TextDecodeOptions) {
      if (arguments.length && input === undefined) throw new TypeError("Expected ArrayBuffer or ArrayBufferView");
      return arguments.length ? super.decode(input, options) : super.decode();
    }
  });
  native(({ type }) => type === "getPlatform" ? capabilities : type === "archiveImportStart" ? { handle: "picked" } :
    type === "archiveRead" ? { index: 0, base64: "IueUsvCfmIAi", bytes: 9, done: true } : {});
  expect(await readArchiveFile()).toBe('"甲😀"');
  vi.stubGlobal("HorosaNative", undefined);
  expect(await readArchiveFile(new File(['"甲😀"'], "unicode.json"))).toBe('"甲😀"');
  await expect(readArchiveFile(new File([new Uint8Array([0xe7, 0x94])], "truncated.json"))).rejects.toThrow(/UTF-8/);
  vi.stubGlobal("indexedDB", new IDBFactory());
  const existing = await archiveRepository.saveLocal({ kind: "astrology", name: "preserved", params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", gender: "male", latitude: 39.9, longitude: 116.4 }, coreVersion: "fixture", calculatedAt: "2026-10-02T00:00:00Z", result: { retained: "中文🙂" } });
  native(({ type }) => type === "getPlatform" ? capabilities : type === "archiveImportStart" ? { handle: "picked" } :
    type === "archiveRead" ? { index: 0, base64: "55Q=", bytes: 2, done: true } : {});
  render(createElement(ArchivePanel, { session: null, generation: 0, onLogin() {}, onOpen() {}, onSave() {} }));
  fireEvent.click(screen.getByRole("button", { name: "导入 JSON" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(/UTF-8/);
  expect(await archiveRepository.getAllLocal()).toEqual([existing]);
});
it("export stays pending until the native file is closed and confirmed", async () => {
  let close!: (value: any) => void;
  native(({ type, payload }) => type === "getPlatform" ? capabilities : type === "archiveExportStart" ? { handle: "picked" } : type === "archiveWrite" ? { bytes: atob(payload.base64).length } : type === "archiveFinish" ? new Promise((resolve) => { close = resolve; }) : {});
  let settled = false;
  const pending = exportArchiveFile({ records: [] }).then((result) => { settled = true; return result; });
  await vi.waitFor(() => expect(close).toBeTypeOf("function"));
  expect(settled).toBe(false);
  close({ saved: true });
  expect(await pending).toBe("saved");
});
it("rejects malformed UTF-8 instead of silently replacing preserved fields", async () => {
  native(({ type }) => type === "getPlatform" ? capabilities : type === "archiveImportStart" ? { handle: "picked" } : type === "archiveRead" ? { index: 0, base64: "wyg=", done: true, bytes: 2 } : {});
  await expect(readArchiveFile()).rejects.toThrow(/UTF-8/);
  expect(requests.some((r) => r.type === "archiveCancel" && r.payload.handle === "picked")).toBe(true);
});
it("browser byte reads reject malformed UTF-8 too", async () => {
  vi.stubGlobal("HorosaNative", undefined);
  await expect(readArchiveFile(new File([new Uint8Array([0xc3, 0x28])], "invalid.json"))).rejects.toThrow(/UTF-8/);
});
it("native without advertised file actions cannot claim browser export success", async () => {
  native(() => ({ platform: "harmony", version: "0.2.0" }));
  await expect(exportArchiveFile({ records: [] })).rejects.toThrow(/不支持.*备份/);
  expect(requests.map((r) => r.type)).toEqual(["getPlatform"]);
});
it("unsupported native import displays an upgrade action and leaves the database untouched", async () => {
  vi.stubGlobal("indexedDB", new IDBFactory()); native(() => ({ platform: "android" }));
  render(createElement(ArchivePanel, { session: null, generation: 0, onLogin() {}, onOpen() {}, onSave() {} }));
  fireEvent.click(screen.getByRole("button", { name: "导入 JSON" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(/不支持备份文件.*升级/);
  expect(await archiveRepository.getAllLocal()).toEqual([]);
});
it("picker cancellation never becomes a saved export", async () => {
  native(({ type }) => type === "getPlatform" ? capabilities : { cancelled: true });
  await expect(exportArchiveFile({ records: [] })).rejects.toThrow(/已取消/);
  expect(requests.some((r) => r.type === "archiveWrite")).toBe(false);
});
it("native write failure cancels its handle and never finishes", async () => {
  native(({ type }) => { if (type === "getPlatform") return capabilities; if (type === "archiveExportStart") return { handle: "picked" }; if (type === "archiveWrite") throw new Error("文件写入失败"); return {}; });
  await expect(exportArchiveFile({ records: [] })).rejects.toThrow(/写入失败/);
  expect(requests.some((r) => r.type === "archiveCancel" && r.payload.handle === "picked")).toBe(true);
  expect(requests.some((r) => r.type === "archiveFinish")).toBe(false);
});
it("rejects files above 50 MiB before starting any read", async () => {
  vi.stubGlobal("HorosaNative", undefined);
  const file = new File(["{}"], "huge.json"); Object.defineProperty(file, "size", { value: 52428801 });
  await expect(readArchiveFile(file)).rejects.toThrow(/50 MiB/);
});
it("rejects a native declared oversized file before requesting data", async () => {
  native(({ type }) => type === "getPlatform" ? capabilities : type === "archiveImportStart" ? { handle: "picked", bytes: 52428801 } : {});
  await expect(readArchiveFile()).rejects.toThrow(/50 MiB/);
  expect(requests.some((r) => r.type === "archiveRead")).toBe(false);
});
it("rejects out-of-order native chunks and releases the handle", async () => {
  native(({ type }) => type === "getPlatform" ? capabilities : type === "archiveImportStart" ? { handle: "picked" } : type === "archiveRead" ? { index: 1, base64: "e30=", bytes: 2, done: true } : {});
  await expect(readArchiveFile()).rejects.toThrow(/分块/);
  expect(requests.some((r) => r.type === "archiveCancel")).toBe(true);
});
it.each([1, 3])("rejects native data that differs from its declared %i-byte length", async (expectedBytes) => {
  native(({ type }) => type === "getPlatform" ? capabilities
    : type === "archiveImportStart" ? { handle: "picked", bytes: expectedBytes, byteCountVerified: true }
      : type === "archiveRead" ? { index: 0, base64: "e30=", bytes: 2, done: true } : {});
  // The truncated or expanded response is valid JSON, so the transport must catch it.
  await expect(readArchiveFile()).rejects.toThrow(/分块不完整/);
  expect(requests.some((request) => request.type === "archiveCancel" && request.payload.handle === "picked")).toBe(true);
});
it("keeps optional provider size hints compatible with Android document streams", async () => {
  native(({ type }) => type === "getPlatform" ? capabilities
    : type === "archiveImportStart" ? { handle: "picked", bytes: 1 }
      : type === "archiveRead" ? { index: 0, base64: "e30=", bytes: 2, done: true } : {});
  expect(await readArchiveFile()).toBe("{}");
});
it("page change while a picker is pending cancels before import can start", async () => {
  let release!: (value: any) => void;
  native(({ type }) => type === "getPlatform" ? capabilities : type === "archiveImportStart" ? new Promise((resolve) => { release = resolve; }) : {});
  const pending = readArchiveFile();
  await vi.waitFor(() => expect(release).toBeTypeOf("function"));
  window.history.pushState(null, "", "/#other");
  release({ handle: "picked" });
  await expect(pending).rejects.toThrow(/取消|页面/);
  expect(requests.some((r) => r.type === "archiveRead")).toBe(false);
});
it("timeout cancels the native request and ignores a late response", async () => {
  vi.useFakeTimers();
  native(() => undefined);
  const pending = bridgeCall("archiveImportStart", {}, { timeoutMs: 100 });
  const outcome = expect(pending).rejects.toThrow(/备份.*超时/);
  await vi.advanceTimersByTimeAsync(101); await outcome;
  expect(requests[1].type).toBe("archiveCancel");
  expect(requests[1].payload.requestId).toBe(requests[0].id);
  (window as any).horosaReceive({ id: requests[0].id, ok: true, data: { handle: "late" } });
});
it("component abort cancels an outstanding native picker", async () => {
  const owner = new AbortController(); native(({ type }) => type === "getPlatform" ? capabilities : undefined);
  const pending = readArchiveFile(undefined, owner.signal);
  await vi.waitFor(() => expect(requests.some((r) => r.type === "archiveImportStart")).toBe(true));
  owner.abort();
  await expect(pending).rejects.toThrow(/已取消/);
  expect(requests.some((r) => r.type === "archiveCancel" && r.payload.requestId)).toBe(true);
});
it("leaving ArchivePanel during native selection cannot later write archive records", async () => {
  vi.stubGlobal("indexedDB", new IDBFactory());
  let release!: (value: any) => void;
  native(({ type }) => type === "getPlatform" ? capabilities : type === "archiveImportStart" ? new Promise((resolve) => { release = resolve; }) : {});
  const panel = render(createElement(ArchivePanel, { session: null, generation: 0, onLogin() {}, onOpen() {}, onSave() {} }));
  fireEvent.click(screen.getByRole("button", { name: "导入 JSON" }));
  await vi.waitFor(() => expect(release).toBeTypeOf("function"));
  panel.unmount(); release({ handle: "late-picker" });
  await vi.waitFor(() => expect(requests.some((r) => r.type === "archiveCancel")).toBe(true));
  expect(await archiveRepository.getAllLocal()).toEqual([]);
  expect(requests.some((r) => r.type === "archiveRead")).toBe(false);
});
