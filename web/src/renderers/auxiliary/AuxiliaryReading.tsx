import type { ReactNode } from "react";
import { SectionHeader } from "@/components/shared/SectionHeader";
import { Card, CardContent } from "@/components/ui/card";

const prose = "text-[15px] leading-[1.75] font-normal text-xy-text";

export const auxiliaryReading = {
  page: "mx-auto w-full max-w-6xl space-y-4 p-2 text-xy-text sm:p-4",
  columns: "grid grid-cols-[repeat(auto-fit,minmax(min(100%,22rem),1fr))] items-start gap-4",
  card: "min-w-0 gap-0 bg-xy-surface py-0 sm:[--card-spacing:--spacing(5)]",
  header: "border-b border-xy-border bg-xy-surface-raised px-(--card-spacing) py-3",
  subheading: "border-b border-xy-border pb-1.5 text-sm font-semibold text-xy-accent",
  list: `list-disc space-y-2.5 ps-5 ${prose}`,
  item: "wrap-anywhere ps-0.5 marker:text-xy-accent",
  feedback: "text-sm text-xy-text-secondary",
  prose,
};

export function AuxiliaryReadingCard({ title, description, children }: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <Card as="section" aria-label={title} variant="default" className={auxiliaryReading.card}>
      <SectionHeader
        titleAs="h2"
        title={title}
        titleClassName="font-[family-name:var(--xy-font-display)] text-lg leading-snug text-balance"
        description={description}
        descriptionAs="p"
        descriptionClassName="text-xy-text-secondary"
        className={auxiliaryReading.header}
      />
      <CardContent className="space-y-4 py-4">{children}</CardContent>
    </Card>
  );
}
