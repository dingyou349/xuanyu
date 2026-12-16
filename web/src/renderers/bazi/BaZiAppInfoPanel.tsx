import { preferredScrollBehavior } from "@/design/motion";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import React, { useEffect, useMemo, useState } from "react";
import { baziGenderLabel } from "./baziOriginalContext";
import "../../styles/modules/bazi/bazi-right-deck.css";
import { computeWuxingStrength } from "./baziWuxing";
import { computeGejuYongShen } from "./baziGejuYongShen";
import type { FlowSelection } from "./BaZiLuckFlowPanel";
import type { BaZiShenShaGroups } from "./baziShenShaGroupsSource";
import { registerAiSnapshot } from "../../ai/snapshotRegistry";
import {
  asBaZiParams,
  asBaZiResult,
  getBranchCell,
  type BaZiParamsInput,
  type BaZiResultInput,
} from "./baziTypes";
import {
  buildBaZiNatalSnapshotLines,
  computeBaZiRelationSummary,
  nayinElOf,
  nayinRelate,
} from "./info/baziInfoRelations";
import { BaZiGejuSchoolCards } from "./info/BaZiGejuSchoolCards";
import {
  BaZiBirthHeroCard,
  BaZiFenYeAndShenShaCards,
  BaZiRelationsCard,
  BaZiSanYuanCard,
  BaZiWuxingCard,
} from "./info/BaZiInfoCards";

export { nayinElOf, nayinRelate };

export interface BaZiAppInfoPanelProps {
  baziResult: BaZiResultInput;
  chartName?: string;
  chartParams?: BaZiParamsInput;
  school?: string;
  showShenSha?: boolean;
  shenshaGroups?: BaZiShenShaGroups;
  zodiacBoundary?: "lichun" | "lunar";
  flowSelection?: FlowSelection | null;
  tianyiSchool?: "xieji" | "ziping";
  ageStyle?: "nominal" | "real";
  /** Render the structured 4-tab professional deck (used by the redesigned studio). */
  tabbed?: boolean;
  /** Hide the redundant birth-date hero card when the top bar already displays compact birth metadata. */
  hideBirthHero?: boolean;
}

const SHENG_XIAO: Record<string, string> = {
  子: "鼠", 丑: "牛", 寅: "虎", 卯: "兔", 辰: "龙", 巳: "蛇",
  午: "马", 未: "羊", 申: "猴", 酉: "鸡", 戌: "狗", 亥: "猪",
};

const TIME_ALG_NAMES: Record<number, string> = {
  0: "真太阳时", 1: "直接时间", 2: "春分定卯时", 3: "平太阳时",
};

export const BaZiAppInfoPanel: React.FC<BaZiAppInfoPanelProps> = ({
  baziResult,
  chartName,
  chartParams,
  school = "zonghe",
  showShenSha = true,
  flowSelection,
  tianyiSchool,
  shenshaGroups,
  zodiacBoundary = "lichun",
  tabbed = false,
  hideBirthHero = false,
}) => {
  const [proTab, setProTab] = useState<"wuxing" | "geju" | "shensha" | "relations">("wuxing");
  useEffect(() => {
    if (tabbed && (school === "mangpai" || school === "nayin")) {
      setProTab("geju");
    }
  }, [tabbed, school]);

  const data = asBaZiResult(baziResult);
  const params = asBaZiParams(chartParams);
  const four = data.fourColumns;
  const nongli = data.nongli || {};

  const wuxingStat = useMemo(() => {
    // Frozen Windows-original UI source computes wuxingStat in the Rust pan.
    // Recalculating with default JS weights loses cangVersion=fenye and
    // returns a verdict contradicting the native source chart.
    return data.wuxingStat ?? computeWuxingStrength(four);
  }, [data.wuxingStat, four]);

  const gejuYongShen = useMemo(() => {
    return data.gejuYongShen || computeGejuYongShen(four, wuxingStat);
  }, [data.gejuYongShen, four, wuxingStat]);

  useEffect(() => {
    if (!baziResult || !four) return;
    const lines = buildBaZiNatalSnapshotLines(data, chartName, chartParams);
    return registerAiSnapshot("bazi.natal", () => ({
      id: "bazi.natal",
      title: "八字四柱与大运",
      text: lines.join(String.fromCharCode(10)),
    }));
  }, [baziResult, data, four, chartName, chartParams]);

  const relationSummary = useMemo(
    () => computeBaZiRelationSummary(four, flowSelection),
    [four, flowSelection],
  );

  if (!baziResult || !four) {
    return null;
  }

  const genderLabel = baziGenderLabel(data.gender ?? params.gender);
  const name = chartName || "命主命盘";
  const solarDateStr = params.date ? `${params.date} ${params.time || ""}` : nongli.birth || "";
  const lunarStr = nongli.year ? `${nongli.year}年${nongli.leap ? "闰" : ""}${nongli.month || ""}${nongli.day || ""}` : "";
  const shengXiao =
    (zodiacBoundary === "lunar"
      ? nongli.shengXiaoLunar || ""
      : nongli.shengXiaoLichun || nongli.shengXiaoLunar || "") ||
    SHENG_XIAO[getBranchCell(four.year)] || "";

  const timeAlgVal = Number(params.options?.timeAlg ?? params.timeAlg ?? 0);
  const timeAlgLabel = TIME_ALG_NAMES[timeAlgVal] || "真太阳时";
  const directAge = Number(data.directAge);
  const schools = gejuYongShen?.schools || [];

  const scrollToBaziCard = (id: string) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: preferredScrollBehavior(), block: "start" });
    }
  };

  const birthHeroCard = !hideBirthHero && (
    <BaZiBirthHeroCard
      name={name}
      genderLabel={genderLabel}
      solarDateStr={solarDateStr}
      lunarStr={lunarStr}
      shengXiao={shengXiao}
      nongli={nongli}
      timeAlgLabel={timeAlgLabel}
      directInfo={data.directInfo}
      directAge={directAge}
      directTime={data.directTime}
    />
  );

  const wuxingCard = wuxingStat && (
    <BaZiWuxingCard wuxingStat={wuxingStat} tiaohou={data.tiaohou} />
  );

  const gejuCards = (
    <BaZiGejuSchoolCards
      baziResult={data}
      four={four}
      gejuYongShen={gejuYongShen}
      school={school}
    />
  );

  const fenyeAndShenshaCards = (
    <BaZiFenYeAndShenShaCards
      baziResult={data}
      four={four}
      showShenSha={showShenSha}
      flowSelection={flowSelection}
      shenshaGroups={shenshaGroups}
      tianyiSchool={tianyiSchool}
    />
  );

  const relationsCard = <BaZiRelationsCard relationSummary={relationSummary} />;
  const sanyuanCard = <BaZiSanYuanCard four={four} />;

  if (tabbed) {
    return (
      <Tabs value={proTab} onValueChange={(v) => setProTab(v as typeof proTab)} className="bazi-pro-tabbed-deck" aria-label="八字专业研学信息甲板">
        <div className="bazi-inspector-tablist-wrap">
          <TabsList variant="segmented" shape="rounded" fill className="bazi-inspector-tablist" aria-label="专业断语分类">
            <TabsTrigger value="wuxing">五行强弱</TabsTrigger>
            <TabsTrigger value="geju">格局用神</TabsTrigger>
            <TabsTrigger value="shensha">分野神煞</TabsTrigger>
            <TabsTrigger value="relations">合冲三元</TabsTrigger>
          </TabsList>
        </div>
        <TabsContent value="wuxing" className="bazi-inspector-tabpanel">
          {wuxingCard}
          {birthHeroCard}
        </TabsContent>
        <TabsContent value="geju" className="bazi-inspector-tabpanel">
          {gejuCards}
        </TabsContent>
        <TabsContent value="shensha" className="bazi-inspector-tabpanel">
          {fenyeAndShenshaCards}
        </TabsContent>
        <TabsContent value="relations" className="bazi-inspector-tabpanel">
          {relationsCard}
          {sanyuanCard}
        </TabsContent>
      </Tabs>
    );
  }

  return (
    <div className="xuanyu-bazi-info-deck-container" aria-label="八字研学信息甲板">
      <nav className="bazi-info-quick-anchor-bar" aria-label="八字断语章节速跳">
        {wuxingStat && (
          <ShadcnButton variant="ghost" size="field" type="button" className="bazi-anchor-pill" aria-controls="bazi-card-wuxing" onClick={() => scrollToBaziCard("bazi-card-wuxing")}>
            五行力量
          </ShadcnButton>
        )}
        {gejuYongShen && (gejuYongShen.geju || schools.length > 0) && (
          <ShadcnButton variant="ghost" size="field" type="button" className="bazi-anchor-pill" aria-controls="bazi-card-geju" onClick={() => scrollToBaziCard("bazi-card-geju")}>
            格局用神
          </ShadcnButton>
        )}
        {data.fenYe?.ruler && (
          <ShadcnButton variant="ghost" size="field" type="button" className="bazi-anchor-pill" aria-controls="bazi-card-fenye" onClick={() => scrollToBaziCard("bazi-card-fenye")}>
            月令分野
          </ShadcnButton>
        )}
        {showShenSha !== false && (
          <ShadcnButton variant="ghost" size="field" type="button" className="bazi-anchor-pill" aria-controls="bazi-card-shensha" onClick={() => scrollToBaziCard("bazi-card-shensha")}>
            神煞吉凶
          </ShadcnButton>
        )}
        <ShadcnButton variant="ghost" size="field" type="button" className="bazi-anchor-pill" aria-controls="bazi-card-sanyuan" onClick={() => scrollToBaziCard("bazi-card-sanyuan")}>
          三元命身
        </ShadcnButton>
      </nav>

      {birthHeroCard}
      {wuxingCard}
      {gejuCards}
      {fenyeAndShenshaCards}
      {sanyuanCard}
    </div>
  );
};
