import { useEffect, useLayoutEffect, useRef, type RefObject } from "react";
import { RESPONSIVE_QUERIES } from "../design/breakpoints";
import { IOS_SMOOTH_SPRING, IOS_SNAPPY_SPRING, REDUCED_MOTION } from "../design/motion";
import {
  createInterruptibleScalar,
  readCurrentTranslate,
  type InterruptibleScalarController,
} from "../design/interruptibleMotion";
import { consumeViewTransitionRetarget } from "../design/viewTransition";
import { useMediaQuery } from "./useMediaQuery";

export type PageMotionMode = "push" | "pop" | "tab" | "panel";

function initialOffsetFor(
  mode: PageMotionMode,
  compact: boolean,
  vtRetarget: string | undefined,
): { offsetX: number; baseOpacity: number; minScale: number } {
  if (vtRetarget === "push" || (compact && mode === "push")) {
    return { offsetX: 34, baseOpacity: 0.9, minScale: 0.992 };
  }
  if (vtRetarget === "pop" || (compact && mode === "pop")) {
    return { offsetX: -22, baseOpacity: 0.88, minScale: 0.968 };
  }
  if (vtRetarget === "tab-forward") {
    return { offsetX: 22, baseOpacity: 0.88, minScale: 1 };
  }
  if (vtRetarget === "tab-backward") {
    return { offsetX: -22, baseOpacity: 0.88, minScale: 1 };
  }
  if (vtRetarget === "route" || vtRetarget === "technique-swap") {
    return { offsetX: 0, baseOpacity: 0.86, minScale: 0.992 };
  }
  if (compact && mode === "tab") {
    return { offsetX: 0, baseOpacity: 0.84, minScale: 1 };
  }
  return { offsetX: 0, baseOpacity: 0.82, minScale: 1 };
}

/**
 * 统一可打断页面与视图切换微动效：
 * - 单次正常导航由原生 View Transition 驱动；当发生快速路由连切时自动消费 `vtRetarget` 接力连续弹簧重定位；
 * - 连续快切 `viewKey` 时从当前在途偏移与速度平滑折返归零，零闪白、零位置跳变；
 * - 严格尊重 `prefers-reduced-motion: reduce`。
 */
export function usePageMotion(
  ref: RefObject<HTMLElement | null>,
  viewKey: string,
  mode: PageMotionMode = "panel",
) {
  const previous = useRef(viewKey);
  const reduced = useMediaQuery(REDUCED_MOTION);
  const compact = useMediaQuery(RESPONSIVE_QUERIES.shellCompact);
  const controllerRef = useRef<InterruptibleScalarController | null>(null);
  if (!controllerRef.current) {
    controllerRef.current = createInterruptibleScalar(0);
  }

  useEffect(() => {
    const controller = controllerRef.current;
    return () => {
      controller?.dispose();
    };
  }, []);

  useLayoutEffect(() => {
    const changed = previous.current !== viewKey;
    previous.current = viewKey;
    const element = ref.current;
    const controller = controllerRef.current;
    if (!element || !controller || !changed || reduced) return;
    if (typeof document !== "undefined" && document.documentElement.dataset.vtActive === "true") {
      return;
    }

    const vtRetarget = consumeViewTransitionRetarget();
    const { offsetX, baseOpacity, minScale } = initialOffsetFor(mode, compact, vtRetarget);

    // 捕获正在飞行的位移与速度：同向轻叠续滑，反向自然拐弯抵消，绝不硬重置为 0
    const live = controller.isAnimating()
      ? controller.grab()
      : { value: readCurrentTranslate(element).x, velocity: 0 };

    const startX =
      offsetX === 0
        ? live.value * 0.4
        : Math.max(-48, Math.min(48, live.value * 0.45 + offsetX));

    element.dataset.pageMotion = mode;
    const reset = () => {
      element.style.removeProperty("opacity");
      element.style.removeProperty("transform");
      delete element.dataset.pageMotion;
    };

    if (typeof element.animate !== "function") {
      reset();
      return;
    }

    const spring = mode === "push" || mode === "pop" ? IOS_SMOOTH_SPRING : IOS_SNAPPY_SPRING;
    const span = Math.max(1, Math.abs(startX));
    const useSpatial = Math.abs(startX) >= 0.5;

    if (useSpatial) {
      controller.drive(startX, live.velocity);
      controller.animateTo(0, {
        velocity: live.velocity,
        spring,
        reduced: false,
        element,
        buildKeyframe: (x) => {
          const frac = Math.max(0, Math.min(1, Math.abs(x) / span));
          const scale = minScale + (1 - minScale) * (1 - frac);
          const opacity = baseOpacity + (1 - baseOpacity) * (1 - frac);
          return {
            opacity: opacity.toFixed(3),
            transform: `translate3d(${x.toFixed(2)}px, 0, 0) scale(${scale.toFixed(4)})`,
          };
        },
        onComplete: reset,
      });
      return;
    }

    // 纯微渐显 / 轻缩放模式（panel / tab）：复用同一控制器保证连续快切不叠加多个 WAAPI
    controller.snap(1);
    controller.animateTo(0, {
      spring: IOS_SNAPPY_SPRING,
      reduced: false,
      element,
      buildKeyframe: (frac) => {
        const clamped = Math.max(0, Math.min(1, frac));
        const opacity = baseOpacity + (1 - baseOpacity) * (1 - clamped);
        if (minScale < 1) {
          const scale = minScale + (1 - minScale) * (1 - clamped);
          return { opacity: opacity.toFixed(3), transform: `scale(${scale.toFixed(4)})` };
        }
        return { opacity: opacity.toFixed(3) };
      },
      onComplete: reset,
    });
  }, [ref, viewKey, mode, compact, reduced]);
}
