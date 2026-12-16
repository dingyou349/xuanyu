import { ResultFeedback } from "@/components/ui/feedback";
import { useContext, useEffect, useMemo, useState } from "react";
import { registerAiSnapshot } from "../../ai/snapshotRegistry";
import { FieldSelect } from "../../components/shared/FieldSelect";
import { CheckboxField } from "../../components/shared/CheckboxField";
import { TextInput, TextAreaField } from "../../components/shared/FormInputs";
import { ResponsiveWorkbench } from "../../components/workbench/ResponsiveWorkbench";
import { TechniqueVisibility } from "../../pages/technique/TechniqueVisibility";
import {
  REMAINDER_SCHOOLS,
  REMAINDER_STORAGE_KEY,
  initialRemainderValues,
  isBlankJson,
  restoreRemainderState,
  type SchoolFieldValue,
  type SchoolValues,
} from "./fengshuiRemainderConfig";
import { FengshuiRemainderResultTree } from "./FengshuiRemainderResultTree";

/**
 * 风水其余流派工作台。
 *
 * 计算全部由原版星阙 Windows `components/fengshui/*.js` 的逐字副本在本地完成，
 * 原版对拍由原版文件独立执行生成（460 组源码真值，38 个导出函数）。
 * 未实现的参数组合会由原版函数返回 `available:false` 或明确提示，不伪造结果。
 */

function isUnavailableResult(value: unknown): boolean {
  return Boolean(
    value &&
    typeof value === "object" &&
    "available" in value &&
    (value as Record<string, unknown>).available === false,
  );
}

export interface FengshuiRemainderSchoolsPanelProps {
  /** 工作台是否处于可见页签：false 时不注册快照、不挂手机端抽屉。 */
  active?: boolean;
  /** 外部快捷入口请求切到某个诸派工作台流派/工具；消费后回调清空。 */
  requestedSchool?: string | null;
  onRequestedSchoolDone?: () => void;
}

export function FengshuiRemainderSchoolsPanel({
  active = true,
  requestedSchool = null,
  onRequestedSchoolDone,
}: FengshuiRemainderSchoolsPanelProps = {}) {
  const restored = useMemo(() => restoreRemainderState(REMAINDER_SCHOOLS.map((s) => s.key)), []);
  const [schoolKey, setSchoolKey] = useState(restored.school);
  const [allValues, setAllValues] = useState<Record<string, SchoolValues>>(restored.values);
  const techniqueVisible = useContext(TechniqueVisibility);

  const school = REMAINDER_SCHOOLS.find((s) => s.key === schoolKey) || REMAINDER_SCHOOLS[0];
  const values: SchoolValues = useMemo(
    () => ({ ...initialRemainderValues(school.fields), ...(allValues[school.key] || {}) }),
    [school, allValues],
  );
  const valuesJson = JSON.stringify(values);

  useEffect(() => {
    if (!requestedSchool) return;
    if (REMAINDER_SCHOOLS.some((s) => s.key === requestedSchool)) setSchoolKey(requestedSchool);
    onRequestedSchoolDone?.();
  }, [requestedSchool, onRequestedSchoolDone]);

  useEffect(() => {
    try {
      localStorage.setItem(REMAINDER_STORAGE_KEY, JSON.stringify({ school: schoolKey, values: allValues }));
    } catch {
      /* 隐私模式忽略 */
    }
  }, [schoolKey, allValues]);

  const setValue = (key: string, value: SchoolFieldValue) =>
    setAllValues((prev) => ({ ...prev, [school.key]: { ...(prev[school.key] || {}), [key]: value } }));

  const result = useMemo(() => {
    // JSON 文本框解析失败时不得把字符串当对象继续起盘（会静默产出通用结果）。
    const invalid = school.fields
      .filter((f) => f.type === "json" && typeof values[f.key] === "string")
      .map((f) => f.label);
    if (invalid.length) {
      return { ok: false as const, error: `输入格式有误：${invalid.join("、")}，请检查格式后再起盘。` };
    }
    try {
      return { ok: true as const, value: school.run(values) };
    } catch (e) {
      return { ok: false as const, error: e instanceof Error ? e.message : String(e) };
    }
  }, [school, values, valuesJson]);

  const missing = school.unentered ? school.unentered(values) : [];
  const maskedValue = result.ok && result.value && !isUnavailableResult(result.value) && missing.length && school.mask
    ? school.mask(values, result.value)
    : (result.ok ? result.value : null);

  useEffect(() => {
    if (!active || !result.ok) return;
    const value = result.value;
    if (value === null || value === undefined) return;
    if (isUnavailableResult(value)) return;
    const txt = (v: unknown, cap = 320): string => {
      if (v === null || v === undefined) return "暂无数据";
      const text = typeof v === "string" ? v : JSON.stringify(v);
      if (text === undefined) return "暂无数据";
      return text.length > cap ? `${text.slice(0, cap)}…（共 ${text.length} 字符）` : text;
    };
    const missingInputs = school.unentered ? school.unentered(values) : [];
    const lines = [
      `来源：风水诸派工作台（本地实算）· ${school.label}（${school.key}）`,
      `输入参数：${txt(values, 400)}`,
      ...(missingInputs.length
        ? [`暂无数据/未判：未录入 ${missingInputs.join("、")}；相关判读暂不作吉凶结论。`]
        : []),
      "结果：",
    ];
    const pushField = (label: string, v: unknown) => {
      if (Array.isArray(v)) {
        lines.push(`· ${label}（${v.length} 项）：`);
        v.slice(0, 16).forEach((item, i) => lines.push(`  · [${i}] ${txt(item)}`));
        if (v.length > 16) lines.push(`  · …其余 ${v.length - 16} 项略`);
        return;
      }
      lines.push(`· ${label}：${txt(v)}`);
    };
    if (typeof value === "object") {
      for (const [key, v] of Object.entries(value as Record<string, unknown>)) pushField(key, v);
    } else {
      lines.push(`· 结果值：${txt(value)}`);
    }
    return registerAiSnapshot("fengshui.remainder-schools", () => ({
      id: "fengshui.remainder-schools",
      title: `来源：风水诸派工作台 · ${school.label}（本地实算）`,
      text: lines.join(String.fromCharCode(10)),
    }));
  }, [active, result, school, values, valuesJson]);

  const selector = (
    <div className="pd-tool-group">
      <span className="pd-label">流派 / 工具</span>
      <FieldSelect
        ariaLabel="风水其余流派"
        value={school.key}
        options={REMAINDER_SCHOOLS.map((s) => ({ value: s.key, label: s.label }))}
        onChange={setSchoolKey}
      />
    </div>
  );

  const settings = (
    <div data-workbench-settings="" className="xuanyu-pd-toolbar fengshui-remainder-fields">
      {school.fields.map((field) => {
        const currentVal = values[field.key];
        const blank = isBlankJson(currentVal);
        const invalidJson = field.type === "json" && typeof currentVal === "string";
        const scalarInputValue =
          typeof currentVal === "string" || typeof currentVal === "number" ? currentVal : "";
        return (
          <div className="pd-tool-group" key={field.key}>
            <span className="pd-label">{field.label}</span>
            {field.type === "select" ? (
              <FieldSelect
                ariaLabel={`风水参数 ${field.label}`}
                value={String(currentVal ?? "")}
                options={(field.choices ?? []).map((value) => ({ value, label: value || "（空）" }))}
                onChange={(value: string) => setValue(field.key, value)}
              />
            ) : field.type === "boolean" ? (
              <CheckboxField
                ariaLabel={`风水参数 ${field.label}`}
                checked={Boolean(currentVal)}
                onChange={(value: boolean) => setValue(field.key, value)}
              />
            ) : field.type === "json" ? (
              <TextAreaField
                aria-label={`风水参数 ${field.label}`}
                className="fengshui-remainder-json"
                placeholder={Array.isArray(field.default) ? "[]（未录入）" : "{}（未录入）"}
                value={typeof currentVal === "string" ? currentVal : JSON.stringify(currentVal ?? null)}
                onChange={(e) => {
                  const text = e.target.value;
                  try {
                    const parsed: unknown = text.trim() ? JSON.parse(text) : {};
                    setValue(field.key, parsed as SchoolFieldValue);
                  } catch {
                    setValue(field.key, text);
                  }
                }}
              />
            ) : (
              <TextInput
                aria-label={`风水参数 ${field.label}`}
                className="fengshui-remainder-input"
                type={field.type === "number" ? "number" : "text"}
                value={scalarInputValue}
                onChange={(e) =>
                  setValue(
                    field.key,
                    field.type === "number" ? (e.target.value === "" ? "" : Number(e.target.value)) : e.target.value,
                  )
                }
              />
            )}
            {field.type === "json" ? (
              <small className={invalidJson ? "fs-entered-badge is-bad" : blank ? "fs-unentered-badge" : "fs-entered-badge"}>
                {invalidJson ? "格式有误" : blank ? "未录入" : "已录入"}
              </small>
            ) : null}
            {field.hint ? <small className="fengshui-remainder-hint">{field.hint}</small> : null}
          </div>
        );
      })}
    </div>
  );

  const readings = !result.ok ? (
    <ResultFeedback compact error={result.error} />
  ) : (
    <section className="fengshui-school-result" aria-label={`${school.label}结果`}>
      <h4>{school.label}结果</h4>
      {missing.length ? (
        <div className="fs-input-status" role="status" aria-label="未录入输入提示">
          <strong>参数待补全</strong>
          <span>以下输入尚未录入：{missing.join("、")}。相关判读暂不作定论。</span>
        </div>
      ) : null}
      {isUnavailableResult(result.value) ? (
        <ResultFeedback compact empty="该参数组合暂无法计算，请检查输入。" />
      ) : result.value == null ? (
        <ResultFeedback compact empty="暂无数据：请补齐该工具或流派的必录参数。" />
      ) : (
        <FengshuiRemainderResultTree key={school.key} value={maskedValue} />
      )}
    </section>
  );

  return (
    <section className="technique-sub-panel fengshui-remainder-workspace" aria-label="风水其余流派工作台">
      <div className="sub-panel-banner">
        <h3>风水诸派 · 工作台</h3>
        <p>
          乾坤国宝、金锁玉关、紫白飞星等流派与罗盘工具，按所选参数计算。
          所有流派与罗盘工具按你输入的参数即时推演。
        </p>
      </div>
      <div className="fengshui-remainder-selector">{selector}</div>
      <TechniqueVisibility.Provider value={techniqueVisible && active}>
        <ResponsiveWorkbench
          title="诸派"
          className="fengshui-remainder-workbench"
          active={active}
          settings={settings}
          stage={readings}
          details={null}
          showDetails={false}
        />
      </TechniqueVisibility.Provider>
    </section>
  );
}
