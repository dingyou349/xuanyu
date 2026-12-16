import { Table as SharedTable } from "@/components/ui/table";
import { Input as ShadcnInput } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { Button as ShadcnButton } from "@/components/ui/button";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { RadioSegmentedControl, FieldSelect, SidebarSection, SwitchField } from "../../components/shared";
import { TabNavigation } from "@/components/ui/tab-navigation";
import { ResponsiveWorkbench } from "../../components/workbench/ResponsiveWorkbench";
import { WorkbenchCanvas } from "../../components/workbench/WorkbenchCanvas";
import { DualPersonaStudioFrame } from "../../components/workbench/DualPersonaStudioFrame";
import { AuxiliaryPlainDeck } from "../auxiliary/AuxiliaryPlainDeck";
import "../auxiliary/auxiliary-quant-workbench.css";
import { presetForSchool } from "../../ai/original/astro/UranianSchools";
import { getStoredUranianDisplay, saveUranianDisplay } from "../../ai/original/astro/UranianDialStyle";
import { persistGephemDisp } from "./UranianGraphicEphemeris";
import UranianDial from "./uranian/UranianDial.jsx";
import UranianModulusDial from "./uranian/UranianModulusDial.jsx";
import UranianCosmogram from "./uranian/UranianCosmogram.jsx";
import { UranianRectifyPanel } from "./UranianRectifyPanel";
import { UranianReferencePanel } from "./UranianReferencePanel";
import { UranianReadingCard } from "./UranianReadingCard";
import { UranianPeopleSelect } from "./UranianPeopleSelect";
import { SA_RATE } from "../../platform/relative/uranianDial.js";
import { composeShort } from "../astroClassical/uranianMeanings.js";
import {
  BASES, baseLabel, currentAgeForRadix, currentInput, isImportantMidpoint, uranianName as name,
  type DirectionRow, type DirectionSort, type UranianDisplayState, type UranianLoad,
  type UranianReadout, type UranianRecord, type UranianTabId,
} from "./uranianDialModel";
import { useUranianDialData } from "./useUranianDialData";
import { LayerMomentInput, UranianSchoolComparisonModal, UranianTreeBranch } from "./UranianDialSubparts";

const VALID_TABS: readonly UranianTabId[] = ["reading", "midpoint", "solararc", "contact", "rectify", "tnp"];
const SA_RATE_MAP = SA_RATE as Record<string, number>;

export function UranianDialPanel({ natal, params, loading, error, active = true, desktopFill = false }: {
  natal: unknown; quant: unknown; params: UranianRecord; loading: boolean; error: string; active?: boolean; desktopFill?: boolean;
}) {
  const [display, setDisplay] = useState<UranianDisplayState>(() => getStoredUranianDisplay() as UranianDisplayState);
  const [readout, setReadout] = useState<{ key: string; rows: UranianReadout[] }>({ key: "", rows: [] });
  const [saArc, setSaArc] = useState(0);
  const [transitTime, setTransitTime] = useState("");
  const [transitLocation, setTransitLocation] = useState(() => ({ key: JSON.stringify(params || {}), lat: "", lon: "" }));
  const [progressedTime, setProgressedTime] = useState("");
  const [schoolComparisonOpen, setSchoolComparisonOpen] = useState(false);
  const [dialExpanded, setDialExpanded] = useState(false);
  const dialFrame = useRef<HTMLDivElement>(null);
  const [directionSort, setDirectionSort] = useState<DirectionSort>({ column: "age", ascending: true });
  const [declinationSort, setDeclinationSort] = useState<"none" | "ascending" | "descending">("none");
  const [activeTab, setActiveTab] = useState<UranianTabId>(
    VALID_TABS.includes(display.activeRightTab as UranianTabId) ? (display.activeRightTab as UranianTabId) : "reading");
  const [visitedTabs, setVisitedTabs] = useState(() => new Set<UranianTabId>([activeTab]));
  const readingTabsId = useId();
  const openPanels: string[] = Array.isArray(display.openPanels) ? display.openPanels : [];
  const openPanelsRef = useRef(openPanels);
  openPanelsRef.current = openPanels;

  const paramsKey = JSON.stringify(params || {});
  const location = transitLocation.key === paramsKey ? transitLocation : { key: paramsKey, lat: "", lon: "" };
  useEffect(() => {
    setTransitLocation((old) => (old.key === paramsKey ? old : { key: paramsKey, lat: "", lon: "" }));
  }, [paramsKey]);
  useEffect(() => {
    if (!active) setSchoolComparisonOpen(false);
  }, [active]);

  const data = useUranianDialData({
    natal, params, loading, active, display, transitTime, progressedTime,
    location, activeTab, directionSort, declinationSort,
  });
  const {
    radix, base, school, personal, selectedIds, ownParams, firstId, firstPerson,
    quantKey, hasQuantInput, currentQuant, currentQuantError, currentDavisonError,
    usableDavison, currentQuantWarning, natalPoints, ready, currentTransit, currentProgressed,
    people, peopleError, synPeople, firstSynReady, rings, tree, hubIds, selectedFocus,
    formulaResult, mids, orderedMids, pictures, mirrors, directions, sortedDirections,
    declination, sortedDeclinations, synContacts, schoolOptions, schoolLabel, dialPlainModel, getDialSummary,
  } = data;

  const missingQuantInput = "没有可用的本命星体位置。请先补全出生日期、时间、时区和经纬度。";
  const onCursorChange = useCallback((rows: UranianReadout[]) => setReadout({ key: quantKey, rows }), [quantKey]);
  const visibleReadout = ready && readout.key === quantKey ? readout.rows : [];

  const save = useCallback((patch: Partial<UranianDisplayState>) => {
    setDisplay((old) => ({ ...old, ...patch }));
    saveUranianDisplay(patch);
  }, []);
  const setPanelOpen = (id: string, open: boolean) => {
    const current = openPanelsRef.current;
    if (current.includes(id) === open) return;
    const next = open ? [...current, id] : current.filter((panel) => panel !== id);
    openPanelsRef.current = next;
    save({ openPanels: next });
  };
  const changeSchool = (nextSchool: string) => {
    const p = presetForSchool(nextSchool);
    save({
      school: nextSchool, showTnp: p.includeTnp, dialBase: p.dialBase,
      crossPointer: p.crossPointer, showHouseFrames: p.showHouseFrames,
      orb: p.orbMidpoint, orbPersonal: p.orbPersonal, extendedAxes: p.extendedAxes, strictFactors: !!p.strictFactors,
      dialStyle: p.cosmogramDefault ? "cosmogram" : display.dialStyle === "cosmogram" ? "folded" : display.dialStyle,
    });
    persistGephemDisp({ base: p.ephemBase });
    window.dispatchEvent(new CustomEvent("xuanyu-uranian-ephembase", { detail: { base: p.ephemBase } }));
  };
  const sortDirectionsBy = (column: DirectionSort["column"]) => setDirectionSort((current) => ({
    column, ascending: current.column === column ? !current.ascending : true,
  }));

  const Dial = display.dialStyle === "cosmogram" ? UranianCosmogram
    : display.dialStyle === "modulus" ? UranianModulusDial : UranianDial;
  const switchItem = (label: string, key: string, disabled = false) => (
    <SwitchField key={key} size="sm" label={label} checked={!!display[key]} disabled={disabled}
      onChange={(value) => {
        const panel = key === "showDiffList" ? "diff" : key === "showDeclination" ? "parallel" : "";
        if (value && panel && !openPanelsRef.current.includes(panel)) {
          const next = [...openPanelsRef.current, panel];
          openPanelsRef.current = next;
          save({ [key]: value, openPanels: next });
        } else save({ [key]: value });
      }} />
  );
  const birthDate = String(radix.params.date || "—").replaceAll("/", "-");
  const birthTime = String(radix.params.time || "—").slice(0, 5);
  let nowText = "—";
  try { nowText = currentInput(String(params.zone || "")).replace("T", " "); } catch { /* error appears if a layer is requested */ }
  const layerMoment = (chosen: string, loaded?: UranianLoad | null) => (chosen
    ? chosen.replace("T", " ") : `此刻 ${(loaded?.target || "").replace("T", " ") || nowText}`);
  const saKeyLabel = display.saKey === "oneDeg" ? "1°/年" : display.saKey === "cardan" ? "59′12″" : "均日弧";
  const currentAge = currentAgeForRadix(radix);
  const directionLabels: Record<string, string> = { full: "全", half: "半", double: "倍", aries: "白羊" };
  const zoneStr = typeof params.zone === "string" ? params.zone : undefined;

  const settings = <aside data-workbench-settings="" className="uranian-settings" aria-label="量化盘设置">
    <SidebarSection title="流派" storageKey="germany.school" className="uranian-setting-section">
      <FieldSelect ariaLabel="流派" value={school} onChange={changeSchool}
        options={schoolOptions.map((s) => ({ value: String(s.value), label: s.label }))} />
      <small>选派套该派默认；下方控件可逐项覆盖。 <ShadcnButton unstyled type="button" className="uranian-school-compare-link" onClick={() => setSchoolComparisonOpen(true)}>流派对照</ShadcnButton></small>
    </SidebarSection>
    <SidebarSection title="盘式与盘基" storageKey="germany.dial" className="uranian-setting-section">
      <RadioSegmentedControl ariaLabel="盘式" className="uranian-segment uranian-dial-style" value={display.dialStyle}
        options={[{ value: "folded", label: "折叠盘" }, { value: "modulus", label: "模数盘" }, { value: "cosmogram", label: "宇宙图" }]}
        onChange={(value) => { setReadout({ key: quantKey, rows: [] }); save({ dialStyle: value, cosmogram: value === "cosmogram" }); }} />
      <FieldSelect label="盘基（模数）" value={base} onChange={(value) => save({ dialBase: value })}
        options={BASES.map((b) => ({ value: b, label: `${baseLabel(b)} 盘` }))} />
      <div className="uranian-segment">{[90, 45, 22.5].map((b) => <ShadcnButton unstyled key={b} type="button"
        aria-pressed={base === b} onClick={() => save({ dialBase: b })}>{baseLabel(b)}</ShadcnButton>)}</div>
    </SidebarSection>
    <SidebarSection title="叠盘层（除本命外可拖动）" storageKey="germany.layers" className="uranian-setting-section">
      <div className="uranian-layer"><div><b>● 本命 · 锁定</b><small>出生 {birthDate} {birthTime}</small></div><small>内圈</small></div>
      <SwitchField className="uranian-layer-row" size="sm" label="行运" subtitle={layerMoment(transitTime, currentTransit)}
        checked={!!display.showTransit} onChange={(value) => save({ showTransit: value })} />
      <SwitchField className="uranian-layer-row" size="sm" label="太阳弧"
        subtitle={`弧 ${saArc.toFixed(1)}° → 约 ${(saArc / (SA_RATE_MAP[display.saKey] || SA_RATE_MAP.naibod)).toFixed(1)} 岁（${saKeyLabel}）`}
        checked={!!display.showSolarArc} onChange={(value) => save({ showSolarArc: value })} />
      <SwitchField className="uranian-layer-row" size="sm" label="次限推运"
        subtitle={`推至 ${layerMoment(progressedTime, currentProgressed)}${currentProgressed?.progressedDate ? ` · 推运日 ${currentProgressed.progressedDate}` : ""}（一天 = 一年）`}
        checked={!!display.showProgressed} onChange={(value) => save({ showProgressed: value })} />
      <SwitchField className="uranian-layer-row" size="sm" label="组合盘"
        subtitle={firstSynReady ? "与第一位叠盘人逐因子取中点 · 关系本身之盘" : "需先选「合盘叠加」对象"}
        checked={!!display.showComposite} disabled={!firstSynReady} onChange={(value) => save({ showComposite: value })} />
      <SwitchField className="uranian-layer-row" size="sm" label="戴维森"
        subtitle={firstSynReady ? "时空中点真实起盘 · 真实行星位置" : "需先选「合盘叠加」对象"}
        checked={!!display.showDavison} disabled={!firstSynReady && !display.showDavison} onChange={(value) => save({ showDavison: value })} />
      {display.showTransit && <>
        <div className="uranian-moment-control"><span>行运时刻</span><LayerMomentInput label="行运时刻" value={transitTime} zone={zoneStr} onChange={setTransitTime} /></div>
        <small>地点（空=同本命）</small>
        <div className="uranian-transit-location">
          <ShadcnInput unstyled type="number" step="0.001" aria-label="行运纬度" placeholder={String(params.latitude ?? params.lat ?? "纬度")}
            value={location.lat} onChange={(e) => setTransitLocation({ ...location, lat: e.target.value })} />
          <ShadcnInput unstyled type="number" step="0.001" aria-label="行运经度" placeholder={String(params.longitude ?? params.lon ?? "经度")}
            value={location.lon} onChange={(e) => setTransitLocation({ ...location, lon: e.target.value })} />
        </div>
      </>}
      {display.showTransit && currentTransit?.warning && <p role="status">行运{currentTransit.warning}</p>}
      {display.showTransit && currentTransit?.error && <p role="alert">行运计算失败：{currentTransit.error}</p>}
      {display.showTransit && !currentTransit?.points && !currentTransit?.error && <p role="status">正在计算行运…</p>}
      {display.showProgressed && <div className="uranian-moment-control"><span>推运目标时刻</span><LayerMomentInput label="推运目标时刻" value={progressedTime} zone={zoneStr} onChange={setProgressedTime} /></div>}
      {display.showProgressed && currentProgressed?.error && <p role="alert">次限推运计算失败：{currentProgressed.error}</p>}
      {display.showProgressed && !currentProgressed?.points && !currentProgressed?.error && <p role="status">正在计算次限推运…</p>}
      {display.showSolarArc && <FieldSelect label="太阳弧换算" value={display.saKey} onChange={(value) => save({ saKey: value })}
        options={[{ value: "naibod", label: "均日弧" }, { value: "cardan", label: "59′12″" }, { value: "oneDeg", label: "1°/年" }]} />}
      <UranianPeopleSelect selected={selectedIds} onChange={(ids) => save({ synastryPeople: ids.slice(0, 4) })}
        options={[...(ownParams ? [{ id: "cur", label: "当前盘", group: "当前盘" as const }] : []),
          ...people.map((person) => ({ id: person.id, label: person.label, group: "命盘库" as const }))]} />
      {peopleError && <p role="alert">命盘库读取失败：{peopleError}</p>}
      {synPeople.map((person) => person.load?.warning && <p role="status" key={`warning:${person.id}`}>{person.label}{person.load.warning}</p>)}
      {synPeople.map((person) => (person.load?.error ? <p role="alert" key={person.id}>{person.label}：{person.load.error}</p>
        : !person.points?.length ? <p role="status" key={person.id}>正在计算 {person.label}…</p> : null))}
      {display.showDavison && firstPerson?.params && Array.isArray(usableDavison?.errors) && usableDavison.errors.length > 0 &&
        <p role="status">戴维森盘部分数据未返回（{usableDavison.errors.length} 项）</p>}
      {display.showDavison && firstPerson?.params && usableDavison && !usableDavison.points.length &&
        <p role="status">戴维森盘没有返回星体位置。</p>}
      {display.showDavison && firstId && firstPerson?.params && !usableDavison &&
        <p role={currentDavisonError || currentQuantError ? "alert" : "status"}>{currentDavisonError || currentQuantError
          ? `戴维森计算失败：${currentDavisonError || currentQuantError}` : "正在计算戴维森盘…"}</p>}
    </SidebarSection>
    <SidebarSection title="显示与读数" storageKey="germany.display" className="uranian-setting-section">
      {switchItem("TNP 虚星", "showTnp", school === "cosmo")}
      {switchItem("中点树扫描", "showPicture")}
      {switchItem("仅含个人点", "onlyPersonal")}
      {switchItem("行星图解算 A+B−C=D", "showPlanetPicture")}
      {switchItem("中点列表", "showMidpointList")}
      {switchItem("映点 Spiegelpunkt", "showAntiscia")}
      {switchItem("和点读数 A+B", "showSumPoints")}
      {switchItem("差距读数 A∠B", "showArcOpenings")}
      {switchItem("差值表 太阳弧到期", "showDiffList")}
      {switchItem("十字指针 22.5°", "crossPointer")}
      {switchItem("六宫框", "showHouseFrames")}
      {switchItem("赤纬接触 平行/反平行", "showDeclination")}
      {switchItem("严格因子集 剔黑月/紫气", "strictFactors")}
      {switchItem("东点 赤道上升", "showEastPoint")}
      {switchItem("宿命点 Vertex", "showVertex")}
      {switchItem("扩展映点轴", "extendedAxes")}
      <div>容许度 {display.orb}°<Slider thumbLabel="容许度" min={0.5} max={3} step={0.5}
        value={display.orb} onValueChange={(value) => save({ orb: value })} /></div>
      <div>个人点容许度 {display.orbPersonal}°<Slider thumbLabel="个人点容许度" min={0.5} max={6} step={0.5}
        value={display.orbPersonal} onValueChange={(value) => save({ orbPersonal: value })} /></div>
    </SidebarSection>
  </aside>;

  const stage = <WorkbenchCanvas fit="flow" className="uranian-wheel">
    {ready && currentQuantWarning && <p role="status">量化盘{currentQuantWarning}</p>}
    {ready && !currentQuant && <p role={currentQuantError ? "alert" : "status"}>{currentQuantError
      ? `量化盘计算失败：${currentQuantError}` : !hasQuantInput ? "请先补全出生日期、时间、时区和经纬度。" : "正在计算量化盘…"}</p>}
    {!ready ? <p role={error || currentQuantError ? "alert" : "status"}>{error ? `本命盘计算失败：${error}`
      : loading ? "正在计算本命盘…" : !hasQuantInput ? missingQuantInput : currentQuantError ? `量化盘计算失败：${currentQuantError}`
        : !currentQuant ? "正在计算量化盘…" : "没有可用的本命星体位置。"}</p> : (
      <div className="uranian-dial-stage">
        <div className="uranian-dial-mobile-tools" aria-label="盘面查看">
          <ShadcnButton unstyled type="button" onClick={() => setDialExpanded((value) => !value)}>{dialExpanded ? "恢复全盘" : "放大盘面"}</ShadcnButton>
          {dialExpanded && <>
            <ShadcnButton unstyled type="button" onClick={() => dialFrame.current?.scrollBy({ left: -180 })}>向左查看</ShadcnButton>
            <ShadcnButton unstyled type="button" onClick={() => dialFrame.current?.scrollBy({ left: 180 })}>向右查看</ShadcnButton>
          </>}
        </div>
        <WorkbenchCanvas fit="square" className="uranian-dial-canvas">
          <div ref={dialFrame} className="uranian-dial-frame" data-expanded={dialExpanded || undefined}
            role="region" aria-label={dialExpanded ? "放大的中点盘，可左右查看" : "中点盘"} tabIndex={dialExpanded ? 0 : undefined}>
            <div className="uranian-dial-size">
              <Dial rings={rings} base={base} orb={display.orb} showTnp={display.showTnp && school !== "cosmo"}
                size={600} onCursorChange={onCursorChange} onSaArc={setSaArc} personal={personal}
                onlyPersonal={display.onlyPersonal} orbPersonal={display.orbPersonal} showAntiscia={display.showAntiscia}
                crossPointer={display.crossPointer} showHouseFrames={display.showHouseFrames}
                showSumPoints={display.showSumPoints} showArcOpenings={display.showArcOpenings} />
            </div>
          </div>
        </WorkbenchCanvas>
      </div>
    )}
  </WorkbenchCanvas>;

  const details = <aside className="uranian-readings" aria-label="量化盘读数">
    <div className="uranian-reading-tabs">
      <TabNavigation aria-label="量化盘读数页签" value={activeTab} onValueChange={(id) => {
        setVisitedTabs((old) => new Set([...old, id])); setActiveTab(id); save({ activeRightTab: id });
      }} items={([["reading", "读数"], ["midpoint", "中点"], ["solararc", "太阳弧"], ["contact", "接触"], ["rectify", "校时"], ["tnp", "虚星"]] as const)
        .map(([value, label]) => ({ value, label, id: `${readingTabsId}-tab-${value}`, controlsId: `${readingTabsId}-panel-${value}` }))} />
    </div>
    <div id={`${readingTabsId}-panel-reading`} role="tabpanel" aria-labelledby={`${readingTabsId}-tab-reading`} hidden={activeTab !== "reading"}>{visitedTabs.has("reading") && <>
      <UranianReadingCard id="readout" openPanels={openPanels} onOpen={setPanelOpen} summary={<>指针读数 <small>{visibleReadout.length}</small></>}>
        {visibleReadout.length ? visibleReadout.slice(0, 60).map((h, i) => <div key={i}
          title={h.kind === "body" ? composeShort(h.id) : composeShort(h.a, h.b)}>
          {rings.length > 1 && `[${h.ring}] `}{h.cross && "[十字] "}轴 = {h.kind === "body" ? name(h.id)
            : `${name(h.a)} ${h.kind === "sum" ? "+" : h.kind === "arc" ? "∠" : "/"} ${name(h.b)}`} · {h.sep.toFixed(2)}°
        </div>) : <small>拖动行运、太阳弧环或红指针查看对齐的星体与中点。</small>}
      </UranianReadingCard>
      <UranianReadingCard id="tree" openPanels={openPanels} onOpen={setPanelOpen} summary="中点树">
        {Object.entries(tree).length ? Object.entries(tree).map(([id, rows], index) =>
          <UranianTreeBranch key={id} id={id} rows={rows} initiallyOpen={index < 3} hub={hubIds.has(id)} />)
          : <small>容许度内暂无中点结构。</small>}
      </UranianReadingCard>
    </>}</div>
    <div id={`${readingTabsId}-panel-midpoint`} role="tabpanel" aria-labelledby={`${readingTabsId}-tab-midpoint`} hidden={activeTab !== "midpoint"}>{visitedTabs.has("midpoint") && <>
      <UranianReadingCard id="formula" label="公式求解" openPanels={openPanels} onOpen={setPanelOpen}
        summary={<>公式求解 <small>{selectedFocus ? `聚焦 ${name(selectedFocus)}` : "敏感点"}{formulaResult?.ok ? ` · ${formulaResult.hits.length}` : ""}</small></>}>
        <ShadcnInput unstyled aria-label="敏感点公式" placeholder="如 日+月−火、日/月、上升+天顶−日、15°30′"
          maxLength={120} value={display.formula} onChange={(event) => save({ formula: event.target.value })} />
        <FieldSelect label="聚焦因子" value={selectedFocus} disabled={!ready} onChange={(value) => save({ focusFactor: value })}
          options={[{ value: "", label: "不筛" },
            ...(!ready && selectedFocus && !natalPoints.some((point) => point.id === selectedFocus)
              ? [{ value: selectedFocus, label: name(selectedFocus) }] : []),
            ...natalPoints.map((point) => ({ value: point.id, label: name(point.id) }))]} />
        {!display.formula ? <small>写一个公式求敏感点；「/」= 中点，加减 = 和差；聚焦因子同时筛下方行星图。</small>
          : !ready ? <small role={error || currentQuantError ? "alert" : "status"}>{error ? `本命盘计算失败：${error}`
            : loading ? "正在等待本命盘…" : !hasQuantInput ? missingQuantInput : currentQuantError ? `量化盘计算失败：${currentQuantError}`
              : !currentQuant ? "正在计算量化盘…" : "没有可用的本命星体位置。"}</small>
            : !formulaResult?.ok ? <div role="alert">{formulaResult?.error}</div> : <>
              <div>敏感点 <b>{formulaResult.lon.toFixed(2)}°</b> <small>· 盘基 {baseLabel(base)} · 容许 {display.orb}°</small></div>
              {formulaResult.hits.length ? formulaResult.hits.map((hit, index) =>
                <div key={index}>{name(hit.a)}{hit.kind === "mid" && ` / ${name(hit.b)}`} · {hit.sep.toFixed(2)}°</div>)
                : <small>容许度内没有因子或中点落在敏感点上。</small>}
            </>}
      </UranianReadingCard>
      {display.showMidpointList && <UranianReadingCard id="list" openPanels={openPanels} onOpen={setPanelOpen} summary={<>中点列表 · {mids.length}</>}>{orderedMids.slice(0, 150).map((m, i) =>
        <div key={i} title={composeShort(m.a, m.b)}>{isImportantMidpoint(m) && <span aria-label="两大最重中点" title="两大最重中点"
          style={{ color: "var(--xy-accent)", marginRight: 3 }}>★</span>}{name(m.a)} / {name(m.b)} · {m.lon.toFixed(2)}°</div>)}</UranianReadingCard>}
      {display.showPlanetPicture && <UranianReadingCard id="pic" openPanels={openPanels} onOpen={setPanelOpen} summary={<>行星图 · {pictures.length}</>}>{pictures.map((p, i) =>
        <div key={i} title={composeShort(p.a, p.b, p.d)}>{name(p.a)} + {name(p.b)} − {name(p.c)} = {name(p.d)} · {p.sep.toFixed(2)}°</div>)}</UranianReadingCard>}
      {display.showAntiscia && <UranianReadingCard id="spiegel" openPanels={openPanels} onOpen={setPanelOpen} summary={<>映点接触 · {mirrors.length}</>}>{mirrors.map((p, i) =>
        <div key={i} title={composeShort(p.a, p.b)}>{name(p.a)} ↔ {name(p.b)} · {p.sep.toFixed(2)}°</div>)}</UranianReadingCard>}
      {!display.showMidpointList && !display.showPlanetPicture && !display.showAntiscia && <small>在参数中开启中点列表、行星图或映点。</small>}
    </>}</div>
    <div id={`${readingTabsId}-panel-solararc`} role="tabpanel" aria-labelledby={`${readingTabsId}-tab-solararc`} hidden={activeTab !== "solararc"}>{visitedTabs.has("solararc") && <>{display.showDiffList ? <UranianReadingCard id="diff" openPanels={openPanels} onOpen={setPanelOpen} summary={<>差值表 · {directions.length}</>}>
      <label>目标年龄 <ShadcnInput unstyled type="number" min="0" max="120" value={display.diffTargetAge}
        onChange={(e) => save({ diffTargetAge: Number(e.target.value) })} /></label>
      <ShadcnButton unstyled type="button" disabled={currentAge === null} onClick={() => {
        if (currentAge !== null) save({ diffTargetAge: currentAge });
      }}>按当前年龄填充{currentAge !== null ? `（${currentAge.toFixed(1)}）` : ""}</ShadcnButton>
      {sortedDirections.length ? <SharedTable density="compact" aria-label="太阳弧到期差值表"><thead><tr>
        <th scope="col">A</th><th scope="col">B</th>
        <th scope="col" aria-sort={directionSort.column === "arc" ? (directionSort.ascending ? "ascending" : "descending") : "none"}>
          <ShadcnButton unstyled type="button" aria-label="按弧度排序" onClick={() => sortDirectionsBy("arc")}>弧°</ShadcnButton></th>
        <th scope="col">档</th>
        <th scope="col" aria-sort={directionSort.column === "age" ? (directionSort.ascending ? "ascending" : "descending") : "none"}>
          <ShadcnButton unstyled type="button" aria-label="按到期年龄排序" onClick={() => sortDirectionsBy("age")}>到期(岁)</ShadcnButton></th>
        <th scope="col">到期</th>
      </tr></thead><tbody>{sortedDirections.map((p: DirectionRow, i: number) => <tr key={i}>
        <td>{name(p.a)}</td><td>{p.b ? name(p.b) : "—"}</td><td>{p.arc.toFixed(2)}</td>
        <td>{directionLabels[p.type] || p.type}{p.fold && <span aria-label="对侧折叠"> ′</span>}</td>
        <td>{p.age.toFixed(1)}</td><td><span aria-label={p.due ? "命中目标年龄" : "未命中目标年龄"}>{p.due ? "●" : "·"}</span></td>
      </tr>)}</tbody></SharedTable> : <small>暂无太阳弧到期项。</small>}
    </UranianReadingCard> : <small>在参数中开启差值表。</small>}</>}</div>
    <div id={`${readingTabsId}-panel-contact`} role="tabpanel" aria-labelledby={`${readingTabsId}-tab-contact`} hidden={activeTab !== "contact"}>{visitedTabs.has("contact") && <>
      {rings.length > 1 && <UranianReadingCard id="contact" openPanels={openPanels} onOpen={setPanelOpen} summary={<>合盘接触 · {synContacts.reduce((sum, item) => sum + item.rows.length, 0)}</>}>
        {synContacts.length ? synContacts.map((person) => <div key={person.id}>
          <b>{person.label} · {person.rows.length} 接触</b>
          {person.rows.length ? person.rows.slice(0, 60).map((row, i) => <div key={i}
            title={row.a2 != null ? composeShort(row.a1, row.a2) : composeShort(row.a1)}>
            {row.a2 && [row.a1, row.a2].includes("Sun") && [row.a1, row.a2].includes("Moon") && "[日月轴] "}
            {name(row.a1)}{row.a2 && ` / ${name(row.a2)}`} ← {name(row.b)} · {row.sep.toFixed(2)}°
          </div>) : <small>容许度内暂无合盘接触。</small>}
        </div>) : <small>容许度内暂无合盘接触。</small>}
      </UranianReadingCard>}
      {display.showDeclination && <UranianReadingCard id="parallel" openPanels={openPanels} onOpen={setPanelOpen} summary="赤纬接触 · 平行/反平行">
        {!declination ? <small role={currentQuantError ? "alert" : "status"}>{currentQuantError ? `量化盘计算失败：${currentQuantError}` : currentQuant ? "未取到赤纬数据。" : "正在计算赤纬接触…"}</small> : <>
          {([["平行", "∥", declination.parallel], ["反平行", "⥮", declination.contra]] as const).map(([label, op, rows]) =>
            <div key={label}><b>{label} · {rows.length}</b>{rows.length ? rows.map((row, i) =>
              <div key={i}>{name(row.a)} {op} {name(row.b)} · {row.decA.toFixed(2)}° / {row.decB.toFixed(2)}° · 差 {row.delta.toFixed(2)}°</div>) : <div>容许度内暂无{label}。</div>}</div>)}
          <b>各点赤纬</b>{sortedDeclinations.length ? <SharedTable fitToPane density="compact" aria-label="各点赤纬"><thead><tr>
            <th scope="col">点</th><th scope="col" aria-sort={declinationSort}>
              <ShadcnButton unstyled type="button" aria-label="按赤纬排序" onClick={() => setDeclinationSort((current) =>
                current === "none" ? "ascending" : current === "ascending" ? "descending" : "none")}>赤纬 <span aria-hidden="true">{declinationSort === "ascending" ? "↑" : declinationSort === "descending" ? "↓" : "↕"}</span></ShadcnButton>
            </th></tr></thead><tbody>{sortedDeclinations.map(([id, value]) => <tr key={id}>
            <td>{name(id)}</td><td>{value >= 0 ? "+" : ""}{value.toFixed(2)}°</td>
          </tr>)}</tbody></SharedTable> : <small>暂无赤纬。</small>}
        </>}
      </UranianReadingCard>}
      {!display.showDeclination && rings.length < 2 && <small>开启行运、太阳弧、合盘叠加或赤纬接触后查看。</small>}
    </>}</div>
    <div id={`${readingTabsId}-panel-rectify`} role="tabpanel" aria-labelledby={`${readingTabsId}-tab-rectify`} hidden={activeTab !== "rectify"}>{visitedTabs.has("rectify") && <UranianRectifyPanel params={params} points={natalPoints} base={base} orb={display.orb}
      saKey={display.saKey} storedEvents={display.rectifyEvents} onEvents={(events) => save({ rectifyEvents: events })} name={name}
      openPanels={openPanels} onPanelOpen={setPanelOpen} />}</div>
    <div id={`${readingTabsId}-panel-tnp`} role="tabpanel" aria-labelledby={`${readingTabsId}-tab-tnp`} hidden={activeTab !== "tnp"}>{visitedTabs.has("tnp") && <UranianReferencePanel openPanels={openPanels} onPanelOpen={setPanelOpen} />}</div>
  </aside>;

  return <>
    <DualPersonaStudioFrame
      studio="auxiliary"
      title={`${base}°中点盘`}
      guideSummary={dialPlainModel.guideLine}
      commandCenter={<span className="xy-telemetry-num text-xs text-xy-text-secondary">{schoolLabel} · {base}°盘 · 容许 {display.orb}°</span>}
      getSummaryText={getDialSummary}
      aiPrompt={dialPlainModel.aiPrompts[0]?.prompt}
      testId="aux-dial90-studio"
      plainDeck={({ setViewMode }) => (
        <AuxiliaryPlainDeck model={dialPlainModel} onSwitchToPro={() => setViewMode("pro")} testId="aux-dial90-plain-deck" />
      )}
    >
      <ResponsiveWorkbench desktopColumns="standard" desktopFill={desktopFill} title="90°中点盘" className="uranian-workbench" active={active} preserveStage
        settings={settings} stage={stage} details={details} detailsLabel="读数" />
    </DualPersonaStudioFrame>
    <UranianSchoolComparisonModal open={schoolComparisonOpen && active} onClose={() => setSchoolComparisonOpen(false)} schoolOptions={schoolOptions} />
  </>;
}
