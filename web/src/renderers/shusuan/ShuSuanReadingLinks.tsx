import { useState } from "react";
import { preferredScrollBehavior } from "../../design/motion";

export function ShuSuanReadingLinks({ label, items }: {
  label: string;
  items: ReadonlyArray<{ id: string; label: string }>;
}) {
  const [activeId, setActiveId] = useState(items[0]?.id ?? "");

  return (
    <nav className="shusuan-reading-nav" aria-label={label}>
      <div className="shusuan-reading-pill-track">
        {items.map((item) => {
          const active = item.id === activeId;
          return (
            <button
              key={item.id}
              type="button"
              className="shusuan-reading-pill"
              aria-controls={item.id}
              aria-current={active ? "location" : undefined}
              onClick={() => {
                setActiveId(item.id);
                const section = document.getElementById(item.id);
                section?.focus({ preventScroll: true });
                section?.scrollIntoView?.({ block: "start", behavior: preferredScrollBehavior() });
              }}
            >
              {item.label}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
