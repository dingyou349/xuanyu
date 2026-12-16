import { Button } from "@/components/ui/button";
import { preferredScrollBehavior } from "../../design/motion";

export function ShuSuanReadingLinks({ label, items }: {
  label: string;
  items: ReadonlyArray<{ id: string; label: string }>;
}) {
  return <nav className="shusuan-reading-nav" aria-label={label}>
    {items.map((item) => <Button key={item.id} size="sm" variant="outline" type="button" aria-controls={item.id}
      onClick={() => {
        const section = document.getElementById(item.id);
        section?.focus({ preventScroll: true });
        section?.scrollIntoView?.({ block: "start", behavior: preferredScrollBehavior() });
      }}>{item.label}</Button>)}
  </nav>;
}
