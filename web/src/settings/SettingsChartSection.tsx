import { useCallback, useEffect, useId, useState, type ReactNode } from "react";
import { RotateCcw } from "lucide-react";
import { FieldRow } from "@/components/shared/FieldLayout";
import { Button } from "@/components/ui/button";
import { Disclosure } from "@/components/ui/disclosure";
import { NumberDraftInput } from "@/components/ui/number-field";
import { FieldSelect, RadioSegmentedControl } from "../components/shared";
import type { TechniqueSettingsDomain } from "../design/techniqueCapabilities";
import { usesBrowserCalculation } from "../platform/apiTransport";
import {
  ASTRO_WHEEL_VISUAL_PRESETS,
  type AstroWheelVisualStyle,
} from "../renderers/astro/astroWheelVisualStore";
import {
  WHEEL_ART_OPTIONS,
  useWheelArt,
  writeWheelArt,
  type SharedWheelArt,
} from "../renderers/astroSettings/wheelArtStore";
import { BrowserCalculationCacheSettings } from "../shell/BrowserCalculationCacheSettings";
import {
  GLOBAL_SETTINGS_LIMITS,
  globalSettingsSummary,
  readGlobalSettings,
  resetGlobalSettings,
  writeGlobalSettings,
  type DayBoundary,
  type GlobalSettings,
  type LateZiHourMode,
} from "../shell/globalSettings";
import { TechniqueProviderSettings } from "../techniques/TechniqueProviderSettings";
import { resetClassicalSharedDefaults, SettingsChartExtras } from "./SettingsChartExtras";

const DAY_BOUNDARY_OPTIONS: { value: DayBoundary; label: string }[] = [
  { value: "after23", label: "23 点算第二天" },
  { value: "after24", label: "24 点算第二天" },
];

const LATE_ZI_HOUR_OPTIONS: { value: LateZiHourMode; label: string }[] = [
  { value: "nextDay", label: "次日日干起子时" },
  { value: "today", label: "今日日干起子时" },
];

function NumberField({
  label,
  hint,
  value,
  min,
  max,
  onCommit,
}: {
  label: string;
  hint: string;
  value: number;
  min: number;
  max: number;
  onCommit: (value: number) => void;
}) {
  const id = useId();
  return (
    <FieldRow label={label} htmlFor={id} hint={hint}>
      <NumberDraftInput
        id={id}
        value={value}
        min={min}
        max={max}
        onCommit={onCommit}
        inputMode="numeric"
        aria-describedby={`${id}-hint`}
      />
    </FieldRow>
  );
}

export interface SettingsChartSectionProps {
  open?: boolean;
  activeDomains?: readonly TechniqueSettingsDomain[];
  activeTechniqueLabel?: string;
  onClose?: () => void;
}

export function SettingsChartSection({
  open = true,
  activeDomains,
  activeTechniqueLabel,
  onClose,
}: SettingsChartSectionProps) {
  "use no memo";
  const [settings, setSettings] = useState<GlobalSettings>(() => readGlobalSettings());
  const wheelArt = useWheelArt();

  useEffect(() => {
    if (open) setSettings(readGlobalSettings());
  }, [open]);

  const commit = useCallback((patch: Partial<GlobalSettings>) => {
    setSettings(writeGlobalSettings(patch));
  }, []);

  const reset = useCallback(() => {
    writeWheelArt("classic");
    resetClassicalSharedDefaults();
    setSettings(resetGlobalSettings());
  }, []);

  const maxRowsLimit = GLOBAL_SETTINGS_LIMITS.zeriSnapshotMaxRows;
  const explainLimit = GLOBAL_SETTINGS_LIMITS.zeriSnapshotExplainRows;
  const activeVisualPreset = ASTRO_WHEEL_VISUAL_PRESETS.find((item) => item.key === settings.wheelVisualStyle);
  const isDomainActive = (domain: TechniqueSettingsDomain) => Boolean(activeDomains?.includes(domain));

  const domainSections: { domain: TechniqueSettingsDomain; node: ReactNode }[] = [
    {
      domain: "astro-wheel-style",
      node: (
        <section
          key="astro-wheel-style"
          data-settings-domain="astro"
          data-domain-active={isDomainActive("astro-wheel-style") ? "true" : "false"}
          className="xy-cgpt-row xy-cgpt-row-stack"
          aria-label="全站星盘样式"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="xy-cgpt-row-label">全站星盘样式与构图</span>
            <span className={`xy-cgpt-scope-badge${isDomainActive("astro-wheel-style") ? " is-active" : ""}`}>
              {isDomainActive("astro-wheel-style") ? "当前技法生效" : "仅影响西洋占星"}
            </span>
          </div>
          <RadioSegmentedControl<AstroWheelVisualStyle>
            label="全站星盘样式"
            value={settings.wheelVisualStyle}
            options={ASTRO_WHEEL_VISUAL_PRESETS.map((preset) => ({
              value: preset.key,
              label: preset.shortLabel,
            }))}
            onChange={(value) => commit({ wheelVisualStyle: value })}
          />
          <FieldSelect<SharedWheelArt>
            label="默认盘面构图"
            value={wheelArt}
            onChange={(value) => writeWheelArt(value)}
            options={[...WHEEL_ART_OPTIONS]}
          />
          <p className="xy-cgpt-row-hint">
            {activeVisualPreset?.hint}。切换后，本命、分至、合盘、推运、返照、卜卦、世运、择时与辅助星盘都会同步更新。
          </p>
        </section>
      ),
    },
    {
      domain: "chinese-calendar",
      node: (
        <div
          key="chinese-calendar"
          data-settings-domain="chinese-calendar"
          data-domain-active={isDomainActive("chinese-calendar") ? "true" : "false"}
          className="xy-cgpt-row-list border-b border-xy-hairline"
        >
          <section className="xy-cgpt-row xy-cgpt-row-stack" aria-label="日界点">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="xy-cgpt-row-label">日界点</span>
              <span className={`xy-cgpt-scope-badge${isDomainActive("chinese-calendar") ? " is-active" : ""}`}>
                {isDomainActive("chinese-calendar") ? "当前技法生效" : "仅影响中式历算"}
              </span>
            </div>
            <div data-testid="global-settings-day-boundary">
              <RadioSegmentedControl<DayBoundary>
                label="日界点"
                value={settings.dayBoundary}
                options={DAY_BOUNDARY_OPTIONS}
                onChange={(value) => commit({ dayBoundary: value })}
              />
            </div>
            <p className="xy-cgpt-row-hint">
              23 点算第二天：23:00–24:00 出生时四柱日柱进位次日（默认）。24 点算第二天：24 点后再换日柱。农历月日与紫微起数同步遵循同一规则。
            </p>
          </section>

          <section className="xy-cgpt-row xy-cgpt-row-stack" aria-label="晚子时时柱起干">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="xy-cgpt-row-label">晚子时 · 时柱起干</span>
              <span className={`xy-cgpt-scope-badge${isDomainActive("chinese-calendar") ? " is-active" : ""}`}>
                {isDomainActive("chinese-calendar") ? "当前技法生效" : "仅影响中式历算"}
              </span>
            </div>
            <div data-testid="global-settings-late-zi">
              <RadioSegmentedControl<LateZiHourMode>
                label="晚子时时柱起干"
                value={settings.lateZiHourMode}
                options={LATE_ZI_HOUR_OPTIONS}
                onChange={(value) => commit({ lateZiHourMode: value })}
              />
            </div>
            <p className="xy-cgpt-row-hint">
              与日界点相互独立，仅影响 23:00–24:00 这一小时的时干起法，其它时辰不受影响。
            </p>
          </section>
        </div>
      ),
    },
    {
      domain: "zeri",
      node: (
        <section
          key="zeri"
          data-settings-domain="zeri"
          data-domain-active={isDomainActive("zeri") ? "true" : "false"}
          className="xy-cgpt-row xy-cgpt-row-stack"
          aria-label="择日 AI 盘面摘要"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="xy-cgpt-row-label">择日 AI 盘面摘要</span>
            <span className={`xy-cgpt-scope-badge${isDomainActive("zeri") ? " is-active" : ""}`}>
              {isDomainActive("zeri") ? "当前技法生效" : "仅影响择日 AI"}
            </span>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <NumberField
              label="命中清单最多列出（段）"
              hint={`范围 ${maxRowsLimit.min}–${maxRowsLimit.max}，默认 ${maxRowsLimit.fallback}`}
              value={settings.zeriSnapshotMaxRows}
              min={maxRowsLimit.min}
              max={maxRowsLimit.max}
              onCommit={(value) => commit({ zeriSnapshotMaxRows: value })}
            />
            <NumberField
              label="前 N 段附推演脉络（段）"
              hint={`范围 ${explainLimit.min}–${explainLimit.max}，默认 ${explainLimit.fallback}`}
              value={settings.zeriSnapshotExplainRows}
              min={explainLimit.min}
              max={explainLimit.max}
              onCommit={(value) => commit({ zeriSnapshotExplainRows: value })}
            />
          </div>
        </section>
      ),
    },
  ];

  const orderedSections = [...domainSections].sort(
    (a, b) => Number(isDomainActive(b.domain)) - Number(isDomainActive(a.domain)),
  );

  return (
    <div data-testid="global-settings-dialog">
      <header className="xy-cgpt-settings-section-head">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <h3 className="xy-cgpt-settings-section-title">排盘与历算</h3>
            <p className="xy-cgpt-settings-section-desc">
              改动会即时保存并作用于你之后的排盘、古籍阅读与摘要，已保存的历史命盘不会自动漂移。
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <Button
              type="button"
              variant="ghost"
              size="xs"
              data-testid="global-settings-reset"
              onClick={reset}
            >
              <RotateCcw className="size-3.5" aria-hidden="true" />
              <span>恢复默认</span>
            </Button>
            {onClose ? (
              <Button
                type="button"
                variant="outline"
                size="xs"
                data-testid="global-settings-done"
                onClick={onClose}
              >
                完成
              </Button>
            ) : null}
          </div>
        </div>
      </header>

      {activeTechniqueLabel && activeDomains?.some((d) => d !== "general") ? (
        <p className="xy-cgpt-summary-note mt-2 mb-1">
          当前正在查看「{activeTechniqueLabel}」，已将直接生效的排盘口径置顶展示。
        </p>
      ) : null}

      <div className="xy-cgpt-row-list">
        {orderedSections.map((entry) => entry.node)}
        <SettingsChartExtras open={open} />
      </div>

      {open && usesBrowserCalculation() ? (
        <div className="pt-3">
          <BrowserCalculationCacheSettings />
        </div>
      ) : null}

      <div className="pt-3">
        <Disclosure summary="高级 · 排盘计算选项" className="rounded-xl">
          <TechniqueProviderSettings />
        </Disclosure>
      </div>

      <p role="status" data-testid="global-settings-summary" className="xy-cgpt-summary-note">
        当前：{globalSettingsSummary(settings)}。改动会即时保存，并作用于你之后的排盘与盘面摘要；已排好的命盘不会自动重算。
      </p>
    </div>
  );
}
