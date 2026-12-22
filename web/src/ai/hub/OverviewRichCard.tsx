import { AlertTriangle, ArrowUpRight, CheckCircle2, Compass, Loader2, RefreshCw, Sparkles, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { Chart } from "../../types";
import {
  extractAstroSignal,
  extractBaziSignal,
  extractGenericSignal,
  extractZiweiSignal,
} from "../agent/chartFactSignals";
import type { GroundedFact } from "../agent/types";
import { publishChartReverseHighlight } from "../observatoryBus";
import type { ChartAnchorRef } from "../provenanceContracts";
import styles from "./agent-overview.module.css";

export interface OverviewRichCardProps {
  fact: GroundedFact;
  chart?: Chart;
  isActiveOnStage: boolean;
  isCompanionOnStage?: boolean;
  hydrating: boolean;
  onFocusStage: (target: { kind?: string; anchor?: ChartAnchorRef; switchToChart?: boolean }) => void;
  onOpenFullStudio: (kind?: string, menuId?: string, subtabId?: string) => void;
  onAskTechnique: (fact: GroundedFact) => void;
  onHydrate?: (techniqueKey: string) => void;
  onRemove?: () => void;
}

export function OverviewRichCard({
  fact,
  chart,
  isActiveOnStage,
  isCompanionOnStage = false,
  hydrating,
  onFocusStage,
  onOpenFullStudio,
  onAskTechnique,
  onHydrate,
  onRemove,
}: OverviewRichCardProps) {
  const isComputed = fact.status === "computed";
  const isWorkbenchOnly = !isComputed && fact.detail === "workbench-only";
  const baziSig = chart?.kind === "bazi" ? extractBaziSignal(chart) : null;
  const ziweiSig = chart?.kind === "ziwei" ? extractZiweiSignal(chart) : null;
  const astroSig = chart && ["astrology", "hellenastro"].includes(chart.kind) ? extractAstroSignal(chart) : null;
  const genericSig = chart && !baziSig && !ziweiSig && !astroSig ? extractGenericSignal(chart, fact.key) : null;

  return (
    <Card
      size="sm"
      tone={isActiveOnStage ? "accent" : "default"}
      className={`${styles.richCard}${isActiveOnStage ? ` ${styles.isActive}` : ""}`}
    >
      <CardHeader>
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="inline-flex items-center gap-1.5 text-sm">
            {hydrating ? (
              <Loader2 className="size-3.5 animate-spin text-xy-accent" aria-hidden="true" />
            ) : isComputed ? (
              <CheckCircle2 className="size-3.5 text-xy-success" aria-hidden="true" />
            ) : isWorkbenchOnly ? (
              <Compass className="size-3.5 text-xy-accent" aria-hidden="true" />
            ) : (
              <AlertTriangle className="size-3.5 text-xy-warning" aria-hidden="true" />
            )}
            <span>{fact.label}</span>
          </CardTitle>
          <div className={styles.cardHeaderTrailing}>
            <Badge
              variant={
                hydrating
                  ? "secondary"
                  : isComputed
                    ? isActiveOnStage
                      ? "solid"
                      : isCompanionOnStage
                        ? "default"
                        : "success"
                    : "secondary"
              }
              size="xs"
            >
              {hydrating
                ? "排盘中…"
                : isActiveOnStage && isComputed
                  ? "当前主盘"
                  : isCompanionOnStage && isComputed
                    ? "同盘联动"
                    : isComputed
                      ? "已实算"
                      : isWorkbenchOnly
                        ? "工作台专算"
                        : fact.status === "unverified"
                          ? "待核实"
                          : "未成盘"}
            </Badge>
            {onRemove && (
              <button
                type="button"
                className={styles.cardRemoveBtn}
                aria-label={`从概览移除${fact.label}`}
                title="从概览取消勾选"
                onClick={onRemove}
              >
                <X className="size-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      </CardHeader>

      <CardContent className={styles.cardBody}>
        {/* 1. 四柱八字：四柱五行彩色矩阵 + 日主/格局/喜用徽章 */}
        {isComputed && baziSig && fact.key !== "dayun" && (
          <>
            <div className={styles.baziFourGrid} aria-label="四柱八字干支">
              {baziSig.pillars.map((p) => (
                <div key={p.label} className={`${styles.baziPillarCell}${p.label === "日柱" ? ` ${styles.isDay}` : ""}`}>
                  <span className={styles.baziPillarMeta}>{p.relative || p.label}</span>
                  <span className={styles.baziPillarGlyph} data-el={p.stemEl}>{p.stem}</span>
                  <span className={styles.baziPillarGlyph} data-el={p.branchEl}>{p.branch}</span>
                  <span className={styles.baziPillarMeta}>{p.label}</span>
                </div>
              ))}
            </div>
            <div className={styles.signalChipRow}>
              <span className={`${styles.signalChip} ${styles.isHighlight}`}>
                {baziSig.dayMaster}日主{baziSig.strengthVerdict ? ` · ${baziSig.strengthVerdict}` : ""}
              </span>
              {baziSig.gejuName && <span className={styles.signalChip}>{baziSig.gejuName}</span>}
              {baziSig.xiYong && <span className={styles.signalChip}>{baziSig.xiYong}</span>}
            </div>
          </>
        )}

        {/* 2. 大运流年：当前大运 + 今年流年 + 近期大运步进条 */}
        {isComputed && baziSig && fact.key === "dayun" && (
          <>
            <div className={styles.signalChipRow}>
              {baziSig.currentDayun && (
                <span className={`${styles.signalChip} ${styles.isHighlight}`}>
                  <span className={styles.signalChipKey}>当前大运</span>
                  <span>
                    {baziSig.currentDayun.ganzi}
                    {baziSig.currentDayun.relative ? `·${baziSig.currentDayun.relative}` : ""}
                  </span>
                </span>
              )}
              {baziSig.currentYearGz && (
                <span className={styles.signalChip}>
                  <span className={styles.signalChipKey}>今年流年</span>
                  <span>{baziSig.currentYearGz}</span>
                </span>
              )}
            </div>
            {baziSig.dayunTimeline.length > 0 && (
              <div className={styles.signalChipRow} aria-label="大运周期序列">
                {baziSig.dayunTimeline.map((step) => (
                  <span
                    key={`${step.ganzi}-${step.ageLabel}`}
                    className={`${styles.signalChip}${step.isCurrent ? ` ${styles.isHighlight}` : ""}`}
                  >
                    <span>{step.ganzi}</span>
                    {step.ageLabel && <span className={styles.signalChipKey}>{step.ageLabel}</span>}
                  </span>
                ))}
              </div>
            )}
          </>
        )}

        {/* 3. 紫微斗数：命局/命宫主星 + 四化落宫 2×2 罗盘 */}
        {isComputed && ziweiSig && (
          <>
            <div className={styles.signalChipRow}>
              <span className={`${styles.signalChip} ${styles.isHighlight}`}>{ziweiSig.juText}</span>
              <span className={styles.signalChip}>
                <span className={styles.signalChipKey}>命宫</span>
                <span>{ziweiSig.lifeStars.length ? ziweiSig.lifeStars.join("·") : "借对宫"}</span>
              </span>
              {ziweiSig.lifeMaster && (
                <span className={styles.signalChip}>
                  <span className={styles.signalChipKey}>命/身主</span>
                  <span>{ziweiSig.lifeMaster}/{ziweiSig.bodyMaster || "—"}</span>
                </span>
              )}
            </div>
            {ziweiSig.sihua.length > 0 && (
              <div className={styles.sihuaGrid} aria-label="生年四化落宫">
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
            )}
          </>
        )}

        {/* 4. 西洋占星：太阳 / 月亮 / 上升三巨头 + 核心紧相位 */}
        {isComputed && astroSig && (
          <>
            <div className={styles.astroThreeGrid} aria-label="太阳月亮上升核心配置">
              {astroSig.bigThree.slice(0, 3).map((item) => (
                <div key={item.role} className={styles.astroCell}>
                  <span className={styles.astroRole}>{item.glyph} {item.role}</span>
                  <span className={styles.astroSign}>{item.sign}座</span>
                  <span className={styles.astroDeg}>
                    {item.degree}{item.house ? ` · ${item.house}` : ""}
                  </span>
                </div>
              ))}
            </div>
            {astroSig.tightAspects.length > 0 && (
              <div className={styles.signalChipRow}>
                {astroSig.tightAspects.map((asp) => (
                  <span key={asp} className={styles.signalChip}>{asp}</span>
                ))}
              </div>
            )}
          </>
        )}

        {/* 5. 其他术数（奇门/六爻/大六壬/七政/印占/太乙等）结构化关键信号 */}
        {isComputed && genericSig && (
          <div className={styles.signalChipRow}>
            {genericSig.chips.map((c) => (
              <span key={`${c.label}-${c.value}`} className={styles.signalChip}>
                <span className={styles.signalChipKey}>{c.label}</span>
                <span>{c.value}</span>
              </span>
            ))}
          </div>
        )}

        {/* 若无定制信号体或未成盘，展示真实盘面要点或状态说明 */}
        {(!isComputed || (!baziSig && !ziweiSig && !astroSig && !genericSig)) && (
          <p className={styles.cardSummary}>{fact.summary}</p>
        )}

        {/* 底部统一操作栏：切到实盘 / 问灵枢 / 全屏精研（或立即排盘） */}
        <div className={styles.cardActions}>
          {isComputed && chart ? (
            <>
              <Button
                type="button"
                variant={isActiveOnStage ? "outline" : "default"}
                size="xs"
                onClick={() => {
                  const terms = new Set<string>([fact.label]);
                  if (baziSig) {
                    if (baziSig.dayMaster) terms.add(baziSig.dayMaster);
                    if (baziSig.currentDayun?.ganzi) terms.add(baziSig.currentDayun.ganzi);
                    terms.add("八字");
                    terms.add("四柱");
                    terms.add("大运");
                    terms.add("流年");
                  } else if (ziweiSig) {
                    ziweiSig.lifeStars.forEach((s) => terms.add(s));
                    ziweiSig.sihua.forEach((s) => {
                      terms.add(`${s.star}化${s.hua}`);
                      terms.add(s.star);
                    });
                    terms.add("紫微");
                    terms.add("命宫");
                  } else if (astroSig) {
                    astroSig.bigThree.forEach((b) => {
                      terms.add(b.role);
                      terms.add(`${b.role}${b.sign}`);
                    });
                    terms.add("占星");
                    terms.add("星盘");
                  }
                  publishChartReverseHighlight({
                    source: "overview",
                    label: fact.label,
                    kind: chart.kind,
                    terms: Array.from(terms),
                    promptHint: `请结合「${fact.label}」实盘摘要，为我展开讲讲核心看点与可执行建议。`,
                    updatedAt: Date.now(),
                  });
                  onFocusStage({
                    kind: chart.kind,
                    anchor: fact.anchor,
                    switchToChart: true,
                  });
                }}
              >
                <Compass className="size-3.5" aria-hidden="true" />
                <span>{isActiveOnStage ? "定位实盘" : isCompanionOnStage ? "查看大运" : "切到实盘"}</span>
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="xs"
                onClick={() => onAskTechnique(fact)}
              >
                <Sparkles className="size-3.5" aria-hidden="true" />
                <span>问灵枢</span>
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="xs"
                className="ml-auto"
                onClick={() => onOpenFullStudio(chart.kind, fact.anchor?.menuId, fact.anchor?.subtabId)}
              >
                <span>全屏精研</span>
                <ArrowUpRight className="size-3" aria-hidden="true" />
              </Button>
            </>
          ) : (
            <>
              {onHydrate && !isWorkbenchOnly && (
                <Button
                  type="button"
                  variant="default"
                  size="xs"
                  disabled={hydrating}
                  onClick={() => onHydrate(fact.key)}
                >
                  {hydrating ? (
                    <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <RefreshCw className="size-3.5" aria-hidden="true" />
                  )}
                  <span>{hydrating ? "正在排盘…" : "立即排盘"}</span>
                </Button>
              )}
              {fact.kind && (
                <Button
                  type="button"
                  variant={isWorkbenchOnly ? "default" : "ghost"}
                  size="xs"
                  onClick={() => onOpenFullStudio(fact.kind, fact.anchor?.menuId, fact.anchor?.subtabId)}
                >
                  <span>进入工作台</span>
                  <ArrowUpRight className="size-3" aria-hidden="true" />
                </Button>
              )}
            </>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
