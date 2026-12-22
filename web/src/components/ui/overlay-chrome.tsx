import { useRef, type ReactNode } from "react"
import { cn } from "@/design/cn"
import { DIVIDER_B, OVERLAY_BODY, OVERLAY_FOOT } from "@/components/shared/surfaces"

export type OverlayChromeVariant = "overlay" | "plain"

export interface OverlayShellProps {
  variant?: OverlayChromeVariant
  /** 页眉标题节点。传 DialogTitle / DrawerTitle 以保住无障碍标题关联。 */
  title?: ReactNode
  /** 可选副标题或 Peek 摘要行，紧随标题渲染于页眉主区。 */
  subtitle?: ReactNode
  /** 可选吸顶二级工具条，固定在页眉下方不随正文滚动。 */
  subHeader?: ReactNode
  /** 右上角关闭控件（Button，或用 render 包装过的 DialogClose / DrawerClose）。 */
  close?: ReactNode
  /** 页脚内容；为空则不渲染页脚。 */
  footer?: ReactNode
  children: ReactNode
  headClassName?: string
  bodyClassName?: string
  footerClassName?: string
  /** Reserve swipe dismissal for an external handle, or yield body swipe only at scrollTop <= 0. */
  ignoreDrawerSwipe?: boolean | "body-scroll-handoff"
  /** 隐藏默认页眉（调用方自绘融合命令栏时使用，仍可由上层保留 sr-only DialogTitle）。 */
  hideHeader?: boolean
}

function hasScrolledContainer(target: EventTarget | null, boundary: HTMLElement | null): boolean {
  let node: Node | null = target instanceof Node ? target : null
  while (node) {
    if (node instanceof HTMLElement) {
      const canScroll = node.scrollHeight === 0 || node.scrollHeight > node.clientHeight
      if (canScroll && node.scrollTop > 0) return true
    }
    if (node === boundary) break
    node = node.parentNode
  }
  return false
}

const CHROME = {
  overlay: {
    head: "xy-overlay-head",
    body: "xy-overlay-body overscroll-contain",
    foot: "xy-overlay-foot",
  },
  plain: {
    head: cn("xy-overlay-plain-head flex items-center justify-between px-5 py-3", DIVIDER_B),
    body: cn(OVERLAY_BODY, "overscroll-contain"),
    foot: cn("xy-overlay-plain-foot", OVERLAY_FOOT),
  },
} as const

export function OverlayShell({
  variant = "overlay",
  title,
  subtitle,
  subHeader,
  close,
  footer,
  children,
  headClassName = "",
  bodyClassName = "",
  footerClassName = "",
  ignoreDrawerSwipe = false,
  hideHeader = false,
}: OverlayShellProps) {
  const chrome = CHROME[variant]
  const bodyRef = useRef<HTMLDivElement>(null)
  const swipeGuardRef = useRef(false)
  const lockAllSwipe = ignoreDrawerSwipe === true
  const scrollHandoff = ignoreDrawerSwipe === "body-scroll-handoff"
  const scrollOnly = lockAllSwipe ? { "data-base-ui-swipe-ignore": "" } : undefined
  const footSwipeIgnore = lockAllSwipe || scrollHandoff ? { "data-base-ui-swipe-ignore": "" } : undefined

  const beginSwipeCheck = (target: EventTarget | null) => {
    const bodyEl = bodyRef.current
    if (!scrollHandoff || !bodyEl) return
    if (hasScrolledContainer(target, bodyEl)) {
      swipeGuardRef.current = true
      bodyEl.setAttribute("data-base-ui-swipe-ignore", "")
    } else if (swipeGuardRef.current) {
      swipeGuardRef.current = false
      bodyEl.removeAttribute("data-base-ui-swipe-ignore")
    }
  }

  const endSwipeCheck = () => {
    if (!swipeGuardRef.current) return
    swipeGuardRef.current = false
    bodyRef.current?.removeAttribute("data-base-ui-swipe-ignore")
  }

  const titleNode = subtitle ? (
    <div className="xy-overlay-head-copy">
      {title}
      <div className="xy-overlay-subtitle">{subtitle}</div>
    </div>
  ) : (
    title
  )

  const head = (
    <header className={cn(chrome.head, headClassName)} {...scrollOnly}>
      {titleNode}
      {close}
    </header>
  )
  const body = (
    <div
      ref={bodyRef}
      className={cn(chrome.body, bodyClassName)}
      {...scrollOnly}
      onTouchStartCapture={scrollHandoff ? (event) => beginSwipeCheck(event.target) : undefined}
      onPointerDownCapture={scrollHandoff ? (event) => beginSwipeCheck(event.target) : undefined}
      onTouchEndCapture={scrollHandoff ? endSwipeCheck : undefined}
      onTouchCancelCapture={scrollHandoff ? endSwipeCheck : undefined}
      onPointerUpCapture={scrollHandoff ? endSwipeCheck : undefined}
      onPointerCancelCapture={scrollHandoff ? endSwipeCheck : undefined}
    >
      {children}
    </div>
  )
  const foot = footer ? (
    <footer className={cn(chrome.foot, footerClassName)} {...footSwipeIgnore}>
      {footer}
    </footer>
  ) : null

  if (variant === "overlay") {
    return (
      <>
        {hideHeader ? null : head}
        {subHeader ?? null}
        {body}
        {foot}
      </>
    )
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {!hideHeader && (title || subtitle || close) ? head : null}
      {subHeader ?? null}
      {body}
      {foot}
    </div>
  )
}

export const OverlayChrome = OverlayShell
