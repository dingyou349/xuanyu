import { FieldRow } from "@/components/shared/FieldLayout";
import { Card as SharedCard } from "@/components/ui/card";
import { INFO_CARD } from "@/components/shared/surfaces";
import { SectionHeader as SharedSectionHeader } from "@/components/shared/SectionHeader";
import { Button as ShadcnButton } from "@/components/ui/button";
import { NativeSelect as ShadcnNativeSelect } from "@/components/ui/native-select";
import { X } from "lucide-react";
import { useEffect, useEffectEvent, useRef, useState, type ReactNode } from "react";
import type { Chart } from "../types";
import { resolveTechniqueDisplayLabel } from "./wenceTechniquePresets";
import { archiveRepository } from "../archive/repository";
import { AiQuickMountForm } from "./AiQuickMountForm";
import { buildQuickMountSource, newQuickMountDraft, type QuickMountMode } from "./quickMount";
import { newLocalId } from "../archive/types";
import { validPlace } from "../renderers/liuren/liurenSource";
import { prepareQuickMountSave } from "./quickMountSave";
import { AiMountToolbar, AiTechniqueMenu } from "./AiMountToolbar";
import { AiTechniqueSheetModal } from "./AiTechniqueSheetModal";
import { pairSourceChart } from "./pairContext";
import { assertDistinctPair, currentSourceIdentity, getChartAiSource, loadMountedSource, loadPairSource, pairOptionIsSelf, pairSourceKey, type PairSourceOption } from "./pairSources";
import { TIMEPOINT_BATCH_TECHNIQUES } from './caseTechniqueComputation';
import { originalTechniqueLabel } from './originalTechniqueRegistry';

interface Props {
  currentChart?: Chart | null;
  activeChart: Chart | null;
  partnerChart: Chart | null;
  choices: PairSourceOption[];
  disabled: boolean;
  preparing?: boolean;
  singlePreparing?: boolean;
  onRefresh?: () => void;
  refreshing?: boolean;
  sourceNotice?: string;
  profileRevision?: number;
  isCurrent?: () => boolean;
  saveScope?: string | null;
  onLoadingChange?: (loading: boolean) => void;
  onSelf: (chart: Chart | null) => void;
  onPartner: (chart: Chart | null) => void;
  selectedTechniques?: string[];
  onToggleTechnique?: (key: string) => void;
  onClearTechniques?: () => void;
  onMountComputableTechniques?: () => void;
  onOpenSettings?: () => void;
  onExpandSources?: () => void;
  toolbarDetails?: ReactNode;
  mountPreview?: ReactNode;
  mountOptions?: ReactNode;
  mountReferences?: (close: () => void) => ReactNode;
  onMountOpen?: () => void;
  onMountClose?: () => void;
  /** 手机问策全屏页是独立浅色域，挂载设置弹层跟着同一套令牌走。 */
  light?: boolean;
}

/** Load full result records, never turn a summary row into chart facts. */
export function AiPairMountPanel({ currentChart, activeChart, partnerChart, choices, disabled, preparing, singlePreparing, onRefresh, refreshing, sourceNotice, profileRevision = 0, isCurrent, saveScope, onLoadingChange, onSelf, onPartner, selectedTechniques, onToggleTechnique, onClearTechniques, onMountComputableTechniques, onOpenSettings, onExpandSources, toolbarDetails, mountPreview, mountOptions, mountReferences, onMountOpen, onMountClose, light = false }: Props) {
  const [selfKey, setSelfKey] = useState(() => activeChart ? pairSourceKey(activeChart, currentChart) || "current" : "");
  const [partnerKey, setPartnerKey] = useState(() => pairSourceKey(partnerChart, currentChart));
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [savingStage, setSavingStage] = useState<"calculating" | "writing" | null>(null);
  const [quickMode, setQuickMode] = useState<QuickMountMode | null>(null);
  const [mountSettingsOpen, setMountSettingsOpen] = useState(false);
  const [quickDraftDirty, setQuickDraftDirty] = useState(false);
  const [sheetDraftDirty, setSheetDraftDirty] = useState(false);
  const epoch = useRef(0);
  const mounted = useRef(true);
  const saving = useRef<{ stage: "calculating" | "writing" } | null>(null);
  const latest = useRef({ activeChart, disabled, saveScope, isCurrent });
  latest.current = { activeChart, disabled, saveScope, isCurrent };
  const ownChart = useRef(activeChart);
  const otherChart = useRef<Chart | null>(partnerChart);
  const sourceIdentity = currentSourceIdentity(currentChart);
  const previousSourceIdentity = useRef(sourceIdentity);
  const previousProfileRevision = useRef(profileRevision);
  const previousSaveScope = useRef(saveScope);
  const clearLoading = useEffectEvent(() => onLoadingChange?.(false));
  useEffect(() => {
    mounted.current = true;
    setPending(false);
    clearLoading();
    setSavingStage(saving.current?.stage ?? null);
    return () => { mounted.current = false; epoch.current++; };
  }, []);
  function cancelCalculation(showNotice = false) {
    if (saving.current?.stage !== "calculating") return;
    saving.current = null; setSavingStage(null);
    if (showNotice) setNotice("已取消保存。");
  }
  useEffect(() => {
    if (previousSaveScope.current === saveScope) return;
    previousSaveScope.current = saveScope;
    epoch.current++; cancelCalculation(); setNotice("");
  }, [saveScope]);
  useEffect(() => {
    if (previousSourceIdentity.current === sourceIdentity) return;
    previousSourceIdentity.current = sourceIdentity;
    epoch.current++; cancelCalculation();
    ownChart.current = currentChart || null;
    otherChart.current = null;
    setSelfKey(currentChart ? "current" : ""); setPartnerKey(""); setPending(false); onLoadingChange?.(false);
    onPartner(null);
  }, [sourceIdentity]); // callbacks are state setters in the parent
  useEffect(() => {
    if (activeChart !== ownChart.current) {
      epoch.current++; cancelCalculation();
      ownChart.current = activeChart;
      setSelfKey(activeChart ? pairSourceKey(activeChart, currentChart) || "current" : "");
    }
    if (partnerChart !== otherChart.current) {
      otherChart.current = partnerChart;
      setPartnerKey(pairSourceKey(partnerChart, currentChart));
    }
  }, [activeChart, partnerChart, currentChart]);
  useEffect(() => {
    if (previousProfileRevision.current === profileRevision) return;
    previousProfileRevision.current = profileRevision;
    if (pairSourceKey(ownChart.current, currentChart).startsWith('profile:') || pairSourceKey(otherChart.current, currentChart).startsWith('profile:')) void refresh();
  }, [profileRevision]);
  async function select(role: "self" | "partner", key: string) {
    if (isCurrent && !isCurrent()) return;
    if (role === 'self') { setQuickMode(null); setQuickDraftDirty(false); }
    cancelCalculation(); setNotice("");
    const ticket = ++epoch.current;
    setError("");
    if (role === "self" && (key === "quick:event" || key === "quick:natal")) {
      const draft = newQuickMountDraft(ownChart.current || currentChart);
      // The reference starts with its configured default place when there is no usable source place.
      if (!validPlace(draft)) { draft.latitude = 26.076417371316914; draft.longitude = 119.31516153077507; draft.cityName = '默认地点（福州）'; }
      try { applyQuick(buildQuickMountSource(key === "quick:event" ? "event" : "natal", draft, newLocalId())); }
      catch (failure) { setError(failure instanceof Error ? failure.message : "时间资料无效"); }
      return;
    }
    if (!key) {
      if (role === "self") { ownChart.current = null; setSelfKey(""); onSelf(null); }
      otherChart.current = null; setPartnerKey(""); onPartner(null); setPending(false); onLoadingChange?.(false); return;
    }
    setPending(true); onLoadingChange?.(true);
    try {
      const chart = await (role === "self" ? loadMountedSource(key, currentChart) : loadPairSource(key, currentChart));
      if (ticket !== epoch.current || (isCurrent && !isCurrent())) return;
      if (role === "self") {
        const other = otherChart.current;
        if (other && (chart.recordType === "case" || chart === other || Boolean(chart.id && chart.id === other.id))) {
          otherChart.current = null; setPartnerKey(""); onPartner(null);
        }
        ownChart.current = chart; setSelfKey(key); onSelf(chart);
      } else {
        assertDistinctPair(ownChart.current, chart);
        otherChart.current = chart; setPartnerKey(key); onPartner(chart);
      }
    } catch (failure) { if (ticket === epoch.current && (!isCurrent || isCurrent())) setError(failure instanceof Error ? failure.message : "命盘加载失败"); }
    finally { if (ticket === epoch.current) { setPending(false); onLoadingChange?.(false); } }
  }
  async function refresh() {
    if (isCurrent && !isCurrent()) return;
    cancelCalculation(); setNotice("");
    const ticket = ++epoch.current;
    const valid = () => ticket === epoch.current && (!isCurrent || isCurrent());
    const selfSource = pairSourceKey(ownChart.current, currentChart);
    const partnerSource = pairSourceKey(otherChart.current, currentChart);
    setError(""); setPending(true); onLoadingChange?.(true); onRefresh?.();
    try {
      let self = ownChart.current || null;
      if (selfSource && selfSource !== "current" && !selfSource.startsWith("quick:")) {
        try { self = await loadMountedSource(selfSource, currentChart); }
        catch (failure) {
          if (!valid()) return;
          const fallback = selfSource.startsWith('profile:') ? null : currentChart || null;
          ownChart.current = fallback; otherChart.current = null;
          setSelfKey(fallback ? "current" : ""); setPartnerKey(""); onSelf(fallback); onPartner(null);
          setError(`已关联的主体档案无法刷新，已取消关联：${failure instanceof Error ? failure.message : "请重新选择"}`);
          return;
        }
        if (!valid()) return;
        ownChart.current = self; onSelf(self);
      }
      if (partnerSource) {
        try {
          const other = await loadPairSource(partnerSource, currentChart);
          if (!valid()) return;
          if (self?.recordType === "case") throw Error("主体已变为事盘");
          assertDistinctPair(self, other);
          otherChart.current = other; onPartner(other);
        } catch (failure) {
          if (!valid()) return;
          otherChart.current = null; setPartnerKey(""); onPartner(null);
          setError(`已关联的对方档案无法刷新，已取消关联：${failure instanceof Error ? failure.message : "请重新选择"}`);
        }
      }
    } finally { if (ticket === epoch.current) { setPending(false); onLoadingChange?.(false); } }
  }
  function applyQuick(chart: Chart) {
    if (disabled || (isCurrent && !isCurrent())) return;
    epoch.current++; cancelCalculation(); setNotice("");
    setPending(false); onLoadingChange?.(false); setError("");
    if (chart.recordType === "case") { otherChart.current = null; setPartnerKey(""); onPartner(null); }
    ownChart.current = chart;
    setSelfKey(pairSourceKey(chart, currentChart));
    onSelf(chart);
    setQuickMode(null);
    setQuickDraftDirty(false);
    setSheetDraftDirty(false);
  }
  function openQuickMode(mode: QuickMountMode) {
    if (quickMode !== mode) setQuickDraftDirty(false);
    setQuickMode(mode);
  }
  async function saveQuick() {
    const source = ownChart.current;
    if (saving.current || disabled || !source || getChartAiSource(source)?.namespace !== "quick" || (isCurrent && !isCurrent())) return;
    const scope = saveScope, signature = currentSourceIdentity(source), ticket = ++epoch.current;
    const operation: { stage: "calculating" | "writing" } = { stage: "calculating" };
    saving.current = operation; setSavingStage("calculating"); setError(""); setNotice("");
    const sessionCurrent = () => mounted.current && (!isCurrent || isCurrent()) && (!latest.current.isCurrent || latest.current.isCurrent()) && latest.current.saveScope === scope;
    const selectionCurrent = () => sessionCurrent() && !latest.current.disabled && ticket === epoch.current && saving.current === operation &&
      ownChart.current === source && latest.current.activeChart === source && currentSourceIdentity(source) === signature;
    try {
      const calculation = await prepareQuickMountSave(source);
      if (!selectionCurrent()) return;
      operation.stage = "writing"; setSavingStage("writing");
      const record = await archiveRepository.saveLocal(calculation, { name: calculation.name, recordType: calculation.recordType });
      if (!sessionCurrent()) return;
      onRefresh?.();
      if (selectionCurrent() && record.chart) {
        const chart = pairSourceChart({ ...record.chart, id: record.id, name: record.name, notes: record.notes, settings: record.settings,
          recordType: record.recordType, aiSource: { namespace: "local", id: record.id } });
        ownChart.current = chart; setSelfKey(`local:${record.id}`); onSelf(chart);
        setNotice(`已保存「${record.name}」到本机档案。`);
      } else {
        setNotice(`已保存「${record.name}」到本机档案；当前选择未改变。`);
      }
    } catch (failure) {
      if (sessionCurrent() && (saving.current === operation || operation.stage === "writing")) {
        setError(`保存失败：${failure instanceof Error ? failure.message : String(failure)}`);
      }
    } finally {
      if (saving.current === operation) {
        saving.current = null;
        if (mounted.current) setSavingStage(null);
      }
    }
  }
  const quickSource = getChartAiSource(activeChart)?.namespace === "quick" ? activeChart : null;
  const pendingLocalOption = activeChart && selfKey.startsWith("local:") && !choices.some(item => item.key === selfKey);
  const dstNotice = (chart: Chart | null, role: string) => {
    const aiSource = getChartAiSource(chart);
    return aiSource?.namespace === "profile" && aiSource.dstNeedsCheck
      ? `${role}档案标记夏令时，计算直接使用时区 ${chart?.params?.zone}。请确认这是出生时实际 UTC 偏移（已包含夏令时）；如有需要，请在档案地点设置中修改。` : "";
  };
  const selfDstNotice = dstNotice(activeChart, "本人"), partnerDstNotice = dstNotice(partnerChart, "对方");
  return <>
    {selectedTechniques && onToggleTechnique && onOpenSettings && <AiMountToolbar chart={activeChart} choices={choices} sourceKey={selfKey} disabled={disabled || pending} selectedTechniques={selectedTechniques}
      details={toolbarDetails}
      onSource={key => void select("self", key)} onToggleTechnique={onToggleTechnique} onClearTechniques={onClearTechniques} onOpenSettings={() => { onMountOpen?.(); setSheetDraftDirty(false); setMountSettingsOpen(true); }}
      onEditTime={() => { openQuickMode(activeChart?.recordType === 'case' ? 'event' : 'natal'); onExpandSources?.(); }} />}
    {(pending || sourceNotice || error) && <div className="ai-mount-toolbar-status">
      {sourceNotice && <p role="status">{sourceNotice}</p>}
      {pending && <p role="status">正在读取完整命盘结果…</p>}
      {error && <p role="alert">{error}</p>}
    </div>}
    <SharedCard as="section" size="sm" className={`${INFO_CARD} ai-workspace-card ai-mounted-sources-content`} aria-label="双盘关联">
    <SharedSectionHeader title={<>案例与双盘关联</>} titleAs="h3" titleClassName="ai-workspace-folder-heading" />
    {onRefresh && <ShadcnButton unstyled type="button" className="ai-workspace-btn" onClick={() => void refresh()} disabled={disabled || refreshing || pending}>{refreshing || pending ? "正在刷新档案…" : "刷新档案"}</ShadcnButton>}
    <div className="ai-workspace-field-row">
      <FieldRow wrapControl density="compact" className="ai-workspace-field" label={<>本人命盘</>}><ShadcnNativeSelect  className="ai-workspace-input" aria-label="本人命盘" value={selfKey} disabled={disabled || pending} onChange={(event) => void select("self", event.target.value)}>
        <option value="">不关联主体（通用问答）</option>
        {choices.map((item) => <option key={item.key} value={item.key}>{item.label} · {item.recordType === "case" ? "事盘" : "命盘"} · {item.name}{item.birth ? ` · ${item.birth}` : ""}</option>)}
        {quickSource && <option value={pairSourceKey(quickSource, currentChart)}>临时 · {quickSource.recordType === "case" ? "起课时间" : "命盘时间"} · {quickSource.name}</option>}
        {pendingLocalOption && <option value={selfKey}>本机 · {activeChart.recordType === "case" ? "事盘" : "命盘"} · {activeChart.name}</option>}
      </ShadcnNativeSelect></FieldRow>
      <FieldRow wrapControl density="compact" className="ai-workspace-field" label={<>合盘对方</>}><ShadcnNativeSelect  className="ai-workspace-input" aria-label="合盘对方" value={partnerKey} disabled={disabled || pending || !ownChart.current || ownChart.current.recordType === "case"} onChange={(event) => void select("partner", event.target.value)}>
        <option value="">不关联对方（单盘）</option>
        {choices.filter((item) => item.recordType !== "case" && !pairOptionIsSelf(item, activeChart, currentChart)).map((item) => <option key={item.key} value={item.key}>{item.label} · {item.name}{item.birth ? ` · ${item.birth}` : ""}</option>)}
      </ShadcnNativeSelect></FieldRow>
    </div>
    <div className="ai-workspace-inline-form">
      <ShadcnButton unstyled type="button" className="ai-workspace-btn" disabled={disabled || pending} onClick={() => openQuickMode("natal")}>命盘时间</ShadcnButton>
      <ShadcnButton unstyled type="button" className="ai-workspace-btn" disabled={disabled || pending} onClick={() => openQuickMode("event")}>起课时间</ShadcnButton>
      {quickSource && <ShadcnButton unstyled type="button" className="ai-workspace-btn" disabled={disabled || pending || Boolean(savingStage) || quickDraftDirty} onClick={() => void saveQuick()}>{quickSource.recordType === "case" ? "保存为事盘" : "保存为命盘"}</ShadcnButton>}
      {savingStage === "calculating" && <ShadcnButton unstyled type="button" className="ai-workspace-btn" onClick={() => { epoch.current++; cancelCalculation(true); }}>取消保存</ShadcnButton>}
    </div>
    {quickMode && <AiQuickMountForm key={quickMode} mode={quickMode} source={activeChart} preserveSourceTime={Boolean(quickSource)} disabled={disabled || pending} onApply={applyQuick} onCancel={() => { setQuickMode(null); setQuickDraftDirty(false); }} onDirtyChange={setQuickDraftDirty} />}
    {quickSource && quickDraftDirty && <p className="ai-workspace-field-hint">请先关联修改后的时间，再保存。</p>}
    {preparing && <p role="status">正在按两人的生辰分别计算所选技法…</p>}
    {singlePreparing && <p role="status">{activeChart?.recordType === "case" ? "正在按事盘来源取得技法结果…" : "正在按所选命盘计算技法…"}</p>}
    {savingStage && <p role="status">{savingStage === "calculating" ? "正在计算盘面，完成后保存到本机…" : "正在保存到本机档案…"}</p>}
    {notice && <p role="status">{notice}</p>}
    {selfDstNotice && <p role="status">{selfDstNotice}</p>}
    {partnerDstNotice && <p role="status">{partnerDstNotice}</p>}
    <p className="ai-workspace-field-hint">可直接选择生辰档案、命盘或事盘；生辰档案会按所选技法计算。合盘对方仅支持另一张命盘或生辰档案。</p>
    </SharedCard>
    <AiTechniqueSheetModal isOpen={mountSettingsOpen} light={light} onClose={() => { onMountClose?.(); setMountSettingsOpen(false); }} title="关联设置" ariaLabel="关联设置">
      <div className="ai-reference-mount-settings">
        {quickSource ? <section className="ai-reference-mount-source">
          <AiQuickMountForm key={quickSource.id} mode={quickSource.recordType === "case" ? "event" : "natal"}
            source={quickSource} preserveSourceTime disabled={disabled || pending} onApply={applyQuick} onCancel={() => setMountSettingsOpen(false)} onDirtyChange={setSheetDraftDirty} />
          {quickSource.recordType === "case" && onMountComputableTechniques && <ShadcnButton unstyled type="button" className="ai-workspace-btn"
            disabled={disabled || pending || sheetDraftDirty || quickDraftDirty} onClick={onMountComputableTechniques}
            title={`选用${TIMEPOINT_BATCH_TECHNIQUES.map(originalTechniqueLabel).join('、')}；奇门需手动选择，其他式法的即时计算尚未接通。`}>一键选用可计算式法</ShadcnButton>}
          <ShadcnButton unstyled type="button" className="ai-workspace-btn" disabled={disabled || pending || Boolean(savingStage) || sheetDraftDirty || quickDraftDirty} onClick={() => void saveQuick()}>
            {quickSource.recordType === "case" ? "保存为事盘" : "保存为命盘"}
          </ShadcnButton>
          {sheetDraftDirty && <p className="ai-workspace-field-hint">请先关联修改后的时间，再保存。</p>}
          {quickDraftDirty && <p className="ai-workspace-field-hint">外部时间编辑尚未关联；关闭面板后应用修改，或在此重新修改并关联。</p>}
          {savingStage === "calculating" && <ShadcnButton unstyled type="button" className="ai-workspace-btn" onClick={() => { epoch.current++; cancelCalculation(true); }}>取消保存</ShadcnButton>}
        </section> : <section className="ai-reference-mount-source">
          <div className="ai-reference-mount-source-row">
            <div>
              <strong>{activeChart ? `${activeChart.recordType === "case" ? "事盘" : "命盘"} · ${activeChart.name || "当前排盘"}` : "未选择案例"}</strong>
              {activeChart?.params?.date && <p>{activeChart.params.date} {activeChart.params.time || ""} · {activeChart.params.zone || ""}</p>}
            </div>
            <div className="ai-reference-quick-switches" role="group" aria-label="即时起盘切换">
              <ShadcnButton type="button" variant="outline" size="xs" disabled={disabled || pending} onClick={() => void select("self", "quick:natal")}>
                即时起命盘
              </ShadcnButton>
              <ShadcnButton type="button" variant="outline" size="xs" disabled={disabled || pending} onClick={() => void select("self", "quick:event")}>
                即时起式盘
              </ShadcnButton>
            </div>
          </div>
        </section>}
        {savingStage && <p role="status">{savingStage === "calculating" ? "正在计算盘面，完成后保存到本机…" : "正在保存到本机档案…"}</p>}
        {notice && <p role="status">{notice}</p>}
        {error && <p role="alert">{error}</p>}
        {activeChart && selectedTechniques && onToggleTechnique && <div className="ai-reference-mount-techniques">
          <strong>使用技法</strong>
          <AiTechniqueMenu chart={activeChart} disabled={disabled || pending} selectedTechniques={selectedTechniques} onToggleTechnique={onToggleTechnique} onClearTechniques={onClearTechniques} />
          {selectedTechniques.length > 0 && (
            <div className="ai-mount-selected-strip" role="group" aria-label="已选技法快览">
              {selectedTechniques.map((key) => {
                const label = resolveTechniqueDisplayLabel(key);
                return (
                  <ShadcnButton
                    key={key}
                    type="button"
                    variant="ghost"
                    size="xs"
                    className="ai-mount-selected-pill"
                    disabled={disabled || pending}
                    aria-label={`取消选用 ${label}`}
                    onClick={() => onToggleTechnique(key)}
                  >
                    <span>{label}</span>
                    <X size={11} aria-hidden="true" />
                  </ShadcnButton>
                );
              })}
            </div>
          )}
        </div>}
        {activeChart && activeChart.recordType !== 'case' && <FieldRow wrapControl density="compact" className="ai-workspace-field" label={<>合盘对方（可选）</>} hint={<> 选择后，所选技法按两人的盘面分别附带资料。 </>}><ShadcnNativeSelect  className="ai-workspace-input" aria-label="关联设置：合盘对方" value={partnerKey} disabled={disabled || pending}
            onChange={event => void select('partner', event.target.value)}>
            <option value="">不关联对方（单盘）</option>
            {choices.filter(item => item.recordType !== 'case' && !pairOptionIsSelf(item, activeChart, currentChart)).map(item =>
              <option key={item.key} value={item.key}>{item.label} · {item.name}{item.birth ? ` · ${item.birth}` : ''}</option>)}
          </ShadcnNativeSelect></FieldRow>}
        {mountOptions}
        {mountReferences?.(() => { onMountClose?.(); setMountSettingsOpen(false); })}
        {mountPreview}
        {onOpenSettings && <ShadcnButton unstyled type="button" className="ai-workspace-btn" onClick={() => { onMountClose?.(); setMountSettingsOpen(false); onOpenSettings(); }}>更多技法与任务设置</ShadcnButton>}
      </div>
    </AiTechniqueSheetModal>
  </>;
}
