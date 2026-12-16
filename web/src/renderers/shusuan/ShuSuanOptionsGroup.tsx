import { useState, type ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { Input as ShadcnInput } from "@/components/ui/input";
import { FieldSelect } from "../../components/shared";
import type { HeluoSettings } from "./HeluoOptions";
import type { TiebanMainSettings } from "./TiebanOptions";

export interface ShuSuanOptionsGroupProps {
  title: string;
  /** Number of non-default modified options inside this group. */
  modifiedCount?: number;
  /** Initial expanded state (defaults to false for advanced groups). */
  defaultOpen?: boolean;
  /** Force open when validation errors or active overrides exist. */
  forceOpen?: boolean;
  children: ReactNode;
}

/**
 * Native accessible `<details>` collapsible option group with non-default count badge.
 * Never places heading tags inside `<summary>` so screen readers keep clean button semantics.
 */
export function ShuSuanOptionsGroup({
  title,
  modifiedCount = 0,
  defaultOpen = false,
  forceOpen = false,
  children,
}: ShuSuanOptionsGroupProps) {
  const [open, setOpen] = useState(defaultOpen || forceOpen);
  const effectiveOpen = open || forceOpen;

  return (
    <details
      className="shusuan-opt-group"
      open={effectiveOpen}
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary className="shusuan-opt-group-summary">
        <ChevronRight size={13} className="shusuan-opt-group-chevron" aria-hidden="true" />
        <span>{title}</span>
        {modifiedCount > 0 ? (
          <span className="shusuan-opt-group-badge" aria-label={`已调整 ${modifiedCount} 项`}>
            已调 {modifiedCount} 项
          </span>
        ) : null}
      </summary>
      <div className="shusuan-opt-group-body">{children}</div>
    </details>
  );
}

export function countTiebanAdvancedMods(input: {
  effectiveSchool: string;
  effectiveTwin: string;
  effectiveGuofang: boolean;
  pillarOverride: boolean;
  tiebanMainSettings?: TiebanMainSettings;
}): number {
  return (
    Number(input.effectiveSchool !== "南派(岭南)") +
    Number(input.effectiveTwin !== "不分") +
    Number(input.effectiveGuofang) +
    Number(input.pillarOverride) +
    Number(Boolean(input.tiebanMainSettings && Number(input.tiebanMainSettings.dayunSteps) !== 8))
  );
}

export function countHeluoAdvancedMods(heluoSettings?: HeluoSettings): number {
  if (!heluoSettings) return 0;
  return (
    Number(heluoSettings.jiGongMode !== "manualSanYuan") +
    Number(heluoSettings.quHuaGong !== "both") +
    Number(heluoSettings.pureGanKunVariant !== "standard") +
    Number(heluoSettings.liuNianStep2 !== "ying") +
    Number(heluoSettings.liuYueMode !== "direct") +
    Number(Boolean(heluoSettings.showDays)) +
    Number(Number(heluoSettings.huangdiOffset) !== 2697)
  );
}

export function ShuSuanPillarOverrideFields({
  pillarOverride,
  pillarOverrideError,
  setPillarOverride,
  overridePillars,
  setOverridePillars,
}: {
  pillarOverride: boolean;
  pillarOverrideError: string;
  setPillarOverride: (next: boolean) => void;
  overridePillars: { year: string; month: string; day: string; hour: string };
  setOverridePillars: React.Dispatch<
    React.SetStateAction<{ year: string; month: string; day: string; hour: string }>
  >;
}) {
  return (
    <>
      <FieldSelect
        label="四柱覆写"
        value={pillarOverride ? "1" : "0"}
        onChange={(v) => setPillarOverride(v === "1")}
        options={[
          { value: "0", label: "自动换算" },
          { value: "1", label: "手动覆写" },
        ]}
      />
      {pillarOverrideError && <p role="alert">{pillarOverrideError}</p>}
      {pillarOverride && (
        <>
          <p className="shusuan-native-setting-hint">
            每格一位天干 + 一位地支；留空或非干支文字回退自动值，阴阳不配的组合须修正。
          </p>
          <div className="shusuan-pillar-fields">
            {(["year", "month", "day", "hour"] as const).map((k) => (
              <ShadcnInput
                key={k}
                type="text"
                className="shusuan-pillar-field"
                maxLength={2}
                aria-label={`四柱覆写${k === "year" ? "年柱" : k === "month" ? "月柱" : k === "day" ? "日柱" : "时柱"}`}
                value={overridePillars[k]}
                onChange={(e) => setOverridePillars((prev) => ({ ...prev, [k]: e.target.value }))}
                placeholder={k === "year" ? "年柱" : k === "month" ? "月柱" : k === "day" ? "日柱" : "时柱"}
              />
            ))}
          </div>
        </>
      )}
    </>
  );
}
