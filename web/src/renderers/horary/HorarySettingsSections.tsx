import { Textarea as ShadcnTextarea } from "@/components/ui/textarea";
import { Input as ShadcnInput } from "@/components/ui/input";
import { Button as ShadcnButton } from "@/components/ui/button";
import type { ReactNode } from "react";
import { FieldSelect, RadioSegmentedControl, SidebarSection } from "../../components/shared";
import { Checkbox } from "../../components/ui/checkbox";
import { HORARY_SCHOOL_ORDER, overrideCount } from "../../platform/horary/horarySchools.js";
import { PANEL_GROUP_ORDER, PANEL_GROUP_OF } from "../../platform/horary/horaryCore.js";
import { convertLatToStr, convertLonToStr } from "../../platform/horary/astroHelper.js";
import { writeHoraryPageSettings } from "../../platform/horary/horaryPageSettings";
import { CityPickerModal } from "../../components/CityPickerModal";
import {
  HORARY_CAMP_LIST,
  HORARY_CATEGORY_LIST,
  HORARY_PARAM_SPECS,
  HORARY_SCHOOL_MAP,
  HORARY_TEXT,
  horaryNum,
  horaryText,
  type HoraryCaseState,
  type HoraryMidpointResult,
  type HoraryParamSpecItem,
  type HorarySchoolConfig,
} from "./horaryTypes";

function HorarySideSection({ referenceLayout, title, label, storageKey, children }: {
  referenceLayout: boolean; title: string; label: string; storageKey: string; children: ReactNode;
}) {
  if (referenceLayout) return <SidebarSection title={title} storageKey={storageKey} role="region" aria-label={label}>{children}</SidebarSection>;
  return <section style={HORARY_TEXT.section} aria-label={label}><h3 style={HORARY_TEXT.head}>{title}</h3>{children}</section>;
}

const LAYER_OPTIONS = [
  ["chartFocus", "盘面聚焦征象宫"],
  ["overlayPerfection", "盘面完成法连线"],
  ["overlayAntiscia", "盘面映点标记"],
  ["overlayTerms", "界限环按界主着色"],
  ["overlayStars", "恒星命中轮缘标注"],
] as const;

export type HoraryLayerFlags = {
  chartFocus: boolean;
  overlayPerfection: boolean;
  overlayAntiscia: boolean;
  overlayTerms: boolean;
  overlayStars: boolean;
};

export interface HorarySettingsSectionsProps {
  controlId: string;
  referenceLayout: boolean;
  dateStr?: string;
  timeStr?: string;
  zone?: string;
  schoolId: string;
  school: HorarySchoolConfig;
  category: string;
  overrides: Record<string, unknown>;
  opts: Record<string, unknown>;
  effective: Record<string, unknown>;
  questionText: string;
  castingCamp: string;
  sincerityConfirmed: boolean;
  confirmYouthMatch: boolean;
  isEventChart: boolean;
  layers: HoraryLayerFlags;
  layerDisabled: boolean;
  termRingEnabled: boolean;
  querentDate: string;
  querentTime: string;
  querentZone: string;
  querentLon: string;
  querentLat: string;
  querentPlace: string;
  querentPickerOpen: boolean;
  campError: string;
  midpoint: HoraryMidpointResult | null;
  onQuestionTextChange: (value: string) => void;
  onSchoolSelect: (value: string) => void;
  onCategoryChange: (value: string) => void;
  onCastingCampChange: (value: string) => void;
  onParamChange: (key: string, value: unknown, presetValue: unknown) => void;
  onResetOverrides: () => void;
  onLayerChange: (key: keyof HoraryLayerFlags, value: boolean) => void;
  onSincerityChange: (value: boolean) => void;
  onYouthChange: (value: boolean) => void;
  onEventChartChange: (value: boolean) => void;
  onQuerentDateChange: (value: string) => void;
  onQuerentTimeChange: (value: string) => void;
  onQuerentZoneChange: (value: string) => void;
  onQuerentLonChange: (value: string) => void;
  onQuerentLatChange: (value: string) => void;
  onQuerentPlaceChange: (value: string) => void;
  onQuerentPickerOpenChange: (open: boolean) => void;
  onApplyCampClick: () => void;
  caseStateSnapshot?: HoraryCaseState;
}

export function HorarySettingsSections(props: HorarySettingsSectionsProps) {
  const {
    controlId, referenceLayout, dateStr, timeStr, zone, schoolId, school, category,
    overrides, opts, effective, questionText, castingCamp, sincerityConfirmed,
    confirmYouthMatch, isEventChart, layers, layerDisabled, termRingEnabled,
    querentDate, querentTime, querentZone, querentLon, querentLat, querentPlace,
    querentPickerOpen, campError, midpoint,
  } = props;

  const panelGroupOrder = PANEL_GROUP_ORDER as string[];
  const panelGroupOf = PANEL_GROUP_OF as Record<string, string>;
  const orderedParams = panelGroupOrder.flatMap((group) =>
    HORARY_PARAM_SPECS.filter((p) => p.scope === "horary" && (panelGroupOf[p.key] || panelGroupOrder[0]) === group),
  );

  const paramControl = (p: HoraryParamSpecItem, advanced: boolean) => {
    const label = advanced && (p.key === "personScope" || p.key === "querentGender") ? `判读参数：${p.label}` : p.label;
    const preset = school.backend?.[p.key] ?? school.judge?.[p.key] ?? p.default;
    if (p.type === "switch") {
      return (
        <label key={p.key} className={advanced && p.label.length >= 7 ? "horary-param-full" : undefined} style={HORARY_TEXT.field}>
          <Checkbox
            aria-label={label}
            checked={Boolean(opts[p.key] ?? effective[p.key])}
            disabled={p.key === "refranationIncludeSignChange" && !opts.refranationAsDestruction}
            title={p.key === "refranationIncludeSignChange" && !opts.refranationAsDestruction ? "须先开「撤回作独立破坏」" : p.key === "includeOuter" && Number(effective.tradition) !== 0 ? "古典星集预设只影响盘面显示；判读是否计入三王星由本开关定" : undefined}
            onCheckedChange={(value) => props.onParamChange(p.key, value, preset)}
          />
          {p.label}{overrides[p.key] !== undefined && advanced ? " ·改" : ""}
        </label>
      );
    }
    return (
      <div key={p.key} className="horary-param-select" style={{ ...HORARY_TEXT.field, minWidth: 0 }}>
        <label htmlFor={`${controlId}-param-${p.key}`}>{p.label}{overrides[p.key] !== undefined && advanced ? " ·改" : ""}</label>
        <FieldSelect
          id={`${controlId}-param-${p.key}`}
          ariaLabel={label}
          value={String(opts[p.key] ?? effective[p.key])}
          options={(p.options || []).map((o) => ({ value: String(o.value), label: o.label }))}
          onChange={(value) => {
            const hit = (p.options || []).find((o) => String(o.value) === value);
            props.onParamChange(p.key, hit ? hit.value : value, preset);
          }}
        />
      </div>
    );
  };

  return (
    <>
      <HorarySideSection referenceLayout={referenceLayout} title={referenceLayout ? "卜卦设置" : "卜卦（Horary）"} label="卜卦问事信息" storageKey="horary.opts">
        <div className={referenceLayout ? "horary-reference-primary-fields" : undefined} style={HORARY_TEXT.grid}>
          <label style={HORARY_TEXT.field}>所问之事（自由问句）
            {referenceLayout ? (
              <ShadcnTextarea unstyled aria-label="所问之事" rows={2} maxLength={200} value={questionText} placeholder="用一句话写下所问之事" onChange={(e) => props.onQuestionTextChange(e.target.value)} />
            ) : (
              <ShadcnInput unstyled aria-label="所问之事" maxLength={200} value={questionText} placeholder="用一句话写下所问之事" onChange={(e) => props.onQuestionTextChange(e.target.value)} />
            )}
          </label>
          <div style={{ ...HORARY_TEXT.field, minWidth: 0 }}><label htmlFor={`${controlId}-school`}>判读流派</label>
            <FieldSelect id={`${controlId}-school`} ariaLabel="判读流派" value={schoolId}
              options={(HORARY_SCHOOL_ORDER as string[]).map((id) => ({ value: id, label: HORARY_SCHOOL_MAP[id].cn }))}
              onChange={props.onSchoolSelect} />
          </div>
          <div style={{ ...HORARY_TEXT.field, minWidth: 0 }}><label htmlFor={`${controlId}-category`}>问题类别</label>
            <FieldSelect id={`${controlId}-category`} ariaLabel="问题类别" value={category} options={HORARY_CATEGORY_LIST} onChange={props.onCategoryChange} />
          </div>
          {referenceLayout && ["personScope", "querentGender"].map((key) => {
            const spec = HORARY_PARAM_SPECS.find((item) => item.key === key);
            if (!spec) return null;
            return (
              <div key={key} style={{ ...HORARY_TEXT.field, minWidth: 0 }}>
                <label htmlFor={`${controlId}-primary-${key}`}>{spec.label}</label>
                <FieldSelect id={`${controlId}-primary-${key}`} ariaLabel={spec.label} value={String(overrides[key] ?? spec.default)}
                  options={(spec.options || []).map((option) => ({ value: String(option.value), label: option.label }))}
                  onChange={(value) => props.onParamChange(key, value, spec.default)} />
              </div>
            );
          })}
          {referenceLayout ? (
            <div className="horary-reference-camp"><span>起盘阵营</span>
              <RadioSegmentedControl ariaLabel="起盘阵营" value={castingCamp} options={HORARY_CAMP_LIST} onChange={props.onCastingCampChange} />
            </div>
          ) : (
            <div style={{ ...HORARY_TEXT.field, minWidth: 0 }}><label htmlFor={`${controlId}-camp`}>起盘阵营</label>
              <FieldSelect id={`${controlId}-camp`} ariaLabel="起盘阵营" value={castingCamp} options={HORARY_CAMP_LIST} onChange={props.onCastingCampChange} />
            </div>
          )}
        </div>
        <p style={HORARY_TEXT.line}>
          判读流派：<b>{school.cn}</b> · {school.desc}
          {overrideCount(overrides) > 0 ? `（已自定义 ${overrideCount(overrides)} 项）` : ""}
        </p>
        <p style={HORARY_TEXT.line}>问事时刻：{horaryText(dateStr)} {timeStr || ""}　时区：{horaryText(zone)}</p>
        <div className={referenceLayout ? "horary-reference-layer-fields" : undefined} style={HORARY_TEXT.grid}>
          {referenceLayout && LAYER_OPTIONS.map(([key, label]) => (
            <label key={key} style={HORARY_TEXT.field}>{label}
              <Checkbox aria-label={label} checked={layers[key]}
                disabled={layerDisabled || (key === "overlayTerms" && !termRingEnabled)}
                title={layerDisabled ? "方形盘不画判读叠层，仅经典圆盘下生效" : key === "overlayTerms" && !termRingEnabled ? "需先在「设置 → 星盘设置」开启「界」显示环" : undefined}
                onCheckedChange={(value) => { props.onLayerChange(key, value); writeHoraryPageSettings({ [key]: value }); }} />
            </label>
          ))}
          <label style={HORARY_TEXT.field}>真诚自评<Checkbox aria-label="真诚自评" checked={sincerityConfirmed} onCheckedChange={props.onSincerityChange} /></label>
          <label style={HORARY_TEXT.field}>体貌合上升<Checkbox aria-label="体貌合上升" checked={confirmYouthMatch} onCheckedChange={props.onYouthChange} /></label>
          <label style={HORARY_TEXT.field}>事件盘（客观时刻）<Checkbox aria-label="事件盘" checked={isEventChart} onCheckedChange={props.onEventChartChange} /></label>
        </div>
        {castingCamp !== "astrologer" ? (
          <div style={{ marginTop: 8 }}>
            <div style={HORARY_TEXT.grid}>
              {referenceLayout && (
                <>
                  <label style={HORARY_TEXT.field}>问卜者日期<ShadcnInput unstyled aria-label="问卜者日期" value={querentDate} placeholder="YYYY-MM-DD" onChange={(e) => props.onQuerentDateChange(e.target.value)} /></label>
                  <label style={HORARY_TEXT.field}>问卜者时刻<ShadcnInput unstyled aria-label="问卜者时刻" value={querentTime} placeholder="HH:MM:SS" onChange={(e) => props.onQuerentTimeChange(e.target.value)} /></label>
                  <label style={HORARY_TEXT.field}>问卜者时区<ShadcnInput unstyled aria-label="问卜者时区" value={querentZone} placeholder={zone || "+08:00"} onChange={(e) => props.onQuerentZoneChange(e.target.value)} /></label>
                </>
              )}
              <label style={HORARY_TEXT.field}>问卜者经度（十进制）<ShadcnInput unstyled aria-label="问卜者经度" value={querentLon} placeholder="请输入经度" onChange={(e) => props.onQuerentLonChange(e.target.value)} /></label>
              <label style={HORARY_TEXT.field}>问卜者纬度（十进制）<ShadcnInput unstyled aria-label="问卜者纬度" value={querentLat} placeholder="请输入纬度" onChange={(e) => props.onQuerentLatChange(e.target.value)} /></label>
            </div>
            {referenceLayout && (
              <>
                <ShadcnButton unstyled type="button" onClick={() => props.onQuerentPickerOpenChange(true)}>选择问卜者地点</ShadcnButton>
                {querentPlace && <span>{querentPlace}</span>}
                <ShadcnButton unstyled type="button" onClick={props.onApplyCampClick}>按阵营写入起盘时地</ShadcnButton>
                {campError && <p role="alert">{campError}</p>}
                <CityPickerModal staged isOpen={querentPickerOpen} resetOnReopen initialCityName={querentPlace || "问卜者地点"}
                  initialLatitude={querentLat.trim() ? Number(querentLat) : undefined}
                  initialLongitude={querentLon.trim() ? Number(querentLon) : undefined} initialZone={querentZone || zone}
                  onCancel={() => props.onQuerentPickerOpenChange(false)}
                  onConfirm={(location) => {
                    props.onQuerentLatChange(String(location.latitude));
                    props.onQuerentLonChange(String(location.longitude));
                    props.onQuerentZoneChange(location.zone || querentZone);
                    props.onQuerentPlaceChange(location.fullName || location.city || "");
                    props.onQuerentPickerOpenChange(false);
                  }} />
              </>
            )}
            <p style={HORARY_TEXT.line} aria-label="时空中点">
              {midpoint && midpoint.ok && midpoint.lat !== undefined && midpoint.lng !== undefined
                ? `${midpoint.kind === "midpoint" ? "时空中点（两 GPS 点的大圆中点）" : "问卜者地点"}：${convertLonToStr(midpoint.lng)} · ${convertLatToStr(midpoint.lat)}（经度 ${horaryNum(midpoint.lng, 4)}°，纬度 ${horaryNum(midpoint.lat, 4)}°）`
                : `暂无数据：请补充${midpoint && midpoint.kind === "midpoint" ? "本盘经纬度与" : ""}问卜者经纬度（十进制）。`}
            </p>
          </div>
        ) : null}
      </HorarySideSection>

      <HorarySideSection referenceLayout={referenceLayout} title="判读参数（卜卦专属）" label="卜卦判读参数" storageKey="horary.advanced">
        {referenceLayout && <p style={HORARY_TEXT.line}>当前：<b>{school.cn}</b>{overrideCount(overrides) > 0 ? ` ·（已自定义 ${overrideCount(overrides)} 项）` : ""}</p>}
        {referenceLayout && overrideCount(overrides) > 0 && (
          <ShadcnButton unstyled type="button" onClick={props.onResetOverrides}>恢复本档默认</ShadcnButton>
        )}
        {referenceLayout ? (
          <>
            <div className="horary-reference-param-selects">{orderedParams.filter((p) => p.type !== "switch").map((p) => paramControl(p, true))}</div>
            <div className="horary-reference-param-switches">
              {orderedParams.filter((p) => p.type === "switch").sort((a, b) => Number(b.label.length >= 7) - Number(a.label.length >= 7)).map((p) => paramControl(p, true))}
            </div>
          </>
        ) : panelGroupOrder.map((group) => {
          const specs = orderedParams.filter((p) => (panelGroupOf[p.key] || panelGroupOrder[0]) === group && p.key !== "personScope" && p.key !== "querentGender");
          if (!specs.length) return null;
          return (
            <details key={group} open={group === "考量"} style={{ marginBottom: 6 }}>
              <summary style={{ fontSize: 12.5, cursor: "pointer" }}>{group}</summary>
              <div style={HORARY_TEXT.grid}>{specs.map((p) => paramControl(p, false))}</div>
            </details>
          );
        })}
      </HorarySideSection>
    </>
  );
}
