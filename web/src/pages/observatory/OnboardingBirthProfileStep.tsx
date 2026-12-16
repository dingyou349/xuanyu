import { Check, MapPin, Sparkles } from "lucide-react";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { getLunarLeapMonth, LUNAR_DAY_NAMES } from "../../utils/lunarSolarUtils";
import { DEFAULT_SAMPLE_DATE, formatCoordTag, LUNAR_YEARS } from "./onboardingCityHelper";
import type { OnboardingBirthFormState } from "./useOnboardingBirthForm";

export interface OnboardingBirthProfileStepProps {
  form: OnboardingBirthFormState;
  onBack: () => void;
  onSkipToStep3: () => void;
}

export function OnboardingBirthProfileStep({
  form,
  onBack,
  onSkipToStep3,
}: OnboardingBirthProfileStepProps) {
  const {
    smartText, setSmartText, smartHint,
    formName, setFormName,
    calendarMode, formDate, setFormDate,
    lunarYear, lunarMonth, lunarDay, lunarIsLeap, lunarMonths, lunarMaxDays,
    formTime, setFormTime,
    formGender, setFormGender,
    formCityName, confirmedCity, citySuggestionsOpen, setCitySuggestionsOpen, citySuggestions,
    livePreview, formError, saving,
    applyLunarDate, handleSwitchCalendar,
    handleSmartParse, handleCityInputChange, handleConfirmCity, handleSaveProfile,
  } = form;

  return (
    <form className="xy-onb-body" onSubmit={(e) => void handleSaveProfile(e)}>
      <h3 className="xy-onb-title">30 秒建个人生辰档案</h3>
      <p className="xy-onb-desc">
        当前已默认预填「{DEFAULT_SAMPLE_DATE} 示例命盘」。修改为你的生辰或粘贴一句话，立即校准真太阳时：
      </p>

      <div className="xy-onb-smart-box">
        <Input
          type="text" className="xy-onb-input" aria-label="一句话快速建档"
          placeholder="试试输入：1995年3月15日 14:20 女 北京" value={smartText}
          onChange={(e) => setSmartText(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); handleSmartParse(); } }}
        />
        <button type="button" className="xy-onb-btn-secondary" onClick={handleSmartParse}>
          <Sparkles size={14} aria-hidden="true" />
          <span>智能填入</span>
        </button>
      </div>
      {smartHint && <p className="xy-onb-smart-hint" role="status">{smartHint}</p>}

      <div className="xy-onb-form-grid">
        <label className="xy-onb-field">
          <span className="xy-onb-label">姓名 / 称呼</span>
          <Input type="text" className="xy-onb-input" value={formName} onChange={(e) => setFormName(e.target.value)} placeholder="例如：林清" />
        </label>

        <div className="xy-onb-field">
          <span className="xy-onb-label">性别</span>
          <div className="xy-onb-gender-group" role="group" aria-label="性别">
            <button type="button" className={`xy-onb-gender-btn${formGender === "female" ? " is-active" : ""}`} aria-pressed={formGender === "female"} onClick={() => setFormGender("female")}>
              女（坤造）
            </button>
            <button type="button" className={`xy-onb-gender-btn${formGender === "male" ? " is-active" : ""}`} aria-pressed={formGender === "male"} onClick={() => setFormGender("male")}>
              男（乾造）
            </button>
          </div>
        </div>

        <div className="xy-onb-field">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="xy-onb-birth-date" className="xy-onb-label">{calendarMode === "solar" ? "公历出生日期" : "农历出生日期"}</label>
            <div className="inline-flex rounded-full border border-xy-hairline bg-xy-surface-sunken p-0.5 text-xs" role="group" aria-label="出生历法">
              {(["solar", "lunar"] as const).map((cal) => (
                <button
                  key={cal} type="button" aria-pressed={calendarMode === cal}
                  className={`rounded-full px-2.5 py-0.5 font-medium ${calendarMode === cal ? "bg-xy-accent-soft text-xy-accent" : "text-xy-text-secondary"}`}
                  onClick={() => handleSwitchCalendar(cal)}
                >
                  {cal === "solar" ? "公历" : "农历"}
                </button>
              ))}
            </div>
          </div>
          {calendarMode === "solar" ? (
            <Input id="xy-onb-birth-date" type="date" className="xy-onb-input xy-telemetry-num" value={formDate} onChange={(e) => setFormDate(e.target.value)} />
          ) : (
            <div className="flex flex-col gap-1">
              <div className="grid grid-cols-3 gap-1.5">
                <NativeSelect aria-label="农历年份" className="w-full" value={lunarYear} onChange={(e) => {
                  const nextY = Number(e.target.value);
                  const safeLeap = lunarIsLeap && getLunarLeapMonth(nextY) === lunarMonth;
                  applyLunarDate(nextY, lunarMonth, lunarDay, safeLeap);
                }}>
                  {LUNAR_YEARS.map((y) => <option key={y} value={y}>{y}年</option>)}
                </NativeSelect>
                <NativeSelect aria-label="农历月份" className="w-full" value={lunarIsLeap ? -lunarMonth : lunarMonth} onChange={(e) => {
                  const raw = Number(e.target.value);
                  applyLunarDate(lunarYear, Math.abs(raw), lunarDay, raw < 0);
                }}>
                  {lunarMonths.map((m) => <option key={m.isLeap ? -m.month : m.month} value={m.isLeap ? -m.month : m.month}>{m.label}</option>)}
                </NativeSelect>
                <NativeSelect aria-label="农历日期" className="w-full" value={lunarDay} onChange={(e) => applyLunarDate(lunarYear, lunarMonth, Number(e.target.value), lunarIsLeap)}>
                  {Array.from({ length: lunarMaxDays }, (_, idx) => (
                    <option key={idx + 1} value={idx + 1}>{LUNAR_DAY_NAMES[idx] || `${idx + 1}日`}</option>
                  ))}
                </NativeSelect>
              </div>
              <small className="text-xs text-xy-text-secondary">对应公历 {formDate}</small>
            </div>
          )}
        </div>

        <label className="xy-onb-field">
          <span className="xy-onb-label">出生时刻</span>
          <Input type="time" className="xy-onb-input xy-telemetry-num" value={formTime} onChange={(e) => setFormTime(e.target.value)} />
        </label>

        <div className="xy-onb-field is-full">
          <label htmlFor="xy-onb-birth-city" className="xy-onb-label">出生地点（用于校准真太阳时）</label>
          <Input
            id="xy-onb-birth-city" type="text" className="xy-onb-input" value={formCityName}
            onFocus={() => setCitySuggestionsOpen(true)}
            onChange={(e) => handleCityInputChange(e.target.value)}
            placeholder="搜索国内省市或海外城市，如 北京、杭州、东京、纽约"
            autoComplete="off"
          />
          {confirmedCity ? (
            <div className="mt-1 inline-flex w-fit items-center gap-1.5 rounded-full border border-xy-accent/40 bg-xy-accent-soft px-2.5 py-1 text-xs font-medium text-xy-accent" data-testid="onb-confirmed-city">
              <Check size={12} aria-hidden="true" />
              <span>已确认：{confirmedCity.title} · UTC{confirmedCity.zone} · {formatCoordTag(confirmedCity.lng, confirmedCity.lat)}</span>
            </div>
          ) : (
            <p className="m-0 mt-1 text-xs text-xy-text-secondary">请从下方候选列表中点选城市以确认经纬度与时区</p>
          )}
          {citySuggestionsOpen && !confirmedCity && formCityName.trim().length > 0 && (
            <div role="listbox" aria-label="出生地点候选" className="mt-1.5 flex max-h-40 flex-col gap-1 overflow-y-auto rounded-lg border border-xy-hairline-strong bg-xy-surface p-1">
              {citySuggestions.length > 0 ? citySuggestions.map((city, idx) => (
                <button
                  key={`${city.title}-${city.lng}-${city.lat}-${idx}`} type="button" role="option" aria-selected={false}
                  className="flex min-h-9 items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-xs text-xy-text hover:bg-xy-accent-soft"
                  onClick={() => handleConfirmCity(city)}
                >
                  <span className="inline-flex items-center gap-1.5 font-medium">
                    <MapPin size={12} className="text-xy-accent" aria-hidden="true" />
                    <span>{city.title}</span>
                    <small className="text-xy-text-muted">{city.subtitle}</small>
                  </span>
                  <span className="xy-telemetry-num text-xy-text-secondary">UTC{city.zone} · {formatCoordTag(city.lng, city.lat)}</span>
                </button>
              )) : (
                <p className="m-0 px-2.5 py-2 text-xs text-xy-text-muted">未找到匹配城市，请更换城市关键词或输入省市名称（例如：杭州、东京、纽约）。</p>
              )}
            </div>
          )}
        </div>
      </div>

      {livePreview && (
        <div className="xy-onb-preview-strip xy-telemetry-num" aria-live="polite">
          <span>{livePreview.zodiac}</span><span>·</span><span>{livePreview.baziLine}</span><span>·</span>
          <span>真太阳时 {livePreview.trueSolarTime.slice(0, 5)}</span>
        </div>
      )}

      {formError && <p className="xy-onb-smart-hint is-error" role="alert">{formError}</p>}

      <div className="xy-onb-actions">
        <button type="button" className="xy-onb-btn-secondary" onClick={onBack}>上一步</button>
        <div className="xy-onb-actions-right">
          <button type="button" className="xy-onb-btn-secondary" onClick={onSkipToStep3}>先用示例盘看看</button>
          <button type="submit" className="xy-onb-btn-primary" disabled={saving}>
            <span>{saving ? "保存中…" : "保存并设为当前档案"}</span>
          </button>
        </div>
      </div>
    </form>
  );
}
