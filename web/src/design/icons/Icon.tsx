import type { ReactNode, SVGProps } from "react";
import { domainIconPaths } from "./domainPaths";
import { uiIconPaths } from "./uiPaths";

/**
 * 图标语法（全站统一）
 * ---------------------------------------------------------------
 * 网格：24 × 24，图形收在 3–21 的安全区内，视觉重心居中。
 * 线：单一 1.5px 描边、圆头圆角、不留填充块，颜色一律取 currentColor。
 * 骨架：只用直线、正圆弧与 45° 对角线，避免自由曲线与碎线，
 *       使整套图标在 16–22px 下仍保持同一「线描」气质。
 * 东方气质只落在少数语义图标上（推演盘、星图、罗盘、历法刻度），
 * 其余保持通用可读，不为风格牺牲识别度。
 */
const paths: Record<string, ReactNode> = {
  ...uiIconPaths,
  ...domainIconPaths,
};

export type IconName = keyof typeof paths;

export function Icon({
  name,
  size = 20,
  label,
  ...props
}: SVGProps<SVGSVGElement> & { name: IconName; size?: number; label?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      {...props}
    >
      {paths[name]}
    </svg>
  );
}
