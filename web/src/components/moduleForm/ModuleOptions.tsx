import type { ModuleDefinition, OptionField, OptionValue } from "../../types";
import { TECHNIQUE_METADATA } from "../../domainRegistry";
import { TechniqueGlyph } from "../TechniqueGlyph";
import { XQCheckbox, XQSelect } from "../xq-ui";
import { Input } from "../ui/input";
import { parseCivilInputDate } from "../../platform/calendar/civilCalendar";
import { TAIYI_FORM_SETTINGS } from "../../platform/taiyi/formSettings";
import { parseCastSeed } from "../../platform/castRandom";

export function OptionInput({
  field,
  defaultValue,
  onDraftValueChange,
}: {
  field: OptionField;
  defaultValue?: OptionValue;
  onDraftValueChange?: (name: string, value: string) => void;
}) {
  const props = { name: `option.${field.key}`, required: field.required };
  const effectiveDefault = defaultValue !== undefined ? defaultValue : field.default;
  const value = String(effectiveDefault ?? "");
  const checked = effectiveDefault === true || effectiveDefault === "true" || effectiveDefault === "on" || effectiveDefault === "1";
  if (field.type === "boolean")
    return (
      <div style={{ padding: "4px 0" }}>
        <XQCheckbox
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
      <div style={{ marginBottom: 8 }}>
        <XQSelect
          name={props.name}
          label={field.label}
          defaultValue={value}
          value={onDraftValueChange ? value : undefined}
          onChange={(value) => onDraftValueChange?.(props.name, String(value))}
          options={[
            { value: "", label: field.required ? "请选择" : "使用核心默认值" },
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
    <label className="option-field-label">
      <span className="option-field-title">{field.label}</span>
      <Input
        unstyled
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

export function ModuleOptions({ module }: { module: ModuleDefinition }) {
  const meta = TECHNIQUE_METADATA[module.kind];
  const taiyiDefaults = module.kind === "taiyi" ? TAIYI_FORM_SETTINGS.load() : null;

  return (
    <section className="technique-specific-options-panel" aria-label="技法专研参数">
      <div className="options-panel-header">
        <TechniqueGlyph kind={module.kind} size={22} className="options-panel-icon" />
        <div>
          <h3 className="options-panel-title">{module.label} · 专研参数</h3>
          <p className="options-panel-desc">{module.description}</p>
        </div>
      </div>

      {module.coverage === "partial-core" && (
        <div className="notice subtle" role="note">
          {module.coverageNote || "该技法只完成了部分算法、流派或界面，未实现部分不会以示意结果补齐。"}
        </div>
      )}

      {module.coverage === "unavailable" && (
        <div className="notice subtle" role="note">
          {module.coverageNote || "该技法尚未支持：原生与网页端都不会返回计算结果，也不会用示意盘冒充。"}
        </div>
      )}

      {module.optionFields.some((field) => !field.hidden) && (
        <fieldset className="module-options">
          <legend className="options-legend">研算参数设置</legend>
          <div className="form-grid">
            {module.optionFields.filter((field) => !field.hidden).map((field) => (
              <OptionInput key={field.key} field={field} defaultValue={taiyiDefaults && (field.key === "style" || field.key === "tn") ? taiyiDefaults[field.key] : undefined} />
            ))}
          </div>
        </fieldset>
      )}
    </section>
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
