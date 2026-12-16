import { useEffect, type RefObject } from "react";

/**
 * Dismisses a touch/hover tooltip when the user taps outside `keepInside` or presses Escape.
 */
export function useDismissOnOutsidePointer(
  active: boolean,
  onDismiss: () => void,
  keepInside?:
    | string
    | RefObject<Element | null>
    | Array<RefObject<Element | null> | string>,
): void {
  useEffect(() => {
    if (!active || typeof document === "undefined") return;

    const matchesInside = (target: EventTarget | null): boolean => {
      if (!(target instanceof Node) || !keepInside) return false;
      const entries = Array.isArray(keepInside) ? keepInside : [keepInside];
      for (const entry of entries) {
        if (typeof entry === "string") {
          if (target instanceof Element && target.closest(entry)) return true;
        } else if (entry.current?.contains(target)) {
          return true;
        }
      }
      return false;
    };

    const handlePointerDown = (event: PointerEvent) => {
      if (matchesInside(event.target)) return;
      onDismiss();
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onDismiss();
    };

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [active, onDismiss, keepInside]);
}
