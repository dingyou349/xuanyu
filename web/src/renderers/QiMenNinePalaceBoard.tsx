import { Button as ShadcnButton } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import React, { useEffect, useState, useMemo, useId, useRef } from "react";
import { object } from "../utils/resultValue";
import {
  PalaceMeta,
  PALACES_LUOSHU,
  NORMALIZE_PALACE,
  DUNJIA_LEGEND_ITEMS,
} from "./qimen/qimenConstants";
import { registerAiSnapshot } from "../ai/snapshotRegistry";
import {
  evaluatePalaces,
  evaluateGlobalPatterns,
} from "./qimen/qimenEvaluator";
import { QiMenHeroStrip } from "./qimen/QiMenHeroStrip";
import { QiMenMatrixView } from "./qimen/QiMenMatrixView";
import { QiMenLensSidebar, type QimenLensTab } from "./qimen/QiMenLensSidebar";
import { QiMenSettingsSidebar } from "./qimen/QiMenSettingsSidebar";
import { useQiMenQuickFunctions } from "./qimen/QiMenQuickFunctions";
import { QiMenJinhanNativeBoard } from "./qimen/QiMenJinhanNativeBoard";
import { QimenCoreSectionsPanel } from "./qimen/QimenCoreSectionsPanel";
import { QimenCoreFamiliesPanel } from "./qimen/QimenCoreFamiliesPanel";
import { isQimenCoreResult, normalizeQimenCoreResult } from "../platform/qimen/corePan";
import { TechniqueGlassDialog } from "../components/TechniqueGlassDialog";
import { buildDunJiaSnapshotText } from "../platform/qimen/DunJiaCalc";
import { buildManticVerbatimSnapshot, saveManticSnapshot } from "../ai/original/mantic/index";
import {compareQimenOriginalWithNative} from "../platform/qimen/qimenNativeSnapshotDiff";
import { ResultShell } from "./result-shell/ResultShell";
import { notFetched } from "./degradeCopy";
import { ResponsiveWorkbench } from "../components/workbench/ResponsiveWorkbench";
import { useCompactViewport } from "../pages/home/useCompactViewport";
import type { JianChuRing } from "../platform/calendar/jianChu";

const array = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const QIMEN_INTERPRETATION_PREFERENCE = "qimenShowPatternInterpretation";

export type { PalaceMeta };
export { PALACES_LUOSHU };

export interface QiMenNinePalaceBoardProps {
  chart: {
    result?: unknown;
    params?: {
      options?: Record<string, unknown>;
      date?: string;
      time?: string;
      realSunTime?: string;
      longitude?: number;
      latitude?: number;
      lon?: number;
      lat?: number;
      place?: string;
      cityName?: string;
      gender?: string;
      [key: string]: any;
    };
    [key: string]: any;
  };
  onRecalculate?: (updatedParams?: any, updatedName?: string) => void;
  onSave?: () => void;
  calculating?: boolean;
  showMobileDrawer?: boolean;
  setShowMobileDrawer?: (show: boolean) => void;
  sidebarExtra?: React.ReactNode;
}

export const QiMenNinePalaceBoard: React.FC<QiMenNinePalaceBoardProps> = ({
  chart,
  onRecalculate,
  onSave,
  calculating,
  showMobileDrawer: propShowDrawer,
  setShowMobileDrawer: propSetShowDrawer,
  sidebarExtra,
}) => {
  const [internalDrawer, setInternalDrawer] = useState(false);
  const showDrawer = propShowDrawer ?? internalDrawer;
  const setShowDrawer = propSetShowDrawer ?? setInternalDrawer;
  const phone = useCompactViewport("(max-width: 767px)");
  const medium = useCompactViewport("(max-width: 1280px)") && !phone;
  const viewTabsId = useId();
  const [zoomed, setZoomed] = useState(false);
  const r = object(chart.result);
  const jianChu = object(r.pan).jianChu as JianChuRing | undefined;
  const quick = useQiMenQuickFunctions({ hasResult: Boolean(chart.result && onSave), canPlot: Boolean(onRecalculate), calculating });
  const s = object(r.selected);

  // [task-27] 固定核心结果（有 selected/allRaw 但无本地 pan）→ 纯字段归一成板面 pan。
  // 仅用于补充渲染「核心分段 / 综合家族 / 金函盘」；时家九宫仍直接读 selected，零回归。
  const corePan = useMemo(
    () => (isQimenCoreResult(chart.result) ? normalizeQimenCoreResult(chart.result, { params: chart.params as any }) : null),
    [chart.result, chart.params],
  );

  // 1. 核心值符值使提取
  const zhiFuZhiShi = object(s["值符值使"]);
  const zhiFuStarGong = array(zhiFuZhiShi["值符星宮"] || zhiFuZhiShi["值符星宫"]);
  const zhiShiMenGong = array(zhiFuZhiShi["值使門宮"] || zhiFuZhiShi["值使门宫"]);
  const zhiFuPalace = zhiFuStarGong[1] ? String(zhiFuStarGong[1]) : "";
  const zhiShiPalace = zhiShiMenGong[1] ? String(zhiShiMenGong[1]) : "";

  // 2. 长生运、旬空、马星
  const changSheng = object(s["長生運"] || s["长生运"]);
  const tianChangSheng = object(changSheng["天盤"] || changSheng["天盘"]);
  const diChangSheng = object(changSheng["地盤"] || changSheng["地盘"]);
  const xunKong = object(s["旬空"]);
  const maXing = object(s["馬星"] || s["马星"]);

  // 3. 神、星、门、天盘、地盘
  const shenMap = object(s["神"]);
  const xingMap = object(s["星"]);
  const menMap = object(s["門"] || s["门"]);
  const tianMap = object(s["天盤"] || s["天盘"]);
  const diMap = object(s["地盤"] || s["地盘"]);

  // 选中宫位状态（默认选中巽宫或值符宫）
  const [selectedPalace, setSelectedPalace] = useState<string>("巽");
  const [mobilePane, setMobilePane] = useState<"all" | "board" | "lens">("all");
  const [lensTab, setLensTab] = useState<QimenLensTab>("overview");
  const [detailsOpen, setDetailsOpen] = useState(false);
  const detailsTrigger = useRef<HTMLButtonElement | null>(null);
  const savedInterpretations = chart.params?.options?.showPatternInterpretation;
  const [showInterpretations, setShowInterpretations] = useState(() => {
    if (typeof savedInterpretations === "boolean") return savedInterpretations;
    try { return window.localStorage.getItem(QIMEN_INTERPRETATION_PREFERENCE) !== "0"; }
    catch { return true; }
  });
  useEffect(() => {
    if (typeof savedInterpretations === "boolean") setShowInterpretations(savedInterpretations);
  }, [savedInterpretations]);
  const changeInterpretations = (show: boolean) => {
    setShowInterpretations(show);
    try { window.localStorage.setItem(QIMEN_INTERPRETATION_PREFERENCE, show ? "1" : "0"); }
    catch { /* The view still reflects the preference for this session. */ }
  };
  const inspectPalace = (palace: string, trigger?: HTMLButtonElement) => {
    setSelectedPalace(palace);
    setLensTab("bagong");
    if (medium && mobilePane === "board") setMobilePane("all");
    if (phone) {
      detailsTrigger.current = trigger ?? null;
      setDetailsOpen(true);
    }
  };
  // 原版主盘保持旧版 1:1 截图/盘面；法奇门专项需要显式展开，绝不自动向原盘塞另一套断语。
  const [faSourceOpen, setFaSourceOpen] = useState(false);
  const [settingsSourceOpen, setSettingsSourceOpen] = useState(false);
  const [snapshotOpen,setSnapshotOpen]=useState(false);
  const [nativeAuditOpen,setNativeAuditOpen]=useState(false);
  // Production Rust computes the ENTIRE source-verbatim 16-section snapshot
  // for five non-Jinhan public families. JS formatting is legacy-only.
  const fullSnapshot=useMemo(()=>{
    const pan=(r.pan as Record<string,unknown>|undefined);
    if(!pan||!Array.isArray(pan.cells)||pan.cells.length!==9)return "";
    try{
      if((r as any).nativeOriginalSource===true &&
         (r as any).fullQimenModuleAvailable===true){
        // Certified original-source text is derived from the current native
        // pan. Do not reformat it via JS, or hide missing native text by
        // manufacturing a fallback output.
        return (r as any).snapshotEngine==="rust-original-windows-five-families" &&
               typeof (r as any).snapshotText==="string" &&
               (r as any).snapshotText.startsWith("[起盘信息]") &&
               (r as any).snapshotText.includes("\n[孤辰寡宿]\n")
          ?(r as any).snapshotText:"";
      }
      let text=buildDunJiaSnapshotText(pan);
      const sections=(r as any).snapshotNativeSections as Record<string,unknown>|undefined;
      if((r as any).nativeOriginalSource===true &&
         (r as any).snapshotSectionsEngine==="rust-windows-five-families-source-exact" &&
         sections && typeof sections.intro==="string" &&
         typeof sections.elements==="string" &&
         typeof sections.ninePalaceTable==="string"){
        const regions:[string,string,string][]=[
          ["[起盘信息]","[全局速览]",sections.intro],
          ["[盘面要素]","[奇门演卦]",sections.elements],
          ["[九宫方盘]","[旺相休囚死·月令能量]",sections.ninePalaceTable]
        ];
        // Fail closed on a mismatched document structure: never splice
        // unsupported text into an apparently valid source snapshot.
        if(regions.every(([start,end,value])=>
           text.includes(start)&&text.includes(end)&&
           value.startsWith(start)&&value.endsWith("\n\n"))){
          for(const [start,end,value] of regions){
            const from=text.indexOf(start),to=text.indexOf(end,from);
            if(from<0||to<0)return "";
            text=text.slice(0,from)+value+text.slice(to);
          }
        }
      }
      return text;
    }catch{return "";}
  },[r.pan,(r as any).snapshotNativeSections,(r as any).snapshotSectionsEngine,
    (r as any).nativeOriginalSource,(r as any).fullQimenModuleAvailable,
    (r as any).snapshotText,(r as any).snapshotEngine]);
  // This report exists solely to support the user-deferred concentrated Rust
  // source-Golden acceptance. It cannot affect the actual displayed/exported
  // fullSnapshot, and its entire branch is absent in Vite production builds.
  const pendingNativeFull=(r as any)?.snapshotNativePendingValidation?.entireOriginalSnapshot;
  const nativeAudit=useMemo(()=>{
    if(!import.meta.env.DEV||!((r as any).snapshotPendingGoldenVerification===true)||
       typeof pendingNativeFull!=="string"||!fullSnapshot)return null;
    return compareQimenOriginalWithNative(fullSnapshot,pendingNativeFull);
  },[pendingNativeFull,(r as any).snapshotPendingGoldenVerification,fullSnapshot]);
  const exportFullSnapshot=()=>{
    if(!fullSnapshot)return;
    const blob=new Blob([fullSnapshot],{type:"text/plain;charset=utf-8"});
    const url=URL.createObjectURL(blob);
    try{
      const link=document.createElement("a");
      link.href=url;
      link.download="奇门遁甲-"+String(chart.params?.date||"排盘")+"-"+String((r.pan as any)?.options?.paiPanLabel||"九宫")+".txt";
      document.body.appendChild(link);link.click();link.remove();
    }finally{URL.revokeObjectURL(url)}
  };


  // 识别击刑、入墓、门迫等格局
  const boardCells = object(r.pan).cells;
  const palaceEvaluations = useMemo(() => {
    return evaluatePalaces({
      tianMap,
      diMap,
      menMap,
      xingMap,
      shenMap,
      zhiFuPalace,
      zhiShiPalace,
      xunKong,
      maXing,
      cells: boardCells,
    });
  }, [tianMap, diMap, menMap, xingMap, shenMap, zhiFuPalace, zhiShiPalace, xunKong, maXing, boardCells]);

  // 全盘吉凶特殊格局综合判定
  const globalPatterns = useMemo(() => {
    return evaluateGlobalPatterns(palaceEvaluations);
  }, [palaceEvaluations]);

  // AI 快照：仅当盘面含真实原生奇门结果（九宫 cells 或 selected 五盘映射）时注册；
  // 无结果不注册，层位缺失写「未取数」，绝不生成示例盘文字。金函日家走独立盘面，不在此注册。
  useEffect(() => {
    if (!chart?.result || (r.pan as any)?.isJinhan) return;
    const pan = r.pan as Record<string, any> | undefined;
    const cells = Array.isArray(pan?.cells) && pan!.cells.length === 9 ? (pan!.cells as any[]) : null;
    const maps: Record<string, unknown>[] = [shenMap, xingMap, menMap, tianMap, diMap];
    const mapHasData = maps.some((m) => Object.keys(m).length > 0);
    const hasNative = Boolean(
      cells || mapHasData || zhiFuStarGong.length || zhiShiMenGong.length ||
      typeof s["干支"] === "string" || typeof s["排局"] === "string" ||
      typeof s["節氣"] === "string" || typeof s["旬首"] === "string",
    );
    if (!hasNative) return;
    const pick = (v: unknown): string | undefined => (typeof v === "string" && v ? v : undefined);
    const fromMap = (map: Record<string, unknown>, key: string) =>
      pick(map[key]) ?? pick(map[NORMALIZE_PALACE[key] ?? key]);
    const cellOf = (key: string) => cells?.find((c: any) =>
      String(c?.palaceName ?? "") === key || NORMALIZE_PALACE[String(c?.palaceName ?? "")] === key);
    const cellValue = (cell: any, field: string): string | undefined => {
      const v = cell?.[field];
      if (typeof v === "string" && v) return v;
      if (typeof v === "number") return String(v);
      return undefined;
    };
    const palaceLine = (meta: PalaceMeta) => {
      const cell = cellOf(meta.key);
      const layer = (map: Record<string, unknown>, field: string) =>
        fromMap(map, meta.key) ?? cellValue(cell, field) ?? "未取数";
      const flags = cell
        ? [cell.hasJiXing ? "击刑" : null, cell.hasRuMu ? "入墓" : null,
           cell.hasMenPo ? "门迫" : null, cell.hasKongWang ? "空亡" : null,
           cell.isYiMa ? "驿马" : null].filter(Boolean).join("、")
        : "";
      return `· ${meta.name}：神 ${layer(shenMap, "god")}；星 ${layer(xingMap, "tianXing")}；门 ${layer(menMap, "door")}；天盘 ${layer(tianMap, "tianGan")}；地盘 ${layer(diMap, "diGan")}` +
        (flags ? `；格局 ${flags}` : "");
    };
    const ganzhi = pick(s["干支"]) ?? (pan?.ganzhi
      ? [pan.ganzhi.year, pan.ganzhi.month, pan.ganzhi.day, pan.ganzhi.time].filter(Boolean).join(" ")
      : undefined) ?? "未取数";
    const lines = [
      `起局时间：${chart.params?.date ? `${chart.params.date} ${chart.params.time || ""}`.trim() : "未取数"}`,
      `局法：${pick(r.qijuMethod) ?? pick(chart.params?.options?.qijuMethod) ?? "未取数"}；局：${pick(s["排局"]) ?? pick(pan?.juText) ?? "未取数"}；节气：${pick(s["節氣"]) ?? pick(pan?.jieqiText) ?? "未取数"}；旬首：${pick(s["旬首"]) ?? pick(pan?.xunShou) ?? "未取数"}`,
      `四柱：${ganzhi}；值符：${zhiFuStarGong.length ? zhiFuStarGong.join("→") : pick(pan?.zhiFu) ?? "未取数"}；值使：${zhiShiMenGong.length ? zhiShiMenGong.join("→") : pick(pan?.zhiShi) ?? "未取数"}；旬空：${pick(xunKong["时空"] ?? xunKong["時空"]) ?? pick(pan?.kongWang) ?? "未取数"}；马星：${pick(maXing["时马"] ?? maXing["時馬"]) ?? pick(pan?.yiMa) ?? "未取数"}`,
      "九宫盘面：",
      ...PALACES_LUOSHU.map(palaceLine),
    ];
    // 原版键 qimen 的模块快照（task-17）：走原版 buildDunJiaSnapshotText 的逐字端口
    // （platform/qimen/DunJiaCalc.js:2828），排版即原版 [起盘信息]/[盘型]/[九宫] 各段；
    // 金函日家（isJinhan）在上方已提前 return（该分支原版另有日家专段，本面板由 Jinhan 面板负责）。
    saveManticSnapshot("qimen", () => buildManticVerbatimSnapshot("qimen", pan), "九宫盘");
    return registerAiSnapshot("qimen.pan", () => ({
      id: "qimen.pan",
      title: "奇门遁甲九宫格局（原版引擎实算）",
      text: lines.join(String.fromCharCode(10)),
    }));
  }, [r, s, chart.params, shenMap, xingMap, menMap, tianMap, diMap, zhiFuStarGong, zhiShiMenGong, xunKong, maXing]);

  const activeEvaluation = palaceEvaluations.find((e) => e.pKey === selectedPalace) || palaceEvaluations[0];

  // 金函日家是六十甲子古籍表的独立体系，不得套用时家值符值使、九星和旬空。
  // [task-27] 固定核心的 golden（金函）结果没有本地 pan，但 corePan 已判定 isJinhan → 同样走金函面板。
  if ((r.pan as any)?.isJinhan || corePan?.isJinhan) {
    return <QiMenJinhanNativeBoard chart={chart} onRecalculate={onRecalculate} onSave={onSave} calculating={calculating} sidebarExtra={sidebarExtra} showMobileDrawer={showDrawer} setShowMobileDrawer={setShowDrawer} />;
  }

  return (
    <ResultShell
      kind="qimen"
      as="main"
      title={false}
      rootClassName="qimen-nine-palace-suite horosa-dunjia-page"
      // 工具条（复制结论 / 导出 TXT / 重算）与「奇门九宫」标题行一并去掉（用户要求，且参考端
      // 这两块都没有）：标题在技法页头、盘头自带日期与四柱，重复。
      // 功能仍有去处：重算＝左栏「起盘」，导出全盘文字＝右栏「全盘原典文字」卡。
      tools={false}
      state={{ empty: !chart?.result, emptyText: notFetched("奇门九宫盘面结果") }}
    >
      {quick.quickFunctions}
      {/* 移动端专属便携分段切换器 (桌面端自动隐藏) */}
      <Tabs unstyled value={mobilePane} onValueChange={(value) => { if (value === "all" || value === "board" || value === "lens") setMobilePane(value); }} style={{ display: "contents" }}>
      {!phone && <div className="horosa-mobile-workbench-tabs">
        <TabsList unstyled activateOnFocus aria-label="奇门移动端视图切换"
          style={{ display: "grid", gridColumn: "span 3", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 6 }}>
        <TabsTrigger unstyled value="all" id={`${viewTabsId}-tab-all`} aria-controls={`${viewTabsId}-panel`}
          className={`horosa-mobile-seg-btn ${mobilePane === "all" ? "is-active" : ""}`}
        >
          ✦ 全景视图
        </TabsTrigger>
        <TabsTrigger unstyled value="board" id={`${viewTabsId}-tab-board`} aria-controls={`${viewTabsId}-panel`}
          className={`horosa-mobile-seg-btn ${mobilePane === "board" ? "is-active" : ""}`}
        >
          ☯ 九宫盘面
        </TabsTrigger>
        <TabsTrigger unstyled value="lens" id={`${viewTabsId}-tab-lens`} aria-controls={`${viewTabsId}-panel`}
          className={`horosa-mobile-seg-btn ${mobilePane === "lens" ? "is-active" : ""}`}
        >
           断语与克应
        </TabsTrigger>
        </TabsList>
        <ShadcnButton unstyled
          type="button"
          className="horosa-mobile-seg-btn"
          onClick={() => setShowDrawer(true)}
        >
          起局设置
        </ShadcnButton>
      </div>}

      {/* 3. 主排盘展示区：三栏布局 (左: 遁甲参数控制台, 中: 九宫盘面, 右: 遁甲信息透镜) */}
      <div style={medium ? { minWidth: 0 } : { display: "contents" }} role={medium ? "tabpanel" : undefined} id={medium ? `${viewTabsId}-panel` : undefined} aria-labelledby={medium ? `${viewTabsId}-tab-${mobilePane}` : undefined}>
      <ResponsiveWorkbench desktopColumns="standard" title="遁甲" className="qimen-triple-layout horosa-dunjia-triple-layout horosa-dunjia-dual-layout pc-dunjia-workspace-grid"
        overlayClassName="qimen-nine-palace-suite qimen-mobile-overlay"
        settingsOpen={phone ? showDrawer : undefined} onSettingsOpenChange={phone ? setShowDrawer : undefined}
        detailsOpen={phone ? detailsOpen : undefined}
        onDetailsOpenChange={open => {
          if (open) detailsTrigger.current = null;
          setDetailsOpen(open);
        }}
        detailsFinalFocus={() => detailsTrigger.current?.isConnected ? detailsTrigger.current : null}
        settings={<aside data-workbench-settings="" className="pc-dunjia-settings-stage horosa-dunjia-settings-stage horosa-dunjia-input-panel">
          <QiMenSettingsSidebar
            ref={quick.settingsRef} onSavePendingChange={quick.setSavePending}
            isDrawerMode={phone}
            chartParams={chart.params as any}
            chartResult={r as any}
            showInterpretations={showInterpretations}
            onInterpretationsChange={changeInterpretations}
            onRecalculate={onRecalculate}
            onSave={onSave}
            extra={sidebarExtra}
          />
        </aside>}

        stage={<main className={`pc-dunjia-center-stage horosa-dunjia-center-stage horosa-dunjia-chart-panel qimen-board-wrapper horosa-dunjia-board-host ${!phone && mobilePane === "lens" ? "horosa-mobile-pane-hidden" : ""}`}>
          {phone && <div className="qimen-mobile-chart-actions">{zoomed && <span>左右滑动查看</span>}<ShadcnButton size="sm" variant="outline" type="button" aria-pressed={zoomed} onClick={() => setZoomed(value => !value)}>{zoomed ? "适合屏幕" : "放大盘面"}</ShadcnButton></div>}
          {/* 星阙端 1:1 风格表头横幅 */}
          <QiMenHeroStrip
            selected={s}
            zhiFuStarGong={zhiFuStarGong}
            zhiShiMenGong={zhiShiMenGong}
            zhiFuPalace={zhiFuPalace}
            zhiShiPalace={zhiShiPalace}
            xunKong={xunKong}
            maXing={maXing}
            chartParams={chart.params as any}
            chartResult={r as any}
            // 局法追溯文案改挂盘式标签的悬停说明：原先它独占标题行的一整行（41px），
            // 内容（核心对 maoshan/wurun 标签的归一说明）不丢，只是不再占版面。
            boardTagTitle={`用户选择局法：${String(chart.params?.options?.qijuMethod ?? "")}　核心原始局法：${String(r.qijuMethod ?? "")}　maoshan/wurun 在核心返回标签中仍归为 chaibu，算法按 option3/4 执行；此处保留原始标签与保存的输入。`}
          />

          <div className="horosa-dunjia-board-shell">
            <div className={`qimen-chart-viewport ${phone && zoomed ? "is-zoomed" : ""}`}><QiMenMatrixView
                palaceEvaluations={palaceEvaluations}
                selectedPalace={selectedPalace}
                setSelectedPalace={inspectPalace}
                tianChangSheng={tianChangSheng}
                diChangSheng={diChangSheng}
                jianChu={jianChu}
              /></div>
              {/* 底部六项图例标签 */}
              <div className="horosa-dunjia-board-tags">
                {DUNJIA_LEGEND_ITEMS.map((item) => (
                  <span
                    key={item.key}
                    className="horosa-dunjia-legend-tag"
                    data-qimen-mark={item.key}
                  >
                    {item.label}
                  </span>
                ))}
                {onRecalculate && <ShadcnButton size="xs" variant="outline" type="button"
                  aria-pressed={Boolean(jianChu)} disabled={calculating}
                  onClick={() => (quick.drawerSettingsRef.current ?? quick.settingsRef.current)?.setJianChu(!jianChu)}>
                  十二建星
                </ShadcnButton>}
              </div>
          </div>
        </main>}

        details={<aside className={`pc-dunjia-info-stage horosa-dunjia-info-stage horosa-dunjia-info-panel ${!phone && mobilePane === "board" ? "horosa-mobile-pane-hidden" : ""}`}>
          <QiMenLensSidebar
            activeTab={lensTab}
            setActiveTab={setLensTab}
            showInterpretations={showInterpretations}
            globalPatterns={globalPatterns}
            activeEvaluation={activeEvaluation}
            palaceEvaluations={palaceEvaluations}
            setSelectedPalace={setSelectedPalace}
            chartParams={chart.params as any}
            chartResult={r as any}
            selected={s}
            faSourceOpen={faSourceOpen}
            setFaSourceOpen={setFaSourceOpen}
            settingsSourceOpen={settingsSourceOpen}
            setSettingsSourceOpen={setSettingsSourceOpen}
            snapshotOpen={snapshotOpen}
            setSnapshotOpen={setSnapshotOpen}
            fullSnapshot={fullSnapshot}
            exportFullSnapshot={exportFullSnapshot}
            nativeAudit={nativeAudit}
            nativeAuditOpen={nativeAuditOpen}
            setNativeAuditOpen={setNativeAuditOpen}
          >
            {/* [task-27] 固定核心结果：分段与综合家族（金函/刻家/年家/月家）真实字段补充渲染。
                必须作为右栏**滚动容器的子节点**，不能放在三栏同级：三栏容器是 flex 列里的
                `flex:1 1 auto` + `overflow:hidden`，同级的高内容块会把它挤成 0 高度，
                九宫盘面（479px）连同左/右栏一起被裁掉 —— 页面上就只剩这一块文字卡。 */}
            {/* 「核心来源：…」一行已按用户要求去掉（无需说明计算来源，参考端也没有这一行）。
                `corePan.provenance` 仍在数据里，只是不上屏。 */}
            {corePan && <QimenCoreSectionsPanel sections={corePan.sections} />}
            {corePan && corePan.mode === "overall" && (
              <QimenCoreFamiliesPanel families={corePan.families} primaryFamily={corePan.primaryFamily} />
            )}
          </QiMenLensSidebar>
        </aside>}
      />
      </div>
      </Tabs>

      {!phone && typeof document !== "undefined" && (
        <TechniqueGlassDialog open={showDrawer} label="遁甲设置抽屉" className="qimen-drawer-panel xy-workbench-side" backdropClassName="qimen-drawer-backdrop" onClose={() => setShowDrawer(false)}>
          <QiMenSettingsSidebar
            ref={quick.drawerSettingsRef} onSavePendingChange={quick.setSavePending}
            chartParams={chart.params as any}
            chartResult={r as any}
            showInterpretations={showInterpretations}
            onInterpretationsChange={changeInterpretations}
            onRecalculate={onRecalculate}
            onSave={onSave}
            extra={sidebarExtra}
            isDrawerMode={true}
            onCloseDrawer={() => setShowDrawer(false)}
          />
        </TechniqueGlassDialog>
      )}
    </ResultShell>
  );
};
