import type { ReactNode, RefObject } from "react";
import { ArrowDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { preferredScrollBehavior } from "../../design/motion";

export function AlmanacDetailButton({ target, children, desktop = false }: {
  target: RefObject<HTMLElement | null>;
  children: ReactNode;
  desktop?: boolean;
}) {
  return (
    <div className="calendar-detail-link-wrap" data-all-sizes={desktop || undefined}>
      <Button type="button" variant="ghost" size="sm" className="calendar-detail-link" data-all-sizes={desktop || undefined} onClick={() => {
        const panel = target.current;
        if (!panel) return;
        panel.scrollIntoView?.({ block: "start", behavior: preferredScrollBehavior() });
        panel.focus({ preventScroll: true });
      }}>
        {children}<ArrowDown aria-hidden="true" data-icon="inline-end" />
      </Button>
    </div>
  );
}
