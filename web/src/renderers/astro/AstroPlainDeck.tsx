import React, { useMemo, useState, type ReactNode } from "react";
import { ChevronDown, Sparkles } from "lucide-react";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PlanetIcon } from "../../components/shared/PlanetIcon";
import { MotionIcon } from "../../components/shared/AspectIcon";
import { StudioReadingDeck, type StudioReadingTabItem } from "../../components/workbench";
import { ChartNotePanel } from "../../components/workbench/ChartNotePanel";
import type { Chart } from "../../types";
import { DeckInterpretTab } from "./AstroInfoDeck";
import {
  AstroMeaningContent,
  houseMeaning,
  planetMeaning,
  signMeaning,
} from "./AstroMeaningTooltip";
import { dispatchOracleAsk } from "../../ai/oracleBridge";
import {
  CORE_PLANET_IDS,
  PLANET_ROLE_HINT,
  extractBeginnerAspects,
  formatCoord,
  parseChartBodies,
  type AstroBeginnerProps,
  type BeginnerAspectItem,
  type PlainDeckBody,
} from "./astroPlainDeckModel";
import { AspectPairButton, AstroBeginnerOverview } from "./AstroPlainDeckOverview";

export type { AstroBeginnerProps, BeginnerAspectItem };

function AstroBeginnerPlanetsList({
  chartData,
  selectedPlanetId,
  onSelectPlanet,
  onHoverPlanet,
}: AstroBeginnerProps) {
  const { byId } = useMemo(() => parseChartBodies(chartData), [chartData]);
  const [expandedId, setExpandedId] = useState<string | null>(selectedPlanetId || "Sun");

  const list = useMemo(
    () => CORE_PLANET_IDS.map((id) => byId.get(id)).filter((b): b is PlainDeckBody => Boolean(b)),
    [byId],
  );

  return (
    <div className="astro-beginner-planets-list" aria-label="核心星体简明详解">
      {list.map((body) => {
        const isOpen = expandedId === body.id;
        const isActive = selectedPlanetId === body.id;
        const pTip = planetMeaning(body.id, body.lon);
        const sTip = signMeaning(body.signId);
        const hTip = body.houseNum ? houseMeaning(`House${body.houseNum}`) : null;

        return (
          <div
            key={body.id}
            className={`astro-beginner-planet-card${isActive ? " is-active" : ""}${isOpen ? " is-open" : ""}`}
            onMouseEnter={() => onHoverPlanet?.(body.id)}
            onMouseLeave={() => onHoverPlanet?.(null)}
          >
            <button
              type="button"
              className="astro-beginner-planet-trigger"
              aria-expanded={isOpen}
              onClick={() => {
                setExpandedId(isOpen ? null : body.id);
                onSelectPlanet?.(body.id);
              }}
            >
              <span className="astro-bp-sym" style={{ color: body.signColor }} aria-hidden="true">
                <PlanetIcon planet={body.id} size={18} fallback={body.sym} />
              </span>
              <span className="astro-bp-copy">
                <strong>
                  {body.zh}
                  {body.isRetrograde ? (
                    <em className="astro-bp-retro">
                      {" "}
                      <MotionIcon motion="retrograde" size={12} /> 逆行
                    </em>
                  ) : null}
                </strong>
                <small>{PLANET_ROLE_HINT[body.id] || "星体落点"}</small>
              </span>
              <span className="astro-bp-pos xy-telemetry-num">
                <b>{body.signZh}</b>
                <span>
                  {body.deg}°{String(body.min).padStart(2, "0")}′{String(body.sec).padStart(2, "0")}″
                  {body.houseNum ? ` · ${body.houseNum}宫` : ""}
                </span>
              </span>
              <ChevronDown className={`astro-bp-chev size-4${isOpen ? " rotate-180" : ""}`} aria-hidden="true" />
            </button>
            {isOpen && (
              <div className="astro-beginner-planet-body">
                {pTip && (
                  <div className="astro-bp-meaning">
                    <AstroMeaningContent tip={pTip} />
                  </div>
                )}
                {sTip && (
                  <details className="astro-bp-submeaning">
                    <summary>查看「{body.signZh}」特质</summary>
                    <AstroMeaningContent tip={sTip} />
                  </details>
                )}
                {hTip && body.houseNum && (
                  <details className="astro-bp-submeaning">
                    <summary>查看「第{body.houseNum}宫」领域含义</summary>
                    <AstroMeaningContent tip={hTip} />
                  </details>
                )}
                <div className="astro-bp-actions">
                  <ShadcnButton
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() =>
                      dispatchOracleAsk({
                        label: `${body.zh} · ${formatCoord(body)}`,
                        prompt: `请通俗解读我本命盘中的「${body.zh}${body.isRetrograde ? "（逆行）" : ""}」落在${formatCoord(body)}${body.houseNum ? `、第${body.houseNum}宫` : ""}，对我的性格与生活具体意味着什么？`,
                        technique: "astrology",
                        anchor: body.zh,
                      })
                    }
                  >
                    <Sparkles size={13} aria-hidden="true" />
                    问 AI 解读此星
                  </ShadcnButton>
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function AstroBeginnerAspectsList({
  chartData,
  highlightedAspectPair,
  onSelectAspectPair,
  onHoverAspectPair,
}: AstroBeginnerProps) {
  const aspects = useMemo(() => extractBeginnerAspects(chartData), [chartData]);
  const [filter, setFilter] = useState<"all" | "harmony" | "tension" | "fusion">("all");

  const filtered = useMemo(
    () => (filter === "all" ? aspects : aspects.filter((a) => a.tone === filter)),
    [aspects, filter],
  );

  return (
    <div className="astro-beginner-aspects-wrap" aria-label="核心相位简明列表">
      <Tabs
        value={filter}
        onValueChange={(next) => {
          if (typeof next === "string") setFilter(next as typeof filter);
        }}
        className="astro-aspect-filter-bar gap-0"
      >
        <TabsList variant="sub-segmented" fill aria-label="相位类型筛选">
          {[
            { key: "all", label: `全部 (${aspects.length})` },
            { key: "fusion", label: "合相融合" },
            { key: "harmony", label: "和谐助力" },
            { key: "tension", label: "成长张力" },
          ].map((item) => (
            <TabsTrigger key={item.key} value={item.key}>
              {item.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      {filtered.length === 0 ? (
        <p className="astro-empty-hint">该分类下暂无主要相位。</p>
      ) : (
        <div className="astro-simple-aspect-list">
          {filtered.map((asp) => (
            <AspectPairButton
              key={asp.key}
              asp={asp}
              highlightedAspectPair={highlightedAspectPair}
              onHoverAspectPair={onHoverAspectPair}
              onSelectAspectPair={onSelectAspectPair}
              pillText={`${asp.aspLabel} · ${asp.toneLabel}`}
              orbText={asp.orb < 90 ? `误差 ${asp.orb.toFixed(2)}°` : ""}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export type AstroPlainTab = "overview" | "planets" | "aspects" | "notes";

export interface AstroPlainDeckProps {
  chartData: unknown;
  selectedPlanetId?: string | null;
  highlightedAspectPair?: [string, string] | null;
  onSelectPlanet?: (id: string) => void;
  onSelectPlanetInspect?: (id: string) => void;
  onHoverPlanet?: (id: string | null) => void;
  onSelectAspectPair?: (pair: [string, string] | null) => void;
  onHoverAspectPair?: (pair: [string, string] | null) => void;
  onOpenDirection?: (tab?: string) => void;
  onOpenMulti?: () => void;
  onOpenAi?: () => void;
  detailsHeader?: ReactNode;
  compact?: boolean;
  activeTab: AstroPlainTab;
  onTabChange: (tab: AstroPlainTab) => void;
}

export function AstroPlainDeck({
  chartData,
  selectedPlanetId,
  highlightedAspectPair,
  onSelectPlanet,
  onSelectPlanetInspect,
  onHoverPlanet,
  onSelectAspectPair,
  onHoverAspectPair,
  onOpenDirection,
  onOpenMulti,
  onOpenAi,
  detailsHeader,
  compact = false,
  activeTab,
  onTabChange,
}: AstroPlainDeckProps) {
  const tabs: readonly StudioReadingTabItem<AstroPlainTab>[] = [
    { value: "overview", label: "核心画像" },
    { value: "planets", label: "星体详解" },
    { value: "aspects", label: "核心相位" },
    { value: "notes", label: compact ? "批注解读" : "笔记解读" },
  ];

  return (
    <section className={`astro-simple-inspector${compact ? " is-compact" : ""}`} aria-label="简明解读舱">
      <StudioReadingDeck<AstroPlainTab>
        tabs={tabs}
        activeTab={activeTab}
        onTabChange={onTabChange}
        tabsAriaLabel="简明解读分类"
        className="astro-simple-reading-deck"
      >
        <div className="astro-simple-inspector-scroll">
          {activeTab === "overview" && (
            <AstroBeginnerOverview
              chartData={chartData}
              selectedPlanetId={selectedPlanetId}
              highlightedAspectPair={highlightedAspectPair}
              onSelectPlanet={onSelectPlanetInspect ?? onSelectPlanet}
              onHoverPlanet={onHoverPlanet}
              onSelectAspectPair={onSelectAspectPair}
              onHoverAspectPair={onHoverAspectPair}
              onOpenDirection={onOpenDirection}
              onOpenMulti={onOpenMulti}
            />
          )}
          {activeTab === "planets" && (
            <AstroBeginnerPlanetsList
              chartData={chartData}
              selectedPlanetId={selectedPlanetId}
              onSelectPlanet={onSelectPlanet}
              onHoverPlanet={onHoverPlanet}
            />
          )}
          {activeTab === "aspects" && (
            <AstroBeginnerAspectsList
              chartData={chartData}
              highlightedAspectPair={highlightedAspectPair}
              onSelectAspectPair={onSelectAspectPair}
              onHoverAspectPair={onHoverAspectPair}
            />
          )}
          {activeTab === "notes" && (
            <div className="astro-simple-notes-stack">
              {detailsHeader}
              {!compact && onOpenAi && (
                <div className="astro-simple-ai-banner">
                  <div>
                    <strong>AI 深度合参解读</strong>
                    <p>结合全盘宫位、相位与星曜力量，生成专属清晰解读报告。</p>
                  </div>
                  <ShadcnButton type="button" size="sm" onClick={onOpenAi}>
                    <Sparkles size={13} aria-hidden="true" />
                    去 AI 解盘
                  </ShadcnButton>
                </div>
              )}
              <DeckInterpretTab chartData={chartData} />
              <ChartNotePanel chart={chartData as Chart} />
            </div>
          )}
        </div>
      </StudioReadingDeck>
    </section>
  );
}
