import { Button as ShadcnButton } from "@/components/ui/button";
import { BrandMark } from "@/components/shared/BrandMark";
import type { MouseEvent } from "react";
import { browserCalculationAssets } from "../platform/browserCalculation";

export interface SiteFooterProps {
  onNavigate?: (page: string) => void;
  onOpenAbout?: (tab: "about" | "legal") => void;
  className?: string;
}

/**
 * Compact footer shared by content pages. Navigation uses real hash anchors so
 * it works without JS, while `onNavigate` lets the shell stay in control.
 */
export function SiteFooter({ onNavigate, onOpenAbout, className = "" }: SiteFooterProps) {
  const openAbout = (tab: "about" | "legal") => {
    if (onOpenAbout) {
      onOpenAbout(tab);
      return;
    }
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("xuanyu:open-about", { detail: tab }));
    }
  };

  const navigate = (event: MouseEvent<HTMLAnchorElement>, page: string) => {
    if (!onNavigate) return;
    event.preventDefault();
    onNavigate(page);
  };

  return (
    <footer className={`xy-footer ${className}`.trim()} role="contentinfo">
      <div className="xy-footer-inner">
        <div className="xy-footer-brand">
          <BrandMark />
          <span>玄语 · 以星为镜，知时而行</span>
        </div>
        <nav className="xy-footer-links" aria-label="页脚">
          <a href="#astrodata" onClick={(event) => navigate(event, "astrodata")}>
            名人星盘数据库
          </a>
          <a href="#xuanshi" onClick={(event) => navigate(event, "xuanshi")}>
            中国玄学史
          </a>
          <a href="#dianji" onClick={(event) => navigate(event, "dianji")}>
            典籍书库
          </a>
          <a href="#verify" onClick={(event) => navigate(event, "verify")}>
            命题验证
          </a>
          <ShadcnButton unstyled type="button" onClick={() => openAbout("about")}>
            关于玄语
          </ShadcnButton>
          <ShadcnButton unstyled type="button" onClick={() => openAbout("legal")}>
            隐私与条款
          </ShadcnButton>
          {browserCalculationAssets?.sourceUrl && <a href={browserCalculationAssets.sourceUrl}>下载此版本源码</a>}
        </nav>
        <p className="xy-footer-meta xy-telemetry-num">© {new Date().getFullYear()} 玄语</p>
      </div>
    </footer>
  );
}
