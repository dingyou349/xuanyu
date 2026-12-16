export type AiExportFormat = "txt" | "word" | "pdf";
export type AiExportDelivery = "download" | "print" | false;

export interface AiExportDocument {
  /** 不含扩展名，已去掉文件系统非法字符。 */
  fileName: string;
  title: string;
  text: string;
  /** 是否取到了真实判读文本快照（false 时正文只含命盘参数）。 */
  hasSnapshot: boolean;
}

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

export function sanitizeFileName(raw: string): string {
  const cleaned = raw
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, "-")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned || "xuanyu-ai-export";
}

export function formatLocalTimestamp(now: Date): string {
  return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())} ${pad2(now.getHours())}:${pad2(now.getMinutes())}:${pad2(now.getSeconds())}`;
}

export function aiExportFileNameFor(doc: AiExportDocument, format: AiExportFormat): string {
  const extension = format === "word" ? "docx" : format;
  const base = doc.fileName.replace(/\.(txt|docx?|pdf)$/i, "");
  return `${base}.${extension}`;
}

/** 复制：优先异步剪贴板，失败退化为 textarea + execCommand（旧桌面壳 / 无权限环境）。 */
export async function copyAiExportText(text: string): Promise<boolean> {
  if (!text) return false;
  const clipboard = typeof navigator !== "undefined" ? navigator.clipboard : undefined;
  if (clipboard?.writeText) {
    try {
      await clipboard.writeText(text);
      return true;
    } catch {
      /* 继续走兜底 */
    }
  }
  if (typeof document === "undefined") return false;
  try {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "true");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const ok = typeof document.execCommand === "function" ? document.execCommand("copy") : false;
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}

export function triggerAiExportDownload(blob: Blob, fileName: string): boolean {
  if (typeof document === "undefined" || typeof URL === "undefined" || !URL.createObjectURL) {
    return false;
  }
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  anchor.rel = "noopener";
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  // 立刻 revoke 会让部分 WebView 拿不到内容，延后释放。
  setTimeout(() => {
    try {
      URL.revokeObjectURL(url);
    } catch {
      /* ignore */
    }
  }, 0);
  return true;
}

/** TXT：纯文本下载。 */
export function downloadAiExportText(doc: AiExportDocument): boolean {
  return triggerAiExportDownload(
    new Blob([doc.text], { type: "text/plain;charset=utf-8" }),
    aiExportFileNameFor(doc, "txt"),
  );
}
