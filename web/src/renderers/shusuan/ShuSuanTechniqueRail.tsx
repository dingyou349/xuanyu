import { TechniqueRail, type TechniqueRailLayoutState } from "../../components/workbench/TechniqueRail";
import { SCHOOL_NAV, type ShuSuanSchool } from "./shusuanConstants";

export interface ShuSuanTechniqueRailProps {
  activeSchool: ShuSuanSchool;
  onSelectSchool: (school: ShuSuanSchool) => void;
  layout: TechniqueRailLayoutState;
}

const schoolOptions = SCHOOL_NAV.map(({ id, label }) => ({ value: id, label }));

export function ShuSuanTechniqueRail({ activeSchool, onSelectSchool, layout }: ShuSuanTechniqueRailProps) {
  const value = activeSchool === "zhengguan" ? "zhengchuan" : activeSchool;
  return <TechniqueRail layout={layout} value={value} items={schoolOptions} label="数算技法列表"
    navigationLabel="数算技法导航" pickerLabel="数算技法" testId="technique-subtabs"
    onSelect={onSelectSchool} onReselect={onSelectSchool} />;
}
