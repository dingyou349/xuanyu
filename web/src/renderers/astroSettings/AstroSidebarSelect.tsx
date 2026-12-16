import { FieldRow } from "@/components/shared/FieldLayout";
import { useId } from "react";
import { FieldSelect, type FieldSelectOption } from "../../components/shared";
import { ASTRO_FULL_HOUSE_SYSTEMS, ASTRO_SIDEREAL_AYANAMSA_OPTIONS } from "./astroOriginalSettingsOptions";
import { SCHOOL_PRESET_OPTIONS } from "./astroSchoolPresets";

export const ASTRO_SIDEBAR_SCHOOLS = SCHOOL_PRESET_OPTIONS.map((option) => ({
  ...option, disabled: option.value === "custom",
}));
export const ASTRO_SIDEBAR_HOUSES = ASTRO_FULL_HOUSE_SYSTEMS.map((option) => ({ ...option }));
export const ASTRO_SIDEBAR_ZODIACS = [
  { value: "tropical", label: "回归黄道" },
  ...ASTRO_SIDEREAL_AYANAMSA_OPTIONS.map((option) => ({ value: `sidereal:${option.value}`, label: `恒星黄道 · ${option.label}` })),
];
export const ASTRO_SIDEBAR_RINGS = [
  { value: "current", label: "清简" },
  { value: "original", label: "经典" },
] as const;
export const ASTRO_SIDEBAR_RELATIVE_RINGS = [
  { value: "current", label: "现行外环" },
  { value: "original", label: "原版外环" },
] as const;

/** A labeled workbench select with the same Base UI behavior inside and outside popovers. */
export function AstroSidebarSelect<T extends string | number>({
  label, ariaLabel = label, value, onChange, options, disabled,
}: {
  label: string;
  ariaLabel?: string;
  value: T;
  onChange: (value: T) => void;
  options: readonly FieldSelectOption<T>[];
  disabled?: boolean;
}) {
  const id = `astro-sidebar-select-${useId()}`;
  // Do not display a valid option when an older chart contains an unknown value.
  const available = options.some((option) => String(option.value) === String(value))
    ? options : [{ value, label: "未选择", disabled: true }, ...options];
  return <FieldRow label={label} htmlFor={id} density="compact" className="relative-settings-field">
    <FieldSelect id={id} ariaLabel={ariaLabel} value={value} onChange={onChange}
      options={[...available]} disabled={disabled} selectClassName="relative-settings-select" />
  </FieldRow>;
}
