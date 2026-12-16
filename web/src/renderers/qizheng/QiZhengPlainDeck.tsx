import React, { useEffect, useMemo } from "react";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { registerAiSnapshot } from "../../ai/snapshotRegistry";
import { saveTechniqueSnapshot } from "../../ai/techniqueSnapshots";
import type { QizhengPatternResult } from "../../platform/qizheng/qizhengMoiraRules";
import { normalizeHuayaoStar, type buildGuolaoMoiraInfoFacts } from "./qizhengMoiraTables";
import { HOUSE_BRANCH, HUAYAO_A, RING1, TWELVE_SIGNS } from "./qizhengConstants";
import { buildGuolaoAiSnapshotText } from "./qizhengAiSnapshot";
import {
  buildFourRolesCompass,
  HIGH_FREQ_QIZHENG_PALACES,
  normalizePlanetChar,
  QIZHENG_PLANET_GUIDE,
  type QiZhengSelectedTarget,
} from "./qizhengPlainGuide";
import { QiZhengInspectorCard } from "./QiZhengInspectorCard";
import type { QizhengChartData, QizhengParams, QizhengRecord } from "./qizhengTypes";
import {
  QiZhengPlainPortraitTab,
  QiZhengPlainStarsTab,
  type PlainNatalPlanetItem,
} from "./QiZhengPlainPortraitAndStars";
import { QiZhengPlainAskTab, QiZhengPlainFortuneTab } from "./QiZhengPlainFortuneAndAsk";

export type QiZhengPlainTab = "portrait" | "stars" | "fortune" | "ask";

export interface QiZhengPlainDeckProps {
  facts: ReturnType<typeof buildGuolaoMoiraInfoFacts>;
  natalChart?: QizhengChartData | QizhengRecord | null;
  params?: QizhengParams | QizhengRecord;
  fullSource?: boolean;
  snapshotSourceSignature?: string;
  coordinateNotice?: string;
  shenshaNames?: string[];
  natalPlanets: PlainNatalPlanetItem[];
  patternResult: QizhengPatternResult;
  aspectsList: Array<{ key: string; from: string; aspect: string; to: string; state: string; orb: string; color: string }>;
  transitYear: number;
  transitActive: boolean;
  onAlignToday: () => void;
  onOpenProLimits: () => void;
  selectedTarget: QiZhengSelectedTarget | null;
  onSelectTarget: (target: QiZhengSelectedTarget | null) => void;
  activeTab: QiZhengPlainTab;
  onTabChange: (tab: QiZhengPlainTab) => void;
  onAskAi: (prompt: string) => void;
  hideInspector?: boolean;
}

export const QiZhengPlainDeck: React.FC<QiZhengPlainDeckProps> = ({
  facts,
  natalChart,
  params,
  fullSource = true,
  snapshotSourceSignature,
  coordinateNotice = "",
  shenshaNames = [],
  natalPlanets,
  patternResult,
  aspectsList,
  transitYear,
  transitActive,
  onAlignToday,
  onOpenProLimits,
  selectedTarget,
  onSelectTarget,
  activeTab,
  onTabChange,
  onAskAi,
  hideInspector = false,
}) => {
  useEffect(() => {
    const hasRealChart =
      natalPlanets.some((p) => p.lon !== null || !!p.mansion)
      || shenshaNames.length > 0
      || facts.pillars.length > 0
      || !!facts.life;
    if (!hasRealChart) return;
    const stem = facts.birthYearStem || "";
    const raw = stem ? HUAYAO_A[stem] || "" : "";
    const label = normalizeHuayaoStar(raw);
    const huayaoPlanet = label ? natalPlanets.find((p) => p.def.label === label) : null;
    const huayao = {
      stem,
      star: raw,
      fullName: huayaoPlanet ? huayaoPlanet.def.fullName : label,
      zhi: huayaoPlanet?.zhi || null,
    };
    const patternHits = patternResult.hits.filter((hit) => hit.source !== "moira-hint");
    const text = buildGuolaoAiSnapshotText({
      facts,
      natalChart,
      params,
      fullSource,
      natalPlanets,
      huayao,
      shenshaNames,
      patternResult,
      patternHits,
      coordinateNotice,
      aspectsList,
    });
    if (fullSource && snapshotSourceSignature) {
      try {
        saveTechniqueSnapshot("guolao", text, {
          tab: "guolao-full",
          endpoint: "astro.chart",
          source: "full-astrology+moira-aspects",
          sourceSignature: snapshotSourceSignature,
        });
      } catch {
        /* 快照失败不影响盘面 */
      }
    }
    return registerAiSnapshot("qizheng.chart", () => ({
      id: "qizheng.chart",
      title: "七政四余果老星宗（盘面实算）",
      text,
      ...(snapshotSourceSignature ? { sourceSignature: snapshotSourceSignature } : {}),
    }));
  }, [
    facts, natalChart, params, fullSource, snapshotSourceSignature,
    coordinateNotice, shenshaNames, natalPlanets, patternResult, aspectsList,
  ]);

  const fourRoles = useMemo(() => buildFourRolesCompass(facts, natalPlanets), [facts, natalPlanets]);
  const coreElevenPlanets = useMemo(
    () => natalPlanets.filter((p) => ["日", "月", "金", "木", "水", "火", "土", "罗", "计", "炁", "孛"].includes(p.def.label)),
    [natalPlanets],
  );

  const lifeMasterChar = normalizePlanetChar(facts.masters.lifeMasterStar || facts.masters.lifeMaster);
  const bodyMasterChar = normalizePlanetChar(facts.masters.bodyMaster);
  const lifeMasterGuide = QIZHENG_PLANET_GUIDE[lifeMasterChar];
  const bodyMasterGuide = QIZHENG_PLANET_GUIDE[bodyMasterChar];

  const palaceEntries = useMemo(() => {
    const lifeZi = facts.life?.zi || "";
    const lifeSector = lifeZi ? TWELVE_SIGNS.indexOf(lifeZi) : 0;
    const baseSector = lifeSector >= 0 ? lifeSector : 0;
    return HOUSE_BRANCH.map((name, idx) => {
      const sector = (baseSector + idx) % 12;
      return {
        houseName: name,
        houseNumber: `${idx + 1}`,
        branch: TWELVE_SIGNS[sector],
        branchLord: RING1[sector],
      };
    });
  }, [facts.life?.zi]);

  const quickPalacePills = useMemo(() => {
    return HIGH_FREQ_QIZHENG_PALACES.map((item) => {
      const matched = palaceEntries.find((e) => item.matchNames.includes(e.houseName));
      return matched ? { ...item, ...matched } : null;
    }).filter((x): x is NonNullable<typeof x> => Boolean(x));
  }, [palaceEntries]);

  const patternHits = useMemo(
    () => patternResult.hits.filter((h) => h.source !== "moira-hint"),
    [patternResult.hits],
  );

  const activeRunRow = useMemo(() => {
    const law = facts.runLaw;
    if (!law) return null;
    const rows = law.rows ?? [];
    if (law.type === "dongwei") {
      const age = law.age;
      return rows.find((row) => age !== null && age !== undefined && age >= row.fromAge && age < row.toAge) || null;
    }
    if (law.type === "") {
      const idx = law.curIdx ?? -1;
      return idx >= 0 ? (rows[idx] || null) : null;
    }
    return null;
  }, [facts.runLaw]);

  const lifeSummaryText = facts.life
    ? `${facts.life.signName} ${facts.life.degreeText}`.trim()
    : facts.lifeSuHost?.value || "命度";
  const lifeMasterDisplay = facts.masters.lifeMasterStar || facts.masters.lifeMaster || "暂无数据";
  const transitContext = transitActive
    ? `，结合当前 ${transitYear} 年（${facts.transitYearText || ""}）流年${
        activeRunRow ? `及${activeRunRow.palace}大限` : ""
      }`
    : "";

  const selectPlanetByLabel = (label: string) => {
    const p = natalPlanets.find((item) => item.def.label === label);
    if (!p) return;
    onSelectTarget({
      kind: "planet",
      id: p.def.id,
      label: p.def.label,
      fullName: p.def.fullName,
      isTransit: false,
      degree: p.displayDegree,
      branch: p.zhi,
      mansion: p.mansion,
      dignity: p.dignity,
      motion: p.motion,
      speed: p.speed,
    });
  };

  return (
    <div className="qizheng-plain-deck" data-testid="qizheng-plain-deck">
      <Tabs
        value={activeTab}
        onValueChange={(next) => onTabChange(next as QiZhengPlainTab)}
        className="qizheng-deck-tabs"
      >
        <div className="qizheng-deck-tablist-wrap">
          <TabsList variant="segmented" shape="rounded" fill className="qizheng-deck-tablist is-4-col" aria-label="七政简明解读页签">
            <TabsTrigger value="portrait" className="qizheng-deck-tab">命度画像</TabsTrigger>
            <TabsTrigger value="stars" className="qizheng-deck-tab">星曜格局</TabsTrigger>
            <TabsTrigger value="fortune" className="qizheng-deck-tab">大限流年</TabsTrigger>
            <TabsTrigger value="ask" className="qizheng-deck-tab">问策指南</TabsTrigger>
          </TabsList>
        </div>

        <div className="qizheng-deck-body-stack">
          <div className="qizheng-deck-body-base qizheng-deck-scroll">
            <QiZhengPlainPortraitTab
              facts={facts}
              lifeMasterDisplay={lifeMasterDisplay}
              lifeSummaryText={lifeSummaryText}
              lifeMasterGuide={lifeMasterGuide}
              bodyMasterGuide={bodyMasterGuide}
              bodyMasterChar={bodyMasterChar}
              fourRoles={fourRoles}
              transitYear={transitYear}
              selectPlanetByLabel={selectPlanetByLabel}
            />
            <QiZhengPlainStarsTab
              quickPalacePills={quickPalacePills}
              coreElevenPlanets={coreElevenPlanets}
              patternHits={patternHits}
              selectedTarget={selectedTarget}
              onSelectTarget={onSelectTarget}
              selectPlanetByLabel={selectPlanetByLabel}
              onAskAi={onAskAi}
            />
            <QiZhengPlainFortuneTab
              facts={facts}
              activeRunRow={activeRunRow}
              transitYear={transitYear}
              fourRoles={fourRoles}
              onAlignToday={onAlignToday}
              onOpenProLimits={onOpenProLimits}
              selectPlanetByLabel={selectPlanetByLabel}
            />
            <QiZhengPlainAskTab
              lifeSummaryText={lifeSummaryText}
              lifeMasterDisplay={lifeMasterDisplay}
              transitContext={transitContext}
              onAskAi={onAskAi}
            />
          </div>

          {selectedTarget && !hideInspector && (
            <div className="qizheng-deck-inspector-layer">
              <QiZhengInspectorCard
                target={selectedTarget}
                mode="plain"
                fourRoles={fourRoles}
                aspects={aspectsList}
                onClose={() => onSelectTarget(null)}
                onAskAi={onAskAi}
              />
            </div>
          )}
        </div>
      </Tabs>
    </div>
  );
};
