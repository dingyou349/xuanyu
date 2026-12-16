import type { ModuleDefinition, OptionField, OptionValue } from "../../types";
import { CheckboxField } from "../shared/CheckboxField";
import { FieldSelect } from "../shared/FieldSelect";
import { Input } from "../ui/input";
import { parseCivilInputDate } from "../../platform/calendar/civilCalendar";
import { parseCastSeed } from "../../platform/castRandom";

export function OptionInput({
  field,
  defaultValue,
  onDraftValueChange,
}: {
  field: OptionField;
  defaultValue?: OptionValue;
  onDraftValueChange?: (name: string, value: string) => void;
  useNativeSelect?: boolean;
}) {
  const props = { name: `option.${field.key}`, required: field.required };
  const effectiveDefault = defaultValue !== undefined ? defaultValue : field.default;
  const value = String(effectiveDefault ?? "");
  const checked = effectiveDefault === true || effectiveDefault === "true" || effectiveDefault === "on" || effectiveDefault === "1";
  if (field.type === "boolean")
    return (
      <div className="xy-field xy-option-field-check">
        <CheckboxField
          name={props.name}
          checked={onDraftValueChange ? checked : undefined}
          defaultChecked={checked}
          label={field.label}
          tone="cyan"
          onChange={(checked) => onDraftValueChange?.(props.name, String(checked))}
        />
      </div>
    );
  if (field.choices?.length) {
    return (
      <div className="xy-field">
        <FieldSelect
          name={props.name}
          label={field.label}
          defaultValue={value}
          value={onDraftValueChange ? value : undefined}
          onChange={(value) => onDraftValueChange?.(props.name, String(value))}
          options={[
            { value: "", label: field.required ? "请选择" : "默认" },
            ...field.choices.map((c) => ({
              value: String(c.value),
              label: c.label,
            })),
          ]}
        />
      </div>
    );
  }
  const type =
    field.type === "integer" || field.type === "number"
      ? "number"
      : field.type === "time"
        ? "time"
        : "text";
  return (
    <label className="xy-field option-field-label">
      <span className="xy-field-label option-field-title">{field.label}</span>
      <Input
        className="xy-input"
        {...props}
        type={type}
        defaultValue={onDraftValueChange ? undefined : value}
        value={onDraftValueChange ? value : undefined}
        onChange={onDraftValueChange ? event => {
          event.stopPropagation();
          onDraftValueChange(props.name, event.currentTarget.value);
        } : undefined}
        min={field.min}
        max={field.max}
        maxLength={field.type === "date" ? 12 : field.maxLength}
        pattern={field.type === "date" ? "-?[0-9]{4,5}-[0-9]{2}-[0-9]{2}" : undefined}
        step={
          field.type === "integer" || field.type === "time"
            ? 1
            : field.type === "number"
              ? "any"
              : undefined
        }
        placeholder={field.type === "castSeed" ? "留空随机" : field.type === "zone" ? "+08:00" : field.type === "date" ? "YYYY-MM-DD" : undefined}
      />
    </label>
  );
}

export function serializeOptions(
  data: FormData,
  module: ModuleDefinition,
): Record<string, OptionValue> {
  const options: Record<string, OptionValue> = {};
  for (const field of module.optionFields) {
    if (field.hidden) continue;
    const input = data.get(`option.${field.key}`);
    if (field.type === "boolean") {
      options[field.key] = input !== null;
      continue;
    }
    const value = String(input ?? "");
    if (!value) {
      if (field.required) throw Error(`请填写${field.label}`);
      continue;
    }
    const invalid = () => {
      throw Error(`${field.label}格式或范围无效`);
    };
    if (value.length > (field.type === "date" ? 12 : field.maxLength ?? Infinity))
      invalid();
    if (field.choices?.length) {
      const choice = field.choices.find((c) => String(c.value) === value);
      if (!choice) invalid();
      options[field.key] = choice!.value;
      continue;
    }
    if (field.type === "castSeed") {
      const seed = parseCastSeed(value, field.max ?? 2147483647);
      if (seed === null) throw Error(`${field.label}格式或范围无效`);
      options[field.key] = seed;
    } else if (field.type === "number" || field.type === "integer") {
      const number = Number(value);
      if (
        !Number.isFinite(number) ||
        (field.type === "integer" && !Number.isInteger(number)) ||
        (field.min !== undefined && number < field.min) ||
        (field.max !== undefined && number > field.max)
      )
        invalid();
      options[field.key] = number;
    } else if (field.type === "date") {
      if (
        !/^-?\d{4,5}-\d{2}-\d{2}$/.test(value) ||
        !parseCivilInputDate(value)
      )
        invalid();
      options[field.key] = value;
    } else if (field.type === "time") {
      const time = value.length === 5 ? `${value}:00` : value;
      if (!/^([01]\d|2[0-3]):[0-5]\d:[0-5]\d$/.test(time)) invalid();
      options[field.key] = time;
    } else if (field.type === "zone") {
      const minutes =
        (Number(value.slice(1, 3)) * 60 + Number(value.slice(4))) *
        (value[0] === "-" ? -1 : 1);
      if (
        !/^[+-](0\d|1[0-4]):[0-5]\d$/.test(value) ||
        minutes < -720 ||
        minutes > 840
      )
        invalid();
      options[field.key] = value;
    } else options[field.key] = value;
  }
  return options;
}
