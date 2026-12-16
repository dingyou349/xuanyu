import * as React from "react";
import { Search, X } from "lucide-react";
import { AnimatePresence, m } from "motion/react";
import { cn } from "@/design/cn";
import { ANISOTROPIC_BUTTON_TAP, PRESS_SPRING, SEARCH_CLEAR_MOTION, toMotionSpring } from "@/design/motion";
import { controlCoarseHit } from "./control-classes";
import styles from "./search-field.module.css";

export interface SearchFieldProps
  extends Omit<React.ComponentProps<"input">, "size" | "value" | "onChange" | "type"> {
  value: string;
  onValueChange: (value: string) => void;
  onClear?: () => void;
  clearLabel?: string;
  size?: "sm" | "md";
  variant?: "capsule" | "bare";
  leadingIcon?: React.ReactNode;
  emptyTrailing?: React.ReactNode;
  inputRef?: React.Ref<HTMLInputElement>;
  wrapperClassName?: string;
  capsuleClassName?: string;
  inputClassName?: string;
  clearButtonClassName?: string;
}

/**
 * Apple Liquid SearchField ("有字时捏出一个独立清除按钮"):
 * Renders a crisp search capsule (32px sm / 40px md); as soon as text is entered,
 * a separate circular `×` button pinches off 8px to the right via anisotropic liquid
 * springs (ωx=17/ζx=0.42, ωy=12/ζy=0.34), and merges back smoothly on clear.
 */
export function SearchField({
  value,
  onValueChange,
  onClear,
  clearLabel = "清空搜索",
  size = "md",
  variant = "capsule",
  leadingIcon,
  emptyTrailing,
  inputRef,
  wrapperClassName,
  capsuleClassName,
  inputClassName,
  clearButtonClassName,
  disabled,
  className,
  ...inputProps
}: SearchFieldProps) {
  const localRef = React.useRef<HTMLInputElement | null>(null);
  const hasValue = value.length > 0;

  const assignRef = React.useCallback(
    (node: HTMLInputElement | null) => {
      localRef.current = node;
      if (typeof inputRef === "function") {
        inputRef(node);
      } else if (inputRef && typeof inputRef === "object") {
        (inputRef as React.MutableRefObject<HTMLInputElement | null>).current = node;
      }
    },
    [inputRef],
  );

  const handleClear = () => {
    onValueChange("");
    onClear?.();
    localRef.current?.focus();
  };

  return (
    <div
      data-slot="search-field"
      data-has-value={hasValue ? "true" : "false"}
      data-size={size}
      className={cn(styles.root, wrapperClassName, className)}
    >
      <div
        data-slot="search-capsule"
        data-size={size}
        data-variant={variant}
        data-disabled={disabled ? "true" : undefined}
        className={cn(styles.capsule, capsuleClassName)}
      >
        <span className={styles.icon} aria-hidden="true">
          {leadingIcon ?? <Search size={size === "sm" ? 14 : 16} />}
        </span>
        <input
          {...inputProps}
          ref={assignRef}
          type="search"
          value={value}
          disabled={disabled}
          onChange={(event) => onValueChange(event.target.value)}
          className={cn(styles.input, inputClassName)}
        />
        {!hasValue && emptyTrailing ? <span className={styles.trailing}>{emptyTrailing}</span> : null}
      </div>

      <AnimatePresence initial={false}>
        {hasValue && !disabled ? (
          <m.button
            key="search-clear"
            type="button"
            data-slot="search-clear"
            data-size={size}
            data-motion-spring="pinch-clear"
            aria-label={clearLabel}
            initial={SEARCH_CLEAR_MOTION.initial}
            animate={SEARCH_CLEAR_MOTION.animate}
            exit={SEARCH_CLEAR_MOTION.exit}
            whileTap={ANISOTROPIC_BUTTON_TAP}
            transition={toMotionSpring(PRESS_SPRING)}
            onClick={handleClear}
            className={cn(styles.clearBtn, controlCoarseHit, clearButtonClassName)}
          >
            <X size={size === "sm" ? 14 : 15} aria-hidden="true" />
          </m.button>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
