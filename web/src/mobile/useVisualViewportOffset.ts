import { useEffect, useState } from "react";

const KEYBOARD_THRESHOLD_PX = 120;

const KEYBOARD_INSET_VARS = [
  "--xy-kb-inset",
  "--drawer-keyboard-inset",
  "--xy-overlay-inset-bottom",
] as const;

function writeKeyboardInset(root: HTMLElement, insetPx: number): void {
  const value = `${insetPx}px`;
  for (const prop of KEYBOARD_INSET_VARS) {
    root.style.setProperty(prop, value);
  }
}

/**
 * Tracks mobile software keyboard height via window.visualViewport, exposing
 * one unified bottom keyboard-inset contract (`--xy-kb-inset`,
 * `--drawer-keyboard-inset`, `--xy-overlay-inset-bottom`) and
 * `data-mobile-keyboard="open"` on `:root` so fixed sheets & composers stay
 * flush above the virtual keyboard even when iOS Safari pans `vv.offsetTop`.
 */
export function useVisualViewportOffset(enabled: boolean): boolean {
  const [keyboardOpen, setKeyboardOpen] = useState(false);

  useEffect(() => {
    if (typeof document === "undefined") return;
    const root = document.documentElement;
    if (!enabled || typeof window === "undefined" || !window.visualViewport) {
      writeKeyboardInset(root, 0);
      root.removeAttribute("data-mobile-keyboard");
      setKeyboardOpen(false);
      return;
    }

    const vv = window.visualViewport;
    const update = () => {
      const viewportShrink = Math.max(0, Math.round(window.innerHeight - vv.height));
      const bottomInset = Math.max(
        0,
        Math.round(window.innerHeight - vv.height - vv.offsetTop),
      );
      const isOpen = viewportShrink >= KEYBOARD_THRESHOLD_PX;
      const inset = isOpen ? bottomInset : 0;
      writeKeyboardInset(root, inset);
      if (isOpen) root.setAttribute("data-mobile-keyboard", "open");
      else root.removeAttribute("data-mobile-keyboard");
      setKeyboardOpen(isOpen);
    };

    update();
    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    return () => {
      vv.removeEventListener("resize", update);
      vv.removeEventListener("scroll", update);
      writeKeyboardInset(root, 0);
      root.removeAttribute("data-mobile-keyboard");
    };
  }, [enabled]);

  return keyboardOpen;
}
