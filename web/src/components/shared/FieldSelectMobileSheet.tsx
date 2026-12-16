import { useEffect, useId, useMemo, useRef, useState, type AriaAttributes, type ReactNode } from "react";
import { Check, ChevronDown, Search, X } from "lucide-react";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Drawer, DrawerContent, DrawerTitle } from "@/components/ui/drawer";
import { cn } from "@/design/cn";
import { usePhoneOverlayViewport } from "@/hooks/usePhoneOverlayViewport";
import { haptic } from "@/mobile/mobileHaptics";
import type { FieldSelectGroup, FieldSelectOption } from "./FieldSelect";

interface FieldSelectMobileSheetProps<T extends string | number> {
  selectId: string;
  name?: string;
  disabled: boolean;
  label?: ReactNode;
  ariaLabel?: string;
  selectClassName: string;
  wrapValue: boolean;
  error?: string;
  suppliedInvalid?: AriaAttributes["aria-invalid"];
  describedBy?: string;
  searchable: boolean;
  searchPlaceholder: string;
  grouped: boolean;
  groups?: FieldSelectGroup<T>[];
  normalizedOptions: FieldSelectOption<T>[];
  selectedValue: T | null;
  display: ReactNode;
  optionText: (option: FieldSelectOption<T>) => ReactNode;
  itemKey: (option: FieldSelectOption<T>) => string;
  detailId: (option: FieldSelectOption<T>) => string;
  onSelectValue: (val: T) => void;
  setFormInput: (el: HTMLInputElement | null) => void;
}

const AUTO_SEARCH_THRESHOLD = 8;

function optionMatchesQuery<T extends string | number>(option: FieldSelectOption<T>, needle: string): boolean {
  if (!needle) return true;
  return [option.label, option.shortLabel, option.desc, option.detail, option.preview, String(option.value)].some(
    (text) => text?.toLowerCase().includes(needle),
  );
}

/** Native iOS bottom Action Sheet picker for FieldSelect inside phone workbenches. */
export function FieldSelectMobileSheet<T extends string | number>({
  selectId,
  name,
  disabled,
  label,
  ariaLabel,
  selectClassName,
  wrapValue,
  error,
  suppliedInvalid,
  describedBy,
  searchable,
  searchPlaceholder,
  grouped,
  groups,
  normalizedOptions,
  selectedValue,
  display,
  optionText,
  itemKey,
  detailId,
  onSelectValue,
  setFormInput,
}: FieldSelectMobileSheetProps<T>) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const composingRef = useRef(false);
  const listRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listboxId = useId();
  const viewportStyle = usePhoneOverlayViewport(open);

  const showSearch = searchable || normalizedOptions.length > AUTO_SEARCH_THRESHOLD;
  const rawSheetTitle = typeof label === "string" && label.trim()
    ? label.trim()
    : ariaLabel?.trim() || "选择选项";
  const sheetTitle = rawSheetTitle.replace(/^手机主限/, "").replace(/^星运(?=.{2,})/, "").trim() || rawSheetTitle;

  useEffect(() => {
    if (!open) {
      setQuery("");
      return;
    }
    const frame = window.requestAnimationFrame(() => {
      const selected = listRef.current?.querySelector<HTMLElement>('[aria-selected="true"]');
      if (selected && typeof selected.scrollIntoView === "function") {
        selected.scrollIntoView({ block: "nearest" });
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, [open]);

  const needle = query.trim().toLowerCase();
  const filteredGroups = useMemo(() => {
    if (!grouped || !groups) return null;
    return groups
      .map((group) => ({
        header: group.header,
        options: group.options.filter((option) => optionMatchesQuery(option, needle)),
      }))
      .filter((group) => group.options.length > 0);
  }, [grouped, groups, needle]);

  const filteredFlat = useMemo(
    () => (grouped ? [] : normalizedOptions.filter((option) => optionMatchesQuery(option, needle))),
    [grouped, normalizedOptions, needle],
  );

  const totalVisible = filteredGroups
    ? filteredGroups.reduce((sum, g) => sum + g.options.length, 0)
    : filteredFlat.length;

  const choose = (option: FieldSelectOption<T>) => {
    if (option.disabled) return;
    onSelectValue(option.value);
    setOpen(false);
  };

  const renderOption = (option: FieldSelectOption<T>) => {
    const isSelected = selectedValue !== null && String(option.value) === String(selectedValue);
    return (
      <button
        key={itemKey(option)}
        type="button"
        role="option"
        aria-selected={isSelected}
        aria-disabled={option.disabled || undefined}
        disabled={option.disabled}
        data-value={String(option.value)}
        aria-label={option.label}
        aria-describedby={option.detail || option.preview ? detailId(option) : undefined}
        className={cn("xy-mobile-select-option", isSelected && "is-selected")}
        onClick={() => choose(option)}
      >
        <span className="xy-mobile-select-option-body">{optionText(option)}</span>
        <span className="xy-mobile-select-check" aria-hidden="true">
          {isSelected ? <Check size={16} strokeWidth={2.2} /> : null}
        </span>
      </button>
    );
  };

  return (
    <>
      <input
        ref={setFormInput}
        type="hidden"
        name={name}
        value={selectedValue == null ? "" : String(selectedValue)}
        readOnly
      />
      <button
        ref={triggerRef}
        id={selectId}
        type="button"
        role="combobox"
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-controls={open ? listboxId : undefined}
        aria-label={ariaLabel}
        aria-invalid={error ? true : suppliedInvalid}
        aria-describedby={describedBy}
        data-wrap-value={wrapValue || undefined}
        data-value={selectedValue == null ? "" : String(selectedValue)}
        data-mobile-sheet-select="true"
        disabled={disabled}
        className={cn(
          "xy-mobile-select-trigger inline-flex w-full min-w-0 items-center justify-between gap-2 rounded-md border border-xy-hairline-strong bg-xy-surface px-3 text-left text-[14px] font-medium text-xy-text shadow-[inset_0_1px_0_var(--xy-specular-top)] transition-colors disabled:opacity-45",
          selectClassName,
        )}
        onClick={() => {
          if (disabled) return;
          haptic("light");
          setOpen(true);
        }}
      >
        {display}
        <ChevronDown size={15} className="shrink-0 text-xy-text-muted" aria-hidden="true" />
      </button>

      <Drawer
        open={open}
        modal
        swipeDirection="down"
        showSwipeHandle
        onOpenChange={setOpen}
      >
        <DrawerContent
          aria-label={sheetTitle}
          aria-modal="true"
          overlayClassName="xy-overlay-backdrop"
          className="xy-mobile-select-sheet"
          style={viewportStyle}
          finalFocus={() => triggerRef.current}
        >
          <div className="xy-mobile-select-head">
            <DrawerTitle render={<h4 />}>{sheetTitle}</DrawerTitle>
            <ShadcnButton
              variant="ghost"
              size="icon-sm"
              type="button"
              className="xy-mobile-select-close"
              aria-label="关闭选项"
              onClick={() => setOpen(false)}
            >
              <X size={16} aria-hidden="true" />
            </ShadcnButton>
          </div>

          {showSearch ? (
            <div className="xy-mobile-select-search-wrap" data-base-ui-swipe-ignore="">
              <Search size={15} className="xy-mobile-select-search-icon" aria-hidden="true" />
              <Input
                unstyled
                type="search"
                className="xy-mobile-select-search-input"
                aria-label={searchPlaceholder}
                placeholder={searchPlaceholder}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onCompositionStart={() => {
                  composingRef.current = true;
                }}
                onCompositionEnd={() => {
                  composingRef.current = false;
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !composingRef.current && !e.nativeEvent.isComposing) {
                    const firstEnabled = filteredGroups
                      ? filteredGroups.flatMap((g) => g.options).find((o) => !o.disabled)
                      : filteredFlat.find((o) => !o.disabled);
                    if (firstEnabled) {
                      e.preventDefault();
                      choose(firstEnabled);
                    }
                  }
                }}
              />
              {query ? (
                <button
                  type="button"
                  className="xy-mobile-select-search-clear"
                  aria-label="清除搜索"
                  onClick={() => setQuery("")}
                >
                  <X size={14} aria-hidden="true" />
                </button>
              ) : null}
            </div>
          ) : null}

          <div
            ref={listRef}
            id={listboxId}
            role="listbox"
            aria-label={sheetTitle}
            className="xy-mobile-select-list"
            data-base-ui-swipe-ignore=""
          >
            {totalVisible === 0 ? (
              <p className="xy-mobile-select-empty">无匹配选项</p>
            ) : filteredGroups ? (
              filteredGroups.map((group) => (
                <div key={group.header} className="xy-mobile-select-group" role="group" aria-label={group.header}>
                  <div className="xy-mobile-select-group-label">{group.header}</div>
                  <div className="xy-mobile-select-group-card">
                    {group.options.map(renderOption)}
                  </div>
                </div>
              ))
            ) : (
              <div className="xy-mobile-select-group-card">
                {filteredFlat.map(renderOption)}
              </div>
            )}
          </div>
        </DrawerContent>
      </Drawer>
    </>
  );
}
