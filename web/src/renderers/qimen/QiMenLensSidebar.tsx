import { Button as ShadcnButton } from "@/components/ui/button";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { KeyValueRow } from "@/components/shared/KeyValueRow";
import { SectionHeader } from "@/components/shared/SectionHeader";
import { InspectorSection } from "@/components/workbench/InspectorSection";
import React, { useMemo, useState } from "react";
import { perCharTextProps } from "../../locale/scriptMode.js";
import { PalaceEvaluation, GlobalPattern } from "./qimenEvaluator";
import {
  buildQimenOverviewSummary,
  buildQimenFuShiYiGua,
  buildQimenBaGongPanelData,
  formatPatternInterpretation,
} from "../../platform/qimen/DunJiaBaGongRules";
import {
  DOOR_META,
  STAR_META,
  SPIRIT_META,
  SHENSHA_DOC,
  NORMALIZE_PALACE,
  qimenStemMark,
  WANGSHUAI_BY_MONTH,
  STAR_WUXING,
  MEN_WUXING,
  BRANCH_WUXING,
  SHORT_STAR,
  SHORT_DOOR,
} from "./qimenConstants";
import { buildQimenShenSha } from "../../platform/qimen/DunJiaCalc";
import { QiMenFaP1NativePanel } from "./QiMenFaP1NativePanel";
import { QiMenSettingsSourceNativePanel } from "./QiMenSettingsSourceNativePanel";
import { QiMenPalaceReadings } from "./QiMenPalaceReadings";
import { QiMenOverlayCards } from "./QiMenOverlay";
import { QiMenJianChuCard } from "./QiMenJianChu";
import { QiMenYongShenPanel, readQimenReadingTopic, type QimenReadingTopic } from "./QiMenYongShenPanel";

const LENS_TABS = [
  { key: "overview", label: "概览", accessibleLabel: "概览 (格局断决)" },
  { key: "shensha", label: "神煞" },
  { key: "bagong", label: "八宫" },
  { key: "jiehua", label: "化解" },
  { key: "yongshen", label: "用神" },
] as const;
export type QimenLensTab = (typeof LENS_TABS)[number]["key"];

export interface QiMenLensSidebarProps {
  activeTab?: QimenLensTab;
  setActiveTab?: (tab: QimenLensTab) => void;
  showInterpretations?: boolean;
  globalPatterns: GlobalPattern[];
  activeEvaluation: PalaceEvaluation;
  palaceEvaluations: PalaceEvaluation[];
  setSelectedPalace: (pKey: string) => void;
  chartParams?: Record<string, unknown>;
  chartResult?: Record<string, unknown>;
  selected?: Record<string, unknown>;
  faSourceOpen?: boolean;
  setFaSourceOpen?: (open: boolean | ((v: boolean) => boolean)) => void;
  settingsSourceOpen?: boolean;
  setSettingsSourceOpen?: (open: boolean | ((v: boolean) => boolean)) => void;
  snapshotOpen?: boolean;
  setSnapshotOpen?: (open: boolean | ((v: boolean) => boolean)) => void;
  fullSnapshot?: string;
  exportFullSnapshot?: () => void;
  nativeAudit?: any;
  nativeAuditOpen?: boolean;
  setNativeAuditOpen?: (open: boolean | ((v: boolean) => boolean)) => void;
  /** Override the overview for families with a distinct result structure. */
  overviewContent?: React.ReactNode;
  palaceDetailContent?: React.ReactNode;
  resolutionContent?: React.ReactNode;
  hideExtensions?: boolean;
  /** 追加渲染在右栏滚动容器末尾（核心分段 / 综合家族等）。 */
  children?: React.ReactNode;
}

export function QiMenLensSidebar({
  activeTab,
  setActiveTab,
  showInterpretations = true,
  globalPatterns,
  activeEvaluation,
  palaceEvaluations,
  setSelectedPalace,
  chartParams = {},
  chartResult = {},
  selected = {},
  faSourceOpen = false,
  setFaSourceOpen,
  settingsSourceOpen = false,
  setSettingsSourceOpen,
  snapshotOpen = false,
  setSnapshotOpen,
  fullSnapshot = "",
  exportFullSnapshot,
  nativeAudit = null,
  nativeAuditOpen = false,
  setNativeAuditOpen,
  overviewContent,
  palaceDetailContent,
  resolutionContent,
  hideExtensions = false,
  children,
}: QiMenLensSidebarProps) {
  const [localTab, setLocalTab] = useState<QimenLensTab>("overview");
  const currentTab = activeTab ?? localTab;
  const [reportNumber, setReportNumber] = useState("");
  const [readingTopic, setReadingTopic] = useState<QimenReadingTopic>(readQimenReadingTopic);

  const p = chartParams;
  const r = chartResult;
  const s = selected;
  const opts = (p.options as Record<string, unknown>) || {};

  // 1. 基础全局指标与真实 pan 提取
  const pan = (r.pan || (s as any).pan) as any;
  const overviewSummary = useMemo(() => pan && !pan.isJinhan ? buildQimenOverviewSummary(pan) : null, [pan]);
  const listedPatterns: GlobalPattern[] = overviewSummary ? [
    ...[...overviewSummary.dun, ...overviewSummary.ji,
      ...(overviewSummary.sanQiDeshi ? [{ ...overviewSummary.sanQiDeshi, name: "三奇得使" }] : [])
    ].map(({ name, palaceName }) => ({ name, palace: palaceName, type: "auspicious" as const, desc: formatPatternInterpretation(name) })),
    ...overviewSummary.xiong.map(({ name, palaceName }) => ({
      name, palace: palaceName, type: "inauspicious" as const, desc: formatPatternInterpretation(name, "xiong"),
    })),
  ] : globalPatterns;
  const fushiYiGua = useMemo(() => pan ? buildQimenFuShiYiGua(pan) : null, [pan]);
  const inspectedCell = currentTab === "bagong" && !palaceDetailContent && Array.isArray(pan?.cells)
    ? pan.cells.find((cell: { palaceName: string }) => NORMALIZE_PALACE[cell.palaceName] === activeEvaluation.pKey)
    : null;
  const palaceReadings = inspectedCell && !pan.isJinhan ? buildQimenBaGongPanelData(pan, inspectedCell.palaceNum) : null;

  const juText = String(pan?.juText || s["排局"] || r.ju || "—");
  const jieqiText = String(pan?.jieqiText || s["節氣"] || s["节气"] || "—");
  const xunShou = String(pan?.xunShou || s["旬首"] || "—");
  const zfzs = (s["值符值使"] as Record<string, unknown>) || {};
  const rawZfStarGong = (zfzs["值符星宮"] || zfzs["值符星宫"]) as unknown;
  const zfStarGong: string[] = Array.isArray(rawZfStarGong)
    ? rawZfStarGong.map(String)
    : ["", ""];

  const rawZsMenGong = (zfzs["值使門宮"] || zfzs["值使门宫"]) as unknown;
  const zsMenGong: string[] = Array.isArray(rawZsMenGong)
    ? rawZsMenGong.map(String)
    : ["", ""];

  // 2. 识别六害列表
  const jiXingList = palaceEvaluations
    .filter((e) => e.jiXing)
    .map((e) => `${e.tian}击刑 (${e.pm.name})`);
  const ruMuList = palaceEvaluations
    .filter((e) => e.ruMu)
    .map((e) => `${e.tian}入墓 (${e.pm.name})`);
  const menPoList = palaceEvaluations
    .filter((e) => e.menPo)
    .map((e) => `${e.men}迫 (${e.pm.name})`);
  const kongWangList = palaceEvaluations
    .filter((e) => e.isKong)
    .map((e) => `${e.pm.name}空亡`);

  const displayJiXing = overviewSummary?.sixHarm.jiXing ?? jiXingList;
  const displayRuMu = overviewSummary?.sixHarm.ruMu ?? ruMuList;
  const displayMenPo = overviewSummary?.sixHarm.menPo ?? menPoList;
  const displayKongWang = overviewSummary?.sixHarm.kongWang ?? kongWangList;

  // 3. 计算月令旺衰
  const gzStr = String(s["干支"] || r.ganzhiStr || "");
  const monthMatch = gzStr.match(/[甲乙丙丁戊己庚辛壬癸]([子丑寅卯辰巳午未申酉戌亥])/g);
  const monthBranch = monthMatch && monthMatch[1] ? monthMatch[1].slice(1) : "";
  const monthElem = BRANCH_WUXING[monthBranch];
  const wangShuaiMap = WANGSHUAI_BY_MONTH[monthElem] || {};

  const wangShuaiColor = (state: string) => {
    switch (state) {
      case "旺":
        return "var(--xy-success)";
      case "相":
        return "var(--xy-accent)";
      case "休":
        return "var(--xy-text-secondary)";
      case "囚":
        return "var(--xy-warning)";
      case "死":
        return "var(--xy-danger)";
      default:
        return "inherit";
    }
  };

  // 4. 神煞项：单一真值来自原版 DunJiaCalc 的 pan.shenSha（按日干/日支/月支/年支全量 30+ 项）。
  // 旧实现把 12 项写死为固定地支，与盘面日干无关，已删除；结果缺段时显式未取数。
  type ShenShaItem = { group?: string; name: string; value: string };
  // 固定核心结果没有 pan.shenSha 时，用本盘四柱（selected.干支 / 起盘段）执行原版神煞表；
  // 四柱不齐则保持 null，面板显式未取数。
  const parsedGz = (() => {
    const pairs = gzStr.match(/[甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥][年月日時时]?/g) || [];
    const byUnit: Record<string, string> = {};
    for (const raw of pairs) {
      const unit = raw.slice(-1);
      const key = unit === "年" ? "year" : unit === "月" ? "month" : unit === "日" ? "day" : (unit === "時" || unit === "时") ? "time" : "";
      if (key && !byUnit[key]) byUnit[key] = raw.slice(0, 2);
    }
    return byUnit.day && byUnit.month && byUnit.year ? byUnit : null;
  })();
  const panShenSha =
    pan && pan.shenSha && typeof pan.shenSha === "object" ? (pan.shenSha as Record<string, unknown>) : null;
  const shenShaSource =
    panShenSha ??
    (parsedGz
      ? ((() => {
          try {
            return buildQimenShenSha(parsedGz, null) as Record<string, unknown>;
          } catch {
            return null;
          }
        })())
      : null);
  const shenShaDerived = !panShenSha && Boolean(shenShaSource);
  const shenShaGroups: Array<{ group: string; items: ShenShaItem[] }> = Array.isArray(
    shenShaSource?.groups,
  )
    ? (shenShaSource!.groups as any[])
        .filter((group) => group && typeof group === "object" && Array.isArray(group.items))
        .map((group) => ({
          group: String(group.group || ""),
          items: group.items
            .filter((item: any) => item && item.name)
            .map((item: any) => ({
              group: String(item.group || group.group || ""),
              name: String(item.name),
              value: String(item.value ?? "—"),
            })),
        }))
        .filter((group) => group.items.length > 0)
    : [];
  const shenShaItems: ShenShaItem[] = Array.isArray(shenShaSource?.allItems)
    ? (shenShaSource!.allItems as any[])
        .filter((item) => item && item.name)
        .map((item) => ({
          group: String(item.group || ""),
          name: String(item.name),
          value: String(item.value ?? "—"),
        }))
    : shenShaGroups.flatMap((group) => group.items);

  const zfText = overviewSummary?.zhiFu
    ? `${overviewSummary.zhiFu.star}·${overviewSummary.zhiFu.palaceName}${overviewSummary.zhiFu.dir}`
    : [zfStarGong[0], zfStarGong[1] && `落${zfStarGong[1]}宫`].filter(Boolean).join(" · ") || "—";

  const zsText = overviewSummary?.zhiShi
    ? `${overviewSummary.zhiShi.door}·${overviewSummary.zhiShi.palaceName}${overviewSummary.zhiShi.dir}`
    : [zsMenGong[0], zsMenGong[1] && `落${zsMenGong[1]}宫`].filter(Boolean).join(" · ") || "—";

  const goodCount = overviewSummary
    ? overviewSummary.ji.length + overviewSummary.dun.length + (overviewSummary.sanQiDeshi ? 1 : 0)
    : globalPatterns.filter((p) => p.type === "auspicious").length;
  const xiongCount = overviewSummary
    ? overviewSummary.xiong.length
    : globalPatterns.filter((p) => p.type === "inauspicious").length;

  return (
    <Tabs unstyled value={currentTab} onValueChange={value => { if (typeof value === "string") (setActiveTab ?? setLocalTab)(value as QimenLensTab); }}
      render={<aside />} data-workbench-inspector="pane" className="horosa-dunjia-info-panel xy-qimen-lens">
      <div className="qimen-lens-head">
        <SectionHeader title="遁甲信息" titleAs="h3" description="概览、神煞与八宫详解" className="qimen-lens-title" />
        <TabsList fill activateOnFocus className="qimen-lens-tabs qimen-lens-nav w-full" aria-label="遁甲信息页签">
          {LENS_TABS.map(item => <TabsTrigger key={item.key} value={item.key}
            aria-label={item.key === "bagong" ? `八宫 (${activeEvaluation.pKey}宫剖析)` : item.key === "overview" ? item.accessibleLabel : item.label}>
            {item.label}
          </TabsTrigger>)}
        </TabsList>
      </div>

      <div className="horosa-dunjia-tab-content qimen-lens-content">
        {LENS_TABS.map(item => <TabsContent unstyled keepMounted key={item.key} value={item.key}>
        {currentTab === item.key && <>
        {/* Tab 1: 概览 */}
        {currentTab === "overview" && (overviewContent ?? (
          <div className="dunjia-tab-overview">
            {/* 全局速览卡片 */}
            <InspectorSection title="全局速览" description={juText}>
                <dl className="m-0">
                  <KeyValueRow as="div" label="值符" value={zfText} />
                  <KeyValueRow as="div" label="值使" value={zsText} />
                  <KeyValueRow as="div" label="奇门演卦" value={fushiYiGua?.text || "—"} />
                </dl>

                {/* 六害芯片 */}
                <div className="dunjia-harms-row">
                  <span className="dunjia-lbl">六害</span>
                  {displayJiXing.length > 0 && (
                    <span className="harm-chip chip-jixing" data-qimen-mark="jixing">
                      击刑: {displayJiXing.join("、")}
                    </span>
                  )}
                  {displayRuMu.length > 0 && (
                    <span className="harm-chip chip-rumu" data-qimen-mark="rumu">
                      入墓: {displayRuMu.join("、")}
                    </span>
                  )}
                  {displayMenPo.length > 0 && (
                    <span className="harm-chip chip-menpo" data-qimen-mark="menpo">
                      门迫: {displayMenPo.join("、")}
                    </span>
                  )}
                  {displayKongWang.length > 0 && (
                    <span className="harm-chip chip-kongwang" data-qimen-mark="kongwang">
                      空亡: {displayKongWang.join("、")}
                    </span>
                  )}
                  {displayJiXing.length === 0 &&
                    displayRuMu.length === 0 &&
                    displayMenPo.length === 0 &&
                    displayKongWang.length === 0 && (
                      <span className="harm-chip chip-clean">六害：无（全局清和）</span>
                    )}
                </div>

                {/* 格局数量统计 */}
                <div className="dunjia-patterns-summary">
                  <span className="dunjia-lbl">格局</span>
                  <span className="patterns-count">
                    吉 {goodCount} · 凶 {xiongCount}
                  </span>
                  {overviewSummary?.sanQiDeshi && (
                    <span className="harm-chip chip-clean" style={{ marginLeft: 4 }}>
                      [三奇得使]
                    </span>
                  )}
                  {overviewSummary?.dun?.map((d: any, idx: number) => (
                    <span key={`dun_${idx}`} className="harm-chip chip-clean" style={{ marginLeft: 4 }}>
                      [{d.name}]
                    </span>
                  ))}
                  {overviewSummary?.ji?.slice(0, 8).map((g: any, idx: number) => (
                    <span key={`ji_${idx}`} className="harm-chip chip-clean" style={{ marginLeft: 4 }}>
                      [{g.name}{g.palaceName ? `:${g.palaceName}` : ""}]
                    </span>
                  ))}
                  {overviewSummary?.xiong?.slice(0, 6).map((g: any, idx: number) => (
                    <span key={`xi_${idx}`} className="harm-chip chip-rumu" style={{ marginLeft: 4 }}>
                      [{g.name}{g.palaceName ? `:${g.palaceName}` : ""}]
                    </span>
                  ))}
                </div>
            </InspectorSection>

            <QiMenOverlayCards pan={pan} />
            <QiMenJianChuCard value={pan?.jianChu} />

            {/* 全盘吉凶格鉴别（完全满足自动化测试用例） */}
            <InspectorSection title="全盘吉凶格鉴别">
              <div className="patterns-flow-list">
                {listedPatterns.length > 0 ? (
                  listedPatterns.map(pat => (
                    <div key={`${pat.type}-${pat.palace}-${pat.name}`} className={`pattern-item-card ${pat.type}`}>
                      <div className="pat-header">
                        <span className={`pat-badge ${pat.type}`}>
                          {pat.type === "auspicious" ? "吉格" : "凶格"}
                        </span>
                        <strong>{pat.name}</strong>
                        <span className="pat-palace">{pat.palace}宫</span>
                      </div>
                      {showInterpretations && <p className="pat-desc">{pat.desc}</p>}
                    </div>
                  ))
                ) : (
                  <div className="empty-patterns-note">
                    全盘暂无强烈特殊吉凶成格（平局为主，重在星门宫相生相克与用神取舍）。
                  </div>
                )}
              </div>
            </InspectorSection>

            <InspectorSection title="排盘参数清单">
              <dl className="m-0">
                {([
                  ["命式", pan?.options?.sexLabel],
                  ["起盘方式", pan?.qimenModeLabel || pan?.options?.paiPanLabel || opts.qimenMode],
                  ["盘式", pan?.options?.schoolLabel || opts.school],
                  ["定局法", pan?.options?.dingFaLabel || pan?.options?.qijuMethodLabel || opts.qijuMethod],
                  ["符头", pan?.fuTou],
                  ["节气", jieqiText],
                  ["局数", juText],
                  ["旬首", xunShou],
                  ["日空", pan?.xunKong?.日空 || kongWangList.join("、")],
                  ["移星", pan?.options?.shiftLabel],
                  ["换日", pan?.options?.daySwitchLabel],
                  ["时间算法", pan?.options?.timeAlgLabel],
                  ["奇门封局", pan?.options?.fengJuLabel || (pan?.fengJu === true ? "已封局" : pan?.fengJu === false ? "未封局" : "")],
                  ["马星", pan?.yiMa?.text],
                  ["农历", pan?.lunarText],
                  ["直接时间", p.time || r.timeStr],
                  ["真太阳时", r.realSunTime || pan?.realSunTime],
                  ["干支", pan?.ganzhi ? [pan.ganzhi.year, pan.ganzhi.month, pan.ganzhi.day, pan.ganzhi.time].filter(Boolean).join(" · ") : gzStr],
                ] as [string, unknown][]).map(([label, value]) => <KeyValueRow as="div" key={label} label={label} value={String(value || "—")} />)}
              </dl>
            </InspectorSection>

            {/* 旺相休囚死月令卡片 */}
            <InspectorSection title="旺相休囚死" description={monthElem ? `月令 ${monthBranch}（${monthElem}令）` : "月令未取数"}>
              <div className="dunjia-ws-grid">
                {palaceEvaluations
                  .filter((e) => e.pKey !== "中")
                  .map((e) => {
                    const sElem = STAR_WUXING[SHORT_STAR[e.xing]];
                    const mElem = MEN_WUXING[SHORT_DOOR[e.men]];
                    const sState = wangShuaiMap[sElem] || "—";
                    const mState = wangShuaiMap[mElem] || "—";
                    return (
                      <div key={`ws_${e.pKey}`} className="ws-palace-item">
                        <span className="ws-p-name">{e.pm.name}：</span>
                        <span>星<span {...perCharTextProps(e.xing, 1, SHORT_STAR[e.xing])}>{SHORT_STAR[e.xing]}</span></span>
                        <strong style={{ color: wangShuaiColor(sState), margin: "0 4px" }}>
                          {sState}
                        </strong>
                        <span className="ws-sep">·</span>
                        <span>门{SHORT_DOOR[e.men]}</span>
                        <strong style={{ color: wangShuaiColor(mState), margin: "0 4px" }}>
                          {mState}
                        </strong>
                      </div>
                    );
                  })}
              </div>
            </InspectorSection>
          </div>
        ))}

        {/* Tab 2: 神煞 */}
        {currentTab === "shensha" && (
          <div className="dunjia-tab-shensha">
            <div className="dunjia-card">
              <div className="dunjia-card-header">
                <strong>盘面诸神煞速览</strong>
                {shenShaSource && shenShaItems.length > 0 && (
                  <span className="dunjia-ju-badge">
                    {shenShaDerived ? "本盘四柱·神煞表推得" : "日干/日支/月支/年支全量"}
                  </span>
                )}
              </div>
              {shenShaItems.length === 0 ? (
                <div className="dunjia-card-body" role="status">
                  未取数：本盘结果未含神煞段（pan.shenSha），且四柱不齐无法按神煞表推得；不以静态干支填充。
                </div>
              ) : shenShaGroups.length > 0 ? (
                <div className="dunjia-card-body">
                  {shenShaGroups.map((group) => (
                    <section key={group.group} className="dunjia-shensha-group" aria-label={`神煞·${group.group}`}>
                      <div className="dunjia-shensha-group-title">{group.group}</div>
                      <div className="dunjia-shensha-grid">
                        {group.items.map((item) => {
                          const doc = SHENSHA_DOC[item.name] || { luck: "中", brief: "" };
                          const color =
                            doc.luck === "吉"
                              ? "#2e7d32"
                              : doc.luck === "凶"
                              ? "#cf1322"
                              : "var(--horosa-text)";
                          return (
                            <div key={`${group.group}-${item.name}`} className="shensha-item" title={doc.brief}>
                              <span style={{ color, fontWeight: 700 }}>{item.name}-</span>
                              <span className="shensha-val">{item.value}</span>
                            </div>
                          );
                        })}
                      </div>
                    </section>
                  ))}
                </div>
              ) : (
                <div className="dunjia-shensha-grid" style={{ padding: "8px 12px" }}>
                  {shenShaItems.map((item) => {
                    const doc = SHENSHA_DOC[item.name] || { luck: "中", brief: "" };
                    const color =
                      doc.luck === "吉"
                        ? "#2e7d32"
                        : doc.luck === "凶"
                        ? "#cf1322"
                        : "var(--horosa-text)";
                    return (
                      <div key={item.name} className="shensha-item" title={doc.brief}>
                        <span style={{ color, fontWeight: 700 }}>{item.name}-</span>
                        <span className="shensha-val">{item.value}</span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Tab 3: 八宫剖析 */}
        {currentTab === "bagong" && (
          <div className="dunjia-tab-bagong">
            {/* 八宫宫位切换按钮条 */}
            <RadioGroup<string> className="dunjia-palace-selector flex" aria-label="八宫剖析宫位"
              value={activeEvaluation.pKey} onValueChange={setSelectedPalace}>
              {palaceEvaluations
                .filter((e) => e.pKey !== "中")
                .map((e) => (
                  <RadioGroupItem variant="segment" nativeButton render={<button type="button" />}
                    key={e.pKey}
                    value={e.pKey}
                    className={`palace-select-chip ${
                      activeEvaluation.pKey === e.pKey ? "active" : ""
                    }`}
                  >
                    {e.pm.name}
                  </RadioGroupItem>
                ))}
            </RadioGroup>

            {palaceDetailContent ?? <div className="dunjia-card dunjia-inspector-card">
              <div className="inspector-hero-banner">
                <div className="ih-main">
                  <h4>{activeEvaluation.pm.name}</h4>
                  <span>
                    {activeEvaluation.pm.direction} · {activeEvaluation.pm.bagua}
                  </span>
                </div>
                <div className="ih-badges">
                  {activeEvaluation.isZF && (
                    <span className="tag spec-tag zf-tag">值符所在</span>
                  )}
                  {activeEvaluation.isZS && (
                    <span className="tag body-tag zs-tag">值使所在</span>
                  )}
                  {activeEvaluation.isKong && (
                    <span className="tag kong-chip">空亡</span>
                  )}
                  {activeEvaluation.isMa && (
                    <span className="tag ma-chip">驿马</span>
                  )}
                </div>
              </div>

              {/* 宫内四曜详表（包含测试必须的 八神象意、天地奇仪） */}
              <div className="inspector-specs-table">
                <div className="spec-row">
                  <span className="sp-name">八神象意</span>
                  <strong style={{ color: SPIRIT_META[activeEvaluation.shen]?.color }}>
                    {activeEvaluation.shen || "—"}
                  </strong>
                  <small>{SPIRIT_META[activeEvaluation.shen]?.desc || "神曜安宁"}</small>
                </div>
                <div className="spec-row">
                  <span className="sp-name">九星旺衰</span>
                  <strong className="star-name">{activeEvaluation.xing || "—"}</strong>
                  <small>{STAR_META[activeEvaluation.xing]?.nature || "星曜正位"}</small>
                </div>
                <div className="spec-row">
                  <span className="sp-name">八门用事</span>
                  <strong
                    className={`door-badge door-${
                      DOOR_META[activeEvaluation.men]?.type || "neutral"
                    }`}
                  >
                    {activeEvaluation.men || "—"}
                  </strong>
                  <small>{DOOR_META[activeEvaluation.men]?.desc || "门向明确"}</small>
                </div>
                <div className="spec-row">
                  <span className="sp-name">天地奇仪</span>
                  <strong>
                    <span data-qimen-mark={qimenStemMark(activeEvaluation.jiXing, activeEvaluation.ruMu)}>
                      {activeEvaluation.tian || "—"}
                    </span>
                    {" / "}
                    <span className="text-xy-text">
                      {activeEvaluation.di || "—"}
                    </span>
                  </strong>
                  <small>天盘为客，地盘为主</small>
                </div>
              </div>

              {/* 十干克应卡片 */}
              {!palaceReadings && activeEvaluation.interaction && (
                <div className="inspector-interaction-card">
                  <div className="iic-header">
                    <span className="iic-title">
                      {activeEvaluation.interaction.title}
                    </span>
                    <span
                      className={`iic-tag ${
                        activeEvaluation.interaction.auspicious ? "ausp" : "inausp"
                      }`}
                    >
                      {activeEvaluation.interaction.auspicious ? "大吉成格" : "刑制注意"}
                    </span>
                  </div>
                  {showInterpretations && <p className="iic-text">{activeEvaluation.interaction.text}</p>}
                </div>
              )}
            </div>}
            {palaceReadings && <QiMenPalaceReadings readings={palaceReadings} showInterpretations={showInterpretations} />}
          </div>
        )}

        {/* Tab 4: 化解（仅按本盘真实检出的六害给对应调理原则） */}
        {currentTab === "jiehua" && (resolutionContent ?? (
          <div className="dunjia-tab-jiehua">
            <div className="dunjia-card">
              <div className="dunjia-card-header">
                <strong>六害化解与调理对策</strong>
              </div>
              <div className="dunjia-card-body" style={{ lineHeight: "24px" }}>
                {[
                  {
                    key: "jiXing",
                    label: "击刑",
                    items: displayJiXing,
                    advice: "以合解刑，引通关之气或安放对应生肖合化之物。",
                  },
                  {
                    key: "ruMu",
                    label: "入墓",
                    items: displayRuMu,
                    advice: "冲墓破局，行事宜缓，避开入墓方位之死门。",
                  },
                  {
                    key: "menPo",
                    label: "门迫",
                    items: displayMenPo,
                    advice: "制门生宫，选择通关之神煞生助宫位。",
                  },
                  {
                    key: "kongWang",
                    label: "空亡",
                    items: displayKongWang,
                    advice: "填实冲实，待出空或冲实之时方可动作。",
                  },
                ]
                  .filter((row) => row.items.length > 0)
                  .map((row) => (
                    <div key={row.key} style={{ marginTop: row.key === "jiXing" ? 0 : 6 }}>
                      <strong>{row.label}化解：</strong>
                      {row.advice}
                      <div style={{ color: "var(--horosa-muted)", fontSize: 12 }}>
                        本盘检出：{row.items.join("、")}
                      </div>
                    </div>
                  ))}
                {displayJiXing.length + displayRuMu.length + displayMenPo.length + displayKongWang.length === 0 && (
                  <div role="status">本盘未检出击刑、入墓、门迫、空亡，不套用通用化解文案。</div>
                )}
              </div>
            </div>
          </div>
        ))}

        {currentTab === "yongshen" && <QiMenYongShenPanel pan={pan} chartCategory={opts.chartCategory}
          digits={reportNumber} onDigitsChange={setReportNumber} topic={readingTopic} onTopicChange={setReadingTopic} />}
        </>}
        </TabsContent>)}
      </div>

      {/* 原典专项与全文导出 (全功能对齐，高定玻璃卡片呈现) */}
      <div className="horosa-dunjia-native-source-deck">
        {!hideExtensions && <>
        <section className="dunjia-card dunjia-native-source-card" aria-label="法奇门专项扩展">
          <div className="dunjia-card-header">
            <div className="source-title-wrap">
              <span className="source-icon"></span>
              <strong>荀爽法奇门</strong>
            </div>
            <ShadcnButton unstyled
              type="button"
              className="dunjia-card-toggle-btn"
              aria-expanded={faSourceOpen}
              aria-label="展开荀爽法奇门分析"
              onClick={() => setFaSourceOpen?.(!faSourceOpen)}
            >
              {faSourceOpen ? "收起荀爽法奇门" : "展开荀爽法奇门"}
            </ShadcnButton>
          </div>
          {faSourceOpen && (
            <div className="dunjia-card-body">
              <QiMenFaP1NativePanel
                evaluations={palaceEvaluations}
                pan={(pan as any)?.cells ? pan : undefined}
              />
            </div>
          )}
        </section>

        <section className="dunjia-card dunjia-native-source-card" aria-label="奇门起局设置专项扩展">
          <div className="dunjia-card-header">
            <div className="source-title-wrap">
              <strong>暗干及起局参数计算</strong>
            </div>
            <ShadcnButton unstyled
              type="button"
              className="dunjia-card-toggle-btn"
              aria-expanded={settingsSourceOpen}
              aria-label="展开奇门暗干起局参数计算"
              onClick={() => setSettingsSourceOpen?.(!settingsSourceOpen)}
            >
              {settingsSourceOpen ? "收起暗干及起局参数" : "展开暗干及起局参数"}
            </ShadcnButton>
          </div>
          {settingsSourceOpen && (
            <div className="dunjia-card-body">
              <QiMenSettingsSourceNativePanel
                evaluations={palaceEvaluations}
                pan={(pan as any)?.cells ? pan : undefined}
              />
            </div>
          )}
        </section>

        <section className="dunjia-card dunjia-native-source-card" aria-label="奇门全盘全文和导出">
          <div className="dunjia-card-header">
            <div className="dunjia-export-header-row">
              <div className="source-title-wrap">
                <span className="source-icon"></span>
                <strong>全盘原典文字</strong>
              </div>
              <div className="source-actions-group">
                <ShadcnButton unstyled
                  type="button"
                  className="dunjia-card-toggle-btn"
                  aria-expanded={snapshotOpen}
                  onClick={() => setSnapshotOpen?.(!snapshotOpen)}
                  disabled={!fullSnapshot}
                >
                  {snapshotOpen ? "收起全盘文字" : "展开全盘文字"}
                </ShadcnButton>
                <ShadcnButton unstyled
                  type="button"
                  onClick={exportFullSnapshot}
                  disabled={!fullSnapshot}
                  className="dunjia-action-pill-btn"
                  aria-label="导出奇门全盘完整文字"
                >
                  导出全盘文字 TXT
                </ShadcnButton>
              </div>
            </div>
          </div>
          {snapshotOpen && fullSnapshot && (
            <div className="dunjia-card-body">
              <pre
                aria-label="奇门全盘完整文字"
                className="dunjia-source-pre"
              >
                {fullSnapshot}
              </pre>
            </div>
          )}
        </section>

        </>}

        {/* 追加内容（核心分段 / 综合家族等）：必须落在**本滚动容器内部**。
            若放到 .horosa-dunjia-info-stage 这一层当兄弟节点，会与 info-panel 抢
            flex 高度，把右栏压成 0（同 .qimen-core-sections 压垮三栏的那个坑）。 */}
        {children}
      </div>
    </Tabs>
  );
}
