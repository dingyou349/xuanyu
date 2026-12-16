import { Activity, useState, type ReactNode } from "react";

export function RetainedPage({ active, children }: { active: boolean; children: ReactNode }) {
  const [visited, setVisited] = useState(active);
  if (active && !visited) setVisited(true);
  return visited ? (
    <Activity mode={active ? "visible" : "hidden"}>
      <div
        className="xy-retained-page"
        data-retained-active={active ? "true" : "false"}
        style={{
          position: "relative",
          zIndex: active ? 2 : 0,
          isolation: "isolate",
          minHeight: "100%",
        }}
      >
        {children}
      </div>
    </Activity>
  ) : null;
}
