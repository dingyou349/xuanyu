import { Button as ShadcnButton } from "@/components/ui/button";
import { Combobox, ComboboxInput, ComboboxItem, ComboboxList } from "@/components/ui/combobox";
import { Input as ShadcnInput } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Calendar, ChevronDown, ChevronUp, MapPin } from "lucide-react";
import { FieldSelect } from "../components/shared/FieldSelect";
import { isChinaHistoricalDST, type RegionSearchResult } from "../data/chinaRegions";

const COMMON_UTC_ZONES = [
  "-12:00", "-11:00", "-10:00", "-09:00", "-08:00", "-07:00", "-06:00", "-05:00",
  "-04:00", "-03:30", "-03:00", "-02:00", "-01:00", "+00:00", "+01:00", "+02:00",
  "+03:00", "+03:30", "+04:00", "+04:30", "+05:00", "+05:30", "+05:45", "+06:00",
  "+06:30", "+07:00", "+08:00", "+08:45", "+09:00", "+09:30", "+10:00", "+10:30",
  "+11:00", "+12:00", "+13:00", "+14:00",
] as const;

export function ProfileBirthLocationSection({
  formId,
  formDate,
  formTime,
  formIsDst,
  formCityName,
  formLongitude,
  formLatitude,
  formZone,
  coordsExpanded,
  pcCitySearch,
  pcCitySuggestionsOpen,
  pcSearchResults,
  onDateChange,
  onTimeChange,
  onSetNowBirthTime,
  onOpenDatePicker,
  onIsDstChange,
  onOpenCityPicker,
  onPcCitySearchChange,
  onPcCitySuggestionsOpenChange,
  onSelectPcCity,
  onToggleCoordsExpanded,
  onLongitudeChange,
  onLatitudeChange,
  onZoneChange,
}: {
  formId: string;
  formDate: string;
  formTime: string;
  formIsDst: boolean;
  formCityName: string;
  formLongitude: number;
  formLatitude: number;
  formZone: string;
  coordsExpanded: boolean;
  pcCitySearch: string;
  pcCitySuggestionsOpen: boolean;
  pcSearchResults: RegionSearchResult[];
  onDateChange: (nextDate: string) => void;
  onTimeChange: (nextTime: string) => void;
  onSetNowBirthTime: () => void;
  onOpenDatePicker: () => void;
  onIsDstChange: (checked: boolean) => void;
  onOpenCityPicker: () => void;
  onPcCitySearchChange: (value: string) => void;
  onPcCitySuggestionsOpenChange: (open: boolean) => void;
  onSelectPcCity: (res: RegionSearchResult) => void;
  onToggleCoordsExpanded: () => void;
  onLongitudeChange: (val: number) => void;
  onLatitudeChange: (val: number) => void;
  onZoneChange: (zone: string) => void;
}) {
  const inHistoricalDstPeriod = isChinaHistoricalDST(formDate);

  return (
    <section className="profile-editor-section" aria-label="时空生辰">
      <div className="profile-section-eyebrow">
        <span className="profile-section-num xy-telemetry-num">02</span>
        <span>时空生辰</span>
      </div>

      {/* Desktop Direct Date/Time Input + Wheel Button */}
      <div className="profile-dt-desktop-row">
        <div className="profile-field-block">
          <label className="profile-field-label" htmlFor={`${formId}-date-direct`}>
            出生日期（公历）
          </label>
          <ShadcnInput
            unstyled
            id={`${formId}-date-direct`}
            type="date"
            className="profile-native-input xy-telemetry-num"
            aria-label="出生日期（公历）"
            value={formDate}
            onChange={(e) => {
              const nextDate = e.target.value;
              if (!nextDate) return;
              onDateChange(nextDate);
            }}
          />
        </div>
        <div className="profile-field-block">
          <label className="profile-field-label" htmlFor={`${formId}-time-direct`}>
            出生时间
          </label>
          <ShadcnInput
            unstyled
            id={`${formId}-time-direct`}
            type="time"
            className="profile-native-input xy-telemetry-num"
            aria-label="出生时间"
            value={formTime.slice(0, 5)}
            onChange={(e) => {
              const nextTime = e.target.value;
              if (!nextTime) return;
              onTimeChange(nextTime.length === 5 ? `${nextTime}:00` : nextTime);
            }}
          />
        </div>
        <div className="profile-dt-quick-actions">
          <ShadcnButton variant="outline" size="compact" type="button" onClick={onSetNowBirthTime} title="一键将时间设为此刻">
            此刻
          </ShadcnButton>
          <ShadcnButton
            variant="outline"
            size="compact"
            type="button"
            onClick={onOpenDatePicker}
            title="呼出公历/农历/干支五列滚轮"
          >
            <Calendar size={13} aria-hidden="true" />
            <span>公农历滚轮</span>
          </ShadcnButton>
        </div>
      </div>

      {/* Mobile Touch Date/Time Trigger Row */}
      <div className="profile-dt-mobile-wrap">
        <button
          type="button"
          className="profile-touch-picker-row"
          aria-label="修改出生日期"
          aria-haspopup="dialog"
          onClick={onOpenDatePicker}
        >
          <span className="profile-touch-picker-left">
            <Calendar size={15} className="text-xy-accent shrink-0" aria-hidden="true" />
            <span className="profile-touch-picker-copy">
              <strong>出生日期（公历）</strong>
              <small>点按呼出五列公农历 / 干支滚轮</small>
            </span>
          </span>
          <span className="profile-touch-picker-val xy-telemetry-num">
            {formDate} {formTime.slice(0, 5)}
            <span className="row-chevron" aria-hidden="true">
              ›
            </span>
          </span>
        </button>
        <button type="button" className="profile-mobile-now-btn" onClick={onSetNowBirthTime}>
          此刻
        </button>
      </div>

      {/* Historical DST Switch */}
      <div className="profile-inline-toggle-row">
        <div className="row-label-group">
          <div className="label-with-info">
            <span className="profile-field-label" id={`${formId}-dst-label`}>
              夏令时
            </span>
            <span className="info-badge" title="中国在1986年至1991年每年4-9月间曾实行夏令时（时钟拨快1小时）">
              ⓘ
            </span>
          </div>
          <span className="row-hint-text" id={`${formId}-dst-hint`}>
            我国 1986–1991 年夏令时执行期需勾选拨慢 1 小时
          </span>
          {inHistoricalDstPeriod && <span className="dst-alert-tag">当前日期处于我国历史夏令时执行期</span>}
        </div>
        <Switch
          checked={formIsDst}
          onCheckedChange={onIsDstChange}
          aria-labelledby={`${formId}-dst-label`}
          aria-describedby={`${formId}-dst-hint`}
        />
      </div>

      {/* Birth Place: Mobile Touch Row + Desktop Instant Combobox + Expandable Coordinates */}
      <div className="profile-field-block">
        <div className="profile-city-label-row">
          <span className="profile-field-label">出生地点 / 经纬坐标</span>
          <span className="profile-city-current-pill">
            <MapPin size={12} aria-hidden="true" />
            <span>{formCityName || "北京 东城"}</span>
          </span>
        </div>

        <button
          type="button"
          className="profile-touch-picker-row profile-city-mobile-btn"
          aria-label="修改出生地点"
          aria-haspopup="dialog"
          onClick={onOpenCityPicker}
        >
          <span className="profile-touch-picker-left">
            <MapPin size={15} className="text-xy-accent shrink-0" aria-hidden="true" />
            <span className="profile-touch-picker-copy">
              <strong>{formCityName || "北京 东城"}</strong>
              <small>三列省市滚轮 / 海外城市检索</small>
            </span>
          </span>
          <span className="row-chevron" aria-hidden="true">
            ›
          </span>
        </button>

        <div className="profile-city-search-shell">
          <Combobox<RegionSearchResult>
            inline={pcCitySuggestionsOpen && pcCitySearch.trim().length > 0}
            open={pcCitySuggestionsOpen && pcCitySearch.trim().length > 0}
            items={pcSearchResults}
            onOpenChange={onPcCitySuggestionsOpenChange}
            value={null}
            inputValue={pcCitySearch}
            onInputValueChange={(value, details) => {
              if (details.reason !== "input-change") {
                details.cancel();
                return;
              }
              onPcCitySearchChange(value);
              onPcCitySuggestionsOpenChange(true);
            }}
            onValueChange={(value) => {
              if (value) onSelectPcCity(value);
            }}
            itemToStringLabel={(value) => value.title}
            filter={null}
          >
            <div className="pc-search-bar-row">
              <ComboboxInput
                type="text"
                className="pc-search-input"
                placeholder="搜索国内省市区县或海外城市（如：杭州、朝阳、东京）"
                aria-label="快速搜索出生城市"
                onFocus={() => onPcCitySuggestionsOpenChange(true)}
                onKeyDown={(event) => {
                  if (event.nativeEvent.isComposing || event.keyCode === 229) {
                    event.preventBaseUIHandler();
                    return;
                  }
                  if (event.key === "Escape" && pcCitySuggestionsOpen && pcCitySearch.trim()) {
                    event.preventDefault();
                    event.stopPropagation();
                    event.preventBaseUIHandler();
                    onPcCitySuggestionsOpenChange(false);
                  } else if (event.key === "ArrowDown" && pcCitySearch.trim()) {
                    onPcCitySuggestionsOpenChange(true);
                  } else if (
                    event.key === "Enter" &&
                    pcCitySearch.trim() &&
                    !event.currentTarget.getAttribute("aria-activedescendant")
                  ) {
                    event.preventDefault();
                  }
                }}
              />
              <ShadcnButton variant="outline" size="compact" type="button" className="pc-wheel-call-btn" onClick={onOpenCityPicker}>
                滚轮 / 地图
              </ShadcnButton>
            </div>
            {pcCitySuggestionsOpen && pcCitySearch.trim().length > 0 && (
              <ComboboxList className="pc-search-suggestions">
                {pcSearchResults.length === 0 && (
                  <div role="status" className="pc-suggestion-empty">
                    未找到匹配城市
                  </div>
                )}
                {pcSearchResults.map((res, i) => (
                  <ComboboxItem value={res} key={`${res.title}-${i}`} className="pc-suggestion-item">
                    <strong>{res.title}</strong>
                    <small className="xy-telemetry-num">
                      E {res.lng.toFixed(2)}° · N {res.lat.toFixed(2)}°
                    </small>
                  </ComboboxItem>
                ))}
              </ComboboxList>
            )}
          </Combobox>
        </div>

        <div className="profile-coords-summary-bar">
          <div className="pc-coords-meta-row xy-telemetry-num">
            <span>经度: {Number(formLongitude).toFixed(4)}°</span>
            <span>纬度: {Number(formLatitude).toFixed(4)}°</span>
            <span>时区: UTC {formZone}</span>
          </div>
          <button
            type="button"
            className="profile-coords-toggle-btn"
            aria-expanded={coordsExpanded}
            onClick={onToggleCoordsExpanded}
          >
            <span>微调坐标</span>
            {coordsExpanded ? <ChevronUp size={12} aria-hidden="true" /> : <ChevronDown size={12} aria-hidden="true" />}
          </button>
        </div>

        {coordsExpanded && (
          <div className="profile-coords-editor-grid" role="group" aria-label="经纬度与时区微调">
            <label className="profile-coord-field">
              <span>经度 (°E)</span>
              <ShadcnInput
                unstyled
                type="number"
                step="0.0001"
                min={-180}
                max={180}
                className="profile-native-input xy-telemetry-num"
                aria-label="自定义经度"
                value={formLongitude}
                onChange={(e) => {
                  const val = parseFloat(e.target.value);
                  if (Number.isFinite(val)) onLongitudeChange(val);
                }}
              />
            </label>
            <label className="profile-coord-field">
              <span>纬度 (°N)</span>
              <ShadcnInput
                unstyled
                type="number"
                step="0.0001"
                min={-90}
                max={90}
                className="profile-native-input xy-telemetry-num"
                aria-label="自定义纬度"
                value={formLatitude}
                onChange={(e) => {
                  const val = parseFloat(e.target.value);
                  if (Number.isFinite(val)) onLatitudeChange(val);
                }}
              />
            </label>
            <div className="profile-coord-field">
              <FieldSelect
                label="UTC 时区"
                ariaLabel="自定义时区"
                density="compact"
                className="w-full profile-native-select-wrap"
                value={
                  COMMON_UTC_ZONES.includes(formZone as (typeof COMMON_UTC_ZONES)[number])
                    ? formZone
                    : formZone || "+08:00"
                }
                onChange={onZoneChange}
                options={[
                  ...(!COMMON_UTC_ZONES.includes(formZone as (typeof COMMON_UTC_ZONES)[number]) && formZone
                    ? [{ value: formZone, label: `UTC ${formZone}` }]
                    : []),
                  ...COMMON_UTC_ZONES.map((z) => ({ value: z, label: `UTC ${z}` })),
                ]}
              />
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
