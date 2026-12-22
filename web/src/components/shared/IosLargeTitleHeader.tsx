import { useEffect, type ReactNode } from "react";
import { RESPONSIVE_QUERIES } from "../../design/breakpoints";
import { useMediaQuery } from "../../hooks/useMediaQuery";
import styles from "./ios-large-title.module.css";

let activeLargeTitleCount = 0;

function acquireLargeTitleFlag(): void {
  if (typeof document === "undefined") return;
  activeLargeTitleCount += 1;
  document.documentElement.dataset.iosLargeTitle = "true";
}

function releaseLargeTitleFlag(): void {
  if (typeof document === "undefined") return;
  activeLargeTitleCount = Math.max(0, activeLargeTitleCount - 1);
  if (activeLargeTitleCount === 0) {
    delete document.documentElement.dataset.iosLargeTitle;
  }
}

export interface IosLargeTitleHeaderProps {
  title: string;
  subtitle?: string;
  trailing?: ReactNode;
  className?: string;
  /** Semantic tag; default `"div"` with `aria-hidden` when page already renders an accessible `<h1>`. */
  as?: "h1" | "div";
}

/**
 * iOS 27 连续滚动折叠大标题：
 * - 仅在 `< 840px`（手机与竖向折叠屏）激活并向 `:root` 宣告 `data-ios-large-title="true"`；
 * - 随 `--xy-mobile-scroll-p`（0 → 44px）平滑缩放淡出，同时顶栏中央标题反向跨淡浮现。
 */
export function IosLargeTitleHeader({
  title,
  subtitle,
  trailing,
  className = "",
  as = "div",
}: IosLargeTitleHeaderProps) {
  const isCompactTitleBand = useMediaQuery(RESPONSIVE_QUERIES.foldExpandedDown, false, { widthFallback: true });

  useEffect(() => {
    if (!isCompactTitleBand) return;
    acquireLargeTitleFlag();
    return () => releaseLargeTitleFlag();
  }, [isCompactTitleBand]);

  if (!isCompactTitleBand) return null;

  const TitleTag = as;
  return (
    <div
      className={`${styles.root}${className ? ` ${className}` : ""}`}
      data-ios-large-title-bar="true"
      aria-hidden={as === "div" ? true : undefined}
    >
      <TitleTag className={styles.title}>{title}</TitleTag>
      {trailing ? (
        <div className={styles.action}>{trailing}</div>
      ) : subtitle ? (
        <span className={styles.subtitle}>{subtitle}</span>
      ) : null}
    </div>
  );
}
