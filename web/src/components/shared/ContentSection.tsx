import type { ReactNode, Ref } from "react";
import { cn } from "../../design/cn";
import { SectionHeader } from "./SectionHeader";
import type { SharedBaseProps } from "./types";

export interface ContentSectionProps extends SharedBaseProps {
  title: string;
  description?: string;
  action?: ReactNode;
  children: ReactNode;
  sectionRef?: Ref<HTMLElement>;
  ariaLabel?: string;
  tabIndex?: number;
}

export function ContentSection({
  title,
  description,
  action,
  children,
  className = "",
  sectionRef,
  ariaLabel,
  tabIndex,
}: ContentSectionProps) {
  return (
    <section ref={sectionRef} aria-label={ariaLabel} tabIndex={tabIndex} className={cn("xy-section", className)}>
      <SectionHeader
        title={title}
        description={description}
        action={action}
        titleAs="h2"
        descriptionAs="p"
        className="xy-section-head items-end"
      />
      {children}
    </section>
  );
}
