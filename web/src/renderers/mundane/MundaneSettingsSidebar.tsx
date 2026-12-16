import { Table as SharedTable } from "@/components/ui/table";
import { CivilPlaceField, CivilTimeGroup, CivilTimeStepper } from "@/components/time/CivilTimeControls";
import { Button as ShadcnButton } from "@/components/ui/button";
import { CityPickerModal } from "../../components/CityPickerModal";
import { AppModal, FieldSelect, SidebarSection, TextAreaField, TextInput } from "../../components/shared";
import { Input } from "../../components/ui/input";
import type { ElectionGeo } from "../../platform/election/electionNative";
import { MUNDANE_PAGE_SETTINGS } from "../../platform/mundane/mundanePageSettings";
import { chartZoneCurrentCivil, shiftAstroCivilTime, type AstroCivilStep } from "../shared/civilTime";
import { ASTRO_FULL_HOUSE_SYSTEMS, ASTRO_SIDEREAL_AYANAMSA_OPTIONS } from "../astroSettings/astroOriginalSettingsOptions";
import { WHEEL_ART_OPTIONS, writeRingStyle, writeWheelArt, type SharedRingStyle, type SharedWheelArt } from "../astroSettings/wheelArtStore";
import { DivinationGlossary } from "../horary/DivinationGlossary";
import { DivinationTimeField } from "../shared/DivinationTimeField";
import { CustomAyanamsaFields } from "../horary/CustomAyanamsaFields";
import type { CustomAyanamsa } from "../astroSettings/astroCustomAyanamsa";
import electionStyles from "../shared/astro-event-workbench.module.css";
import {
  ANGULARITY_ORBS,
  INGRESSES,
  MUNDANE_CAPITALS,
  MUNDANE_HORARY_KINDS,
  MUNDANE_INGRESS_RULE_CN,
  MUNDANE_ORB_SCHEME_CN,
  MUNDANE_RULESETS,
  MUNDANE_TYPES,
  SOLUNAR_TYPES,
  SOLUNAR_WEIGHTS,
  regionCandidates,
} from "../../platform/mundane/index";
import {
  signCnOf,
  type MundaneAngularityOrbItem,
  type MundaneBackendTask,
  type MundaneCapital,
  type MundaneGeo,
  type MundaneHoraryKindItem,
  type MundaneIngressItem,
  type MundaneRegionCandidate,
  type MundaneRegionRecord,
  type MundaneRulesetItem,
  type MundaneScanRow,
  type MundaneSolunarTypeItem,
  type MundaneTypeItem,
} from "./mundaneTypes";
import { DANGER, noteStyle } from "./MundaneSharedBlocks";

const solunarWeightsMap = SOLUNAR_WEIGHTS as Record<string, { cn: string }>;
const orbSchemeCnMap = MUNDANE_ORB_SCHEME_CN as Record<string, string>;
const ingressRuleCnMap = MUNDANE_INGRESS_RULE_CN as Record<string, string>;

export interface MundaneSettingsSidebarProps {
  referenceLayout: boolean;
  type: string;
  yearNow: number;
  zoneUse: string;
  geo: MundaneGeo;
  rulesetKey: string;
  orbScheme: string;
  ingressRule: string;
  solunarTypeKey: string;
  solunarWeights: string;
  solunarOrb: number;
  solunarYear: number;
  vedicYear: number;
  vedicYearLen: number;
  mhKind: string;
  eventYear: number;
  ingressTerm: string;
  eventDate: string;
  eventTime: string;
  eventZone: string;
  eventLat: string;
  eventLon: string;
  cityName: string;
  eventBusy: boolean;
  eventError: string;
  missingSavedCustom: boolean;
  step: AstroCivilStep;
  houseSystem: number;
  zodiacal: number;
  ayanamsa: string;
  customAyanamsa: CustomAyanamsa | null;
  ringStyle: SharedRingStyle;
  wheelArt: SharedWheelArt;
  regions: Record<string, MundaneRegionRecord>;
  regionKey: string;
  regionCandidate: string;
  regionAddOpen: boolean;
  regionName: string;
  regionError: string;
  selectedMoment: string;
  scan: MundaneBackendTask<MundaneScanRow[]>;
  ingressRootBusy: boolean;
  canSaveCase: boolean;
  pickerOpen: boolean;
  glossaryOpen: boolean;
  caseOpen: boolean;
  caseName: string;
  caseNotes: string;
  caseBusy: boolean;
  caseError: string;
  onSetRulesetKey: (value: string) => void;
  onSetOrbScheme: (value: string) => void;
  onSetIngressRule: (value: string) => void;
  onSetType: (value: string) => void;
  onSetSolunarTypeKey: (value: string) => void;
  onSetSolunarWeights: (value: string) => void;
  onSetSolunarOrb: (value: number) => void;
  onSetSolunarYear: (value: number) => void;
  onSetVedicYear: (value: number) => void;
  onSetVedicYearLen: (value: number) => void;
  onSetMhKind: (value: string) => void;
  onSetIngressTerm: (value: string) => void;
  onSetEventYear: (value: number) => void;
  onCancelPendingEvent: () => void;
  onRunIngressRoot: (eventKey: string, kind: "solunar" | "vedic") => void;
  onCastIngress: () => void;
  onRunScan: () => void;
  onSelectScanRow: (row: MundaneScanRow) => void;
  onApplyRegion: (key: string, candidateKey?: string) => void;
  onToggleRegionAddOpen: () => void;
  onApplyCapital: (name: string) => void;
  onSetRegionName: (value: string) => void;
  onSaveCurrentRegion: () => void;
  onSetStep: (value: AstroCivilStep) => void;
  onChangeEventMoment: (next: { date: string; time: string }) => void;
  onCommitTimeField: (next: { date: string; time: string; zone: string }) => void;
  onLoadCurrentMoment: (nextGeo?: ElectionGeo) => void;
  onEventError: (message: string) => void;
  onSetPickerOpen: (open: boolean) => void;
  onSetGlossaryOpen: (open: boolean) => void;
  onChangeZodiacal: (zodiacal: number, ayanamsa: string) => void;
  onChangeHouseSystem: (hsys: number) => void;
  onApplyCustomAyanamsa: (next: CustomAyanamsa) => void;
  onOpenSaveCase: () => void;
  onCloseSaveCase: () => void;
  onSetCaseName: (value: string) => void;
  onSetCaseNotes: (value: string) => void;
  onSaveCase: () => void;
  onConfirmCity: (location: { zone?: string; latitude: number; longitude: number; fullName?: string; city?: string }) => void;
}

export function MundaneSettingsSidebar(props: MundaneSettingsSidebarProps) {
  const {
    referenceLayout, type, yearNow, zoneUse, geo, rulesetKey, orbScheme, ingressRule,
    solunarTypeKey, solunarWeights, solunarOrb, solunarYear, vedicYear, vedicYearLen, mhKind,
    eventYear, ingressTerm, eventDate, eventTime, eventZone, eventLat, eventLon, cityName,
    eventBusy, eventError, missingSavedCustom, step, houseSystem, zodiacal, ayanamsa,
    customAyanamsa, ringStyle, wheelArt, regions, regionKey, regionCandidate, regionAddOpen,
    regionName, regionError, selectedMoment, scan, ingressRootBusy, canSaveCase, pickerOpen,
    glossaryOpen, caseOpen, caseName, caseNotes, caseBusy, caseError,
  } = props;

  const orbLive = type === "solecl" || type === "lunecl";
  const ruleLive = type === "ingress";
  const scanEventName = type === "newmoon" ? "新月" : type === "fullmoon" ? "满月" : "食相";
  const rulesets = MUNDANE_RULESETS as MundaneRulesetItem[];
  const types = MUNDANE_TYPES as MundaneTypeItem[];
  const solunarTypes = SOLUNAR_TYPES as MundaneSolunarTypeItem[];
  const angularityOrbs = ANGULARITY_ORBS as MundaneAngularityOrbItem[];
  const horaryKinds = MUNDANE_HORARY_KINDS as MundaneHoraryKindItem[];
  const capitals = MUNDANE_CAPITALS as MundaneCapital[];
  const ingresses = INGRESSES as MundaneIngressItem[];
  const currentCandidates = (regionKey ? (regionCandidates(regionKey) || []) : []) as MundaneRegionCandidate[];

  const scanEventList = () => {
    if (scan.err) return <div role="alert" style={{ ...noteStyle, color: DANGER }}>事件扫描失败：{scan.err}</div>;
    if (!scan.data) return <div style={noteStyle}>点「扫描」列出该年事件，再点选某条按精确时刻起盘。</div>;
    if (!scan.data.length) return <div style={noteStyle}>{`该年无${scanEventName}。`}</div>;
    return <SharedTable density="compact" aria-label={`${yearNow} 年${scanEventName}事件表`} className="mundane-event-list"><tbody>
      {scan.data.map((row, i) => <tr key={`${row.localTime}-${i}`}><td>
        <ShadcnButton size="sm" aria-pressed={selectedMoment === String(row.localTime || "")} onClick={() => props.onSelectScanRow(row)} variant="outline" type="button">
          <span>{row.localTime}</span><span>{`${row.sign ? signCnOf(row.sign) : "—"}${row.eclipseType ? ` · ${row.eclipseType}` : ""}`}</span>
        </ShadcnButton>
      </td></tr>)}
    </tbody></SharedTable>;
  };

  const controls = (
    <div className={referenceLayout ? "mundane-settings-grid" : undefined} style={{ display: "grid", gridTemplateColumns: referenceLayout ? "repeat(2, minmax(0,1fr))" : "repeat(auto-fit, minmax(150px,1fr))", gap: 8, fontSize: 12.5 }}>
      <div style={{ display: "grid", gap: 3 }}>
        世运规则集
        <FieldSelect ariaLabel="世运规则集" value={rulesetKey} onChange={value => { props.onSetRulesetKey(value); if (referenceLayout) MUNDANE_PAGE_SETTINGS.save({ mundaneRuleset: value }); }} options={rulesets.map(r => ({ value: r.key, label: r.label, shortLabel: referenceLayout ? r.short : undefined }))} /></div>
      <div style={{ display: "grid", gap: 3 }} title={orbLive ? undefined : "只作用于日食/月食盘的受冲行星判定；当前盘型不读此档"}>
        判读容许度
        <FieldSelect ariaLabel="判读容许度" value={orbScheme} disabled={!orbLive} onChange={value => { props.onSetOrbScheme(value); if (referenceLayout) MUNDANE_PAGE_SETTINGS.save({ mundaneOrbScheme: value }); }} options={[{ value: "auto", label: "随流派（默认）", shortLabel: referenceLayout ? "随流派" : undefined }, { value: "moiety", label: orbSchemeCnMap.moiety }, { value: "by_aspect", label: orbSchemeCnMap.by_aspect }]} /></div>
      <div style={{ display: "grid", gap: 3 }} title={ruleLive ? undefined : "只作用于入宫盘的年盘概要；当前盘型不读此档"}>
        入境主管制
        <FieldSelect ariaLabel="入境主管制" value={ingressRule} disabled={!ruleLive} onChange={value => { props.onSetIngressRule(value); if (referenceLayout) MUNDANE_PAGE_SETTINGS.save({ mundaneIngressRule: value }); }} options={[{ value: "auto", label: "随流派（默认）", shortLabel: referenceLayout ? "随流派" : undefined }, ...Object.entries(ingressRuleCnMap).map(([value, label]) => ({ value, label: String(label) }))]} /></div>
      <div style={{ display: "grid", gap: 3 }}>
        世俗盘类型
        <FieldSelect ariaLabel="世俗盘类型" value={type} onChange={value => { if (referenceLayout) props.onCancelPendingEvent(); props.onSetType(value); }} options={types.map(t => ({ value: t.key, label: t.label }))} /></div>
      {type === "solunar" ? (
        <>
          <div style={{ display: "grid", gap: 3 }}>
            恒星入境盘种
            <FieldSelect ariaLabel="恒星入境盘种" value={solunarTypeKey} onChange={value => { if (referenceLayout) props.onCancelPendingEvent(); props.onSetSolunarTypeKey(value); }} options={solunarTypes.map(t => ({ value: t.key, label: t.cn }))} /></div>
          <div style={{ display: "grid", gap: 3 }}>
            强度口径
            <FieldSelect ariaLabel="强度口径" value={solunarWeights} onChange={value => { props.onSetSolunarWeights(value); if (referenceLayout) MUNDANE_PAGE_SETTINGS.save({ solunarWeights: value }); }} options={Object.keys(solunarWeightsMap).map(value => ({ value, label: solunarWeightsMap[value].cn }))} /></div>
          <div style={{ display: "grid", gap: 3 }}>
            角化容许
            <FieldSelect ariaLabel="角化容许" value={solunarOrb} onChange={value => { props.onSetSolunarOrb(value); if (referenceLayout) MUNDANE_PAGE_SETTINGS.save({ solunarOrb: value }); }} options={angularityOrbs.map(o => ({ value: o.orb, label: o.cn }))} /></div>
        </>
      ) : null}
      {referenceLayout && type === "solunar" && <div style={{ gridColumn: "1 / -1", display: "grid", gap: 6 }}>
        <label>年份<Input type="number" aria-label="恒星入境年份" min={-3000} max={3000} value={solunarYear} onChange={e => { props.onCancelPendingEvent(); props.onSetSolunarYear(Number(e.target.value)); }} /></label>
        <ShadcnButton size="sm" disabled={ingressRootBusy || eventBusy} onClick={() => props.onRunIngressRoot("", "solunar")} variant="outline" type="button">{ingressRootBusy ? "求根中…" : "排恒星入境盘"}</ShadcnButton>
      </div>}
      {referenceLayout && type === "vedicmundane" && <div style={{ gridColumn: "1 / -1", display: "grid", gap: 6 }}>
        <label>年份<Input type="number" aria-label="吠陀年份" min={-3000} max={3000} value={vedicYear} onChange={e => { props.onCancelPendingEvent(); props.onSetVedicYear(Number(e.target.value)); }} /></label>
        <ShadcnButton size="sm" disabled={ingressRootBusy || eventBusy} onClick={() => props.onRunIngressRoot("ingress_0", "vedic")} variant="outline" type="button">排梅沙入境（年度主盘）</ShadcnButton>
        <div className="election-reference-row">{[["ingress_90", "夏季盘"], ["ingress_180", "秋季盘"], ["ingress_270", "冬季盘"]].map(([key, label]) => <ShadcnButton size="sm" key={key} disabled={ingressRootBusy || eventBusy} onClick={() => props.onRunIngressRoot(key, "vedic")} variant="outline" type="button">{label}</ShadcnButton>)}</div>
      </div>}
      {type === "vedicmundane" ? (
        <div style={{ display: "grid", gap: 3 }}>
          大运年长口径
          <FieldSelect ariaLabel="大运年长口径" value={vedicYearLen} onChange={value => { props.onSetVedicYearLen(value); if (referenceLayout) MUNDANE_PAGE_SETTINGS.save({ vedicDashaYearLen: value }); }} options={[{ value: 365.2425, label: "365.2425（现代）" }, { value: 360, label: "360（传统）" }]} /></div>
      ) : null}
      {type === "mundanehorary" ? (
        <div style={{ display: "grid", gap: 3 }}>
          问题类型
          <FieldSelect ariaLabel="问题类型" value={mhKind} onChange={props.onSetMhKind} options={horaryKinds.map(k => ({ value: k.key, label: k.cn }))} /></div>
      ) : null}
      {referenceLayout && type === "region" && <div style={{ gridColumn: "1 / -1", display: "grid", gap: 6 }}>
        <div>选择地区盘<FieldSelect ariaLabel="选择地区盘" value={regionKey} onChange={value => props.onApplyRegion(value)} options={[{ value: "", label: "选择地区盘" }, ...Object.entries(regions).map(([value, rec]) => ({ value, label: rec.cn }))]} /></div>
        {regionKey && currentCandidates.length > 1 && <div>建置时刻候选<FieldSelect ariaLabel="建置时刻候选" value={regionCandidate} onChange={value => props.onApplyRegion(regionKey, value)} options={currentCandidates.map(item => ({ value: item.key, label: item.label }))} /></div>}
        {regionKey && regionCandidate && <div style={noteStyle}>{currentCandidates.find(item => item.key === regionCandidate)?.note}</div>}
        <ShadcnButton size="sm" onClick={props.onToggleRegionAddOpen} variant="outline" type="button">{regionAddOpen ? "收起" : "＋ 存当前盘为地区盘"}</ShadcnButton>
        {regionAddOpen && <div style={{ display: "grid", gap: 6 }}><div style={noteStyle}>先用上方时间和地点设置建置时刻，再命名保存。</div>
          <div>首都速填<FieldSelect ariaLabel="首都速填" defaultValue="" onChange={props.onApplyCapital} options={[{ value: "", label: "选择首都" }, ...capitals.map(item => ({ value: item.cn, label: item.cn }))]} /></div>
          <Input aria-label="地区 / 事件名称" placeholder="地区 / 事件名称" value={regionName} onChange={e => props.onSetRegionName(e.target.value)} onKeyDown={e => { if (e.nativeEvent.isComposing || e.keyCode === 229) return; if (e.key === "Enter") props.onSaveCurrentRegion(); }} />
          <ShadcnButton size="sm" disabled={eventBusy} onClick={props.onSaveCurrentRegion} variant="outline" type="button">保存当前盘为地区盘</ShadcnButton>{regionError && <p role="alert">{regionError}</p>}
        </div>}
      </div>}
      {referenceLayout && type === "ingress" && <div style={{ gridColumn: "1 / -1", display: "grid", gap: 6 }}>
        <div>入宫节气<FieldSelect ariaLabel="入宫节气" value={ingressTerm} onChange={value => { props.onCancelPendingEvent(); props.onSetIngressTerm(value); }} options={ingresses.map(item => ({ value: item.term, label: item.label }))} /></div>
        <label>年份<Input type="number" aria-label="入宫年份" min={-3000} max={3000} value={eventYear} onChange={e => { props.onCancelPendingEvent(); props.onSetEventYear(Number(e.target.value)); }} /></label>
        <ShadcnButton size="sm" disabled={eventBusy} onClick={props.onCastIngress} variant="outline" type="button">{eventBusy ? "排盘中…" : "排入宫盘"}</ShadcnButton>
      </div>}
      {referenceLayout && ["newmoon", "fullmoon", "solecl", "lunecl"].includes(type) && <div style={{ gridColumn: "1 / -1", display: "grid", gap: 6 }}>
        <label>年份<Input type="number" aria-label="事件年份" min={-3000} max={3000} value={eventYear} onChange={e => { props.onCancelPendingEvent(); props.onSetEventYear(Number(e.target.value)); }} /></label>
        <ShadcnButton size="sm" disabled={scan.busy} onClick={props.onRunScan} variant="outline" type="button">{scan.busy ? "扫描中…" : `扫描当年${scanEventName}`}</ShadcnButton>
        {scanEventList()}
      </div>}
      {!referenceLayout && <div style={{ gridColumn: "1 / -1", ...noteStyle }}>
        {`年份 ${yearNow} · 时区 ${zoneUse} · 经度 ${geo.lon == null ? "暂无数据" : geo.lon} · 纬度 ${geo.lat == null ? "暂无数据" : geo.lat}`}
      </div>}
    </div>
  );

  if (!referenceLayout) return controls;

  return (
    <section data-workbench-settings="" aria-label="世俗设置" className={`election-reference-settings ${electionStyles.settings}`}>
      <SidebarSection title="时间与地点" collapsible={false}>
        <CivilTimeGroup zone={eventZone} stepper={<CivilTimeStepper step={step} onStepChange={props.onSetStep} stepLabel="世俗时间步长"
          onShift={direction => { try { props.onChangeEventMoment(shiftAstroCivilTime(eventDate, eventTime, step, direction)); } catch (e) { props.onEventError(String(e)); } }}
          onNow={() => { try { props.onChangeEventMoment(chartZoneCurrentCivil(new Date(), eventZone)); } catch (e) { props.onEventError(String(e)); } }}
          onApply={() => { props.onLoadCurrentMoment(); }} />}>
          <DivinationTimeField label="世俗" value={{ date: eventDate, time: eventTime, zone: eventZone }} step={step} onStepChange={props.onSetStep}
            onShift={direction => { try { props.onChangeEventMoment(shiftAstroCivilTime(eventDate, eventTime, step, direction)); } catch (e) { props.onEventError(String(e)); } }}
            onNow={() => { try { props.onChangeEventMoment(chartZoneCurrentCivil(new Date(), eventZone)); } catch (e) { props.onEventError(String(e)); } }}
            onCommit={props.onCommitTimeField} />
        </CivilTimeGroup>
        <ShadcnButton size="sm" onClick={() => { try { props.onChangeEventMoment(chartZoneCurrentCivil(new Date(), eventZone)); } catch (e) { props.onEventError(String(e)); } }} variant="outline" type="button">此刻起盘</ShadcnButton>
        <CivilPlaceField cityName={cityName} longitude={eventLon} latitude={eventLat}
          aria-label="选择地点" onClick={() => props.onSetPickerOpen(true)} />
      </SidebarSection>
      <SidebarSection title="世俗盘设置" storageKey="mundane.options">{controls}</SidebarSection>
      <SidebarSection title="盘面参数" storageKey="mundane.display">
        <div className="mundane-chart-options">
          <div>黄道<FieldSelect ariaLabel="世俗黄道" value={zodiacal ? `sidereal:${ayanamsa}` : "tropical"} onChange={value => {
            const z = value === "tropical" ? 0 : 1;
            const a = z ? value.slice(9) : ayanamsa;
            MUNDANE_PAGE_SETTINGS.save({ zodiacal: z, siderealAyanamsa: z ? a : "" });
            props.onChangeZodiacal(z, a);
          }} options={[{ value: "tropical", label: "回归黄道" }, ...ASTRO_SIDEREAL_AYANAMSA_OPTIONS.map(item => ({ value: `sidereal:${item.value}`, label: `恒星黄道 · ${item.label}` }))]} /></div>
          <div>宫制<FieldSelect ariaLabel="世俗宫制" value={houseSystem} onChange={h => { MUNDANE_PAGE_SETTINGS.save({ hsys: h }); props.onChangeHouseSystem(h); }} options={ASTRO_FULL_HOUSE_SYSTEMS.map(item => ({ value: item.value, label: item.label }))} /></div>
          <div>外环样式<FieldSelect ariaLabel="世俗外环样式" value={ringStyle} disabled={wheelArt !== "classic"} onChange={writeRingStyle} options={[{ value: "current", label: "清简" }, { value: "original", label: "经典" }]} /></div>
          <div>盘面美术<FieldSelect ariaLabel="世俗盘面美术" value={wheelArt} onChange={writeWheelArt} options={WHEEL_ART_OPTIONS.map(item => ({ value: item.value, label: item.label }))} /></div>
        </div>
        {zodiacal === 1 && ayanamsa === "user" && <CustomAyanamsaFields label="世俗" value={customAyanamsa} onApply={props.onApplyCustomAyanamsa} />}
        <ShadcnButton size="sm" onClick={() => props.onLoadCurrentMoment()} variant="outline" type="button">重算星盘</ShadcnButton>
        <ShadcnButton size="sm" onClick={() => props.onSetGlossaryOpen(true)} variant="outline" type="button">术语速查</ShadcnButton>
        <ShadcnButton size="sm" disabled={!canSaveCase} onClick={props.onOpenSaveCase} variant="outline" type="button">存为事件盘</ShadcnButton>
      </SidebarSection>
      {missingSavedCustom && !eventError && <p role="alert">自定义岁差缺少参考历元或角度；请填写后重新起盘。</p>}
      {eventBusy && <p role="status">正在起盘…</p>}
      {eventError && <p role="alert">{eventError}</p>}
      {glossaryOpen && <DivinationGlossary onClose={() => props.onSetGlossaryOpen(false)} />}
      <AppModal open={caseOpen} title="存为事件盘" width={420} closable={!caseBusy} onClose={props.onCloseSaveCase} footer={<>
        <ShadcnButton disabled={caseBusy} onClick={props.onCloseSaveCase} variant="outline" type="button">取消</ShadcnButton>
        <ShadcnButton variant="default" loading={caseBusy} disabled={!canSaveCase} onClick={props.onSaveCase} type="button">保存事件盘</ShadcnButton>
      </>}><div className="election-modal-content">
        <label>事件名称<TextInput aria-label="事件名称" maxLength={80} value={caseName} onChange={e => props.onSetCaseName(e.target.value)} /></label>
        <label>备注<TextAreaField aria-label="备注" maxLength={20000} value={caseNotes} onChange={e => props.onSetCaseNotes(e.target.value)} /></label>
        <p>{eventDate} {eventTime} · {cityName || `${eventLon} / ${eventLat}`} · {eventZone}</p>
        {caseError && <p role="alert">{caseError}</p>}
      </div></AppModal>
      <CityPickerModal staged isOpen={pickerOpen} resetOnReopen applySelectedZone timeZoneDate={eventDate} initialCityName={cityName || "当前地点"} initialLatitude={Number.isFinite(Number(eventLat)) ? Number(eventLat) : undefined} initialLongitude={Number.isFinite(Number(eventLon)) ? Number(eventLon) : undefined} initialZone={eventZone} onCancel={() => props.onSetPickerOpen(false)} onConfirm={props.onConfirmCity} />
    </section>
  );
}
