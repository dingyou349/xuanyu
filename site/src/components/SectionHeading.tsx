import type { ReactNode } from "react";

interface Props {
  eyebrow: string;
  title: string;
  lead?: string;
  index?: string;
  action?: ReactNode;
  align?: "left" | "split";
}

export function SectionHeading({ eyebrow, title, lead, index, action, align = "split" }: Props) {
  return (
    <div className={`section-heading section-heading--${align}`}>
      <div className="section-heading__meta">
        <span className="eyebrow">{eyebrow}</span>
        {index ? <span className="section-heading__index">{index}</span> : null}
      </div>
      <div className="section-heading__grid">
        <h2>{title}</h2>
        {lead ? <p>{lead}</p> : null}
      </div>
      {action ? <div className="section-heading__action">{action}</div> : null}
    </div>
  );
}
