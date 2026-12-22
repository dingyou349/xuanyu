import { BookOpen, ChevronRight, Database, FlaskConical, ScrollText } from "lucide-react";
import { Button as ShadcnButton } from "@/components/ui/button";
import { BrandMark } from "@/components/shared/BrandMark";
import type { MouseEvent } from "react";
import { browserCalculationAssets } from "../platform/browserCalculation";

export interface SiteFooterProps {
  onNavigate?: (page: string) => void;
  onOpenAbout?: (tab: "about" | "legal") => void;
  className?: string;
}

const FOOTER_RESOURCES = [
  { page: "/lidian/astrodata", href: "/lidian/astrodata", label: "名人星盘数据库", icon: Database },
  { page: "/xuanshi", href: "/xuanshi", label: "中国玄学史", icon: ScrollText },
  { page: "/dianji", href: "/dianji", label: "典籍书库", icon: BookOpen },
  { page: "/lidian/verify", href: "/lidian/verify", label: "命题验证", icon: FlaskConical },
] as const;

/**
 * Unified footer shared by content pages:
 * - Mobile & tablet (<1024px): brand row + 2x2/4x1 resource card grid + single-row legal & copyright bar.
 * - Desktop (>=1024px): compact single-row brand, inline archive links, and right-aligned legal & copyright.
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
          <span className="xy-footer-tagline">玄语 · 以星为镜，知时而行</span>
        </div>

        <nav className="xy-footer-links" aria-label="页脚">
          <div className="xy-footer-resource-grid">
            {FOOTER_RESOURCES.map(({ page, href, label, icon: ResourceIcon }) => (
              <a
                key={page}
                href={href}
                className="xy-footer-resource-card"
                onClick={(event) => navigate(event, page)}
              >
                <span className="xy-footer-resource-icon" aria-hidden="true">
                  <ResourceIcon className="size-3.5" />
                </span>
                <span className="xy-footer-resource-label">{label}</span>
                <ChevronRight className="xy-footer-resource-arrow size-3.5" aria-hidden="true" />
              </a>
            ))}
          </div>
        </nav>

        <div className="xy-footer-bottom">
          <div className="xy-footer-legal" role="group" aria-label="关于与条款">
            <ShadcnButton
              unstyled
              type="button"
              className="xy-footer-legal-btn"
              onClick={() => openAbout("about")}
            >
              关于玄语
            </ShadcnButton>
            <span className="xy-footer-dot" aria-hidden="true">·</span>
            <ShadcnButton
              unstyled
              type="button"
              className="xy-footer-legal-btn"
              onClick={() => openAbout("legal")}
            >
              隐私与条款
            </ShadcnButton>
            {browserCalculationAssets?.sourceUrl && (
              <>
                <span className="xy-footer-dot" aria-hidden="true">·</span>
                <a className="xy-footer-legal-link" href={browserCalculationAssets.sourceUrl}>
                  下载此版本源码
                </a>
              </>
            )}
          </div>
          <p className="xy-footer-meta xy-telemetry-num">© {new Date().getFullYear()} 玄语</p>
        </div>
      </div>
    </footer>
  );
}
