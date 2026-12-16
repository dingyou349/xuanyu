import type { CSSProperties, ReactNode } from "react";
import { useThemeMode } from "../../theme";
import { ObsidianPlate } from "../PointerSheen";

/**
 * 渐进增强区块容器：默认静止态恒为 opacity: 1，避免 SSR/无障碍首帧隐藏；
 * 在支持 CSS Scroll-Driven Animations 的现代浏览器里柔和浮现。
 */
export function Reveal({
  children,
  className,
  style,
}: {
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <div className={className ? `xy-reveal ${className}` : "xy-reveal"} style={style}>
      {children}
    </div>
  );
}

/** 实景截图双态硬件展框：随当前主题切换暗室 / 素白实拍图，显式宽高防 CLS。 */
export function RevealShot({
  srcInk,
  srcPaper,
  alt,
  label,
  caption,
  width,
  height,
  className,
  hint,
  priority = false,
}: {
  srcInk: string;
  srcPaper: string;
  alt: string;
  label: string;
  caption: string;
  width: number;
  height: number;
  className?: string;
  hint?: string;
  priority?: boolean;
}) {
  const { resolved } = useThemeMode();
  return (
    <figure className={`xy-shot xy-reveal ${className ?? ""}`.trim()}>
      <ObsidianPlate className="xy-shot__frame">
        <span className="xy-dual-shot">
          <img
            src={srcInk}
            alt={alt}
            width={width}
            height={height}
            hidden={resolved !== "ink"}
            loading={priority ? undefined : "lazy"}
            fetchPriority={priority ? "high" : undefined}
            decoding="async"
          />
          <img
            src={srcPaper}
            alt={alt}
            width={width}
            height={height}
            hidden={resolved !== "paper"}
            loading={priority ? undefined : "lazy"}
            decoding="async"
          />
        </span>
      </ObsidianPlate>
      <figcaption className="xy-shot__caption">
        <span className="xy-shot__label">{label}</span>
        <span>{caption}</span>
        {hint ? <span className="xy-shot__swipe">{hint}</span> : null}
      </figcaption>
    </figure>
  );
}

/** Apple Keynote 雕塑感数字指标：直接呈现真实定值，使用等宽数字对齐。 */
export function Counter({
  value,
  unit,
  label,
  locale = "zh",
}: {
  value: number;
  unit?: string;
  label?: string;
  locale?: "zh" | "en";
}) {
  return (
    <span className="xy-stat">
      <span className="xy-stat__value xy-gold-display">
        {value.toLocaleString(locale === "zh" ? "zh-CN" : "en-US")}
        {unit ? <span className="xy-stat__unit">{unit}</span> : null}
      </span>
      {label ? <span className="xy-stat__label">{label}</span> : null}
    </span>
  );
}
