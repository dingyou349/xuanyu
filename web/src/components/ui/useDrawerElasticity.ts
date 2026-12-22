import * as React from "react"
import { IOS_SHEET_SPRING, REDUCED_MOTION } from "@/design/motion"
import {
  createInterruptibleScalar,
  GestureVelocityTracker,
  type InterruptibleScalarController,
} from "@/design/interruptibleMotion"

const SHEET_FAST_DISMISS_VELOCITY = 0.72
const SHEET_FAST_EXPAND_VELOCITY = -0.65
const SHEET_MAX_OVERPULL_PX = 36

export function rubberBandPull(distance: number, maxStretch = SHEET_MAX_OVERPULL_PX): number {
  if (distance <= 0) return 0
  return maxStretch * (1 - 1 / (1 + distance / (maxStretch * 1.8)))
}

function hasScrolledInnerAncestor(target: EventTarget | null, boundary: HTMLElement | null): boolean {
  let node = target instanceof HTMLElement ? target : target instanceof Node ? target.parentElement : null
  while (node && node !== boundary) {
    if (node.scrollTop > 1 && node.scrollHeight > node.clientHeight + 2) return true
    node = node.parentElement
  }
  return false
}

export interface DrawerElasticityOptions {
  swipeDirection: "down" | "up" | "left" | "right"
  hasSnapPoints: boolean
  isAtTopSnap: boolean
  popupElRef: React.RefObject<HTMLDivElement | null>
  requestClose: () => void
  requestTopSnap: () => void
}

/**
 * 原生 iOS 27 底部 Sheet 自由弹性与速度越档引擎：
 * - 顶档继续上拉提供阻尼橡皮筋过拉（`--xy-sheet-overpull`），松手带速度弹簧回弹；
 * - 高速向下猛甩可跨档直接关闭，高速向上猛甩直达最高档；
 * - 下拉拖拽同步实时驱动根画布 `--xy-sheet-depth` 景深联动，支持半途抓停。
 */
export function useDrawerElasticity({
  swipeDirection,
  hasSnapPoints,
  isAtTopSnap,
  popupElRef,
  requestClose,
  requestTopSnap,
}: DrawerElasticityOptions) {
  const dragStartYRef = React.useRef<number | null>(null)
  const lastDyRef = React.useRef(0)
  const dragBaseDepthRef = React.useRef(1)
  const dragBaseOverpullRef = React.useRef(0)
  const depthCtrlRef = React.useRef<InterruptibleScalarController | null>(null)
  const overpullCtrlRef = React.useRef<InterruptibleScalarController | null>(null)
  const depthVelRef = React.useRef<GestureVelocityTracker | null>(null)
  if (!depthCtrlRef.current) depthCtrlRef.current = createInterruptibleScalar(1)
  if (!overpullCtrlRef.current) overpullCtrlRef.current = createInterruptibleScalar(0)
  if (!depthVelRef.current) depthVelRef.current = new GestureVelocityTracker(110)

  const clearOverpull = React.useCallback(() => {
    overpullCtrlRef.current?.snap(0)
    const popup = popupElRef.current
    if (!popup) return
    delete popup.dataset.sheetOverpull
    popup.style.removeProperty("--xy-sheet-overpull")
  }, [popupElRef])

  const clearSheetDepth = React.useCallback(() => {
    dragStartYRef.current = null
    lastDyRef.current = 0
    depthCtrlRef.current?.snap(1)
    if (typeof document === "undefined") return
    document.documentElement.removeAttribute("data-sheet-swiping")
    document.documentElement.style.removeProperty("--xy-sheet-depth")
  }, [])

  const settleSheetGesture = React.useCallback((cancelled: boolean) => {
    const hadDrag = dragStartYRef.current !== null
    const dy = lastDyRef.current
    dragStartYRef.current = null
    lastDyRef.current = 0
    if (!hadDrag || typeof document === "undefined") return

    const now = performance.now()
    const velMs = depthVelRef.current?.velocityPxPerMs(now) ?? 0
    const velSec = velMs * 1000
    const reduced = window.matchMedia?.(REDUCED_MOTION).matches ?? false
    const popup = popupElRef.current

    const overpullCtrl = overpullCtrlRef.current
    if (overpullCtrl && Math.abs(overpullCtrl.getValue()) > 0.4) {
      if (reduced || !popup) {
        clearOverpull()
      } else {
        overpullCtrl.animateTo(0, {
          velocity: Math.max(-480, Math.min(480, velSec * 0.35)),
          spring: IOS_SHEET_SPRING,
          reduced: false,
          onUpdate: (v) => {
            if (!popupElRef.current?.isConnected) {
              clearOverpull()
              return
            }
            popupElRef.current.dataset.sheetOverpull = "true"
            popupElRef.current.style.setProperty("--xy-sheet-overpull", `${v.toFixed(2)}px`)
          },
          onComplete: clearOverpull,
        })
      }
    } else {
      clearOverpull()
    }

    if (!cancelled && swipeDirection === "down") {
      if (velMs >= SHEET_FAST_DISMISS_VELOCITY && dy >= 36) {
        requestClose()
      } else if (hasSnapPoints && !isAtTopSnap && velMs <= SHEET_FAST_EXPAND_VELOCITY && dy <= -32) {
        requestTopSnap()
      }
    }

    const ctrl = depthCtrlRef.current
    if (!ctrl) return
    const current = ctrl.getValue()
    if (reduced || current >= 0.995) {
      clearSheetDepth()
      return
    }
    const isEnding = Boolean(popup?.hasAttribute("data-ending-style"))
    const target = isEnding ? 0 : 1
    const h = Math.max(180, popup?.offsetHeight || 420)
    ctrl.animateTo(target, {
      velocity: -velSec / h,
      spring: IOS_SHEET_SPRING,
      reduced,
      onUpdate: (d) => {
        if (!popupElRef.current?.isConnected) {
          clearSheetDepth()
          return
        }
        if (popupElRef.current.hasAttribute("data-ending-style") && target === 1) {
          clearSheetDepth()
          return
        }
        const clamped = Math.max(0, Math.min(1, d))
        document.documentElement.setAttribute("data-sheet-swiping", "true")
        document.documentElement.style.setProperty("--xy-sheet-depth", clamped.toFixed(3))
      },
      onComplete: clearSheetDepth,
    })
  }, [clearOverpull, clearSheetDepth, hasSnapPoints, isAtTopSnap, popupElRef, requestClose, requestTopSnap, swipeDirection])

  React.useEffect(() => {
    const onWinMove = (e: PointerEvent) => {
      if (swipeDirection !== "down" || dragStartYRef.current === null) return
      if (e.pointerType !== "touch" && e.buttons === 0) return
      const popup = popupElRef.current
      if (!popup) return
      if (hasScrolledInnerAncestor(e.target, popup)) {
        clearSheetDepth()
        clearOverpull()
        return
      }
      const dy = e.clientY - dragStartYRef.current
      lastDyRef.current = dy
      const now = performance.now()
      depthVelRef.current?.push(e.clientY, now)
      const h = Math.max(180, popup.offsetHeight || 420)

      if (dy > 6 || dragBaseDepthRef.current < 0.99) {
        if (Math.abs(overpullCtrlRef.current?.getValue() ?? 0) > 0.2) clearOverpull()
        const depth = Math.max(0, Math.min(1, dragBaseDepthRef.current - dy / h))
        depthCtrlRef.current?.drive(depth, -(depthVelRef.current?.velocityPxPerSec(now) ?? 0) / h)
        document.documentElement.setAttribute("data-sheet-swiping", "true")
        document.documentElement.style.setProperty("--xy-sheet-depth", depth.toFixed(3))
      } else if (dy < -4 && isAtTopSnap) {
        const pull = -rubberBandPull(-dy + dragBaseOverpullRef.current)
        overpullCtrlRef.current?.drive(pull)
        popup.dataset.sheetOverpull = "true"
        popup.style.setProperty("--xy-sheet-overpull", `${pull.toFixed(2)}px`)
      }
    }
    const onWinUp = () => settleSheetGesture(false)
    const onWinCancel = () => settleSheetGesture(true)
    window.addEventListener("pointermove", onWinMove, { passive: true })
    window.addEventListener("pointerup", onWinUp, { passive: true })
    window.addEventListener("pointercancel", onWinCancel, { passive: true })
    return () => {
      window.removeEventListener("pointermove", onWinMove)
      window.removeEventListener("pointerup", onWinUp)
      window.removeEventListener("pointercancel", onWinCancel)
    }
  }, [clearOverpull, clearSheetDepth, isAtTopSnap, popupElRef, settleSheetGesture, swipeDirection])

  React.useEffect(() => {
    const depthCtrl = depthCtrlRef.current
    const overpullCtrl = overpullCtrlRef.current
    return () => {
      depthCtrl?.dispose()
      overpullCtrl?.dispose()
      clearOverpull()
      clearSheetDepth()
    }
  }, [clearOverpull, clearSheetDepth])

  const onPopupPointerDown = React.useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (swipeDirection !== "down") return
      const onHandle = Boolean((e.target as HTMLElement | null)?.closest?.('[data-slot="drawer-swipe-handle"]'))
      if (onHandle || !hasScrolledInnerAncestor(e.target, popupElRef.current)) {
        const ctrl = depthCtrlRef.current
        const caught = ctrl?.isAnimating() ? ctrl.grab() : { value: ctrl?.getValue() ?? 1, velocity: 0 }
        const caughtPull = overpullCtrlRef.current?.isAnimating()
          ? overpullCtrlRef.current.grab().value
          : overpullCtrlRef.current?.getValue() ?? 0
        dragBaseDepthRef.current = Math.max(0, Math.min(1, caught.value))
        dragBaseOverpullRef.current = Math.max(0, -caughtPull)
        dragStartYRef.current = e.clientY
        lastDyRef.current = 0
        depthVelRef.current?.reset(e.clientY, performance.now())
      } else {
        dragStartYRef.current = null
      }
    },
    [popupElRef, swipeDirection],
  )

  return { onPopupPointerDown }
}
