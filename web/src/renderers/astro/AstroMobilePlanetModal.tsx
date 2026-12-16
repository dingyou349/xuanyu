import React, { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Sparkles, X } from "lucide-react";
import { Button as ShadcnButton } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
} from "@/components/ui/dialog";
import { PlanetIcon } from "../../components/shared/PlanetIcon";
import { AspectIcon, MotionIcon } from "../../components/shared/AspectIcon";
import { ZodiacGlyph } from "./ZodiacGlyph";
import {
  AstroMeaningContent,
  bodyMeaning,
  houseMeaning,
  signMeaning,
} from "./AstroMeaningTooltip";
import { UNICODE_FALLBACK } from "./astroConstants";
import {
  astroBodyLabelZh,
  buildFocusedPlanetReport,
} from "./astroMobileAspectModel";
import { dispatchOracleAsk } from "../../ai/oracleBridge";
import type { AstroWheelSettings } from "./astroTypes";

export interface AstroMobilePlanetModalProps {
  open: boolean;
  planetId: string | null;
  chartData: unknown;
  settings?: AstroWheelSettings;
  inspectableIds?: string[];
  onStepPlanet?: (delta: -1 | 1) => void;
  onSelectAspectPair?: (pair: [string, string]) => void;
  onClose: () => void;
}

export function AstroMobilePlanetModal({
  open,
  planetId,
  chartData,
  settings,
  inspectableIds = [],
  onStepPlanet,
  onSelectAspectPair,
  onClose,
}: AstroMobilePlanetModalProps) {
  const [meaningsOpen, setMeaningsOpen] = useState(false);

  const report = useMemo(() => {
    if (!planetId) return null;
    return buildFocusedPlanetReport(planetId, chartData, settings);
  }, [planetId, chartData, settings]);

  const canStep = Boolean(
    onStepPlanet && planetId && inspectableIds.length > 1 && inspectableIds.includes(planetId),
  );

  const meanings = useMemo(() => {
    if (!report) return [];
    const list = [
      { key: "planet", label: `${report.zh}释义`, tip: bodyMeaning(report.id) },
      ...(report.signId ? [{ key: "sign", label: `${report.signZh}释义`, tip: signMeaning(report.signId) }] : []),
      ...(report.houseNum !== null
        ? [{ key: "house", label: `第${report.houseNum}宫释义`, tip: houseMeaning(`House${report.houseNum}`) }]
        : []),
    ];
    return list.filter((entry) => entry.tip !== null);
  }, [report]);

  return (
    <Dialog
      open={open && Boolean(report)}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
    >
      <DialogContent
        showCloseButton={false}
        aria-label="星曜判读"
        className="astro-mobile-planet-dialog gap-0 p-0"
      >
        {report && (
          <section className="astro-mobile-planet-sheet" aria-label={`${report.zh}相位与落点`}>
            <header className="astro-mobile-planet-head">
              <div className="astro-mobile-planet-title-row">
                <span
                  className="astro-mobile-planet-badge"
                  style={{ color: report.signColor }}
                  aria-hidden="true"
                >
                  <PlanetIcon
                    planet={report.id}
                    size={22}
                    fallback={UNICODE_FALLBACK.planets[report.id] || "✦"}
                  />
                </span>
                <div className="astro-mobile-planet-heading">
                  <h3 className="astro-mobile-planet-name">
                    {report.zh}
                  </h3>
                  {report.isRetrograde && (
                    <span className="astro-mobile-planet-retro">
                      <MotionIcon motion="retrograde" size={11} /> 逆行
                    </span>
                  )}
                </div>
              </div>

              <div className="astro-mobile-planet-controls">
                {canStep && (
                  <div className="astro-mobile-planet-step-group" role="group" aria-label="切换星体">
                    <ShadcnButton
                      type="button"
                      size="icon-sm"
                      variant="outline"
                      aria-label="上一颗"
                      onClick={() => onStepPlanet?.(-1)}
                    >
                      <ChevronLeft size={16} aria-hidden="true" />
                    </ShadcnButton>
                    <ShadcnButton
                      type="button"
                      size="icon-sm"
                      variant="outline"
                      aria-label="下一颗"
                      onClick={() => onStepPlanet?.(1)}
                    >
                      <ChevronRight size={16} aria-hidden="true" />
                    </ShadcnButton>
                  </div>
                )}
                <ShadcnButton
                  type="button"
                  size="icon-sm"
                  variant="ghost"
                  aria-label="关闭星曜判读"
                  onClick={onClose}
                >
                  <X size={16} aria-hidden="true" />
                </ShadcnButton>
              </div>
            </header>

            <div className="astro-mobile-planet-summary">
              {report.signZh && (
                <p className="astro-mobile-planet-pos xy-telemetry-num">
                  <span>落入 </span>
                  {report.signId && (
                    <ZodiacGlyph sign={report.signId} className="mr-0.5" style={{ color: report.signColor }} />
                  )}
                  <strong>{report.coordText}</strong>
                  {report.houseName ? <span> ，{report.houseName}</span> : null}
                </p>
              )}
              {report.ruledHouses.length > 0 && (
                <p className="astro-mobile-planet-rulers">
                  是第 {report.ruledHouses.join("、")} 宫的宫主星
                </p>
              )}
              {(report.termRulerZh || report.decanRulerZh) && (
                <p className="astro-mobile-planet-bounds">
                  {report.termRulerZh && (
                    <span>
                      界 · <strong>{report.termRulerZh}</strong>
                    </span>
                  )}
                  {report.termRulerZh && report.decanRulerZh && (
                    <span className="mx-2 opacity-50" aria-hidden="true">|</span>
                  )}
                  {report.decanRulerZh && (
                    <span>
                      十度 · <strong>{report.decanRulerZh}</strong>
                    </span>
                  )}
                </p>
              )}
            </div>

            <div className="astro-mobile-planet-aspects-block">
              <div className="astro-mobile-planet-subhead">
                <span>相关相位（{report.aspects.length}）</span>
                {report.aspects.length > 0 && <small>点选可高亮星盘连线</small>}
              </div>
              {report.aspects.length === 0 ? (
                <p className="astro-mobile-planet-empty">
                  {report.hasAspectSource ? "当前暂无主要相位" : "当前盘未提供相位数据"}
                </p>
              ) : (
                <ul className="astro-mobile-planet-aspect-rows" role="list">
                  {report.aspects.map((asp) => (
                    <li key={asp.key}>
                      <button
                        type="button"
                        className="astro-mobile-planet-aspect-btn"
                        onClick={() => {
                          onSelectAspectPair?.(asp.pair);
                          onClose();
                        }}
                      >
                        <span className="astro-mobile-asp-target">
                          <small className="opacity-70">和</small>
                          <span style={{ color: asp.targetSignColor }} aria-hidden="true">
                            <PlanetIcon
                              planet={asp.targetId}
                              size={14}
                              fallback={asp.targetGlyph}
                            />
                          </span>
                          <strong>{asp.targetZh}</strong>
                        </span>
                        {asp.handedness && (
                          <span className="astro-mobile-asp-hand">{asp.handedness}</span>
                        )}
                        <span className="astro-mobile-asp-kind" style={{ color: asp.color }}>
                          <AspectIcon
                            aspect={asp.aspDeg}
                            size={12}
                            fallback={UNICODE_FALLBACK.aspects[asp.aspDeg] || "✦"}
                          />
                          <span>{asp.aspectLabel} {asp.aspDeg}°</span>
                        </span>
                        {asp.phaseLabel && (
                          <span className="astro-mobile-asp-phase">[{asp.phaseLabel}]</span>
                        )}
                        <span className="astro-mobile-asp-orb xy-telemetry-num">
                          {asp.orbText}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {meanings.length > 0 && (
              <details
                className="astro-mobile-planet-meanings"
                open={meaningsOpen}
                onToggle={(e) => setMeaningsOpen((e.currentTarget as HTMLDetailsElement).open)}
              >
                <summary>查看星曜 / 星座 / 宫位白话释义</summary>
                <div className="astro-mobile-planet-meanings-body">
                  {meanings.map((entry) => (
                    <div key={entry.key} className="astro-mobile-planet-meaning-item">
                      {entry.tip && <AstroMeaningContent tip={entry.tip} />}
                    </div>
                  ))}
                </div>
              </details>
            )}

            <footer className="astro-mobile-planet-foot">
              <ShadcnButton
                type="button"
                size="sm"
                className="w-full"
                onClick={() =>
                  dispatchOracleAsk({
                    label: `${report.zh}${report.coordText ? ` · ${report.coordText}` : ""}`,
                    prompt: `请深度解读本命盘中的「${report.zh}${report.isRetrograde ? "（逆行）" : ""}」${report.coordText ? `（落入${report.coordText}${report.houseName ? `，${report.houseName}` : ""}）` : ""}，包括它与其他星曜的关键相位（如${report.aspects.slice(0, 3).map((a) => `${a.aspectLabel}${astroBodyLabelZh(a.targetId)}`).join("、") || "整体格局"}）带来的现实影响。`,
                    technique: "astrology",
                    anchor: report.zh,
                  })
                }
              >
                <Sparkles size={14} aria-hidden="true" />
                <span>问此星</span>
              </ShadcnButton>
            </footer>
          </section>
        )}
      </DialogContent>
    </Dialog>
  );
}
