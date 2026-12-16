import React, { useMemo, useState } from "react";
import { StudioReadingDeck, type StudioReadingTabItem } from "../../components/workbench";
import { computeWuxingStrength } from "./baziWuxing";
import { computeGejuYongShen } from "./baziGejuYongShen";
import { asBaZiResult, type BaZiResultInput } from "./baziTypes";
import {
  deriveBaZiPlainModel,
  type BaZiPlainLuckInput,
  type BaZiPlainYearInput,
} from "./plain/baziPlainDerived";
import {
  BaZiPlainLuckTab,
  BaZiPlainPortraitTab,
  BaZiPlainTopicsTab,
  BaZiPlainWuxingTab,
} from "./plain/BaZiPlainTabSections";

type BaZiPlainTab = "portrait" | "wuxing" | "luck" | "topics";

const BAZI_PLAIN_TABS: readonly StudioReadingTabItem<BaZiPlainTab>[] = [
  { value: "portrait", label: "命局画像" },
  { value: "wuxing", label: "五行喜忌" },
  { value: "luck", label: "岁运锦囊" },
  { value: "topics", label: "问策解读" },
];

export interface BaZiPlainDeckProps {
  baziResult: BaZiResultInput;
  chartName?: string;
  activeLuck?: BaZiPlainLuckInput;
  activeYear?: BaZiPlainYearInput;
  school?: string;
  compact?: boolean;
}

export const BaZiPlainDeck: React.FC<BaZiPlainDeckProps> = ({
  baziResult,
  activeLuck,
  activeYear,
  school = "zonghe",
  compact = false,
}) => {
  const [activeTab, setActiveTab] = useState<BaZiPlainTab>("portrait");
  const data = asBaZiResult(baziResult);
  const four = data.fourColumns;

  const wuxingStat = useMemo(() => {
    return data.wuxingStat ?? computeWuxingStrength(four);
  }, [data.wuxingStat, four]);

  const gejuYongShen = useMemo(() => {
    return data.gejuYongShen || computeGejuYongShen(four, wuxingStat);
  }, [data.gejuYongShen, four, wuxingStat]);

  if (!baziResult || !four) return null;

  const model = deriveBaZiPlainModel({
    four,
    wuxingStat,
    gejuYongShen,
    activeLuck,
    activeYear,
    school,
  });

  return (
    <StudioReadingDeck<BaZiPlainTab>
      tabs={BAZI_PLAIN_TABS}
      activeTab={activeTab}
      onTabChange={setActiveTab}
      tabsAriaLabel="简明解读分类"
      ariaLabel="八字简明解读舱"
      className={`bazi-simple-inspector${compact ? " is-compact" : ""}`}
    >
      {activeTab === "portrait" && <BaZiPlainPortraitTab model={model} />}
      {activeTab === "wuxing" && <BaZiPlainWuxingTab model={model} />}
      {activeTab === "luck" && <BaZiPlainLuckTab model={model} />}
      {activeTab === "topics" && <BaZiPlainTopicsTab model={model} />}
    </StudioReadingDeck>
  );
};
