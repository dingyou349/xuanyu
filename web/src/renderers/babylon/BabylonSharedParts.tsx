import { createContext, useContext, type ComponentPropsWithoutRef, type ReactNode } from "react";
import { createPortal } from "react-dom";

export const BabylonDetailsTarget = createContext<HTMLElement | null>(null);

export function BabylonDetails({ asDiv = false, ...props }: ComponentPropsWithoutRef<"aside"> & { asDiv?: boolean }) {
  const target = useContext(BabylonDetailsTarget);
  const content = asDiv ? <div {...props} /> : <aside {...props} />;
  return target ? createPortal(content, target) : content;
}

export function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div style={{ display: "grid", gap: 4 }}>
      <div className="babylon-block-title" style={{ fontSize: 13, fontWeight: 600 }}>{title}</div>
      {children}
    </div>
  );
}

export function Caveat({ children }: { children: ReactNode }) {
  return (
    <div className="babylon-caveat" style={{ fontSize: 11.5, lineHeight: 1.7, opacity: 0.72 }}>
      {children}
    </div>
  );
}
