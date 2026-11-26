import type { ReactNode } from "react";
import { cn } from "../../design/cn";
import { DIVIDER_B, OVERLAY_BODY, OVERLAY_FOOT } from "./surfaces";

/**
 * 弹层三段式外壳：页眉（标题 + 关闭）/ 正文滚动区 / 页脚。
 *
 * 适用场景：任何「标题 + 内容 + 底部按钮」的浮层。此前这套结构在 XQModal、
 * XQSheet、XQDrawer（移动端与桌面端各一支）里重复了四遍，间距与分隔线已出现
 * 漂移；统一收到这里。两档外观：
 *
 * - variant="overlay"（默认）：输出 `.xy-overlay-head / -body / -foot` 三个规范类，
 *   视觉与「移动端对话框转底部抽屉」由 styles/v2/components.css 控制，
 *   且**不额外包一层 div**，DOM 与改造前逐节点一致，布局零风险。
 * - variant="plain"：输出 Tailwind 令牌类，供 XQDrawer 这类自带布局的浮层用。
 *
 * 关闭按钮不在这里实现——它要由 DialogClose / DrawerClose 提供行为，
 * 因此作为 `close` 节点传入（调用方负责 aria-label）。
 */
export type OverlayChromeVariant = "overlay" | "plain";

export interface OverlayShellProps {
  variant?: OverlayChromeVariant;
  /** 页眉标题节点。传 DialogTitle / DrawerTitle 以保住无障碍标题关联。 */
  title?: ReactNode;
  /** 右上角关闭控件（Button，或用 render 包装过的 DialogClose / DrawerClose）。 */
  close?: ReactNode;
  /** 页脚内容；为空则不渲染页脚。 */
  footer?: ReactNode;
  children: ReactNode;
  headClassName?: string;
  bodyClassName?: string;
  footerClassName?: string;
}

const CHROME = {
  overlay: {
    head: "xy-overlay-head",
    body: "xy-overlay-body",
    foot: "xy-overlay-foot",
  },
  plain: {
    head: cn("flex items-center justify-between px-5 py-3", DIVIDER_B),
    body: OVERLAY_BODY,
    foot: OVERLAY_FOOT,
  },
} as const;

export function OverlayShell({
  variant = "overlay",
  title,
  close,
  footer,
  children,
  headClassName = "",
  bodyClassName = "",
  footerClassName = "",
}: OverlayShellProps) {
  const chrome = CHROME[variant];
  const head = (
    <header className={cn(chrome.head, headClassName)}>
      {title}
      {close}
    </header>
  );
  const body = <div className={cn(chrome.body, bodyClassName)}>{children}</div>;
  const foot = footer ? <footer className={cn(chrome.foot, footerClassName)}>{footer}</footer> : null;

  // overlay 档不包外层节点：.xy-dialog/.xy-sheet 是 flex 容器，
  // header / body / footer 必须是它的直接子元素才能正确分配高度。
  if (variant === "overlay") {
    return (
      <>
        {head}
        {body}
        {foot}
      </>
    );
  }

  // plain 档在无标题也无关闭按钮时不渲染页眉，避免留下一条空的分隔线。
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {title || close ? head : null}
      {body}
      {foot}
    </div>
  );
}
