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
    <div className={`section-heading section-heading--${align}`} data-section={eyebrow}>
      <div className="section-heading__copy">
        <div className="section-heading__title-row">
          <h2>{title}</h2>
          {index ? <span className="section-heading__index">{index}</span> : null}
        </div>
        {lead ? <p className="section-heading__lead">{lead}</p> : null}
      </div>
      {action ? <div className="section-heading__action">{action}</div> : null}
    </div>
  );
}
