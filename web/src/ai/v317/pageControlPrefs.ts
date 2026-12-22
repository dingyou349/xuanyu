// Persistent user preference for "AI 照话操作当前页" (AI in-page control capability).

export const AI_PAGE_CONTROL_STORAGE_KEY = "xuanyu.ai.pageControlEnabled";
export const AI_PAGE_CONTROL_EVENT = "xuanyu:ai-page-control-changed";

export function isAiPageControlEnabled(): boolean {
  if (typeof window === "undefined") return true;
  try {
    const raw = window.localStorage.getItem(AI_PAGE_CONTROL_STORAGE_KEY);
    if (raw === null) return true;
    return raw !== "0" && raw !== "false";
  } catch {
    return true;
  }
}

export function setAiPageControlEnabled(enabled: boolean): boolean {
  if (typeof window === "undefined") return enabled;
  try {
    window.localStorage.setItem(AI_PAGE_CONTROL_STORAGE_KEY, enabled ? "1" : "0");
    window.dispatchEvent(new CustomEvent(AI_PAGE_CONTROL_EVENT, { detail: { enabled } }));
  } catch {
    /* ignore storage failures */
  }
  return enabled;
}

export function subscribeAiPageControlPref(listener: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onStorage = (event: StorageEvent) => {
    if (!event.key || event.key === AI_PAGE_CONTROL_STORAGE_KEY) listener();
  };
  window.addEventListener(AI_PAGE_CONTROL_EVENT, listener);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(AI_PAGE_CONTROL_EVENT, listener);
    window.removeEventListener("storage", onStorage);
  };
}
