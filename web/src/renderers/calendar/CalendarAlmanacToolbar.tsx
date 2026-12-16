import type { ReactNode } from "react";
import { ArrowLeft } from "lucide-react";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { FieldSelect, TextInput } from "../../components/shared";
import { CivilTimeStepper } from "../../components/time/CivilTimeControls";
import { shiftAstroCivilTime, type AstroCivilStep } from "../shared/civilTime";
import { LIEXIU_USE_OPTIONS, TONGSHU_SCHOOLS } from "../../platform/calendar/tongshuSchools.js";
import { TONGSHU_TERMS, TONGSHU_TERM_CATEGORIES } from "../../platform/calendar/tongshuData.js";
import { GANZHI_60 } from "../../platform/fengshui/fengshuiData.js";
import type { TongshuSettings } from "../../platform/calendar/tongshuSettings";
import type {
  AlmanacView,
  EventCategoryOption,
  TongshuSchoolMeta,
  TongshuSchoolNeeds,
  TongshuTermItem,
} from "./calendarTypes";

const SCHOOL_OPTIONS = (TONGSHU_SCHOOLS as TongshuSchoolMeta[]).map((s) => ({
  value: s.key || "",
  label: s.label || "",
}));

const TERM_GROUPS = (TONGSHU_TERM_CATEGORIES as string[]).map((cat) => {
  const termsMap = TONGSHU_TERMS as Record<string, TongshuTermItem[] | undefined>;
  return {
    header: cat,
    options: (termsMap[cat] || []).map((t) => ({ value: t.name, label: t.name })),
  };
});

/** 通书流派按注册表 needs 渲染参数控件（event / liexiuUse / mingYear 三类）。 */
function TongshuControls({
  settings,
  needs,
  onChange,
}: {
  settings: TongshuSettings;
  needs: TongshuSchoolNeeds;
  onChange: (patch: Partial<TongshuSettings>) => void;
}) {
  return (
    <>
      <div className="pd-tool-group calendar-school-field">
        <span className="pd-label">通书法</span>
        <FieldSelect
          ariaLabel="通书择日法"
          value={settings.school}
          onChange={(school) => onChange({ school })}
          options={SCHOOL_OPTIONS}
        />
      </div>
      {needs.event ? (
        <div className="pd-tool-group">
          <span className="pd-label">用事</span>
          <FieldSelect
            ariaLabel="通书用事"
            value={settings.event}
            onChange={(event) => onChange({ event })}
            groups={TERM_GROUPS}
          />
        </div>
      ) : null}
      {needs.liexiuUse ? (
        <div className="pd-tool-group">
          <span className="pd-label">用事类</span>
          <FieldSelect
            ariaLabel="通书用事类"
            value={settings.liexiuUse}
            onChange={(liexiuUse) => onChange({ liexiuUse })}
            options={LIEXIU_USE_OPTIONS}
          />
        </div>
      ) : null}
      {needs.mingYear ? (
        <div className="pd-tool-group">
          <span className="pd-label">主事仙命年</span>
          <FieldSelect
            ariaLabel="通书命主生年"
            value={settings.mingYear}
            onChange={(mingYear) => onChange({ mingYear })}
            options={(GANZHI_60 as string[]).map((gz) => ({ value: gz, label: gz }))}
          />
        </div>
      ) : null}
    </>
  );
}

export interface CalendarAlmanacToolbarProps {
  view: AlmanacView;
  zeriMode: boolean;
  y: number;
  m: number;
  d: number;
  hour: number;
  ymd: string;
  yearDraft: string;
  availableDays: number[];
  dateStep: AstroCivilStep;
  settings: TongshuSettings;
  tongshuNeeds: TongshuSchoolNeeds;
  yearCategory: string;
  yearCategories: EventCategoryOption[];
  includeBurial: boolean;
  actions?: ReactNode;
  onChangeView: (view: AlmanacView) => void;
  onUpdateSettings: (patch: Partial<TongshuSettings>) => void;
  onYearDraftChange: (value: string) => void;
  onCommitYear: () => void;
  onResetYearDraft: () => void;
  onSelectMonth: (month: number) => void;
  onSelectDay: (day: number) => void;
  onSelectHour: (hour: number) => void;
  onDateStepChange: (step: AstroCivilStep) => void;
  onSelectDate: (value: unknown) => boolean;
  onSelectToday: () => void;
  onYearCategoryChange: (category: string) => void;
  onIncludeBurialChange: (include: boolean) => void;
}

export function CalendarAlmanacToolbar({
  view,
  zeriMode,
  m,
  d,
  hour,
  ymd,
  yearDraft,
  availableDays,
  dateStep,
  settings,
  tongshuNeeds,
  yearCategory,
  yearCategories,
  includeBurial,
  actions,
  onChangeView,
  onUpdateSettings,
  onYearDraftChange,
  onCommitYear,
  onResetYearDraft,
  onSelectMonth,
  onSelectDay,
  onSelectHour,
  onDateStepChange,
  onSelectDate,
  onSelectToday,
  onYearCategoryChange,
  onIncludeBurialChange,
}: CalendarAlmanacToolbarProps) {
  return (
    <div data-workbench-settings="" className="xuanyu-pd-toolbar calendar-p4-toolbar" aria-label="黄历设置" data-calendar-view={view}>
      {zeriMode && (
        <div className="pd-tool-group calendar-p4-view-group">
          <span className="pd-label">视图</span>
          <FieldSelect
            ariaLabel="黄历视图"
            value={view}
            onChange={onChangeView}
            options={[
              { value: "huangli", label: "老黄历" },
              { value: "year", label: "年度吉凶榜" },
            ]}
          />
        </div>
      )}
      {view === "tongshu" && (
        <div
          className="calendar-school-controls"
          data-options={Object.keys(tongshuNeeds).length > 0 || undefined}
          role="group"
          aria-label="通书流派参数"
        >
          <TongshuControls settings={settings} needs={tongshuNeeds} onChange={onUpdateSettings} />
        </div>
      )}
      {view !== "rizi" && view !== "year" && (
        <>
          <div className="pd-tool-group">
            <span className="pd-label">年</span>
            <TextInput
              aria-label="黄历年"
              type="number"
              value={yearDraft}
              onChange={(e) => onYearDraftChange(e.target.value)}
              onBlur={onCommitYear}
              onKeyDown={(e) => {
                if (e.nativeEvent.isComposing || e.keyCode === 229) return;
                if (e.key === "Enter") onCommitYear();
                else if (e.key === "Escape") onResetYearDraft();
              }}
              className="calendar-p4-year-input px-2 text-center tabular-nums"
            />
          </div>
          <div className="pd-tool-group">
            <span className="pd-label">月</span>
            <FieldSelect
              ariaLabel="黄历月"
              value={m}
              onChange={onSelectMonth}
              options={Array.from({ length: 12 }, (_, index) => ({ value: index + 1, label: String(index + 1) }))}
            />
          </div>
          <div className="pd-tool-group">
            <span className="pd-label">日</span>
            <FieldSelect
              ariaLabel="黄历日"
              value={d}
              onChange={(next) => {
                if (availableDays.includes(next)) onSelectDay(next);
              }}
              options={availableDays.map((dayItem) => ({ value: dayItem, label: String(dayItem) }))}
            />
          </div>
          {view === "huangli" && (
            <div className="pd-tool-group">
              <span className="pd-label">时辰</span>
              <TextInput
                aria-label="黄历时辰"
                type="number"
                min={0}
                max={23}
                value={hour}
                onChange={(e) => onSelectHour(Number(e.target.value))}
                className="calendar-p4-hour-input px-2 text-center tabular-nums"
              />
            </div>
          )}
          <CivilTimeStepper
            label="黄历"
            step={dateStep}
            stepOptions={view === "tongshu" ? ["1y", "1mo", "1d"] : ["1y", "1mo"]}
            onStepChange={onDateStepChange}
            onShift={(direction) => {
              try { onSelectDate(shiftAstroCivilTime(ymd, "12:00:00", dateStep, direction).date); } catch { /* 保留当前有效日期 */ }
            }}
            onNow={onSelectToday}
            nowAriaLabel="黄历此刻"
            onApply={onCommitYear}
            applyAriaLabel="黄历确定"
            applyVariant="outline"
          />
        </>
      )}
      {view === "year" && (
        <>
          <ShadcnButton size="sm" onClick={() => onChangeView("huangli")} variant="outline" type="button" aria-label="返回老黄历">
            <ArrowLeft aria-hidden="true" data-icon="inline-start" />返回老黄历
          </ShadcnButton>
          <div className="pd-tool-group calendar-p4-year-controls">
            <span className="pd-label">事项</span>
            <FieldSelect
              ariaLabel="年度吉凶事项"
              value={yearCategory}
              onChange={onYearCategoryChange}
              options={yearCategories.map(({ key, label }) => ({ value: key, label }))}
            />
          </div>
          <label className="calendar-p4-burial-toggle">
            含丧葬{" "}
            <Switch
              size="sm"
              checked={includeBurial}
              onCheckedChange={onIncludeBurialChange}
            />
          </label>
        </>
      )}
      {actions}
    </div>
  );
}
