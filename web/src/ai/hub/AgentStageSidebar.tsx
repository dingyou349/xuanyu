import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Copy, Layers, Loader2, MapPin, Plus, RefreshCw, Sparkles, User } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { isSampleProfile, type UserProfile } from "../../profile/profileManager";
import type { Chart } from "../../types";
import {
  buildCrossSystemResonance,
  extractAstroSignal,
  extractBaziSignal,
  extractZiweiSignal,
} from "../agent/chartFactSignals";
import { OVERVIEW_EXTENSION_CATALOG, resolveExtensionDef } from "../agent/overviewHydrator";
import { DEFAULT_OVERVIEW_EXTENSION_KEYS } from "../agent/overviewPreferences";
import type { GroundedFact, OrchestrationResult } from "../agent/types";
import { dispatchOracleAsk } from "../oracleBridge";
import type { ChartAnchorRef } from "../provenanceContracts";
import { OverviewRichCard } from "./OverviewRichCard";
import styles from "./agent-overview.module.css";

export interface AgentStageSidebarProps {
  activeProfile: UserProfile;
  orchestration: OrchestrationResult | null;
  activeStageKind: string;
  hydratingKeys?: readonly string[];
  selectedExtensionKeys?: readonly string[];
  onToggleExtension?: (techniqueKey: string) => void;
  onRemoveExtension?: (techniqueKey: string) => void;
  onHydrateTechnique?: (techniqueKey: string) => void;
  onOpenProfile?: () => void;
  onFocusStage: (target: { kind?: string; anchor?: ChartAnchorRef; switchToChart?: boolean }) => void;
  onOpenFullStudio: (kind?: string, menuId?: string, subtabId?: string) => void;
  onQuickStartTechnique: (kind: string, menu?: string) => void;
}

export function AgentStageSidebar({
  activeProfile,
  orchestration,
  activeStageKind,
  hydratingKeys = [],
  selectedExtensionKeys,
  onToggleExtension,
  onRemoveExtension,
  onHydrateTechnique,
  onOpenProfile,
  onFocusStage,
  onOpenFullStudio,
  onQuickStartTechnique,
}: AgentStageSidebarProps) {
  const [copied, setCopied] = useState(false);
  const autoHydratedRef = useRef<{ profileKey: string; keys: Set<string> }>({
    profileKey: "",
    keys: new Set(),
  });

  const facts = orchestration?.groundedFacts ?? [];
  const secondaryCharts: Record<string, Chart> = orchestration?.projection.secondaryCharts ?? {};
  const computedFacts = facts.filter((f) => f.status === "computed");
  const missingFacts = facts.filter((f) => f.status !== "computed");
  const effectiveSelectedKeys = selectedExtensionKeys ?? DEFAULT_OVERVIEW_EXTENSION_KEYS;
  const selectedExtensionsSignature = effectiveSelectedKeys.join(",");
  const computedKeysSignature = computedFacts.map((f) => f.key).join(",");

  // 进入「多维概览」或切换命主时，按本机记忆的勾选集合静默补算对应扩展术数，保持冷启动极速
  useEffect(() => {
    if (!onHydrateTechnique) return;
    const profileKey = [
      activeProfile.id,
      activeProfile.date,
      activeProfile.time,
      activeProfile.zone,
      activeProfile.latitude,
      activeProfile.longitude,
    ].join("|");
    if (autoHydratedRef.current.profileKey !== profileKey) {
      autoHydratedRef.current = { profileKey, keys: new Set() };
    }
    const selectedSet = new Set(effectiveSelectedKeys);
    for (const prevKey of Array.from(autoHydratedRef.current.keys)) {
      if (!selectedSet.has(prevKey)) {
        autoHydratedRef.current.keys.delete(prevKey);
      }
    }
    for (const extKey of effectiveSelectedKeys) {
      if (autoHydratedRef.current.keys.has(extKey)) continue;
      const extDef = resolveExtensionDef(extKey);
      const alreadyComputed = facts.some(
        (f) => f.status === "computed" && (f.key === extKey || (extDef && f.kind === extDef.kind)),
      );
      if (alreadyComputed) {
        autoHydratedRef.current.keys.add(extKey);
        continue;
      }
      if (hydratingKeys.includes(extKey)) continue;
      autoHydratedRef.current.keys.add(extKey);
      onHydrateTechnique(extKey);
    }
  }, [
    activeProfile.date,
    activeProfile.id,
    activeProfile.latitude,
    activeProfile.longitude,
    activeProfile.time,
    activeProfile.zone,
    computedKeysSignature,
    effectiveSelectedKeys,
    facts,
    hydratingKeys,
    onHydrateTechnique,
    selectedExtensionsSignature,
  ]);

  const baziSig = useMemo(() => extractBaziSignal(secondaryCharts.bazi), [secondaryCharts.bazi]);
  const ziweiSig = useMemo(() => extractZiweiSignal(secondaryCharts.ziwei), [secondaryCharts.ziwei]);
  const astroSig = useMemo(() => extractAstroSignal(secondaryCharts.astrology), [secondaryCharts.astrology]);
  const resonancePoints = useMemo(
    () => buildCrossSystemResonance({ bazi: baziSig, ziwei: ziweiSig, astro: astroSig }),
    [astroSig, baziSig, ziweiSig],
  );

  const handleAskCrossSystem = () => {
    const labels = computedFacts.map((f) => f.label).join("、") || "八字、紫微与占星";
    dispatchOracleAsk({
      label: "多维合参问策",
      prompt: `请结合我当前已实算的 ${labels} 全景命盘，做一次跨体系交叉印证分析：拆解核心天赋格局、各家共识与留意点，并给出近期行动建议。`,
      technique: activeStageKind || "bazi",
    });
  };

  const handleAskTechnique = (fact: GroundedFact) => {
    const ext = resolveExtensionDef(fact.key);
    const prompt =
      ext?.askPrompt ??
      (fact.key === "bazi"
        ? `请结合我的四柱八字（${baziSig?.summaryLine || fact.summary}），深度解读日主性格底色、喜用方向与事业财运发力点。`
        : fact.key === "ziwei"
          ? `请结合我的紫微斗数（${ziweiSig?.summaryLine || fact.summary}），深度拆解命身主星、三方四正与生年四化的现实落点。`
          : fact.key === "dayun"
            ? `请结合我的大运流年（${baziSig?.dayunSummaryLine || fact.summary}），分析当前大运主题与今年关键转折节点。`
            : `请结合我已实算的「${fact.label}」（${fact.summary}）做一次重点精解。`);
    dispatchOracleAsk({
      label: `精解${fact.label}`,
      prompt,
      technique: fact.kind || activeStageKind || "bazi",
    });
  };

  const handleCopySummary = async () => {
    const lines = [
      `# ${activeProfile.name} · 多维命理全景摘要`,
      `- 生辰：${activeProfile.date} ${activeProfile.time.slice(0, 5)} · ${activeProfile.gender === "female" ? "女（坤造）" : "男（乾造）"}${activeProfile.cityName ? ` · ${activeProfile.cityName}` : ""}`,
      ...(ziweiSig?.trueSolar ? [`- 真太阳时：${ziweiSig.trueSolar}`] : []),
      "",
      "## 各术数实算要点",
      ...computedFacts.map((f) => `- **${f.label}**：${f.summary}`),
      ...(resonancePoints.length ? ["", "## 跨体系共鸣", ...resonancePoints.map((p) => `- ${p}`)] : []),
    ];
    try {
      await navigator.clipboard?.writeText(lines.join("\n"));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2600);
    } catch {
      /* ignore clipboard deny */
    }
  };

  const handleHydrateAllMissing = () => {
    if (!onHydrateTechnique) return;
    for (const fact of missingFacts) {
      if (!hydratingKeys.includes(fact.key)) {
        onHydrateTechnique(fact.key);
      }
    }
  };

  const isSample = isSampleProfile(activeProfile);
  const showTelemetry = Boolean(baziSig || astroSig || (ziweiSig && ziweiSig.sihua.length > 0));

  return (
    <div className={styles.overviewRoot} aria-label="多维实盘概览">
      {/* 一、顶部跨体系驾驶舱总览卡 */}
      <section className={styles.heroCard} aria-label="全景命理驾驶舱">
        <div className={styles.heroTopRow}>
          <div className={styles.heroTitleGroup}>
            <Layers className="size-4 text-xy-accent" aria-hidden="true" />
            <h3 className={styles.heroTitle}>
              {orchestration ? `${orchestration.plan.intentLabel} · 多维驾驶舱` : "多维命理驾驶舱"}
            </h3>
            {orchestration && (
              <Badge variant={computedFacts.length === facts.length && facts.length > 0 ? "success" : "default"} size="xs">
                已实算 {computedFacts.length}/{facts.length} 项
              </Badge>
            )}
          </div>

          <div className={styles.heroActions}>
            <Button type="button" variant="default" size="xs" onClick={handleAskCrossSystem}>
              <Sparkles className="size-3.5" aria-hidden="true" />
              <span>多维合参问策</span>
            </Button>
            {computedFacts.length > 0 && (
              <Button type="button" variant="outline" size="xs" onClick={() => void handleCopySummary()}>
                {copied ? <Check className="size-3.5 text-xy-success" aria-hidden="true" /> : <Copy className="size-3.5" aria-hidden="true" />}
                <span>{copied ? "已复制摘要" : "复制全景摘要"}</span>
              </Button>
            )}
            {missingFacts.length > 0 && onHydrateTechnique && (
              <Button
                type="button"
                variant="secondary"
                size="xs"
                disabled={hydratingKeys.length > 0}
                onClick={handleHydrateAllMissing}
              >
                {hydratingKeys.length > 0 ? (
                  <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <RefreshCw className="size-3.5" aria-hidden="true" />
                )}
                <span>补全未成盘</span>
              </Button>
            )}
          </div>
        </div>

        <div className={styles.heroMetaRow}>
          <button
            type="button"
            className={styles.profilePillBtn}
            onClick={() => onOpenProfile?.()}
            aria-label="切换或编辑命主档案"
          >
            <User className="size-3.5 text-xy-accent" aria-hidden="true" />
            <span>{activeProfile.name}</span>
            <span className="text-xy-text-muted">
              {activeProfile.date} {activeProfile.time.slice(0, 5)}
            </span>
            {isSample && <Badge variant="warning" size="xs">示例</Badge>}
          </button>
          <span className={styles.metaTag}>
            {activeProfile.gender === "female" ? "女（坤造）" : "男（乾造）"}
            {activeProfile.cityName ? ` · ${activeProfile.cityName}` : ""}
          </span>
          {ziweiSig?.trueSolar && (
            <span className={styles.metaTag}>真太阳时 {ziweiSig.trueSolar.slice(11, 16)}</span>
          )}
        </div>

        {/* 跨体系可视化能量对比：五行能量分布 × 占星四元素（或紫微四化罗盘） */}
        {showTelemetry && (
          <div className={styles.telemetrySplit}>
            {baziSig && (
              <div className={styles.telemetryPanel} aria-label="八字五行能量分布">
                <div className={styles.telemetryHead}>
                  <span>八字五行分布</span>
                  <span className={styles.telemetrySub}>
                    {baziSig.dayMaster}日主{baziSig.strengthVerdict ? ` · ${baziSig.strengthVerdict}` : ""}
                  </span>
                </div>
                <div className={styles.barsList}>
                  {baziSig.wuxingBars.map((bar) => (
                    <div key={bar.key} className={styles.barRow}>
                      <span className={styles.barLabel}>{bar.label}</span>
                      <div className={styles.barTrack}>
                        <div className={styles.barFill} data-tone={bar.tone} style={{ width: `${Math.max(4, bar.percent)}%` }} />
                      </div>
                      <span className={styles.barPct}>{bar.percent}%</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {astroSig ? (
              <div className={styles.telemetryPanel} aria-label="占星四元素分布">
                <div className={styles.telemetryHead}>
                  <span>占星四元素分布</span>
                  <span className={styles.telemetrySub}>
                    {astroSig.bigThree.slice(0, 2).map((i) => `${i.role}${i.sign}`).join(" · ")}
                  </span>
                </div>
                <div className={styles.barsList}>
                  {astroSig.elementBars.map((bar) => (
                    <div key={bar.key} className={styles.barRow}>
                      <span className={styles.barLabel}>{bar.label}</span>
                      <div className={styles.barTrack}>
                        <div className={styles.barFill} data-tone={bar.tone} style={{ width: `${Math.max(4, bar.percent)}%` }} />
                      </div>
                      <span className={styles.barPct}>{bar.percent}%</span>
                    </div>
                  ))}
                </div>
              </div>
            ) : ziweiSig && ziweiSig.sihua.length > 0 ? (
              <div className={styles.telemetryPanel} aria-label="紫微生年四化罗盘">
                <div className={styles.telemetryHead}>
                  <span>紫微生年四化坐标</span>
                  <span className={styles.telemetrySub}>{ziweiSig.juText}</span>
                </div>
                <div className={styles.sihuaGrid}>
                  {ziweiSig.sihua.map((sh) => (
                    <div key={sh.hua} className={styles.sihuaPill}>
                      <span className="inline-flex items-center gap-1.5 font-medium text-xy-text">
                        <span className={styles.sihuaTag} data-hua={sh.hua}>{sh.hua}</span>
                        <span>{sh.star}</span>
                      </span>
                      <span className={styles.sihuaPalace}>{sh.palace}</span>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        )}

        {/* 跨体系共鸣亮点 */}
        {resonancePoints.length > 0 && (
          <div className={styles.resonanceBox} aria-label="跨体系共鸣要点">
            <span className={styles.resonanceTitle}>
              <Sparkles className="size-3.5" aria-hidden="true" />
              <span>跨体系交叉印证要点</span>
            </span>
            <ul className={styles.resonanceList}>
              {resonancePoints.map((pt) => (
                <li key={pt} className={styles.resonanceItem}>{pt}</li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {orchestration?.actions.locationDisclosure && (
        <div className="inline-flex items-center gap-1.5 self-start rounded-full border border-xy-hairline bg-xy-surface px-3 py-1 text-[11px] text-xy-text-muted">
          <MapPin className="size-3 shrink-0 text-xy-accent" aria-hidden="true" />
          <span>{orchestration.actions.locationDisclosure}</span>
        </div>
      )}

      {/* 二、对称 2 列多维实算富卡片矩阵 */}
      {facts.length > 0 ? (
        <div className={styles.matrixGrid} aria-label="各术数实盘摘要卡片">
          {facts.map((fact) => {
            const matchesStage = Boolean(fact.kind && fact.kind === activeStageKind);
            const isPrimaryActive = matchesStage && fact.key !== "dayun";
            const isCompanionActive = matchesStage && fact.key === "dayun";
            const extDef = resolveExtensionDef(fact.key);
            return (
              <OverviewRichCard
                key={fact.key}
                fact={fact}
                chart={fact.kind ? secondaryCharts[fact.kind] : undefined}
                isActiveOnStage={isPrimaryActive}
                isCompanionOnStage={isCompanionActive}
                hydrating={hydratingKeys.includes(fact.key)}
                onFocusStage={onFocusStage}
                onOpenFullStudio={onOpenFullStudio}
                onAskTechnique={handleAskTechnique}
                onHydrate={onHydrateTechnique}
                onRemove={extDef && onRemoveExtension ? () => onRemoveExtension(extDef.key) : undefined}
              />
            );
          })}
        </div>
      ) : (
        <Card size="sm">
          <CardHeader>
            <CardTitle className="text-sm">随时准备多维排盘</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <p className="m-0 text-xs leading-relaxed text-xy-text-secondary">
              在左侧向灵枢发出任一提问，或点击下方术数，即可在此同屏并排汇集各家实算要点。
            </p>
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" size="xs" onClick={() => onQuickStartTechnique("bazi", "bazi")}>
                八字排盘
              </Button>
              <Button type="button" variant="outline" size="xs" onClick={() => onQuickStartTechnique("ziwei", "ziwei")}>
                紫微斗数
              </Button>
              <Button type="button" variant="outline" size="xs" onClick={() => onQuickStartTechnique("astrology", "astrochart")}>
                西洋占星
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* 三、扩展多维术数：一键原地实算加入或取消，刷新自动保留 */}
      <section className={styles.extensionShelf} aria-label="扩展多维术数库">
        <div className={styles.extensionHead}>
          <h4 className={styles.extensionTitle}>扩展更多术数至当前概览</h4>
          <span className="text-[11px] text-xy-text-muted">自动记住你的勾选，刷新后保留；点选可加入或取消</span>
        </div>
        <div className={styles.extensionGrid}>
          {OVERVIEW_EXTENSION_CATALOG.map((item) => {
            const existing = facts.find((f) => f.key === item.key || f.kind === item.kind);
            const isComputed = existing?.status === "computed";
            const isSelected = selectedExtensionKeys ? selectedExtensionKeys.includes(item.key) : isComputed;
            const isBusy = hydratingKeys.includes(item.key);
            return (
              <button
                key={item.key}
                type="button"
                disabled={isBusy}
                aria-pressed={isSelected}
                className={`${styles.extensionBtn}${isSelected ? (isComputed ? ` ${styles.isDone}` : ` ${styles.isSelected}`) : ""}`}
                onClick={() => {
                  if (onToggleExtension) {
                    onToggleExtension(item.key);
                  } else if (isComputed && secondaryCharts[item.kind]) {
                    onFocusStage({ kind: item.kind, anchor: existing?.anchor, switchToChart: true });
                  } else if (onHydrateTechnique) {
                    onHydrateTechnique(item.key);
                  } else {
                    onQuickStartTechnique(item.kind);
                  }
                }}
              >
                <span className={styles.extensionBtnTop}>
                  <span>{item.label}</span>
                  {isBusy ? (
                    <Loader2 className="size-3.5 animate-spin text-xy-accent" aria-hidden="true" />
                  ) : isSelected ? (
                    <Check className="size-3.5 text-xy-success" aria-hidden="true" />
                  ) : (
                    <Plus className="size-3.5 text-xy-text-muted" aria-hidden="true" />
                  )}
                </span>
                <span className={styles.extensionBtnSub}>
                  {isBusy
                    ? "正在实算排盘…"
                    : isSelected && isComputed
                      ? "已入概览 · 点击取消"
                      : isSelected
                        ? "已勾选 · 点击取消"
                        : isComputed
                          ? "本轮已算 · 点击常驻"
                          : item.subtitle}
                </span>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
