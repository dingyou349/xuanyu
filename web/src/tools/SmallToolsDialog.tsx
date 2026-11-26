import { useMediaQuery } from "@/hooks/useMediaQuery";
import { RESPONSIVE_QUERIES } from "@/design/breakpoints";
import { useState } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../components/ui/tabs";
import { XQModal } from "../components/xq-ui";
import { GuaSymBoard } from "../renderers/auxiliary/GuaSymBoard";
import { Gong12Board } from "../renderers/auxiliary/Gong12Board";
import { BaziPithyBoard } from "../renderers/auxiliary/BaziPithyBoard";
import { BaziPatternTool, InverseBaziTool } from "./BaziTools";
import { CalculatorTool } from "./CalculatorTool";
import { CoordinateTool, DateTool, HorizonTool, NaYinTool, type ToolProfile } from "./SmallToolBasics";
import "./SmallToolsDialog.css";

const TOOLS = [
  ["nayin", "纳音五行"], ["calculator", "计算器"], ["date", "日期计算"], ["horizon", "地平坐标"],
  ["coordinates", "黄赤坐标"], ["inverse", "八字反查"], ["pattern", "八字格局"],
  ["gua", "八卦类象"], ["gong", "十二串宫"], ["rules", "八字规则"],
] as const;
type ToolKey = typeof TOOLS[number][0];

export default function SmallToolsDialog({ open, onClose, profile }: { open: boolean; onClose: () => void; profile: ToolProfile }) {
  const [active, setActive] = useState<ToolKey>("nayin"), [visited, setVisited] = useState<ToolKey[]>(["nayin"]);
  const narrow = useMediaQuery(RESPONSIVE_QUERIES.smallTools);
  const content = (key: ToolKey) => {
    switch (key) {
      case "nayin": return <NaYinTool />;
      case "calculator": return <CalculatorTool />;
      case "date": return <DateTool zone={profile.zone || "+08:00"} />;
      case "horizon": return <HorizonTool profile={profile} />;
      case "coordinates": return <CoordinateTool />;
      case "inverse": return <InverseBaziTool />;
      case "pattern": return <BaziPatternTool />;
      case "gua": return <GuaSymBoard />;
      case "gong": return <Gong12Board />;
      case "rules": return <BaziPithyBoard />;
    }
  };
  return <XQModal open={open} onClose={onClose} title="小工具" width={1050} className="small-tools-dialog" keepMounted>
    <Tabs unstyled className="small-tools" value={active} orientation={narrow ? "horizontal" : "vertical"}
      onValueChange={value => {
        if (typeof value !== "string" || !TOOLS.some(([key]) => key === value)) return;
        const next = value as ToolKey; setActive(next); setVisited(previous => previous.includes(next) ? previous : [...previous, next]);
      }}>
      <TabsList unstyled aria-label="小工具分类" className="small-tools-tabs">
        {TOOLS.map(([key, label]) => <TabsTrigger unstyled key={key} value={key} className="small-tools-tab">{label}</TabsTrigger>)}
      </TabsList>
      {TOOLS.map(([key]) => <TabsContent unstyled key={key} value={key} keepMounted className="small-tools-content">
        {visited.includes(key) ? content(key) : null}
      </TabsContent>)}
    </Tabs>
  </XQModal>;
}
