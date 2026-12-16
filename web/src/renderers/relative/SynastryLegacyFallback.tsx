import { PlanetIcon } from "../../components/shared/PlanetIcon";
import { AspectIcon } from "../../components/shared/AspectIcon";
import { Table as SharedTable } from "@/components/ui/table";
import { Button as ShadcnButton } from "@/components/ui/button";
import { AstroDualWheel } from "../astro/AstroDualWheel";
import type { ThemeId } from "../../theme/index";
import { formatRelativeBodyName } from "./relativeCoreAspectLabels";
import { formatSignLonDms } from "../shared/angleFormat";
import {
  PLANET_GLYPHS,
  type CrossAspectItem,
  type SynastryHouseItem,
  type SynastryPositionItem,
} from "./synastryBoardModel";

export function buildSynastryLegacySlots({
  posA,
  posB,
  housesA,
  housesB,
  partnerAName,
  partnerBName,
  crossAspects,
  activeCrossPair,
  selectedCrossPair,
  activePartnerTab,
  setActivePartnerTab,
  setSelectedCrossPair,
  setHoveredCrossPair,
  askCrossAspect,
  theme,
}: {
  posA: SynastryPositionItem[];
  posB: SynastryPositionItem[];
  housesA: SynastryHouseItem[];
  housesB: SynastryHouseItem[];
  partnerAName: string;
  partnerBName: string;
  crossAspects: CrossAspectItem[];
  activeCrossPair: [string, string] | null;
  selectedCrossPair: [string, string] | null;
  activePartnerTab: "A" | "B";
  setActivePartnerTab: (tab: "A" | "B") => void;
  setSelectedCrossPair: (pair: [string, string] | null) => void;
  setHoveredCrossPair: (pair: [string, string] | null) => void;
  askCrossAspect: (asp: { pA: string; pB: string; aspect: string; orb: number }) => void;
  theme?: ThemeId;
}) {
  const stage = (
    <section aria-label="双盘合轴外环对照" className="relative-studio-wheel-section relative-legacy-wheel-card">
      <div className="relative-legacy-wheel-head">
        <span className="relative-legacy-wheel-title">双盘合轴外环对照 (内:A / 外:B)</span>
        <span className="relative-legacy-wheel-hint">点选右侧相位高亮连线</span>
      </div>
      <div className="relative-studio-wheel-frame">
        <AstroDualWheel
          innerPoints={posA}
          outerPoints={posB}
          innerHouses={housesA}
          outerHouses={housesB}
          innerLabel={partnerAName}
          outerLabel={partnerBName}
          crossAspects={crossAspects}
          highlightedPair={activeCrossPair}
          theme={theme}
          ariaLabel="合盘星图轮盘"
        />
      </div>
    </section>
  );

  const deck = (
    <div className="relative-legacy-info-deck">
      <div className="astro-synastry-partner-tabs">
        <ShadcnButton
          variant="ghost"
          size="sm"
          type="button"
          onClick={() => setActivePartnerTab("A")}
          className={`astro-synastry-partner-tab${activePartnerTab === "A" ? " is-active-a" : ""}`}
        >
          星盘A 行星列表
        </ShadcnButton>
        <ShadcnButton
          variant="ghost"
          size="sm"
          type="button"
          onClick={() => setActivePartnerTab("B")}
          className={`astro-synastry-partner-tab${activePartnerTab === "B" ? " is-active-b" : ""}`}
        >
          星盘B 行星列表
        </ShadcnButton>
      </div>

      <SharedTable density="compact" className="relative-legacy-table">
        <thead>
          <tr>
            <th>星体</th>
            <th>星座</th>
            <th>黄经度数</th>
          </tr>
        </thead>
        <tbody>
          {(activePartnerTab === "A" ? posA : posB).map((p, idx) => (
            <tr key={idx}>
              <td className={activePartnerTab === "A" ? "astro-synastry-col-a" : "astro-synastry-col-b"}>
                <span className="inline-flex items-center gap-1">
                  <PlanetIcon planet={p.id} size={14} fallback={PLANET_GLYPHS[p.id] || ""} />
                  <span>{formatRelativeBodyName(p.id)}</span>
                </span>
              </td>
              <td>{p.sign}</td>
              <td className="xy-telemetry-num">
                {formatSignLonDms(p.lon)}
              </td>
            </tr>
          ))}
        </tbody>
      </SharedTable>

      <div className="relative-legacy-aspect-section">
        <div className="relative-legacy-aspect-head">
          <span>双盘交叉相位 ({crossAspects.length} 组)</span>
          <small>悬停或点击高亮双盘连线</small>
        </div>
        <SharedTable density="compact" className="relative-legacy-table">
          <thead>
            <tr>
              <th>A星体</th>
              <th>相位</th>
              <th>B星体</th>
              <th>容许度</th>
              <th>追问</th>
            </tr>
          </thead>
          <tbody>
            {crossAspects.map((asp, idx) => {
              const isPairSelected = Boolean(
                selectedCrossPair && selectedCrossPair[0] === asp.pA && selectedCrossPair[1] === asp.pB,
              );
              return (
                <tr
                  key={idx}
                  className={`astro-synastry-asp-row${isPairSelected ? " is-selected" : ""}`}
                  onMouseEnter={() => setHoveredCrossPair([asp.pA, asp.pB])}
                  onMouseLeave={() => setHoveredCrossPair(null)}
                  onClick={() => setSelectedCrossPair(isPairSelected ? null : [asp.pA, asp.pB])}
                >
                  <td className="astro-synastry-col-a">
                    <span className="inline-flex items-center gap-1">
                      <PlanetIcon planet={asp.pA} size={13} />
                      <span>{formatRelativeBodyName(asp.pA)}</span>
                    </span>
                  </td>
                  <td>
                    <span className={`astro-synastry-asp-badge nature-${asp.nature}`}>
                      <AspectIcon aspect={asp.aspect} size={12} fallback={asp.symbol} /> {asp.aspect}
                    </span>
                  </td>
                  <td className="astro-synastry-col-b">
                    <span className="inline-flex items-center gap-1">
                      <PlanetIcon planet={asp.pB} size={13} />
                      <span>{formatRelativeBodyName(asp.pB)}</span>
                    </span>
                  </td>
                  <td className="xy-telemetry-num">{asp.orb}°</td>
                  <td>
                    <ShadcnButton
                      type="button"
                      variant="ghost"
                      size="xs"
                      onClick={(event) => {
                        event.stopPropagation();
                        askCrossAspect(asp);
                      }}
                    >
                      ✦ 追问此相位
                    </ShadcnButton>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </SharedTable>
      </div>
    </div>
  );

  return { stage, deck, hasResult: true };
}
