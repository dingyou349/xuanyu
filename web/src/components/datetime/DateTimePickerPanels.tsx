import { Button as ShadcnButton } from "@/components/ui/button";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { WheelColumn } from "../ScrollWheelPicker";
import { DI_ZHI, type LunarDateResult, type TrueSolarTimeResult } from "../../utils/lunarSolarUtils";
import {
  HOUR_ITEMS,
  LUNAR_YEAR_ITEMS,
  MINUTE_ITEMS,
  MONTH_ITEMS,
  SHICHEN_LIST,
  STEP_BUTTONS,
  pad2,
  type DateTimeStepField,
  type WheelOption,
} from "./dateTimePickerUtils";

export function DateTimeTelemetryBar({
  solarTimeInfo,
  isHistoricalDst,
  allowTrueSolarTime,
  longitude,
  onDeductDstHour,
  onAdoptTrueSolarTime,
}: {
  solarTimeInfo: TrueSolarTimeResult;
  isHistoricalDst: boolean;
  allowTrueSolarTime: boolean;
  longitude: number;
  onDeductDstHour: () => void;
  onAdoptTrueSolarTime: () => void;
}) {
  return (
    <div className="picker-advanced-telemetry-bar">
      {isHistoricalDst && (
        <div className="dst-alert-tag" title="1986-1991年中国实行夏令时，当时时钟拨快1小时">
          <span>处于历史夏令时期间</span>
          <ShadcnButton type="button" variant="outline" size="xs" className="dst-quick-action-btn" onClick={onDeductDstHour} title="将钟表时间自动减1小时">
            扣减1小时
          </ShadcnButton>
        </div>
      )}

      {allowTrueSolarTime && (
        <div className="solar-time-status-pill">
          <span className="solar-label">
            真太阳时校正 (经度 {longitude.toFixed(1)}°): <strong>{solarTimeInfo.formattedOffset}</strong>
          </span>
          <span className="solar-preview">≈ {solarTimeInfo.trueSolarTimeStr.slice(0, 5)}</span>
          <ShadcnButton type="button" variant="outline" size="xs" className="solar-apply-btn" onClick={onAdoptTrueSolarTime} title="采用校正后的真太阳时">
            采用校正
          </ShadcnButton>
        </div>
      )}
    </div>
  );
}

export function DateTimeProPrecisionPanel({
  zone,
  longitude,
  dateFormatted,
  timeFormatted,
  onShiftSeconds,
  onZeroSeconds,
  onStep,
}: {
  zone?: string;
  longitude: number;
  dateFormatted: string;
  timeFormatted: string;
  onShiftSeconds: (delta: number) => void;
  onZeroSeconds: () => void;
  onStep: (field: DateTimeStepField, delta: number) => void;
}) {
  return (
    <div className="flex flex-col gap-2.5 bg-xy-surface-sunken px-4 py-3" role="region" aria-label="专业精密时间调节">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-xy-text-secondary">
        <span>精密校时 · 时区 {zone ? `UTC${zone}` : "当地时区"} · 经度 {longitude.toFixed(2)}°</span>
        <span className="xy-telemetry-num font-semibold text-xy-text">{dateFormatted} {timeFormatted}</span>
      </div>
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="秒级微调">
        <span className="text-xs text-xy-text-muted">秒级调节:</span>
        {([-10, -1, 1, 10] as const).map((delta) => (
          <ShadcnButton key={delta} variant="outline" size="xs" type="button" onClick={() => onShiftSeconds(delta)}>
            {delta > 0 ? `+${delta}秒` : `${delta}秒`}
          </ShadcnButton>
        ))}
        <ShadcnButton variant="outline" size="xs" type="button" onClick={onZeroSeconds}>
          秒归零
        </ShadcnButton>
      </div>
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="历法步进微调">
        <span className="text-xs text-xy-text-muted">步进微调:</span>
        {STEP_BUTTONS.map(({ field, delta, label, title }) => (
          <ShadcnButton key={`pro-${label}`} variant="toolbar" size="xs" type="button" onClick={() => onStep(field, delta)} title={title}>
            {label}
          </ShadcnButton>
        ))}
      </div>
    </div>
  );
}

export function DateTimeGanZhiBoard({
  currentLunar,
  hour,
  minute,
  onSelectHour,
}: {
  currentLunar: LunarDateResult | null;
  hour: number;
  minute: number;
  onSelectHour: (h: number) => void;
}) {
  return (
    <div className="picker-ganzhi-interactive-board">
      <div className="flex items-center justify-between gap-2 text-xs text-xy-text-secondary">
        <span>当前四柱干支（随日期自动换算）</span>
        <span>点选下方时辰快速定位</span>
      </div>
      <div className="ganzhi-pillars-display" aria-label="当前四柱干支换算预览">
        {([
          ["年柱", currentLunar?.ganzhiYear, `${currentLunar?.shengXiao}年`],
          ["月柱", currentLunar?.ganzhiMonth, currentLunar?.lunarMonthStr],
          ["日柱", currentLunar?.ganzhiDay, currentLunar?.lunarDayStr],
          ["时辰", `${DI_ZHI[Math.floor((hour + 1) / 2) % 12]}时`, `${pad2(hour)}:${pad2(minute)}`],
        ] as const).map(([label, val, sub]) => (
          <div key={label} className="pillar-box">
            <span className="p-label">{label}</span>
            <strong className="p-val">{val}</strong>
            <small className="p-sub">{sub}</small>
          </div>
        ))}
      </div>

      <RadioGroup
        className="shichen-picker-grid"
        aria-label="十二时辰快速定位"
        value={SHICHEN_LIST[Math.floor((hour + 1) / 2) % 12].name}
        onValueChange={(value) => {
          const selected = SHICHEN_LIST.find((sc) => sc.name === value);
          if (selected) onSelectHour(selected.hour);
        }}
      >
        {SHICHEN_LIST.map((sc) => {
          const isActive = Math.floor((hour + 1) / 2) % 12 === Math.floor((sc.hour + 1) / 2) % 12;
          return (
            <RadioGroupItem
              variant="segment"
              value={sc.name}
              nativeButton
              render={<button type="button" />}
              key={sc.name}
              className={`shichen-btn ${isActive ? "active" : ""}`}
              onClick={() => { if (isActive) onSelectHour(sc.hour); }}
              aria-label={`${sc.name} ${sc.range}`}
            >
              <span>{sc.name}</span>
              <small>{sc.range.slice(0, 5)}</small>
            </RadioGroupItem>
          );
        })}
      </RadioGroup>
    </div>
  );
}

export function DateTimeWheelColumns({
  calendarTab,
  yearPickerTitle,
  colPrefix,
  year,
  month,
  day,
  hour,
  minute,
  yearItems,
  dayItems,
  lunarYear,
  lunarMonth,
  lunarDay,
  lunarIsLeap,
  lunarMonthItems,
  lunarDayItems,
  onSolarDateChange,
  onLunarYearChange,
  onLunarMonthChange,
  onLunarDayChange,
  onHourChange,
  onMinuteChange,
}: {
  calendarTab: "solar" | "lunar";
  yearPickerTitle: string;
  colPrefix: string;
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  yearItems: WheelOption[];
  dayItems: WheelOption[];
  lunarYear: number;
  lunarMonth: number;
  lunarDay: number;
  lunarIsLeap: boolean;
  lunarMonthItems: WheelOption[];
  lunarDayItems: WheelOption[];
  onSolarDateChange: (y: number, m: number, d: number) => void;
  onLunarYearChange: (y: number) => void;
  onLunarMonthChange: (encodedMonth: number) => void;
  onLunarDayChange: (d: number) => void;
  onHourChange: (h: number) => void;
  onMinuteChange: (m: number) => void;
}) {
  return (
    <div className="wheel-picker-columns-grid">
      {calendarTab === "lunar" ? (
        <>
          <WheelColumn items={LUNAR_YEAR_ITEMS} value={lunarYear} onChange={onLunarYearChange} ariaLabel={yearPickerTitle} className="col-year" />
          <WheelColumn items={lunarMonthItems} value={lunarIsLeap ? -lunarMonth : lunarMonth} onChange={onLunarMonthChange} ariaLabel={`${colPrefix}月份选择`} className="col-month" />
          <WheelColumn items={lunarDayItems} value={lunarDay} onChange={onLunarDayChange} ariaLabel={`${colPrefix}日期选择`} className="col-day" />
        </>
      ) : (
        <>
          <WheelColumn items={yearItems} value={year} onChange={(value) => onSolarDateChange(value, month, day)} ariaLabel={yearPickerTitle} className="col-year" />
          <WheelColumn items={MONTH_ITEMS} value={month} onChange={(value) => onSolarDateChange(year, value, day)} ariaLabel={`${colPrefix}月份选择`} className="col-month" />
          <WheelColumn items={dayItems} value={day} onChange={(value) => onSolarDateChange(year, month, value)} ariaLabel={`${colPrefix}日期选择`} className="col-day" />
        </>
      )}
      <WheelColumn items={HOUR_ITEMS} value={hour} onChange={onHourChange} ariaLabel={`${colPrefix}小时选择`} className="col-hour" />
      <WheelColumn items={MINUTE_ITEMS} value={minute} onChange={onMinuteChange} ariaLabel={`${colPrefix}分钟选择`} className="col-minute" />
    </div>
  );
}
