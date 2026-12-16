/**
 * Modern Web Guidance (`validate-input-after-interaction` + `accessible-error-announcement`):
 * Synchronizes native CSS `:user-invalid` validation state with `aria-invalid`,
 * conditional `aria-describedby` linkage (via `data-error="<error-id>"`),
 * and a single polite live region for screen-reader error announcements.
 */

type FormControl = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

const CONTROL_SELECTOR = "input, select, textarea";

function isFormControl(target: EventTarget | null): target is FormControl {
  return target instanceof Element && target.matches(CONTROL_SELECTOR);
}

function linkError(el: FormControl, shown: boolean): void {
  const errorId = el.dataset.error;
  if (!errorId) return;
  const ids = (el.getAttribute("aria-describedby") || "")
    .split(/\s+/)
    .filter((id) => id && id !== errorId);
  if (shown) ids.push(errorId);
  if (ids.length) el.setAttribute("aria-describedby", ids.join(" "));
  else el.removeAttribute("aria-describedby");
}

function spokenText(node: Element): string {
  const copy = node.cloneNode(true) as Element;
  copy.querySelectorAll('[aria-hidden="true"]').forEach((n) => n.remove());
  copy.querySelectorAll('[role="img"][aria-label]').forEach((n) => {
    n.replaceWith(`${n.getAttribute("aria-label")}: `);
  });
  return (copy.textContent || "").replace(/\s+/g, " ").trim();
}

function matchesUserInvalid(el: FormControl): boolean {
  try {
    if (el.matches(":user-invalid")) return true;
  } catch {
    // Fallback for test environments (e.g. jsdom) that do not implement `:user-invalid`.
  }
  return false;
}

const initializedDocuments = new WeakMap<Document, () => void>();

/**
 * Installs document-level `:user-invalid` -> `aria-invalid` / `aria-describedby`
 * synchronization and polite live-region announcements. Safe to call multiple times
 * on the same document (idempotent); returns a cleanup function.
 */
export function initAccessibleFormValidation(doc: Document = document): () => void {
  const existing = initializedDocuments.get(doc);
  if (existing) return existing;

  const announcer = doc.createElement("div");
  announcer.setAttribute("aria-live", "polite");
  announcer.setAttribute("aria-atomic", "true");
  announcer.dataset.xyValidationAnnouncer = "true";
  announcer.className = "xy-sr-only";
  doc.body?.append(announcer);

  let announceTimer: ReturnType<typeof setTimeout> | undefined;
  let announcedField: FormControl | null = null;
  const flagged = new WeakSet<FormControl>();
  const announced = new WeakSet<FormControl>();

  const announceError = (el: FormControl) => {
    const errorId = el.dataset.error;
    if (!errorId) return;
    const errorEl = doc.getElementById(errorId);
    if (!errorEl) return;
    const label = el.labels?.[0] ? `${spokenText(el.labels[0])}: ` : "";
    if (announceTimer !== undefined) clearTimeout(announceTimer);
    announcer.textContent = "";
    announcedField = el;
    announceTimer = setTimeout(() => {
      announcer.textContent = label + spokenText(errorEl);
    }, 500);
  };

  const syncAria = (target: EventTarget | null, announce = false, forceInvalid = false) => {
    if (!isFormControl(target)) return;
    const invalid = forceInvalid || matchesUserInvalid(target);
    if (invalid) {
      if (announce && !announced.has(target)) {
        announceError(target);
        announced.add(target);
      }
      target.setAttribute("aria-invalid", "true");
      linkError(target, true);
      flagged.add(target);
    } else if (flagged.has(target) || target.getAttribute("aria-invalid") !== "true") {
      target.setAttribute("aria-invalid", "false");
      linkError(target, false);
      flagged.delete(target);
      announced.delete(target);
      if (announcedField === target) {
        if (announceTimer !== undefined) clearTimeout(announceTimer);
        announcer.textContent = "";
        announcedField = null;
      }
    }
  };

  // Start every existing form control at aria-invalid="false" unless already invalid.
  doc.querySelectorAll<FormControl>(CONTROL_SELECTOR).forEach((el) => {
    if (!el.hasAttribute("aria-invalid")) {
      el.setAttribute("aria-invalid", "false");
    }
  });

  const onBlur = (e: Event) => syncAria(e.target, true);
  const onInput = (e: Event) => {
    if (isFormControl(e.target) && (flagged.has(e.target) || e.target.hasAttribute("aria-invalid"))) {
      syncAria(e.target, false);
    }
  };
  const onChange = (e: Event) => syncAria(e.target, true);
  const onInvalid = (e: Event) => {
    if (isFormControl(e.target)) {
      announced.add(e.target);
      syncAria(e.target, false, true);
    }
  };
  const onReset = (e: Event) => {
    const form = e.target;
    if (!(form instanceof HTMLFormElement)) return;
    const controls = Array.from(form.elements);
    setTimeout(() => {
      for (const control of controls) {
        if (isFormControl(control)) {
          flagged.add(control);
          syncAria(control, false, false);
        }
      }
    }, 0);
  };

  doc.addEventListener("blur", onBlur, true);
  doc.addEventListener("input", onInput);
  doc.addEventListener("change", onChange, true);
  doc.addEventListener("invalid", onInvalid, true);
  doc.addEventListener("reset", onReset, true);

  const cleanup = () => {
    if (announceTimer !== undefined) clearTimeout(announceTimer);
    doc.removeEventListener("blur", onBlur, true);
    doc.removeEventListener("input", onInput);
    doc.removeEventListener("change", onChange, true);
    doc.removeEventListener("invalid", onInvalid, true);
    doc.removeEventListener("reset", onReset, true);
    announcer.remove();
    initializedDocuments.delete(doc);
  };

  initializedDocuments.set(doc, cleanup);
  return cleanup;
}
