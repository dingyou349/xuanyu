import type { ReactNode } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { SectionHeader } from "@/components/shared/SectionHeader";
import { cn } from "@/design/cn";

/** Standard heading and body spacing for cards in a workbench inspector. */
export function InspectorSection({ title, label = title, description, action, className, children }: {
  title: string;
  label?: string;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Card as="section" size="sm" className={cn("min-w-0 gap-0 py-0 wrap-anywhere", className)} aria-label={label}>
      <SectionHeader
        title={title}
        titleAs="h5"
        description={description}
        action={action}
        className="border-b border-xy-hairline bg-transparent px-3 py-2"
      />
      <CardContent className="grid min-w-0 gap-2 py-2.5">{children}</CardContent>
    </Card>
  );
}
