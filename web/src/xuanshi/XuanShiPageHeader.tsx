import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { ChevronRight } from "lucide-react";
import { useXuanShiMobile } from "./XuanShiMobileShell";

export function XuanShiPageHeader({ title, group, onHome, children }: {
  title: string;
  group: string;
  onHome?: () => void;
  children?: ReactNode;
}) {
  const { compactHeader } = useXuanShiMobile();

  if (compactHeader) {
    if (!children) return null;
    return (
      <div className="xy-xs-m-summary-bar" role="status" aria-label={title} data-testid="xuanshi-compact-header">
        <span>{children}</span>
      </div>
    );
  }

  return (
    <header className="xuanshi-page-header">
      <div className="xuanshi-page-path">
        {onHome ? <Button variant="ghost" size="xs" type="button" onClick={onHome}>首页</Button> : <span>首页</span>}
        <ChevronRight aria-hidden="true" />
        <span>{group}</span>
      </div>
      <h1 className="xuanshi-display is-hero">{title}</h1>
      {children && <p className="xuanshi-section-sub">{children}</p>}
    </header>
  );
}
