/**
 * Shared Horological Micro-Bevel control utilities — single visual source of truth
 * for all `components/ui/*` primitives (no colliding double focus rings or off-scale radii).
 */

/** Unified crisp single keyboard focus ring (2px solid + 2px offset). */
export const controlFocus =
  "focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--xy-control-focus,var(--xy-focus)) focus-visible:ring-0"

/** Invalid state border & danger focus outline (light + dark share --xy-danger). */
export const controlInvalid =
  "aria-invalid:border-xy-danger aria-invalid:focus-visible:outline-xy-danger data-invalid:border-xy-danger data-invalid:focus-visible:outline-xy-danger user-invalid:border-xy-danger user-invalid:focus-visible:outline-xy-danger"

/** Tactile Apple spring surface transition (paired with motion/react GPU transform springs on Button). */
export const controlPress =
  "transition-[background-color,border-color,color,box-shadow] duration-[160ms] ease-(--xy-ease-press) motion-reduce:transition-none"

/** CSS-only spring press scale for lightweight non-motion controls (e.g. Chip). */
export const controlPressScale =
  "transition-[background-color,border-color,color,box-shadow,scale,transform] duration-[160ms] ease-(--xy-ease-press) active:not-disabled:scale-[0.97] motion-reduce:transition-none motion-reduce:active:scale-100"

/** Coarse-pointer invisible 44px touch hit-box expander (keeps desktop density compact). */
export const controlCoarseHit =
  "relative pointer-coarse:after:pointer-events-auto pointer-coarse:after:absolute pointer-coarse:after:left-1/2 pointer-coarse:after:top-1/2 pointer-coarse:after:-translate-x-1/2 pointer-coarse:after:-translate-y-1/2 pointer-coarse:after:min-h-[var(--xy-touch,44px)] pointer-coarse:after:min-w-[var(--xy-touch,44px)] pointer-coarse:after:size-full pointer-coarse:after:content-['']"

/** Clean optical input surface -> elevates smoothly to raised accent focus. */
export const controlWell =
  "border border-xy-control-border bg-xy-surface-sunken text-xy-text shadow-[var(--xy-control-shadow-well)] transition-[background-color,border-color,box-shadow] duration-[150ms] ease-(--xy-ease-spring) hover:not-disabled:border-[var(--xy-control-border-hover,var(--xy-border-strong))] focus:bg-xy-surface-raised focus:border-xy-accent focus:shadow-[inset_0_1px_0_var(--xy-specular-top)]"

/** Convex micro-bevel control surface (buttons, select triggers). */
export const controlRaised =
  "border border-xy-control-border bg-xy-control-surface text-xy-text shadow-[var(--xy-control-shadow-raised)] hover:not-disabled:bg-[var(--xy-control-hover,var(--xy-surface-raised))] hover:not-disabled:border-[var(--xy-control-border-hover,var(--xy-border-strong))]"

export const dropdownTrigger = [
  "xy-select-trigger relative flex w-full min-h-(--xy-field-height) items-center justify-between gap-2 rounded-(--xy-r-control,8px) px-3 py-1.5 text-[13px] font-medium tracking-[-0.01em] leading-snug text-xy-text outline-none",
  controlRaised,
  controlFocus,
  controlInvalid,
  "transition-[background-color,border-color,color,box-shadow,scale,transform] duration-[140ms] ease-(--xy-ease-spring) active:not-disabled:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100",
  "data-[popup-open]:border-xy-accent data-[popup-open]:bg-xy-surface-raised",
  "disabled:cursor-not-allowed disabled:opacity-45 disabled:shadow-none",
].join(" ")

export const dropdownPopup =
  "min-w-[max(168px,var(--anchor-width))] max-w-[min(420px,calc(100vw-16px))] rounded-[12px] border border-xy-hairline-strong bg-xy-surface-raised p-1.5 text-xy-text shadow-[inset_0_1px_0_var(--xy-specular-top,rgba(255,255,255,0.08)),var(--xy-shadow-floating)] overscroll-contain outline-none"

export const dropdownLabel =
  "px-2.5 pb-1 pt-2 text-[11px] font-semibold tracking-[0.03em] text-xy-text-muted select-none"

export const dropdownOption =
  "xy-select-option relative flex w-full min-h-8 cursor-default items-center gap-2 rounded-(--xy-r-chip,7px) px-2.5 py-1.5 pe-9 text-start text-[13px] leading-snug text-xy-text outline-none select-none transition-[background-color,color] duration-[120ms] ease-(--xy-ease-spring) data-highlighted:bg-[var(--xy-control-hover,var(--xy-surface-sunken))] data-selected:bg-xy-accent-soft data-selected:text-xy-accent data-selected:font-semibold data-disabled:cursor-not-allowed data-disabled:opacity-40"

export const dropdownSeparator = "my-1 mx-1.5 h-px bg-xy-hairline"
