export const controlFocus = "focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
export const controlInvalid = "aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20"
export const controlInvalidDark = "dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40"

export const dropdownTrigger = [
  "xy-select-trigger flex w-full items-center justify-between gap-2 rounded-lg border border-xy-border bg-xy-surface px-3 py-2 text-xs text-xy-text outline-none transition-colors",
  "disabled:cursor-not-allowed disabled:opacity-50",
].join(" ")

export const dropdownPopup = "w-[max(260px,var(--anchor-width))] max-w-[min(480px,calc(100vw-16px))] rounded-xl border border-xy-border bg-xy-surface-raised text-xy-text outline-none"
export const dropdownLabel = "px-3 pb-1 pt-2 text-[10px] uppercase tracking-wide text-xy-text-muted"
export const dropdownOption = "xy-select-option relative flex w-full cursor-default items-center gap-2 px-3 py-2 pe-10 text-start outline-none select-none data-disabled:cursor-not-allowed data-disabled:opacity-40"
