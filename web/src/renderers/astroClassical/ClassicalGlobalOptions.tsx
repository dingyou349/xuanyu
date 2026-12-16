import { Button as ShadcnButton } from "@/components/ui/button";
import { useSyncExternalStore } from "react";
import { CLASSICAL_PARAM_SPEC } from "./classicalParamSpec.js";
import { setClassicalChartGlobal } from "./classicalChartGlobals.js";
import { DIVINATION_JUDGE_EVENT, getDivinationJudgeGlobals, setDivinationJudgeGlobal } from "../../platform/horary/divinationJudgeGlobals.js";
import { FieldSelect, type FieldSelectOption } from "../../components/shared/FieldSelect";
import { CheckboxField } from "../../components/shared/CheckboxField";
import { RadioSegmentedControl } from "../../components/ui/segmented-control";
import { VoidClassicalSwitch } from "../astroSettings/ChartDisplayOptions";

type Option = { value: string | number; label: string };
type Spec = { key: string; group: string; label: string; type: "switch" | "select" | "segmented";
  default: string | number; options?: Option[]; hint?: string; enabledWhen?: (values: Record<string, unknown>) => boolean };
const specs = CLASSICAL_PARAM_SPEC as Spec[];
export const CLASSICAL_SETTINGS_GROUPS = [...new Set(specs.map(item => item.group))];
export const DIVINATION_SETTINGS_GROUP = "卜卦 · 择日判读";

function subscribeJudge(update: () => void) {
  window.addEventListener(DIVINATION_JUDGE_EVENT, update);
  window.addEventListener("storage", update);
  return () => { window.removeEventListener(DIVINATION_JUDGE_EVENT, update); window.removeEventListener("storage", update); };
}
function JudgeSwitch({name, label}: {name: "antiscia" | "combustMitigateSameSign"; label: string}) {
  const checked = useSyncExternalStore(subscribeJudge, () => Boolean(getDivinationJudgeGlobals()[name]), () => name === "antiscia");
  return <CheckboxField className="relative-classical-switch" checked={checked} label={label}
    onChange={next => setDivinationJudgeGlobal(name, next)} />;
}

/** Settings use the reference's single parameter specification and shared stores. */
export function ClassicalGlobalOptions({values, onEditTerms, onChange = setClassicalChartGlobal}: {
  values: Record<string, unknown>; onEditTerms?: () => void; onChange?: (key: string, value: string | number) => void;
}) {
  const renderSpec = (spec: Spec) => {
    const value = values[spec.key] ?? spec.default;
    const disabled = spec.enabledWhen ? !spec.enabledWhen(values) : false;
    if (spec.type === "switch") return <div key={spec.key} title={spec.hint}>
      <CheckboxField className="relative-classical-switch" label={spec.label} checked={Number(value) === 1} disabled={disabled}
        onChange={next => onChange(spec.key, next ? 1 : 0)} />
    </div>;
    if (spec.type === "select") {
      const options: FieldSelectOption<string>[] = (spec.options || []).map(option => ({ ...option, value: String(option.value) }));
      const current = String(value);
      if (!options.some(option => option.value === current)) options.unshift({ value: current, label: `未支持的值：${current}`, disabled: true });
      return <div key={spec.key} className="relative-classical-field">
        <span>{spec.label}</span><FieldSelect ariaLabel={spec.label} value={current} options={options} disabled={disabled}
          selectClassName="relative-classical-select" onChange={next => {
            const option = spec.options?.find(item => String(item.value) === next);
            if (option) onChange(spec.key, option.value);
          }} />
      </div>;
    }
    return <div key={spec.key} className="relative-classical-field">
      <span>{spec.label}</span><RadioSegmentedControl ariaLabel={spec.label} className="relative-classical-segments" size="sm"
        value={String(value)} options={(spec.options || []).map(option => ({ ...option, value: String(option.value), disabled }))}
        onChange={next => {
          const option = spec.options?.find(item => String(item.value) === next);
          if (option) onChange(spec.key, option.value);
        }} />{disabled && spec.hint && <small>{spec.hint}</small>}
    </div>;
  };
  return <section aria-label="古典计算"><h4>古典计算 · 全盘生效</h4>
    <p className="relative-settings-note">这些口径用于星盘、辅盘和合盘；流派明确绑定的项目以流派为准。</p>
    {CLASSICAL_SETTINGS_GROUPS.map(group => <section key={group} className="relative-classical-group" aria-label={group}>
      <h5 tabIndex={-1}>{group}</h5><div className="relative-classical-grid">{specs.filter(item => item.group === group).map(renderSpec)}</div>
      {group === "月亮与空亡" && <VoidClassicalSwitch />}
      {group === "界与尊贵" && onEditTerms && <div className="relative-classical-field"><span>自定义界表（选「自定义」档生效）</span><ShadcnButton size="sm" variant="outline" type="button" onClick={onEditTerms}>编辑界表…</ShadcnButton></div>}
    </section>)}
    <section className="relative-classical-group" aria-label={DIVINATION_SETTINGS_GROUP}><h5 tabIndex={-1}>{DIVINATION_SETTINGS_GROUP}</h5>
      <div className="relative-classical-grid"><JudgeSwitch name="combustMitigateSameSign" label="燃烧限同座（异座不判燃烧）" />
        <JudgeSwitch name="antiscia" label="映点参与判读（隐合 / 隐冲）" /></div>
    </section>
  </section>;
}
