import { Button } from "@/components/ui/button";
import { Icon } from "@/design/icons";
import type { ReactNode } from "react";
import { cn } from "../../design/cn";

export interface PageHeaderProps {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: ReactNode;
  onBack?: () => void;
  className?: string;
}

export function PageHeader({ eyebrow, title, description, actions, onBack, className = "" }: PageHeaderProps) {
  return (
    <header className={cn("xy-page-header", className)}>
      {onBack && (
        <Button onClick={onBack} variant="ghost" size="icon" aria-label="返回" title="返回" type="button">
          <Icon name="back" size={20} />
        </Button>
      )}
      <div className="xy-page-header-copy">
        {eyebrow && <span className="xy-eyebrow">{eyebrow}</span>}
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {actions && <div className="xy-page-header-actions">{actions}</div>}
    </header>
  );
}
