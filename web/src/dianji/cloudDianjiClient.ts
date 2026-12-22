import { apiV2, apiV2RawResponse } from "../api";
import { getSession } from "../api/sessionState";
import {
  deleteCachedCloudBook,
  getCachedCloudBook,
  getCachedCloudChapter,
  getCachedCloudList,
  getCachedCloudPdf,
  pruneDeletedCloudBooks,
  putCachedCloudBook,
  putCachedCloudChapter,
  putCachedCloudList,
  putCachedCloudPdf,
} from "./cloudDianjiOfflineStore";
import type { DianjiBookDetail, DianjiChapterResponse } from "./dianjiTypes";

export type CloudDianjiFormat = "txt" | "md" | "pdf" | "epub";

export interface CloudDriveQuota {
  tierKey: "free" | "go" | "plus" | "pro";
  quotaBytes: number;
  usedBytes: number;
  remainingBytes: number;
  fileCount: number;
  maxFileBytes: number;
  uploadAllowed: boolean;
}

export interface CloudDianjiFile {
  id: string;
  title: string;
  author: string;
  category: string;
  originalFilename: string;
  format: CloudDianjiFormat;
  mimeType: string;
  sizeBytes: number;
  charCount: number;
  chapterCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface CloudDianjiListResponse {
  quota: CloudDriveQuota;
  files: CloudDianjiFile[];
  fromOfflineCache?: boolean;
}

export interface CloudDianjiUploadResult {
  file: CloudDianjiFile;
  quota: CloudDriveQuota;
}

const CLOUD_BOOK_PREFIX = "cloud:";

function activeUserId(): string {
  return getSession()?.user.id ?? "";
}

function isBrowserOffline(): boolean {
  return typeof navigator !== "undefined" && navigator.onLine === false;
}

export function isCloudBookId(bookId: string): boolean {
  return typeof bookId === "string" && bookId.startsWith(CLOUD_BOOK_PREFIX);
}

export function stripCloudBookId(bookId: string): string {
  return isCloudBookId(bookId) ? bookId.slice(CLOUD_BOOK_PREFIX.length) : bookId;
}

export function toCloudBookId(fileId: string): string {
  return isCloudBookId(fileId) ? fileId : `${CLOUD_BOOK_PREFIX}${fileId}`;
}

export function fetchCloudDriveQuota(signal?: AbortSignal): Promise<CloudDriveQuota> {
  return apiV2<CloudDriveQuota>("/cloud-drive/quota", "GET", undefined, signal);
}

export async function fetchCloudDianjiFiles(signal?: AbortSignal): Promise<CloudDianjiListResponse> {
  const userId = activeUserId();
  if (isBrowserOffline() && userId) {
    const cached = await getCachedCloudList(userId);
    if (cached) return { ...cached.list, fromOfflineCache: true };
  }
  try {
    const res = await apiV2<CloudDianjiListResponse>("/cloud-drive/files?namespace=dianji", "GET", undefined, signal);
    if (userId) {
      void putCachedCloudList(userId, res);
      void pruneDeletedCloudBooks(userId, new Set(res.files.map((f) => f.id)));
    }
    return res;
  } catch (err) {
    if (signal?.aborted) throw err;
    if (userId) {
      const cached = await getCachedCloudList(userId);
      if (cached) return { ...cached.list, fromOfflineCache: true };
    }
    throw err;
  }
}

export async function uploadCloudDianjiFile(
  input: { file: File; title?: string; author?: string; category?: string },
  signal?: AbortSignal,
): Promise<CloudDianjiUploadResult> {
  const bytes = await input.file.arrayBuffer();
  const headers: Record<string, string> = {
    "Content-Type": "application/octet-stream",
    "x-xuanyu-filename": encodeURIComponent(input.file.name || "book.txt"),
    "x-xuanyu-namespace": "dianji",
  };
  if (input.title?.trim()) headers["x-xuanyu-title"] = encodeURIComponent(input.title.trim());
  if (input.author?.trim()) headers["x-xuanyu-author"] = encodeURIComponent(input.author.trim());
  if (input.category?.trim()) headers["x-xuanyu-category"] = encodeURIComponent(input.category.trim());

  const res = await apiV2RawResponse(
    "/cloud-drive/files",
    { method: "POST", headers, body: bytes },
    signal,
  );
  return (await res.json()) as CloudDianjiUploadResult;
}

export function updateCloudDianjiMeta(
  fileId: string,
  patch: { title?: string; author?: string; category?: string },
  signal?: AbortSignal,
): Promise<CloudDianjiFile> {
  return apiV2<CloudDianjiFile>(
    `/cloud-drive/files/${encodeURIComponent(stripCloudBookId(fileId))}`,
    "PATCH",
    patch,
    signal,
  );
}

export async function deleteCloudDianjiFile(
  fileId: string,
  signal?: AbortSignal,
): Promise<{ deleted: true; quota: CloudDriveQuota }> {
  const cleanId = stripCloudBookId(fileId);
  const res = await apiV2<{ deleted: true; quota: CloudDriveQuota }>(
    `/cloud-drive/files/${encodeURIComponent(cleanId)}`,
    "DELETE",
    undefined,
    signal,
  );
  const userId = activeUserId();
  if (userId) {
    void deleteCachedCloudBook(userId, cleanId);
  }
  return res;
}

export async function fetchCloudDianjiBook(fileId: string, signal?: AbortSignal): Promise<DianjiBookDetail> {
  const cleanId = stripCloudBookId(fileId);
  const userId = activeUserId();
  if (userId && isBrowserOffline()) {
    const cached = await getCachedCloudBook(userId, cleanId);
    if (cached) return cached.detail;
  }
  try {
    const detail = await apiV2<DianjiBookDetail>(
      `/cloud-drive/files/${encodeURIComponent(cleanId)}/book`,
      "GET",
      undefined,
      signal,
    );
    if (userId) {
      const existing = await getCachedCloudBook(userId, cleanId);
      const listRec = await getCachedCloudList(userId);
      const fileMeta = listRec?.list.files.find((f) => f.id === cleanId);
      void putCachedCloudBook({
        userId,
        fileId: cleanId,
        updatedAt: fileMeta?.updatedAt ?? existing?.updatedAt ?? "",
        format: fileMeta?.format ?? existing?.format ?? "txt",
        sizeBytes: fileMeta?.sizeBytes ?? existing?.sizeBytes ?? 0,
        detail,
        totalChapters: Array.isArray(detail.chapters) ? detail.chapters.length : 0,
        cachedChapters: existing?.cachedChapters ?? 0,
        complete: existing?.complete ?? false,
        syncedAt: Date.now(),
      });
    }
    return detail;
  } catch (err) {
    if (signal?.aborted) throw err;
    if (userId) {
      const cached = await getCachedCloudBook(userId, cleanId);
      if (cached) return cached.detail;
    }
    throw err;
  }
}

export async function fetchCloudDianjiChapter(
  fileId: string,
  chapterIdx: number,
  signal?: AbortSignal,
): Promise<DianjiChapterResponse> {
  const cleanId = stripCloudBookId(fileId);
  const userId = activeUserId();
  if (userId) {
    const cached = await getCachedCloudChapter(userId, cleanId, chapterIdx);
    if (cached && isBrowserOffline()) {
      return cached.data;
    }
    if (cached) {
      const listRec = await getCachedCloudList(userId);
      const fileMeta = listRec?.list.files.find((f) => f.id === cleanId);
      // Local chapter version already matches latest list updatedAt -> instant zero-network hit.
      if (fileMeta && cached.updatedAt && cached.updatedAt === fileMeta.updatedAt) {
        return cached.data;
      }
    }
  }
  try {
    const data = await apiV2<DianjiChapterResponse>(
      `/cloud-drive/files/${encodeURIComponent(cleanId)}/chapters/${chapterIdx}`,
      "GET",
      undefined,
      signal,
    );
    if (userId) {
      const listRec = await getCachedCloudList(userId);
      const fileMeta = listRec?.list.files.find((f) => f.id === cleanId);
      void putCachedCloudChapter(userId, cleanId, chapterIdx, fileMeta?.updatedAt ?? "", data);
    }
    return data;
  } catch (err) {
    if (signal?.aborted) throw err;
    if (userId) {
      const cached = await getCachedCloudChapter(userId, cleanId, chapterIdx);
      if (cached) return cached.data;
    }
    throw err;
  }
}

const PDF_MAGIC_HEADER = [0x25, 0x50, 0x44, 0x46, 0x2d] as const; // "%PDF-"

function hasPdfMagicHeader(bytes: Uint8Array): boolean {
  if (bytes.byteLength < PDF_MAGIC_HEADER.length) return false;
  for (let i = 0; i < PDF_MAGIC_HEADER.length; i++) {
    if (bytes[i] !== PDF_MAGIC_HEADER[i]) return false;
  }
  return true;
}

export async function fetchCloudDianjiBlobRaw(
  fileId: string,
  download = false,
  signal?: AbortSignal,
): Promise<ArrayBuffer> {
  const id = encodeURIComponent(stripCloudBookId(fileId));
  const res = await apiV2RawResponse(
    `/cloud-drive/files/${id}/content${download ? "?download=1" : ""}`,
    { method: "GET" },
    signal,
  );
  const rawBuffer = await res.arrayBuffer();
  if (!download) {
    const contentType = (res.headers.get("content-type") || "").split(";", 1)[0].trim().toLowerCase();
    const headerBytes = new Uint8Array(rawBuffer, 0, Math.min(rawBuffer.byteLength, PDF_MAGIC_HEADER.length));
    if (contentType !== "application/pdf" || !hasPdfMagicHeader(headerBytes)) {
      throw new Error("该文件不是有效的 PDF 文档，无法在预览框中直接打开");
    }
  }
  return rawBuffer;
}

export async function fetchCloudDianjiBlobUrl(
  fileId: string,
  download = false,
  signal?: AbortSignal,
  expectedUpdatedAt?: string,
): Promise<{ blob: Blob; url: string; fromOfflineCache?: boolean }> {
  const cleanId = stripCloudBookId(fileId);
  const userId = activeUserId();

  if (userId) {
    const cached = await getCachedCloudPdf(userId, cleanId);
    if (cached && (isBrowserOffline() || !expectedUpdatedAt || cached.updatedAt === expectedUpdatedAt)) {
      const mime = download ? "application/octet-stream" : "application/pdf";
      const blob = new Blob([cached.bytes], { type: mime });
      return { blob, url: URL.createObjectURL(blob), fromOfflineCache: true };
    }
  }

  try {
    const rawBuffer = await fetchCloudDianjiBlobRaw(cleanId, download, signal);
    if (download) {
      const blob = new Blob([rawBuffer], { type: "application/octet-stream" });
      return { blob, url: URL.createObjectURL(blob) };
    }
    if (userId) {
      void putCachedCloudPdf(userId, cleanId, expectedUpdatedAt ?? "", rawBuffer);
    }
    const blob = new Blob([rawBuffer], { type: "application/pdf" });
    return { blob, url: URL.createObjectURL(blob) };
  } catch (err) {
    if (signal?.aborted) throw err;
    if (userId) {
      const cached = await getCachedCloudPdf(userId, cleanId);
      if (cached) {
        const mime = download ? "application/octet-stream" : "application/pdf";
        const blob = new Blob([cached.bytes], { type: mime });
        return { blob, url: URL.createObjectURL(blob), fromOfflineCache: true };
      }
    }
    throw err;
  }
}
