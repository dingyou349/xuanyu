import { apiV2, apiV2RawResponse } from "../api";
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
}

export interface CloudDianjiUploadResult {
  file: CloudDianjiFile;
  quota: CloudDriveQuota;
}

const CLOUD_BOOK_PREFIX = "cloud:";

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

export function fetchCloudDianjiFiles(signal?: AbortSignal): Promise<CloudDianjiListResponse> {
  return apiV2<CloudDianjiListResponse>("/cloud-drive/files?namespace=dianji", "GET", undefined, signal);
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

export function deleteCloudDianjiFile(
  fileId: string,
  signal?: AbortSignal,
): Promise<{ deleted: true; quota: CloudDriveQuota }> {
  return apiV2<{ deleted: true; quota: CloudDriveQuota }>(
    `/cloud-drive/files/${encodeURIComponent(stripCloudBookId(fileId))}`,
    "DELETE",
    undefined,
    signal,
  );
}

export function fetchCloudDianjiBook(fileId: string, signal?: AbortSignal): Promise<DianjiBookDetail> {
  return apiV2<DianjiBookDetail>(
    `/cloud-drive/files/${encodeURIComponent(stripCloudBookId(fileId))}/book`,
    "GET",
    undefined,
    signal,
  );
}

export function fetchCloudDianjiChapter(
  fileId: string,
  chapterIdx: number,
  signal?: AbortSignal,
): Promise<DianjiChapterResponse> {
  return apiV2<DianjiChapterResponse>(
    `/cloud-drive/files/${encodeURIComponent(stripCloudBookId(fileId))}/chapters/${chapterIdx}`,
    "GET",
    undefined,
    signal,
  );
}

export async function fetchCloudDianjiBlobUrl(
  fileId: string,
  download = false,
  signal?: AbortSignal,
): Promise<{ blob: Blob; url: string }> {
  const id = encodeURIComponent(stripCloudBookId(fileId));
  const res = await apiV2RawResponse(
    `/cloud-drive/files/${id}/content${download ? "?download=1" : ""}`,
    { method: "GET" },
    signal,
  );
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  return { blob, url };
}
