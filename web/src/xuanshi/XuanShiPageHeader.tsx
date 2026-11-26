import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { ChevronRight } from "lucide-react";

export function XuanShiPageHeader({ title, group, onHome, children }: {
  title: string;
  group: string;
  onHome?: () => void;
  children?: ReactNode;
}) {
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
