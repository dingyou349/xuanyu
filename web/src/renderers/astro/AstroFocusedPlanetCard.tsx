import React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button as ShadcnButton } from "@/components/ui/button";
import { StudioInspectorCard } from "../../components/workbench";
import { AstroMobileDataDeck } from "./AstroMobileDataDeck";
import { dispatchOracleAsk } from "../../ai/oracleBridge";
import { ZODIAC_SIGNS } from "./astroConstants";
import { formatSignDms, splitLongitudeDms } from "../shared/angleFormat";
import { ZH_NAMES, ZH_SYMBOLS } from "../deck/astroDeckConstants";
import { PlanetIcon } from "../../components/shared/PlanetIcon";
import type { AstroSettings } from "./AstroSettingsSidebar";
import { extractAstroEnvelope, extractRawObjects } from "./astroTypes";

export interface AstroFocusedPlanetCardProps {
  planetId: string;
  chartData: unknown;
  settings: AstroSettings;
  inspectableIds: string[];
  onStepPlanet: (delta: -1 | 1) => void;
  onClose: () => void;
  /** Compact inline variant for Mobile below the wheel. */
  inline?: boolean;
}

export function AstroFocusedPlanetCard({
  planetId,
  chartData,
  settings,
  inspectableIds,
  onStepPlanet,
  onClose,
  inline = false,
}: AstroFocusedPlanetCardProps) {
  const { result, chart } = extractAstroEnvelope(chartData);
  const objects = extractRawObjects(result, chart);
  const obj = objects.find((o) => (o.id || o.name) === planetId);
  const label = ZH_NAMES[planetId] || planetId;
  const sym = ZH_SYMBOLS[planetId] || "✦";
  const lon = typeof obj?.lon === "number" ? obj.lon : null;
  const dms = lon !== null ? splitLongitudeDms(lon) : null;
  const signObj = dms ? ZODIAC_SIGNS[dms.signIndex] : null;
  const coordText = lon !== null ? formatSignDms(lon) : "";
  const canStep = inspectableIds.length > 1 && inspectableIds.includes(planetId);

  return (
    <StudioInspectorCard
      as="section"
      ariaLabel="星曜判读"
      className={`astro-focused-planet-card${inline ? " is-inline" : ""}`}
      title={label}
      eyebrow={coordText ? <span className="xy-telemetry-num">{coordText}</span> : undefined}
      leading={
        <span
          className="astro-focused-badge"
          style={{ color: signObj?.color || "var(--xy-accent)" }}
          aria-hidden="true"
        >
          <PlanetIcon planet={planetId} variant="medallion" size={28} fallback={sym} />
        </span>
      }
      onClose={onClose}
      closeLabel={inline ? "关闭星曜判读" : "返回资料"}
      actions={
        canStep ? (
          <div className="astro-focused-step-group" role="group" aria-label="切换星体">
            <ShadcnButton
              type="button"
              size="icon-sm"
              variant="outline"
              aria-label="上一颗"
              title="上一颗星体"
              onClick={() => onStepPlanet(-1)}
            >
              <ChevronLeft size={15} aria-hidden="true" />
            </ShadcnButton>
            <ShadcnButton
              type="button"
              size="icon-sm"
              variant="outline"
              aria-label="下一颗"
              title="下一颗星体"
              onClick={() => onStepPlanet(1)}
            >
              <ChevronRight size={15} aria-hidden="true" />
            </ShadcnButton>
          </div>
        ) : undefined
      }
      askAi={{
        label: "问此星",
        onClick: () =>
          dispatchOracleAsk({
            label: `${label}${coordText ? ` · ${coordText}` : ""}`,
            prompt: `请深度解读本命盘中的「${label}」${coordText ? `（${coordText}）` : ""}，包括它的落座、落宫与关键相位带来的现实影响。`,
            technique: "astrology",
            anchor: label,
          }),
      }}
    >
      <div className="astro-focused-planet-body">
        <AstroMobileDataDeck key={planetId} focusedPlanetId={planetId} chartData={chartData} settings={settings} />
      </div>
    </StudioInspectorCard>
  );
}
