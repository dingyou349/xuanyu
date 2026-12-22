import * as React from "react";
import { Switch as SwitchPrimitive } from "@base-ui/react/switch";
import { m } from "motion/react";
import { cn } from "@/design/cn";
import { LIQUID_X_SPRING, LIQUID_Y_SPRING, PRESS_SPRING, toMotionSpring } from "@/design/motion";
import { haptic } from "@/mobile/mobileHaptics";
import { controlCoarseHit, controlFocus } from "./control-classes";

const DRAG_INTENT_PX = 4;

/**
 * Apple Liquid Switch ("翻过去"):
 * Recessed capsule track + spring-driven thumb with horizontal drag tracking,
 * midpoint haptic snap, anisotropic liquid pill stretch, and clean native click/keyboard parity.
 */
function Switch({
  className,
  size = "default",
  unstyled = false,
  checked,
  defaultChecked,
  onCheckedChange,
  disabled,
  ...props
}: SwitchPrimitive.Root.Props & { size?: "sm" | "default"; unstyled?: boolean }) {
  const small = size === "sm";
  const isControlled = checked !== undefined;
  const [uncontrolledChecked, setUncontrolledChecked] = React.useState(Boolean(defaultChecked));
  const [pressed, setPressed] = React.useState(false);
  const [dragX, setDragX] = React.useState<number | null>(null);
  const [previewChecked, setPreviewChecked] = React.useState<boolean | null>(null);
  const isChecked = isControlled ? Boolean(checked) : uncontrolledChecked;

  const rootRef = React.useRef<HTMLButtonElement | null>(null);
  const dragRef = React.useRef<{
    startX: number;
    startChecked: boolean;
    moved: boolean;
    preview: boolean;
  } | null>(null);
  const suppressNextClickRef = React.useRef(false);
  const syntheticClickRef = React.useRef(false);

  const travelPx = small ? 14 : 18;
  const pressShiftPx = small ? -1.5 : -2;

  React.useEffect(() => {
    const onWinMove = (e: PointerEvent) => {
      const drag = dragRef.current;
      if (!drag) return;
      const dx = e.clientX - drag.startX;
      if (!drag.moved && Math.abs(dx) < DRAG_INTENT_PX) return;
      drag.moved = true;
      const base = drag.startChecked ? travelPx : 0;
      const clamped = Math.max(0, Math.min(travelPx, base + dx));
      setDragX(clamped);
      const nextPreview = clamped >= travelPx * 0.5;
      if (nextPreview !== drag.preview) {
        drag.preview = nextPreview;
        setPreviewChecked(nextPreview);
        haptic("light");
      }
    };

    const finishDrag = (cancelled: boolean) => {
      const drag = dragRef.current;
      if (!drag) return;
      dragRef.current = null;
      setPressed(false);
      setDragX(null);
      setPreviewChecked(null);
      if (!drag.moved) return;

      const wantFlip = !cancelled && drag.preview !== drag.startChecked;
      suppressNextClickRef.current = true;
      window.setTimeout(() => {
        suppressNextClickRef.current = false;
      }, 60);

      if (wantFlip && rootRef.current) {
        syntheticClickRef.current = true;
        rootRef.current.click();
        syntheticClickRef.current = false;
      }
    };

    const onWinUp = () => finishDrag(false);
    const onWinCancel = () => finishDrag(true);

    window.addEventListener("pointermove", onWinMove, { passive: true });
    window.addEventListener("pointerup", onWinUp, { passive: true });
    window.addEventListener("pointercancel", onWinCancel, { passive: true });
    return () => {
      window.removeEventListener("pointermove", onWinMove);
      window.removeEventListener("pointerup", onWinUp);
      window.removeEventListener("pointercancel", onWinCancel);
    };
  }, [travelPx]);

  const visualChecked = previewChecked ?? isChecked;
  const thumbX =
    dragX !== null
      ? dragX
      : visualChecked
        ? travelPx + (pressed ? pressShiftPx : 0)
        : 0;
  const isDragging = dragX !== null;

  return (
    <SwitchPrimitive.Root
      ref={rootRef}
      data-slot="switch"
      data-solid-glass={unstyled ? undefined : "choice"}
      data-size={size}
      data-motion-spring={unstyled ? undefined : "flip"}
      data-dragging={isDragging ? "true" : undefined}
      checked={checked}
      defaultChecked={defaultChecked}
      disabled={disabled}
      onCheckedChange={(next, details) => {
        if (!isControlled) setUncontrolledChecked(next);
        onCheckedChange?.(next, details);
      }}
      onClickCapture={(e) => {
        if (syntheticClickRef.current) return;
        if (suppressNextClickRef.current) {
          suppressNextClickRef.current = false;
          e.preventDefault();
          e.stopPropagation();
        }
      }}
      onPointerDown={(e) => {
        if (!disabled && (e.pointerType === "touch" || e.button === 0)) {
          setPressed(true);
          dragRef.current = {
            startX: e.clientX,
            startChecked: isChecked,
            moved: false,
            preview: isChecked,
          };
        }
        props.onPointerDown?.(e);
      }}
      onPointerUp={(e) => {
        if (!dragRef.current?.moved) setPressed(false);
        props.onPointerUp?.(e);
      }}
      onPointerCancel={(e) => {
        if (!dragRef.current?.moved) setPressed(false);
        props.onPointerCancel?.(e);
      }}
      onPointerLeave={(e) => {
        if (!dragRef.current?.moved) setPressed(false);
        props.onPointerLeave?.(e);
      }}
      className={
        unstyled
          ? className
          : cn(
              "group/switch relative inline-flex shrink-0 cursor-pointer touch-pan-y items-center rounded-full border border-xy-control-border bg-[var(--xy-control-track,var(--xy-surface-sunken))] p-0.5 shadow-[var(--xy-control-shadow-well)] outline-none",
              "transition-[background-color,border-color,box-shadow] duration-[180ms] ease-(--xy-ease-press) motion-reduce:transition-none",
              "hover:not-data-disabled:not-data-checked:not-data-indeterminate:border-[var(--xy-control-border-hover,var(--xy-border-strong))]",
              "data-checked:border-[color-mix(in_srgb,var(--xy-control-primary)_82%,black)] data-checked:bg-xy-control-primary data-checked:shadow-[inset_0_1px_2px_rgb(0_0_0/22%)] data-checked:hover:not-data-disabled:border-[var(--xy-control-primary-hover)] data-checked:hover:not-data-disabled:bg-[var(--xy-control-primary-hover)]",
              "data-disabled:cursor-not-allowed data-disabled:opacity-45 data-disabled:shadow-none",
              controlFocus,
              controlCoarseHit,
              small ? "h-5 w-[34px]" : "h-6 w-[46px]",
              className,
            )
      }
      {...props}
    >
      <SwitchPrimitive.Thumb
        data-slot="switch-thumb"
        data-pressed={pressed && !disabled ? "true" : "false"}
        render={
          unstyled ? undefined : (
            <m.span
              initial={false}
              animate={{
                x: thumbX,
                scaleX: isDragging ? 1.22 : pressed && !disabled ? 1.18 : 1,
                scaleY: isDragging ? 0.93 : pressed && !disabled ? 0.94 : 1,
              }}
              transition={
                isDragging
                  ? {
                      x: { duration: 0 },
                      scaleX: toMotionSpring(LIQUID_X_SPRING),
                      scaleY: toMotionSpring(LIQUID_Y_SPRING),
                    }
                  : {
                      x: toMotionSpring(PRESS_SPRING),
                      scaleX: toMotionSpring(LIQUID_X_SPRING),
                      scaleY: toMotionSpring(LIQUID_Y_SPRING),
                    }
              }
            />
          )
        }
        className={
          unstyled
            ? undefined
            : cn(
                "pointer-events-none relative block shrink-0 rounded-full bg-white shadow-[var(--xy-control-shadow-thumb)]",
                "transition-[background-color,box-shadow] duration-150",
                small ? "size-3.5" : "h-[18px] w-[22px]",
              )
        }
      />
    </SwitchPrimitive.Root>
  );
}

export { Switch };
