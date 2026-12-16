export type ShareExportTab = "poster" | "document" | "share";

/** Dispatch helper so any workbench or toolbar can open the unified Share & Export studio. */
export const OPEN_SHARE_EXPORT_EVENT = "xuanyu:open-share-export-studio";

export function requestOpenShareExportStudio(
  detail?: { tab?: ShareExportTab; aiReadingText?: string; aiPrompt?: string },
): boolean {
  if (typeof window === "undefined") return false;
  const event = new CustomEvent(OPEN_SHARE_EXPORT_EVENT, { detail, cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
}
