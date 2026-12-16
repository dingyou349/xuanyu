import { NumberDraftInput } from "@/components/ui/number-field";
import { FieldRow } from "@/components/shared/FieldLayout";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Disclosure } from "@/components/ui/disclosure";
import { TechniqueProviderSettings } from "../techniques/TechniqueProviderSettings";
/**
 * 全局设置弹窗（原版 PageHeader.js:871-924 的 globalsettings 弹窗）。
 *
 * 各项都是"真设置"：写的就是各技法直读的 localStorage.globalSetup，改完实时生效或作用于下次排盘。
 */
import { useCallback, useEffect, useId, useState, type ReactNode } from "react";
import { AppModal, FieldSelect, RadioSegmentedControl } from "../components/shared";
import { StudioIdentityPreferenceControl } from "../components/workbench/StudioIdentityPreferenceControl";
import { usesBrowserCalculation } from "../platform/apiTransport";
import { BrowserCalculationCacheSettings } from "./BrowserCalculationCacheSettings";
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
import {
  GLOBAL_SETTINGS_LIMITS,
  globalSettingsSummary,
  readGlobalSettings,
  resetGlobalSettings,
  writeGlobalSettings,
} from "./globalSettings";
import type { DayBoundary, GlobalSettings, LateZiHourMode } from "./globalSettings";
import type { TechniqueSettingsDomain } from "../design/techniqueCapabilities";

const SECTION_CARD_CLASS = "grid gap-2.5 rounded-2xl border border-xy-hairline bg-xy-surface p-3.5";
const ACTIVE_CARD_CLASS = "grid gap-2.5 rounded-2xl border border-xy-accent/45 bg-xy-surface p-3.5";
const NOTE_CLASS = "m-0 text-xs leading-relaxed text-xy-text-muted";
const SCOPE_BADGE_ACTIVE = "inline-flex items-center rounded-full border border-xy-accent/40 bg-xy-accent/10 px-2 py-0.5 text-[11px] font-medium text-xy-accent";
const SCOPE_BADGE_IDLE = "inline-flex items-center rounded-full border border-xy-hairline bg-xy-surface-sunken px-2 py-0.5 text-[11px] text-xy-text-muted";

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

export interface GlobalSettingsDialogProps {
  open: boolean;
  onClose: () => void;
  activeDomains?: readonly TechniqueSettingsDomain[];
  activeTechniqueLabel?: string;
}

export function GlobalSettingsDialog({ open, onClose, activeDomains, activeTechniqueLabel }: GlobalSettingsDialogProps) {
  // usesBrowserCalculation() reads runtime transport mode rather than React state.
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
    setSettings(resetGlobalSettings());
  }, []);

  const maxRowsLimit = GLOBAL_SETTINGS_LIMITS.zeriSnapshotMaxRows;
  const explainLimit = GLOBAL_SETTINGS_LIMITS.zeriSnapshotExplainRows;
  const activeVisualPreset = ASTRO_WHEEL_VISUAL_PRESETS.find((item) => item.key === settings.wheelVisualStyle);
  const isDomainActive = (domain: TechniqueSettingsDomain) => Boolean(activeDomains?.includes(domain));

  const domainCards: { domain: TechniqueSettingsDomain; node: ReactNode }[] = [
    {
      domain: "astro-wheel-style",
      node: (
        <section
          key="astro-wheel-style"
          data-settings-domain="astro"
          data-domain-active={isDomainActive("astro-wheel-style") ? "true" : "false"}
          className={isDomainActive("astro-wheel-style") ? ACTIVE_CARD_CLASS : SECTION_CARD_CLASS}
          aria-label="全站星盘样式"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="xy-field-label m-0">全站星盘样式</h3>
            <span className={isDomainActive("astro-wheel-style") ? SCOPE_BADGE_ACTIVE : SCOPE_BADGE_IDLE}>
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
          <p className={NOTE_CLASS}>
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
          className="grid gap-3.5"
        >
          <section className={isDomainActive("chinese-calendar") ? ACTIVE_CARD_CLASS : SECTION_CARD_CLASS}>
            <div className="flex items-center justify-between gap-2">
              <h3 className="xy-field-label m-0">日界点</h3>
              <span className={isDomainActive("chinese-calendar") ? SCOPE_BADGE_ACTIVE : SCOPE_BADGE_IDLE}>
                {isDomainActive("chinese-calendar") ? "当前技法生效" : "仅影响中式历算"}
              </span>
            </div>
            <RadioSegmentedControl<DayBoundary>
              label="日界点"
              value={settings.dayBoundary}
              options={DAY_BOUNDARY_OPTIONS}
              onChange={(value) => commit({ dayBoundary: value })}
            />
            <p className={NOTE_CLASS}>
              23 点算第二天：23:00–24:00 出生时四柱日柱进位次日（默认）。24 点算第二天：24 点后再换日柱。农历月日与紫微起数同步遵循同一规则。
            </p>
          </section>

          <section className={isDomainActive("chinese-calendar") ? ACTIVE_CARD_CLASS : SECTION_CARD_CLASS}>
            <div className="flex items-center justify-between gap-2">
              <h3 className="xy-field-label m-0">晚子时 · 时柱起干</h3>
              <span className={isDomainActive("chinese-calendar") ? SCOPE_BADGE_ACTIVE : SCOPE_BADGE_IDLE}>
                {isDomainActive("chinese-calendar") ? "当前技法生效" : "仅影响中式历算"}
              </span>
            </div>
            <RadioSegmentedControl<LateZiHourMode>
              label="晚子时时柱起干"
              value={settings.lateZiHourMode}
              options={LATE_ZI_HOUR_OPTIONS}
              onChange={(value) => commit({ lateZiHourMode: value })}
            />
            <p className={NOTE_CLASS}>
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
          className={isDomainActive("zeri") ? ACTIVE_CARD_CLASS : SECTION_CARD_CLASS}
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="xy-field-label m-0">择日 AI 盘面摘要</h3>
            <span className={isDomainActive("zeri") ? SCOPE_BADGE_ACTIVE : SCOPE_BADGE_IDLE}>
              {isDomainActive("zeri") ? "当前技法生效" : "仅影响择日"}
            </span>
          </div>
          <NumberField
            label="命中清单最多列出（段）"
            hint={"可选 " + maxRowsLimit.min + "–" + maxRowsLimit.max + "，默认 " + maxRowsLimit.fallback}
            value={settings.zeriSnapshotMaxRows}
            min={maxRowsLimit.min}
            max={maxRowsLimit.max}
            onCommit={(value) => commit({ zeriSnapshotMaxRows: value })}
          />
          <NumberField
            label="前 N 段附推演脉络（段）"
            hint={
              "可选 " + explainLimit.min + "–" + explainLimit.max + "，默认 " + explainLimit.fallback + "，0 = 不附"
            }
            value={settings.zeriSnapshotExplainRows}
            min={explainLimit.min}
            max={explainLimit.max}
            onCommit={(value) => commit({ zeriSnapshotExplainRows: value })}
          />
          <p className={NOTE_CLASS}>
            九类择日体系与天星择日整理给灵枢问策的盘面摘要会按这里的上限展示条文，方便你控制篇幅。
          </p>
        </section>
      ),
    },
  ];
  const orderedDomainCards = [...domainCards].sort(
    (a, b) => Number(isDomainActive(b.domain)) - Number(isDomainActive(a.domain)),
  );

  return (
    <AppModal
      open={open}
      title="全局设置"
      onClose={onClose}
      footer={
        <>
          <ShadcnButton
            unstyled
            type="button"
            className="xy-btn xy-btn-ghost xy-btn-sm"
            data-testid="global-settings-reset"
            onClick={reset}
          >
            恢复默认
          </ShadcnButton>
          <ShadcnButton
            unstyled
            type="button"
            className="xy-btn xy-btn-primary xy-btn-sm ml-auto"
            data-testid="global-settings-done"
            onClick={onClose}
          >
            完成
          </ShadcnButton>
        </>
      }
    >
      <div data-testid="global-settings-dialog" className="grid gap-3.5">
        {activeTechniqueLabel && activeDomains?.some((d) => d !== "general") ? (
          <p className="m-0 rounded-xl border border-xy-accent/30 bg-xy-accent/5 px-3 py-2 text-xs text-xy-text-secondary">
            当前正在查看「{activeTechniqueLabel}」，已将直接生效的设置置于上方。
          </p>
        ) : null}
        <StudioIdentityPreferenceControl />

        {orderedDomainCards.map((entry) => entry.node)}
        {open && usesBrowserCalculation() && <BrowserCalculationCacheSettings />}

        <Disclosure summary="高级 · 排盘计算选项" className="rounded-(--xy-r-card,14px)">
          <TechniqueProviderSettings />
        </Disclosure>

        <p
          role="status"
          data-testid="global-settings-summary"
          className="m-0 rounded-2xl border border-xy-hairline bg-xy-surface-sunken px-3.5 py-2.5 text-xs leading-relaxed text-xy-text-secondary"
        >
          当前：{globalSettingsSummary(settings)}。改动会即时保存，并作用于你之后的排盘与盘面摘要；已排好的命盘不会自动重算。
        </p>
      </div>
    </AppModal>
  );
}
