/** An opaque change signal; it contains no archive data. */
export const ARCHIVE_REVISION_KEY = 'xuanyu.archive.revision.v1';
export const ARCHIVE_CHANGED_EVENT = 'xuanyu:archive-changed';
let localRevision = 0;

export function archiveRevision(): string {
  let shared = '';
  try { shared = localStorage.getItem(ARCHIVE_REVISION_KEY) || ''; } catch { /* local-only fallback */ }
  return `${localRevision}:${shared}`;
}

export function refreshArchiveRevision(): void { localRevision += 1; }

/** Called only after an archive mutation succeeds. */
export function publishArchiveChanged(): void {
  refreshArchiveRevision();
  try {
    const token = globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`;
    localStorage.setItem(ARCHIVE_REVISION_KEY, token);
  } catch { /* still notify this tab */ }
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(ARCHIVE_CHANGED_EVENT));
}
