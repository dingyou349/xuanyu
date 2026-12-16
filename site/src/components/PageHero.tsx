import type { ReactNode } from "react";

interface Props {
  eyebrow: string;
  title: string;
  lead: string;
  index?: string;
  children?: ReactNode;
  compact?: boolean;
}

export function PageHero({ eyebrow, title, lead, index, children, compact = false }: Props) {
  return (
    <header className={`page-hero${compact ? " page-hero--compact" : ""}`} aria-label={eyebrow}>
      <div className="page-hero__heading">
        <h1>{title}</h1>
        {index ? <span className="page-hero__index">{index}</span> : null}
      </div>
      <p className="page-hero__lead">{lead}</p>
      {children ? <div className="page-hero__meta-slot">{children}</div> : null}
    </header>
  );
}
