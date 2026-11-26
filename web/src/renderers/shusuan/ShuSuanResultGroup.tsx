import type { ReactNode } from "react";
import { SectionHeader } from "@/components/shared/SectionHeader";

const gridClass = {
  reading: "nanji-entries",
  analysis: "nanji-entries shusuan-analysis-grid",
  period: "nanji-dayun",
} as const;

export function ShuSuanResultGroup({ title, kind = "reading", children }: {
  title: string;
  kind?: keyof typeof gridClass;
  children: ReactNode;
}) {
  return <section className="shusuan-result-group" aria-label={title}>
    <SectionHeader title={title} titleAs="h3" />
    <div className={gridClass[kind]}>{children}</div>
  </section>;
}
