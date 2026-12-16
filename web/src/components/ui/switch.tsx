import * as React from "react";
import { Switch as SwitchPrimitive } from "@base-ui/react/switch";
import { m } from "motion/react";
import { cn } from "@/design/cn";
import { LIQUID_X_SPRING, LIQUID_Y_SPRING, PRESS_SPRING, toMotionSpring } from "@/design/motion";
import { controlCoarseHit, controlFocus } from "./control-classes";

/**
 * Apple Liquid Switch ("翻过去"):
 * Recessed capsule track + motion/react spring-driven thumb (ω=16, ζ=0.60)
 * with anisotropic liquid pill stretch during press and clean settle.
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
  const isChecked = isControlled ? Boolean(checked) : uncontrolledChecked;

  const travelPx = small ? 14 : 18;
  const pressShiftPx = small ? -1.5 : -2;
  const thumbX = isChecked ? travelPx + (pressed ? pressShiftPx : 0) : 0;

  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      data-solid-glass={unstyled ? undefined : "choice"}
      data-size={size}
      data-motion-spring={unstyled ? undefined : "flip"}
      checked={checked}
      defaultChecked={defaultChecked}
      disabled={disabled}
      onCheckedChange={(next, details) => {
        if (!isControlled) setUncontrolledChecked(next);
        onCheckedChange?.(next, details);
      }}
      onPointerDown={(e) => {
        if (!disabled) setPressed(true);
        props.onPointerDown?.(e);
      }}
      onPointerUp={(e) => {
        setPressed(false);
        props.onPointerUp?.(e);
      }}
      onPointerCancel={(e) => {
        setPressed(false);
        props.onPointerCancel?.(e);
      }}
      onPointerLeave={(e) => {
        setPressed(false);
        props.onPointerLeave?.(e);
      }}
      className={
        unstyled
          ? className
          : cn(
              "group/switch relative inline-flex shrink-0 cursor-pointer items-center rounded-full border border-xy-control-border bg-[var(--xy-control-track,var(--xy-surface-sunken))] p-0.5 shadow-[var(--xy-control-shadow-well)] outline-none",
              "transition-[background-color,border-color,box-shadow] duration-[180ms] ease-(--xy-ease-press) motion-reduce:transition-none",
              "hover:not-data-disabled:not-data-checked:not-data-indeterminate:border-[var(--xy-control-border-hover,var(--xy-border-strong))]",
              "data-checked:border-[color-mix(in_srgb,var(--xy-control-primary)_82%,black)] data-checked:bg-xy-control-primary data-checked:shadow-[inset_0_1px_2px_rgb(0_0_0/22%)] data-checked:hover:not-data-disabled:border-[var(--xy-control-primary-hover)] data-checked:hover:not-data-disabled:bg-[var(--xy-control-primary-hover)]",
              "data-disabled:cursor-not-allowed data-disabled:opacity-45 data-disabled:shadow-none",
              controlFocus,
              controlCoarseHit,
              small ? "h-5 w-[34px]" : "h-6 w-[42px]",
              className,
            )
      }
      {...props}
    >
      <SwitchPrimitive.Thumb
        data-slot="switch-thumb"
        render={
          unstyled ? undefined : (
            <m.span
              initial={false}
              animate={{
                x: thumbX,
                scaleX: pressed && !disabled ? 1.18 : 1,
                scaleY: pressed && !disabled ? 0.94 : 1,
              }}
              transition={{
                x: toMotionSpring(PRESS_SPRING),
                scaleX: toMotionSpring(LIQUID_X_SPRING),
                scaleY: toMotionSpring(LIQUID_Y_SPRING),
              }}
            />
          )
        }
        className={
          unstyled
            ? undefined
            : cn(
                "pointer-events-none relative block shrink-0 rounded-full bg-xy-surface-raised shadow-[var(--xy-control-shadow-thumb)]",
                "dark:bg-xy-text dark:data-checked:bg-xy-accent-contrast",
                "after:absolute after:left-1/2 after:top-1/2 after:-translate-x-1/2 after:-translate-y-1/2 after:rounded-full after:bg-xy-border-strong/75 after:transition-colors after:content-[''] data-checked:after:bg-xy-accent",
                small ? "size-3.5 after:size-[3px]" : "size-[18px] after:size-1",
              )
        }
      />
    </SwitchPrimitive.Root>
  );
}

export { Switch };
