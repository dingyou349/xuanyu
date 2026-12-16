import { TechniqueRail, type TechniqueRailLayoutState } from "../../components/workbench/TechniqueRail";
import { TECHNIQUE_MENU } from "../../design/techniqueMenu";
import { SCHOOL_NAV, type ShuSuanSchool } from "./shusuanConstants";

export interface ShuSuanTechniqueRailProps {
  activeSchool: ShuSuanSchool;
  onSelectSchool: (school: ShuSuanSchool) => void;
  layout: TechniqueRailLayoutState;
}

const SHUSUAN_SUBTABS = new Map(
  (TECHNIQUE_MENU.find((item) => item.id === "shusuan")?.subtabs ?? []).map((tab) => [tab.id, tab]),
);

const schoolOptions = SCHOOL_NAV.map(({ id, label }) => {
  const meta = SHUSUAN_SUBTABS.get(id);
  return {
    value: id,
    label,
    group: meta?.subGroup,
    plainGuide: meta?.plainGuide,
    title: meta?.plainGuide,
  };
});

export function ShuSuanTechniqueRail({ activeSchool, onSelectSchool, layout }: ShuSuanTechniqueRailProps) {
  const value = activeSchool === "zhengguan" ? "zhengchuan" : activeSchool;
  return (
    <TechniqueRail
      layout={layout}
      value={value}
      items={schoolOptions}
      label="数算技法列表"
      navigationLabel="数算技法导航"
      pickerLabel="数算技法"
      testId="technique-subtabs"
      onSelect={onSelectSchool}
      onReselect={onSelectSchool}
    />
  );
}
