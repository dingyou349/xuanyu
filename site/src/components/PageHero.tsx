import type { ReactNode } from "react";
import { RuleMark } from "./Ornaments";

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
    <header className={`page-hero${compact ? " page-hero--compact" : ""}`}>
      <div className="page-hero__meta">
        <span className="eyebrow">{eyebrow}</span>
        {index ? <span className="page-hero__index">{index}</span> : null}
      </div>
      <div className="page-hero__grid">
        <h1>
          {title.split("，").map((part, index, parts) => (
            <span className="page-hero__title-line" key={`${part}-${index}`}>
              {part}
              {index < parts.length - 1 ? "，" : ""}
            </span>
          ))}
        </h1>
        <div className="page-hero__support">
          <p>{lead}</p>
          {children}
        </div>
      </div>
      <RuleMark />
    </header>
  );
}
