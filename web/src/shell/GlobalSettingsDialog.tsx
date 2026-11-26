import { NumberDraftInput } from "@/components/ui/number-field";
import { FieldRow } from "@/components/shared/FieldLayout";
import { Button as ShadcnButton } from "@/components/ui/button";
import { TechniqueProviderSettings } from '../techniques/TechniqueProviderSettings';
/**
 * 全局设置弹窗（原版 PageHeader.js:871-924 的 globalsettings 弹窗）。
 *
 * 四项都是"真设置"：写的就是各技法算盘时直读的 localStorage.globalSetup，改完下次排盘即
 * 生效（见 shell/globalSettings.ts 顶部注释）。原版还有第三项「时间算法（真太阳时 / 平太阳时
 * / 直接时间）」——本版没有跨技法的 globalSetup 键，时间取法在各技法自己的参数面板里
 * （如 renderers/shusuan/HeluoNativePeriodPanel.tsx:300「出生时间取法」），因此这里不放
 * 一个没人读的假开关，差异写进 docs/parity/2026-10-23-topbar-residual-gap.md。
 */
import { useCallback, useEffect, useId, useState } from "react";
import type { CSSProperties } from "react";
import { XQModal, XQSegmentedControl } from "../components/xq-ui";
import { usesBrowserCalculation } from "../platform/apiTransport";
import { BrowserCalculationCacheSettings } from "./BrowserCalculationCacheSettings";
import {
  GLOBAL_SETTINGS_LIMITS,
  globalSettingsSummary,
  readGlobalSettings,
  resetGlobalSettings,
  writeGlobalSettings,
} from "./globalSettings";
import type { DayBoundary, GlobalSettings, LateZiHourMode } from "./globalSettings";

const bodyStyle: CSSProperties = { display: "grid", gap: "var(--xy-space-4, 16px)" };
const sectionStyle: CSSProperties = { display: "grid", gap: "var(--xy-space-2, 8px)" };
const noteStyle: CSSProperties = {
  margin: 0,
  fontSize: "var(--xy-text-xs, 12px)",
  lineHeight: 1.6,
  color: "var(--xy-text-muted)",
};

const DAY_BOUNDARY_OPTIONS: { value: DayBoundary; label: string }[] = [
  { value: "after23", label: "23 点算第二天" },
  { value: "after24", label: "24 点算第二天" },
];

const LATE_ZI_HOUR_OPTIONS: { value: LateZiHourMode; label: string }[] = [
  { value: "nextDay", label: "次日日干起子时" },
  { value: "today", label: "今日日干起子时" },
];

interface NumberFieldProps {
  label: string;
  hint: string;
  value: number;
  min: number;
  max: number;
  onCommit: (value: number) => void;
}

/** 数字项：只在失焦 / 回车时提交，输入过程不会被夹取打断。 */
function NumberField({ label, hint, value, min, max, onCommit }: NumberFieldProps) {
  const id = useId();
  return <FieldRow label={label} htmlFor={id} hint={hint}>
    <NumberDraftInput id={id} value={value} min={min} max={max} onCommit={onCommit}
      inputMode="numeric" aria-describedby={`${id}-hint`} />
  </FieldRow>;
}

export interface GlobalSettingsDialogProps {
  open: boolean;
  onClose: () => void;
}

export function GlobalSettingsDialog({ open, onClose }: GlobalSettingsDialogProps) {
  const [settings, setSettings] = useState<GlobalSettings>(() => readGlobalSettings());

  useEffect(() => {
    if (open) setSettings(readGlobalSettings());
  }, [open]);

  const commit = useCallback((patch: Partial<GlobalSettings>) => {
    setSettings(writeGlobalSettings(patch));
  }, []);

  const reset = useCallback(() => {
    setSettings(resetGlobalSettings());
  }, []);

  const maxRowsLimit = GLOBAL_SETTINGS_LIMITS.zeriSnapshotMaxRows;
  const explainLimit = GLOBAL_SETTINGS_LIMITS.zeriSnapshotExplainRows;

  return (
    <XQModal
      open={open}
      title="全局设置"
      onClose={onClose}
      footer={
        <>
          <ShadcnButton unstyled
            type="button"
            className="xy-btn xy-btn-ghost xy-btn-sm"
            data-testid="global-settings-reset"
            onClick={reset}
          >
            恢复默认
          </ShadcnButton>
          <ShadcnButton unstyled
            type="button"
            className="xy-btn xy-btn-primary xy-btn-sm"
            data-testid="global-settings-done"
            style={{ marginLeft: "auto" }}
            onClick={onClose}
          >
            完成
          </ShadcnButton>
        </>
      }
    >
      <div data-testid="global-settings-dialog" style={bodyStyle}>
        <TechniqueProviderSettings />
        {open && usesBrowserCalculation() && <BrowserCalculationCacheSettings />}
        <section style={sectionStyle}>
          <h3 className="xy-field-label" style={{ margin: 0 }}>
            日界点
          </h3>
          <XQSegmentedControl<DayBoundary>
            label="日界点"
            value={settings.dayBoundary}
            options={DAY_BOUNDARY_OPTIONS}
            onChange={(value) => commit({ dayBoundary: value })}
          />
          <p style={noteStyle}>
            23 点算第二天：23:00–24:00 出生时四柱日柱进位次日（默认，与原版一致）。
            24 点算第二天：日柱守今、24 点才换日柱。日柱之外的农历月日与紫微起数走同一口径。
          </p>
        </section>

        <section style={sectionStyle}>
          <h3 className="xy-field-label" style={{ margin: 0 }}>
            晚子时 · 时柱起干
          </h3>
          <XQSegmentedControl<LateZiHourMode>
            label="晚子时时柱起干"
            value={settings.lateZiHourMode}
            options={LATE_ZI_HOUR_OPTIONS}
            onChange={(value) => commit({ lateZiHourMode: value })}
          />
          <p style={noteStyle}>
            与日界点完全独立：只影响 23:00–24:00 这一小时的时干取哪一天的日干起子时，其它时辰无差别。
          </p>
        </section>

        <section style={sectionStyle}>
          <h3 className="xy-field-label" style={{ margin: 0 }}>
            择日 AI 快照
          </h3>
          <NumberField
            label="命中清单最多列出（段）"
            hint={"可选 " + maxRowsLimit.min + "–" + maxRowsLimit.max + "，默认 " + maxRowsLimit.fallback}
            value={settings.zeriSnapshotMaxRows}
            min={maxRowsLimit.min}
            max={maxRowsLimit.max}
            onCommit={(value) => commit({ zeriSnapshotMaxRows: value })}
          />
          <NumberField
            label="前 N 段附判读树（段）"
            hint={
              "可选 " + explainLimit.min + "–" + explainLimit.max + "，默认 " + explainLimit.fallback + "，0 = 不附"
            }
            value={settings.zeriSnapshotExplainRows}
            min={explainLimit.min}
            max={explainLimit.max}
            onCommit={(value) => commit({ zeriSnapshotExplainRows: value })}
          />
          <p style={noteStyle}>
            择日九宿主、天星择日的 AI 快照按这里的上限取行，不再写死 60 行 / 前 3 行。
          </p>
        </section>

        <p role="status" data-testid="global-settings-summary" style={{ ...noteStyle, color: "var(--xy-text-secondary)" }}>
          当前：{globalSettingsSummary(settings)}。改动即时保存，作用于之后的排盘与 AI 快照；已经排好的命盘不会自动重算。
        </p>
      </div>
    </XQModal>
  );
}

export default GlobalSettingsDialog;
