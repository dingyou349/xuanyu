import { ResultFeedback } from "@/components/ui/feedback";
import { CivilPlaceField, CivilTimeGroup, CivilTimeStepper } from "@/components/time/CivilTimeControls";
import { Button } from "@/components/ui/button";
import { CityPickerModal, type SelectedLocation } from "../../components/CityPickerModal";
import { CheckboxField, TextInput, AppModal, FieldSelect, SidebarSection, TextAreaField } from "../../components/shared";
import { Input } from "../../components/ui/input";
import { DivinationGlossary } from "../horary/DivinationGlossary";
import { DivinationTimeField, type DivinationMoment } from "../shared/DivinationTimeField";
import { CustomAyanamsaFields } from "../horary/CustomAyanamsaFields";
import type { CustomAyanamsa } from "../astroSettings/astroCustomAyanamsa";
import type { AstroCivilStep } from "../shared/civilTime";
import { ASTRO_FULL_HOUSE_SYSTEMS, ASTRO_SIDEREAL_AYANAMSA_OPTIONS } from "../astroSettings/astroOriginalSettingsOptions";
import { writeWheelArt, writeRingStyle, WHEEL_ART_OPTIONS, type SharedWheelArt, type SharedRingStyle } from "../astroSettings/wheelArtStore";
import {
  ELECTION_PARAM_SPEC,
  SIGN_ORDER,
  SIGNS,
  WEST_SCHOOLS,
  WEST_SCHOOL_ORDER,
} from "../../platform/election";
import { ELECTION_TOPIC_GROUPS, ELECTION_TOPICS } from "../../platform/election/electionTopics.js";
import electionStyles from "../shared/astro-event-workbench.module.css";
import {
  CONTROL_STYLE,
  STAR_CN,
  labelStyle,
  noteStyle,
  paneStyle,
  type ElectionParamSpecItem,
  type ElectionScanState,
  type ElectionSchoolConfig,
  type ElectionSignInfo,
  type ElectionTopicGroup,
  type ElectionTopicItem,
  type SelectedNatalChart,
} from "./electionTypes";

export interface ElectionSettingsPanelProps {
  referenceLayout: boolean;
  controlsId: string;
  phone: boolean;
  effectiveDate: string;
  effectiveTime: string;
  effectiveZone: string;
  effectiveLon: string;
  effectiveLat: string;
  cityName: string;
  step: AstroCivilStep;
  onStepChange: (step: AstroCivilStep) => void;
  onShiftMoment: (dir: 1 | -1) => void;
  onNow: () => void;
  onFetchChartNow: () => void;
  onCommitMoment: (next: DivinationMoment) => void;
  onOpenPicker: () => void;
  westSchool: string;
  onChangeSchool: (id: string) => void;
  calibre: Record<string, unknown>;
  onChangeCalibre: (key: string, value: string) => void;
  onResetCalibre: () => void;
  topicId: string;
  onTopicChange: (id: string) => void;
  tradeSide: string;
  onTradeSideChange: (v: string) => void;
  talismanStar: string;
  onTalismanStarChange: (v: string) => void;
  surgeryPart: string;
  onSurgeryPartChange: (v: string) => void;
  surgeryPartOpposite: boolean;
  onSurgeryPartOppositeChange: (v: boolean) => void;
  crisisDate: string;
  onCrisisDateChange: (v: string) => void;
  crisisLoading: boolean;
  crisisMoonLon: number | null;
  scanState: ElectionScanState;
  hasGeo: boolean;
  effectiveMoment: string | null;
  hasJudgment: boolean;
  onRunScan: (mode: "hours" | "days") => void;
  selectedNatal: SelectedNatalChart | null;
  onClearNatal: () => void;
  onOpenNatalPicker: () => void;
  mundaneBusy: boolean;
  hasMundaneData: boolean;
  mundaneError: string;
  onFetchMundane: () => void;
  refOpen: boolean;
  onToggleRef: () => void;
  zodiacal: number;
  ayanamsa: string;
  onChangeZodiac: (value: string) => void;
  houseSystem: number;
  onChangeHouseSystem: (next: number) => void;
  ringStyle: SharedRingStyle;
  wheelArt: SharedWheelArt;
  customAyanamsa: CustomAyanamsa | null;
  onApplyCustomAyanamsa: (next: CustomAyanamsa) => void;
  canSaveCase: boolean;
  onOpenCaseModal: () => void;
  onOpenGlossary: () => void;
  fetchedStale: boolean;
  fetchedMoment: string;
  hasFetched: boolean;
  hasResult: boolean;
  busy: boolean;
  missingSavedCustom: boolean;
  error: string;
  engineError: string;
  glossaryOpen: boolean;
  onCloseGlossary: () => void;
  pickerOpen: boolean;
  onCancelPicker: () => void;
  onConfirmPicker: (location: SelectedLocation) => void;
  caseOpen: boolean;
  caseBusy: boolean;
  caseName: string;
  caseNotes: string;
  caseError: string;
  onCloseCaseModal: () => void;
  onCaseNameChange: (v: string) => void;
  onCaseNotesChange: (v: string) => void;
  onSaveCase: () => void;
  natalPickerOpen: boolean;
  natalLoading: boolean;
  natalOptions: Array<{ id: string; name: string }>;
  natalError: string;
  showCurrentNatalOption: boolean;
  currentChartName: string;
  onCloseNatalPicker: () => void;
  onSelectNatal: (id: string) => void;
  onLegacyDateChange: (v: string) => void;
  onLegacyTimeChange: (v: string) => void;
  onLegacyZoneChange: (v: string) => void;
  onLegacyLonChange: (v: string) => void;
  onLegacyLatChange: (v: string) => void;
  onLegacyCalibreField: (key: string, v: string) => void;
}

export function ElectionSettingsPanel(props: ElectionSettingsPanelProps) {
  const schoolsMap = WEST_SCHOOLS as Record<string, ElectionSchoolConfig>;
  const paramSpecs = ELECTION_PARAM_SPEC as ElectionParamSpecItem[];
  const topicGroups = (ELECTION_TOPIC_GROUPS as ElectionTopicGroup[]).map((group) => ({
    header: group.label,
    options: group.values
      .map((value) => (ELECTION_TOPICS as ElectionTopicItem[]).find((item) => item.value === value))
      .filter((item): item is ElectionTopicItem => Boolean(item)),
  }));
  const signsMap = SIGNS as Record<string, ElectionSignInfo>;
  const signOrder = SIGN_ORDER as string[];

  if (props.referenceLayout) {
    return (
      <section data-workbench-settings="" className={`election-reference-settings ${electionStyles.settings}`} aria-label="择日设置">
        <SidebarSection title="时间与地点" collapsible={false}>
          <CivilTimeGroup zone={props.effectiveZone} stepper={
            <CivilTimeStepper step={props.step} onStepChange={props.onStepChange} onShift={props.onShiftMoment} onNow={props.onNow} onApply={props.onFetchChartNow} />
          }>
            <DivinationTimeField label="择日" value={{ date: props.effectiveDate, time: props.effectiveTime, zone: props.effectiveZone }}
              step={props.step} onStepChange={props.onStepChange} onShift={props.onShiftMoment} onNow={props.onNow} onCommit={props.onCommitMoment} />
          </CivilTimeGroup>
          <CivilPlaceField cityName={props.cityName} longitude={props.effectiveLon} latitude={props.effectiveLat} aria-label="选择地点" onClick={props.onOpenPicker} />
        </SidebarSection>

        <SidebarSection title="择日设置" storageKey="election.options">
          <div style={labelStyle}>西方流派
            <FieldSelect ariaLabel="择日西方流派" value={props.westSchool}
              options={(WEST_SCHOOL_ORDER as string[]).map(id => ({ value: id, label: schoolsMap[id].cn }))}
              onChange={props.onChangeSchool} />
          </div>
          <SidebarSection title="流派口径" storageKey="election.calibre" defaultOpen={false} role="region" aria-label="流派口径">
            <div className="election-calibre-grid">
              {paramSpecs.map((spec) => (
                <div style={labelStyle} key={spec.key}>{spec.label}
                  <FieldSelect ariaLabel={spec.label} value={String(props.calibre[spec.key] ?? "")}
                    options={[{ value: "", label: "随流派" }, ...spec.options.map((item) => ({ value: String(item.value), label: item.label }))]}
                    onChange={value => props.onChangeCalibre(spec.key, value)} />
                </div>
              ))}
            </div>
            {Object.keys(props.calibre).length > 0 && <Button size="sm" onClick={props.onResetCalibre} variant="outline" type="button">全部恢复「随流派」</Button>}
          </SidebarSection>
          <div style={labelStyle}>用事类型<FieldSelect ariaLabel="择日用事类型" value={props.topicId} onChange={props.onTopicChange} groups={topicGroups} /></div>
          {props.topicId === "trade" && <div style={labelStyle}>买卖方向<FieldSelect ariaLabel="择日买卖方向" value={props.tradeSide} onChange={props.onTradeSideChange} options={[{ value: "", label: "不指定" }, { value: "sell", label: "售出" }, { value: "buy", label: "购入" }]} /></div>}
          {props.topicId === "talisman" && <div style={labelStyle}>护符主星<FieldSelect ariaLabel="择日护符主星" value={props.talismanStar} onChange={props.onTalismanStarChange} options={[{ value: "", label: "未指定" }, ...Object.entries(STAR_CN).map(([value, label]) => ({ value, label }))]} /></div>}
          {props.topicId === "surgery" && (
            <>
              <div style={labelStyle}>手术部位<FieldSelect ariaLabel="择日手术部位" value={props.surgeryPart} onChange={props.onSurgeryPartChange}
                options={[{ value: "", label: "未指定" }, ...signOrder.map((sg) => ({ value: sg, label: `${signsMap[sg].cn} · ${(signsMap[sg].body_parts || []).join("/")}` }))]} /></div>
              <CheckboxField checked={props.surgeryPartOpposite} onChange={props.onSurgeryPartOppositeChange} label="部位禁忌延及对宫" />
            </>
          )}
          {(props.topicId === "surgery" || props.topicId === "medication") && (
            <label style={labelStyle}>病始日期<Input unstyled type="date" aria-label="择日病始日期" value={props.crisisDate} onChange={e => props.onCrisisDateChange(e.target.value)} />{props.crisisLoading && "取病始月位…"}</label>
          )}
          <div className="election-reference-row">
            <Button size="sm" disabled={props.scanState.busy || !props.hasGeo || !props.effectiveMoment || !props.hasJudgment} onClick={() => props.onRunScan("hours")} variant="outline" type="button">本日逐时择优</Button>
            <Button size="sm" disabled={props.scanState.busy || !props.hasGeo || !props.effectiveMoment || !props.hasJudgment} onClick={() => props.onRunScan("days")} variant="outline" type="button">未来14日</Button>
          </div>
          <div className="election-reference-row">
            <span>本命合参（可选）</span>
            {props.selectedNatal ? <><span>{props.selectedNatal.name}</span><Button size="sm" onClick={props.onClearNatal} variant="outline" type="button">清除本命</Button></>
              : <Button size="sm" onClick={props.onOpenNatalPicker} variant="outline" type="button">选本命盘</Button>}
          </div>
          <div className="election-reference-row">
            <span>时势合参（可选）</span>
            <Button size="sm" disabled={props.mundaneBusy || !props.hasGeo || !props.effectiveMoment} onClick={props.onFetchMundane} variant="outline" type="button">
              {props.mundaneBusy ? "推算中…" : props.hasMundaneData ? "重拉时势盘" : "拉时势盘"}
            </Button>
          </div>
          {props.mundaneError && <ResultFeedback error={<>{props.mundaneError}</>} />}
          <Button size="sm" onClick={props.onToggleRef} variant="outline" type="button">{props.refOpen ? "收起表格速查" : "表格速查"}</Button>
        </SidebarSection>

        <SidebarSection title="盘面参数" storageKey="election.display">
          <div style={labelStyle}>黄道
            <FieldSelect ariaLabel="择日黄道" value={props.zodiacal ? `sidereal:${props.ayanamsa}` : "tropical"} onChange={props.onChangeZodiac}
              options={[{ value: "tropical", label: "回归黄道" }, ...ASTRO_SIDEREAL_AYANAMSA_OPTIONS.map(item => ({ value: `sidereal:${item.value}`, label: `恒星黄道 · ${item.label}` }))]} />
          </div>
          <div style={labelStyle}>宫制
            <FieldSelect ariaLabel="择日宫制" value={props.houseSystem} onChange={props.onChangeHouseSystem}
              options={ASTRO_FULL_HOUSE_SYSTEMS.map(item => ({ value: item.value, label: item.label }))} />
          </div>
          <div style={labelStyle}>外环样式
            <FieldSelect ariaLabel="择日外环样式" value={props.ringStyle} disabled={props.wheelArt !== "classic"} onChange={writeRingStyle}
              options={[{ value: "current", label: "清简" }, { value: "original", label: "经典" }]} />
          </div>
          <div style={labelStyle}>盘面美术
            <FieldSelect ariaLabel="择日盘面美术" value={props.wheelArt} onChange={writeWheelArt}
              options={WHEEL_ART_OPTIONS.map(item => ({ value: item.value, label: item.label }))} />
          </div>
          {props.zodiacal === 1 && props.ayanamsa === "user" && <CustomAyanamsaFields label="择日" value={props.customAyanamsa} onApply={props.onApplyCustomAyanamsa} />}
          <Button size="sm" onClick={props.onFetchChartNow} variant="outline" type="button">重算星盘</Button>
          <Button size="sm" onClick={props.onOpenGlossary} variant="outline" type="button">术语速查</Button>
          <Button size="sm" disabled={!props.canSaveCase} onClick={props.onOpenCaseModal} variant="outline" type="button">存为事件盘</Button>
        </SidebarSection>

        {props.fetchedStale && <ResultFeedback status={<>输入已改；点击确定以重新起盘。</>} />}
        {props.busy && <ResultFeedback status={<>正在起盘…</>} />}
        {props.missingSavedCustom && !props.error && <ResultFeedback error={<>自定义岁差缺少参考历元或角度；请填写后重新起盘。</>} />}
        {props.error && <ResultFeedback error={<>{props.error}</>} />}
        {props.engineError && <ResultFeedback error={<>判定生成失败：{props.engineError}</>} />}
        {props.glossaryOpen && <DivinationGlossary onClose={props.onCloseGlossary} />}
        <CityPickerModal staged isOpen={props.pickerOpen} resetOnReopen applySelectedZone timeZoneDate={props.effectiveDate}
          initialCityName={props.cityName || "当前地点"}
          initialLatitude={Number.isFinite(Number(props.effectiveLat)) ? Number(props.effectiveLat) : undefined}
          initialLongitude={Number.isFinite(Number(props.effectiveLon)) ? Number(props.effectiveLon) : undefined}
          initialZone={props.effectiveZone} onCancel={props.onCancelPicker} onConfirm={props.onConfirmPicker} />
        <AppModal open={props.caseOpen} title="存为事件盘" width={420} closable={!props.caseBusy} onClose={props.onCloseCaseModal} footer={<>
          <Button disabled={props.caseBusy} onClick={props.onCloseCaseModal} variant="outline" type="button">取消</Button>
          <Button variant="default" loading={props.caseBusy} disabled={!props.canSaveCase} onClick={props.onSaveCase} type="button">保存事件盘</Button>
        </>}>
          <div className="election-modal-content">
            <div style={labelStyle}><label htmlFor={`${props.controlsId}-case-name`}>事件名称</label><TextInput id={`${props.controlsId}-case-name`} aria-label="事件名称" maxLength={80} value={props.caseName} onChange={e => props.onCaseNameChange(e.target.value)} /></div>
            <div style={labelStyle}><label htmlFor={`${props.controlsId}-case-notes`}>备注</label><TextAreaField id={`${props.controlsId}-case-notes`} aria-label="备注" maxLength={20000} value={props.caseNotes} onChange={e => props.onCaseNotesChange(e.target.value)} /></div>
            <p>{props.effectiveDate} {props.effectiveTime} · {props.cityName || `${props.effectiveLon} / ${props.effectiveLat}`} · {props.effectiveZone}</p>
            {props.caseError && <ResultFeedback error={<>{props.caseError}</>} />}
          </div>
        </AppModal>
        <AppModal open={props.natalPickerOpen} title="选择本命盘" width={420} onClose={props.onCloseNatalPicker}
          footer={<Button onClick={props.onCloseNatalPicker} variant="outline" type="button">取消</Button>}>
          <div className="election-modal-content">
            {props.showCurrentNatalOption && <Button disabled={props.natalLoading} onClick={() => props.onSelectNatal("current")} variant="outline" type="button">当前命盘 · {props.currentChartName}</Button>}
            {props.natalOptions.map(item => <Button disabled={props.natalLoading} key={item.id} onClick={() => props.onSelectNatal(item.id)} variant="outline" type="button">{item.name}</Button>)}
            {!props.showCurrentNatalOption && !props.natalOptions.length && <p>命盘库暂无可用命盘。</p>}
            {props.natalError && <ResultFeedback error={<>{props.natalError}</>} />}
          </div>
        </AppModal>
      </section>
    );
  }

  return (
    <section style={paneStyle} aria-label="择日输入">
      <h2 style={{ margin: 0, fontSize: 17 }}>择日盘</h2>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(150px,1fr))", gap: 10 }}>
        <div style={labelStyle}><label htmlFor={`${props.controlsId}-topic`}>用事类型（26 类）</label>
          <FieldSelect id={`${props.controlsId}-topic`} ariaLabel="择日用事类型" value={props.topicId} onChange={props.onTopicChange} groups={topicGroups} />
        </div>
        <div style={labelStyle}><label htmlFor={`${props.controlsId}-school`}>西方流派</label>
          <FieldSelect id={`${props.controlsId}-school`} ariaLabel="择日西方流派" value={props.westSchool} onChange={props.onChangeSchool}
            options={(WEST_SCHOOL_ORDER as string[]).map((id) => ({ value: id, label: schoolsMap[id].cn }))} />
        </div>
        {([["orb", "orbProfile", "容许度档", "择日容许度档"], ["voc", "vocMode", "空亡口径", "择日空亡口径"], ["bodies", "bodySet", "用星集", "择日用星集"]] as const).map(([suffix, key, label, aria]) => (
          <div style={labelStyle} key={key}><label htmlFor={`${props.controlsId}-${suffix}`}>{label}</label>
            <FieldSelect id={`${props.controlsId}-${suffix}`} ariaLabel={aria} value={String(props.calibre[key] || "")}
              onChange={(value) => props.onLegacyCalibreField(key, value)}
              options={[{ value: "", label: "随流派" }, ...(paramSpecs.find((p) => p.key === key)?.options || []).map((o) => ({ value: String(o.value), label: o.label }))]} />
          </div>
        ))}
        {props.topicId === "trade" ? (
          <div style={labelStyle}><label htmlFor={`${props.controlsId}-trade`}>买卖方向（1宫=行事者）</label>
            <FieldSelect id={`${props.controlsId}-trade`} ariaLabel="择日买卖方向" value={props.tradeSide} onChange={props.onTradeSideChange} options={[
              { value: "", label: "不指定（通用判据）" },
              { value: "sell", label: "售出——强己方（1宫主）" },
              { value: "buy", label: "购入——强货主方（7宫主）" },
            ]} />
          </div>
        ) : null}
        {props.topicId === "talisman" ? (
          <div style={labelStyle}><label htmlFor={`${props.controlsId}-talisman`}>护符主星</label>
            <FieldSelect id={`${props.controlsId}-talisman`} ariaLabel="择日护符主星" value={props.talismanStar} onChange={props.onTalismanStarChange} options={[
              { value: "", label: "未指定（该判据跳过）" },
              ...["sun", "moon", "mercury", "venus", "mars", "jupiter", "saturn"].map((k) => ({ value: k, label: STAR_CN[k] })),
            ]} />
          </div>
        ) : null}
        {props.topicId === "surgery" ? (
          <>
            <div style={labelStyle}><label htmlFor={`${props.controlsId}-surgery`}>手术部位（星座主管）</label>
              <FieldSelect id={`${props.controlsId}-surgery`} ariaLabel="择日手术部位" value={props.surgeryPart} onChange={props.onSurgeryPartChange} options={[
                { value: "", label: "未指定（该判据跳过）" },
                ...signOrder.map((sg) => ({ value: sg, label: `${signsMap[sg].cn} · ${(signsMap[sg].body_parts || []).join("/")}` })),
              ]} />
            </div>
            <CheckboxField checked={props.surgeryPartOpposite} onChange={props.onSurgeryPartOppositeChange} label="部位禁忌延及对宫" />
          </>
        ) : null}
        {props.topicId === "surgery" || props.topicId === "medication" ? (
          <>
            <label style={labelStyle}>病始日期（危象日参照，可选）
              <Input unstyled type="date" aria-label="择日病始日期" style={CONTROL_STYLE} value={props.crisisDate} onChange={(e) => props.onCrisisDateChange(e.target.value)} />
            </label>
            {props.crisisDate ? (
              <span style={{ ...noteStyle, alignSelf: "end" }}>
                {props.crisisLoading ? "计算病始时刻月位…" : props.crisisMoonLon !== null ? `病始月位已算（${props.crisisMoonLon.toFixed(2)}°）` : "暂无数据：病始月位暂未获取，危象日参照暂不显示"}
              </span>
            ) : null}
          </>
        ) : null}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(130px,1fr))", gap: 10 }}>
        <label style={labelStyle}>择日日期<Input unstyled type="date" aria-label="择日日期" style={CONTROL_STYLE} value={props.effectiveDate} onChange={(e) => props.onLegacyDateChange(e.target.value)} /></label>
        <label style={labelStyle}>择日时刻<Input unstyled type="time" step={1} aria-label="择日时刻" style={CONTROL_STYLE} value={props.effectiveTime} onChange={(e) => props.onLegacyTimeChange(e.target.value)} /></label>
        <label style={labelStyle}>时区（±HH:MM）<Input unstyled type="text" aria-label="择日时区" style={CONTROL_STYLE} value={props.effectiveZone} onChange={(e) => props.onLegacyZoneChange(e.target.value)} placeholder="+08:00" /></label>
        <label style={labelStyle}>经度<Input unstyled type="text" aria-label="择日经度" style={CONTROL_STYLE} value={props.effectiveLon} onChange={(e) => props.onLegacyLonChange(e.target.value)} placeholder="116.4 或 116e24" /></label>
        <label style={labelStyle}>纬度<Input unstyled type="text" aria-label="择日纬度" style={CONTROL_STYLE} value={props.effectiveLat} onChange={(e) => props.onLegacyLatChange(e.target.value)} placeholder="39.9 或 39n54" /></label>
      </div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <Button size="sm" disabled={props.busy} onClick={props.onFetchChartNow} variant="outline" type="button">
          {props.busy ? "排盘中…" : props.hasFetched ? "按择日时刻重排并判定" : "按择日时刻排盘并判定"}
        </Button>
        <Button size="sm" onClick={props.onToggleRef} variant="outline" type="button">{props.refOpen ? "收起表格速查" : "表格速查（界/面/行星时/28宿/恒星/凶日）"}</Button>
      </div>
      {!props.hasGeo ? <p style={noteStyle}>请填写择日时区（±HH:MM）和经纬度，以便合参或扫描。</p> : null}
      {props.fetchedStale ? <p style={{ ...noteStyle, color: "var(--xy-warning)" }}>○ 输入已改：当前判定仍是 {props.fetchedMoment} 的盘；请点「按择日时刻重排并判定」。</p> : null}
      {!props.hasResult && !props.busy ? <p role="status" aria-label="择日盘取数状态" style={noteStyle}>暂无数据：{props.effectiveMoment ? "请点击「按择日时刻排盘并判定」。" : "请填写择日日期和时刻。"}</p> : null}
      {props.error ? <p role="alert" style={{ ...noteStyle, color: "var(--xy-danger)" }}>{props.error}</p> : null}
      {props.engineError ? <p role="alert" style={{ ...noteStyle, color: "var(--xy-danger)" }}>判定生成失败：{props.engineError}</p> : null}
    </section>
  );
}
