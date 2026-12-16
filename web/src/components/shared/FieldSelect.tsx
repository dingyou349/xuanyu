import { useEffect, useId, useMemo, useRef, useState, type AriaAttributes, type ReactNode, type RefObject } from "react";
import { RESPONSIVE_QUERIES } from "../../design/breakpoints";
import { cn } from "../../design/cn";
import { useMediaQuery } from "../../hooks/useMediaQuery";
import { haptic } from "../../mobile/mobileHaptics";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger } from "../ui/select";
import { Combobox, ComboboxCollection, ComboboxContent, ComboboxEmpty, ComboboxGroup, ComboboxInput, ComboboxItem, ComboboxLabel, ComboboxList, ComboboxTrigger } from "../ui/combobox";
import { listenForFormReset } from "../ui/form-reset";
import { FieldRow, type FieldRowProps } from "./FieldLayout";
import { FieldSelectMobileSheet } from "./FieldSelectMobileSheet";
import { useMobileSheetScope } from "./MobileSheetScope";

export interface FieldSelectOption<T extends string | number> {
  value: T;
  label: string;
  shortLabel?: string;
  desc?: string;
  detail?: string;
  preview?: string;
  disabled?: boolean;
}

export interface FieldSelectGroup<T extends string | number> {
  header: string;
  options: FieldSelectOption<T>[];
}

export interface FieldSelectProps<T extends string | number> {
  value?: T;
  defaultValue?: T;
  onChange?: (val: T) => void;
  options?: FieldSelectOption<T>[];
  groups?: FieldSelectGroup<T>[];
  label?: ReactNode;
  disabled?: boolean;
  className?: string;
  selectClassName?: string;
  name?: string;
  id?: string;
  title?: string;
  ariaLabel?: string;
  error?: string;
  hint?: string;
  density?: FieldRowProps["density"];
  wrapValue?: boolean;
  "aria-invalid"?: AriaAttributes["aria-invalid"];
  "aria-describedby"?: string;
  searchable?: boolean;
  searchPlaceholder?: string;
  portalContainer?: HTMLElement | ShadowRoot | RefObject<HTMLElement | ShadowRoot | null> | null;
}

function OptionText({ label }: { label: string }) {
  const [head, ...tail] = label.split(" · ");
  return tail.length ? <>{head}<span className="text-xy-text-muted"> · {tail.join(" · ")}</span></> : <>{label}</>;
}

/** Shared labeled select & searchable combobox backed by Base UI Select / Combobox. */
export function FieldSelect<T extends string | number>({
  value, defaultValue, onChange, options = [], groups, label, disabled = false,
  className = "", selectClassName = "", name, id, title, ariaLabel,
  error, hint, density, wrapValue = false, "aria-invalid": suppliedInvalid, "aria-describedby": suppliedDescription,
  searchable = false, searchPlaceholder = "搜索…", portalContainer,
}: FieldSelectProps<T>) {
  const generatedId = useId();
  const selectId = id || `xy-select-${generatedId}`;
  const { nativeMobileSelect } = useMobileSheetScope();
  const phoneViewport = useMediaQuery(RESPONSIVE_QUERIES.workbenchPhone, false, { widthFallback: true });
  const useMobileSheet = nativeMobileSelect && phoneViewport;
  const grouped = Boolean(groups?.length);
  const normalizedOptions = useMemo(() => (grouped ? groups!.flatMap((group) => group.options) : options), [grouped, groups, options]);
  const initialValue = useRef<T | undefined>(defaultValue !== undefined ? defaultValue : normalizedOptions[0]?.value);
  const [internalValue, setInternalValue] = useState<T | undefined>(initialValue.current);
  const [formInput, setFormInput] = useState<HTMLInputElement | null>(null);
  const controlled = value !== undefined;
  const currentValue = controlled ? value : internalValue;
  const matchedOption = normalizedOptions.find((option) => String(option.value) === String(currentValue));
  const selectedOption = matchedOption ?? (currentValue === undefined
    ? normalizedOptions[0]
    : { value: currentValue, label: "当前选项不可用" });
  const selectedValue = selectedOption?.value ?? null;

  useEffect(() => {
    if (formInput) formInput.defaultValue = selectedValue == null ? "" : String(selectedValue);
  }, [formInput, selectedValue]);
  useEffect(() => {
    const form = formInput?.form;
    if (!form || controlled) return;
    return listenForFormReset(form, () => setInternalValue(initialValue.current));
  }, [formInput, controlled]);

  const updateValue = (next: T) => {
    haptic("selection");
    if (!controlled) setInternalValue(next);
    onChange?.(next);
  };
  const display = (
    <span className={cn("min-w-0", wrapValue ? "whitespace-normal wrap-anywhere text-start leading-snug" : "truncate")}>
      {selectedOption ? selectedOption.shortLabel || selectedOption.label : "请选择"}
    </span>
  );
  const descriptionId = error ? `${selectId}-error` : hint ? `${selectId}-hint` : undefined;
  const describedBy = [suppliedDescription, descriptionId].filter(Boolean).join(" ") || undefined;
  const triggerProps = {
    id: selectId,
    className: selectClassName,
    "aria-label": ariaLabel,
    "aria-invalid": error ? true : suppliedInvalid,
    "aria-describedby": describedBy,
    "data-wrap-value": wrapValue || undefined,
    "data-value": selectedValue == null ? "" : String(selectedValue),
  };
  const itemKey = (option: FieldSelectOption<T>) => `${typeof option.value}:${String(option.value)}`;
  const detailId = (option: FieldSelectOption<T>) => `${selectId}-detail-${encodeURIComponent(itemKey(option))}`;
  const optionText = (option: FieldSelectOption<T>) => (
    <span className="min-w-0">
      <OptionText label={option.label} />
      {(option.detail || option.preview) && (
        <span id={detailId(option)} className="text-xy-text-secondary">
          {option.detail && <><span aria-hidden="true"> · </span>{option.detail}</>}
          {option.preview && <span className="mt-0.5 block text-[13px] leading-relaxed">{option.preview}</span>}
        </span>
      )}
    </span>
  );
  const wrapper = (content: ReactNode) => (
    <FieldRow data-slot="select-field" className="min-w-0" label={label || undefined} htmlFor={selectId} error={error} hint={hint} density={density}>
      <div className={cn("relative inline-flex w-full min-w-0", className)} title={title}>{content}</div>
    </FieldRow>
  );

  if (useMobileSheet) {
    return wrapper(
      <FieldSelectMobileSheet<T>
        selectId={selectId}
        name={name}
        disabled={disabled}
        label={label}
        ariaLabel={ariaLabel}
        selectClassName={selectClassName}
        wrapValue={wrapValue}
        error={error}
        suppliedInvalid={suppliedInvalid}
        describedBy={describedBy}
        searchable={searchable}
        searchPlaceholder={searchPlaceholder}
        grouped={grouped}
        groups={groups}
        normalizedOptions={normalizedOptions}
        selectedValue={selectedValue}
        display={display}
        optionText={optionText}
        itemKey={itemKey}
        detailId={detailId}
        onSelectValue={updateValue}
        setFormInput={setFormInput}
      />,
    );
  }

  if (!searchable) {
    const item = (option: FieldSelectOption<T>) => (
      <SelectItem key={itemKey(option)} value={option.value} label={option.label} data-value={String(option.value)} disabled={option.disabled} aria-label={option.label} aria-describedby={option.detail || option.preview ? detailId(option) : undefined}>
        {optionText(option)}
      </SelectItem>
    );
    return wrapper(
      <Select<T> value={selectedValue} name={name} disabled={disabled} inputRef={setFormInput} modal={false} onValueChange={(next) => { if (next !== null) updateValue(next); }}>
        <SelectTrigger {...triggerProps}>{display}</SelectTrigger>
        <SelectContent container={portalContainer}>
          {grouped
            ? groups!.map((group) => <SelectGroup key={group.header}><SelectLabel>{group.header}</SelectLabel>{group.options.map(item)}</SelectGroup>)
            : normalizedOptions.map(item)}
        </SelectContent>
      </Select>,
    );
  }

  const comboboxItems = grouped ? groups!.map((group) => ({ value: group.header, items: group.options })) : normalizedOptions;
  const searchMatches = (option: FieldSelectOption<T>, query: string) => {
    const needle = query.trim().toLowerCase();
    return !needle || [option.label, option.shortLabel, option.desc, option.detail, option.preview, String(option.value)].some((text) => text?.toLowerCase().includes(needle));
  };
  const item = (option: FieldSelectOption<T>) => (
    <ComboboxItem key={itemKey(option)} value={option} data-value={String(option.value)} disabled={option.disabled} aria-label={option.label} aria-describedby={option.detail || option.preview ? detailId(option) : undefined}>
      {optionText(option)}
    </ComboboxItem>
  );
  return wrapper(
    <Combobox<FieldSelectOption<T>>
      items={comboboxItems}
      value={selectedOption ?? null}
      name={name}
      disabled={disabled}
      inputRef={setFormInput}
      itemToStringLabel={(option) => option.label}
      itemToStringValue={(option) => String(option.value)}
      isItemEqualToValue={(a, b) => String(a.value) === String(b.value)}
      filter={searchMatches}
      onValueChange={(next) => { if (next !== null) updateValue(next.value); }}
    >
      <ComboboxTrigger {...triggerProps}>{display}</ComboboxTrigger>
      <ComboboxContent container={portalContainer} aria-label={typeof label === "string" ? `选择${label}` : ariaLabel || searchPlaceholder}>
        <div className="border-b border-xy-border p-2"><ComboboxInput aria-label={searchPlaceholder} placeholder={searchPlaceholder} /></div>
        <ComboboxEmpty>无匹配选项</ComboboxEmpty>
        <ComboboxList>
          {grouped
            ? (group: { value: string; items: FieldSelectOption<T>[] }) => (
                <ComboboxGroup key={group.value} items={group.items}>
                  <ComboboxLabel>{group.value}</ComboboxLabel>
                  <ComboboxCollection>{item}</ComboboxCollection>
                </ComboboxGroup>
              )
            : item}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>,
  );
}
