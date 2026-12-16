import { apiFetch, apiOrigin } from "../platform/apiTransport";
import { invokeDianjiImage, invokeDianjiRpc, invokeDianjiService, isTauri } from "../platform/tauriBridge";

export interface DianjiFigureStatus {
  installed: number;
  total: number;
  bytes: number;
  complete: boolean;
}

export function hasDianjiFigureService(): boolean {
  if (typeof window === "undefined") return false;
  if (isTauri()) return true;
  const origin = apiOrigin("local");
  try {
    const url = new URL(origin || window.location.href);
    return ["http:", "https:"].includes(url.protocol) &&
      ["localhost", "127.0.0.1", "[::1]", "tauri.localhost"].includes(url.hostname);
  } catch {
    return false;
  }
}

export function fetchDianjiFigureStatus(signal?: AbortSignal) {
  if (isTauri()) return invokeDianjiRpc<DianjiFigureStatus>("figures_status");
  return invokeDianjiService<DianjiFigureStatus>("figures_status", {}, { signal });
}

export function removeDianjiFigures() {
  if (isTauri()) return invokeDianjiRpc<{ removed: number }>("figures_remove");
  return invokeDianjiService<{ removed: number }>("figures_remove");
}

async function figureError(response: Response) {
  const body = await response.json().catch(() => null);
  return new Error(typeof body?.err === "string" ? body.err : "dianji.fetch.failed");
}

export async function fetchDianjiFigure(book: string, img: string, signal: AbortSignal) {
  if (isTauri()) return invokeDianjiImage("figure", { book, img }, signal);
  const response = await apiFetch("/dianji/figure", {
    method: "POST",
    cache: "no-store",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ book, img }),
    signal,
  });
  if (!response.ok || !response.headers.get("Content-Type")?.startsWith("image/")) throw await figureError(response);
  return response.blob();
}

export async function putDianjiFigure(book: string, img: string, bytes: Uint8Array<ArrayBuffer>, signal: AbortSignal) {
  if (isTauri()) {
    signal.throwIfAborted();
    let binary = "";
    for (let offset = 0; offset < bytes.length; offset += 8192) {
      binary += String.fromCharCode(...bytes.subarray(offset, offset + 8192));
    }
    return invokeDianjiRpc<{ written: boolean }>("figure_put", { book, img, data: btoa(binary) });
  }
  const query = new URLSearchParams({ book, img });
  const response = await apiFetch(`/dianji/figure_put?${query}`, {
    method: "POST",
    headers: { "Content-Type": "application/octet-stream" },
    body: bytes,
    signal,
  });
  if (!response.ok) throw await figureError(response);
  const result = await response.json();
  if (typeof result?.written !== "boolean") throw new Error(result?.err || "dianji.fetch.failed");
  return { written: result.written };
}
