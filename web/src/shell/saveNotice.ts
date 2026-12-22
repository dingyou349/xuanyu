// Unified user-facing save result notification helper.

export interface SaveOutcome {
  ok?: boolean;
  cancelled?: boolean;
  path?: string;
  error?: string;
}

export interface SaveNoticeDescriptor {
  tone: "success" | "info" | "warning" | "error";
  text: string;
}

export function describeSaveResult(result: SaveOutcome | null | undefined, okText = "已保存文件"): SaveNoticeDescriptor {
  if (!result) return { tone: "error", text: "未能开始保存，请重试" };
  if (result.cancelled) return { tone: "info", text: "已取消保存" };
  if (result.ok === false) {
    return { tone: "error", text: result.error ? `保存未完成：${result.error}` : "保存未完成，请重试" };
  }
  return {
    tone: "success",
    text: result.path ? `${okText}：${result.path}` : okText,
  };
}

export function announceSave<T extends SaveOutcome | null | undefined>(
  saving: Promise<T> | T,
  okText?: string,
  notify?: (text: string, tone: SaveNoticeDescriptor["tone"]) => void,
): Promise<T | SaveOutcome> {
  return Promise.resolve(saving)
    .catch((error): SaveOutcome => ({ ok: false, error: error instanceof Error ? error.message : String(error) }))
    .then((result) => {
      const desc = describeSaveResult(result, okText);
      if (notify) {
        notify(desc.text, desc.tone);
      } else if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("xuanyu:toast", { detail: { message: desc.text, tone: desc.tone } }));
      }
      return result;
    });
}
