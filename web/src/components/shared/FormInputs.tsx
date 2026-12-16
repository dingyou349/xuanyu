import React, {
  forwardRef,
  type InputHTMLAttributes,
  type TextareaHTMLAttributes,
  type ReactNode,
  useCallback,
  useEffect,
  useState,
} from "react";
import { Search, ChevronUp, ChevronDown } from "lucide-react";
import { cn } from "../../design/cn";
import { Input } from "../ui/input";
import { Button } from "../ui/button";
import { Textarea } from "../ui/textarea";
import { listenForFormReset } from "../ui/form-reset";
import { FIELD_BOX, FIELD_BOX_DISABLED, FIELD_SIZE, FIELD_SIZE_NUMBER } from "./surfaces";
import type { SharedBaseProps, SharedControlSize } from "./types";

const STEP_BUTTON =
  "p-0.5 text-xy-text-muted hover:text-xy-text hover:bg-xy-surface-raised rounded-xs select-none disabled:opacity-30";

export interface TextInputProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, "size" | "prefix">,
    SharedBaseProps {
  size?: SharedControlSize;
  prefix?: ReactNode;
  suffix?: ReactNode;
}

export const TextInput = forwardRef<HTMLInputElement, TextInputProps>(function TextInput(
  { size = "default", prefix, suffix, className = "", disabled, ...rest },
  ref,
) {
  return (
    <div
      data-solid-glass="field"
      className={cn(FIELD_BOX, disabled && FIELD_BOX_DISABLED, FIELD_SIZE[size], className)}
    >
      {prefix ? <span className="opacity-60 shrink-0 select-none" aria-hidden="true">{prefix}</span> : null}
      <Input
        unstyled
        ref={ref}
        disabled={disabled}
        className="w-full h-full bg-transparent text-xy-text placeholder:text-xy-text-muted focus:outline-none"
        {...rest}
      />
      {suffix ? <span className="opacity-60 shrink-0 select-none" aria-hidden="true">{suffix}</span> : null}
    </div>
  );
});

export interface TextAreaFieldProps
  extends TextareaHTMLAttributes<HTMLTextAreaElement>,
    SharedBaseProps {}

export const TextAreaField = forwardRef<HTMLTextAreaElement, TextAreaFieldProps>(function TextAreaField(
  { className = "", disabled, ...rest },
  ref,
) {
  return (
    <Textarea
      ref={ref}
      disabled={disabled}
      className={cn(
        "min-h-[5rem] resize-y",
        disabled && FIELD_BOX_DISABLED,
        className,
      )}
      {...rest}
    />
  );
});

export interface SearchInputProps extends TextInputProps {
  onSearch?: (value: string) => void;
}

export const SearchInput = forwardRef<HTMLInputElement, SearchInputProps>(function SearchInput(
  { onSearch, onKeyDown, ...rest },
  ref,
) {
  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    onKeyDown?.(e);
    if (e.key === "Enter" && !e.defaultPrevented && !e.nativeEvent.isComposing && e.keyCode !== 229 && onSearch) {
      onSearch(e.currentTarget.value);
    }
  };

  return (
    <TextInput
      ref={ref}
      prefix={<Search className="w-3.5 h-3.5" aria-hidden="true" />}
      onKeyDown={handleKeyDown}
      placeholder="搜索..."
      {...rest}
    />
  );
});

export interface NumberInputProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, "size" | "onChange" | "value">,
    SharedBaseProps {
  value?: number;
  defaultValue?: number;
  min?: number;
  max?: number;
  step?: number;
  size?: SharedControlSize;
  onChange?: (value: number | undefined) => void;
}

export const NumberInput = forwardRef<HTMLInputElement, NumberInputProps>(function NumberInput(
  {
    value,
    defaultValue,
    min = -Infinity,
    max = Infinity,
    step = 1,
    size = "default",
    onChange,
    disabled,
    className = "",
    ...rest
  },
  ref,
) {
  const [innerVal, setInnerVal] = useState<number | undefined>(value ?? defaultValue);
  const [input, setInput] = useState<HTMLInputElement | null>(null);
  const inputRef = useCallback(
    (node: HTMLInputElement | null) => {
      setInput(node);
      if (typeof ref === "function") ref(node);
      else if (ref) ref.current = node;
    },
    [ref],
  );

  useEffect(() => {
    if (!input?.form || value !== undefined) return;
    return listenForFormReset(input.form, () => setInnerVal(defaultValue));
  }, [input, value, defaultValue]);

  const currentVal = value !== undefined ? value : innerVal;
  const clamp = (v: number) => Math.min(Math.max(v, min), max);

  const handleStep = (delta: number) => {
    if (disabled) return;
    const base = currentVal ?? 0;
    const next = clamp(base + delta);
    setInnerVal(next);
    onChange?.(next);
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const parsed = parseFloat(e.target.value);
    if (isNaN(parsed)) {
      setInnerVal(undefined);
      onChange?.(undefined);
    } else {
      const clamped = clamp(parsed);
      setInnerVal(clamped);
      onChange?.(clamped);
    }
  };

  return (
    <div
      data-solid-glass="field"
      className={cn(FIELD_BOX, "inline-flex", disabled && FIELD_BOX_DISABLED, FIELD_SIZE_NUMBER[size], className)}
    >
      <Input
        unstyled
        ref={inputRef}
        type="number"
        disabled={disabled}
        min={min}
        max={max}
        step={step}
        value={currentVal ?? ""}
        onChange={handleChange}
        className="w-full bg-transparent text-xy-text focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
        {...rest}
      />
      <div className="flex flex-col shrink-0 border-l border-xy-border pl-0.5 ml-1">
        <Button
          variant="ghost"
          size="icon-xs"
          type="button"
          aria-label="增加数值"
          disabled={disabled || (currentVal !== undefined && currentVal >= max)}
          onClick={() => handleStep(step)}
          className={cn("h-auto w-auto max-md:min-h-0 max-md:min-w-0", STEP_BUTTON)}
        >
          <ChevronUp className="w-2.5 h-2.5" aria-hidden="true" />
        </Button>
        <Button
          variant="ghost"
          size="icon-xs"
          type="button"
          aria-label="减少数值"
          disabled={disabled || (currentVal !== undefined && currentVal <= min)}
          onClick={() => handleStep(-step)}
          className={cn("h-auto w-auto max-md:min-h-0 max-md:min-w-0", STEP_BUTTON)}
        >
          <ChevronDown className="w-2.5 h-2.5" aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
});
