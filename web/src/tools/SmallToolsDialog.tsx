import { useMediaQuery } from "@/hooks/useMediaQuery";
import { RESPONSIVE_QUERIES } from "@/design/breakpoints";
import { useState } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../components/ui/tabs";
import { AppModal } from "../components/shared";
import { GuaSymBoard } from "../renderers/auxiliary/GuaSymBoard";
import { Gong12Board } from "../renderers/auxiliary/Gong12Board";
import { BaziPithyBoard } from "../renderers/auxiliary/BaziPithyBoard";
import { BaziPatternTool, InverseBaziTool } from "./BaziTools";
import { CalculatorTool } from "./CalculatorTool";
import { CoordinateTool, DateTool, HorizonTool, NaYinTool, type ToolProfile } from "./SmallToolBasics";
import "./small-tools-dialog.css";

type ToolKey = "nayin" | "calculator" | "date" | "horizon" | "coordinates" | "inverse" | "pattern" | "gua" | "gong" | "rules";
type ToolEntry = readonly [ToolKey, string];
const TOOL_GROUPS: readonly { label: string; items: readonly ToolEntry[] }[] = [
  {
    label: "历算与坐标",
    items: [
      ["nayin", "纳音五行"], ["calculator", "计算器"], ["date", "日期计算"], ["horizon", "地平坐标"], ["coordinates", "黄赤坐标"],
    ],
  },
  {
    label: "八字专用",
    items: [
      ["inverse", "八字反查"], ["pattern", "八字格局"], ["rules", "八字规则"],
    ],
  },
  {
    label: "术数速查",
    items: [
      ["gua", "八卦类象"], ["gong", "十二串宫"],
    ],
  },
];
const TOOLS: readonly ToolEntry[] = TOOL_GROUPS.flatMap((group) => group.items);

export default function SmallToolsDialog({
  open,
  onClose,
  profile,
  onApplyBaziTime,
}: {
  open: boolean;
  onClose: () => void;
  profile: ToolProfile;
  onApplyBaziTime?: (dateTime: string, gender: number) => void;
}) {
  const [active, setActive] = useState<ToolKey>("nayin"), [visited, setVisited] = useState<ToolKey[]>(["nayin"]);
  const narrow = useMediaQuery(RESPONSIVE_QUERIES.smallTools);
  const content = (key: ToolKey) => {
    switch (key) {
      case "nayin": return <NaYinTool />;
      case "calculator": return <CalculatorTool />;
      case "date": return <DateTool zone={profile.zone || "+08:00"} />;
      case "horizon": return <HorizonTool profile={profile} />;
      case "coordinates": return <CoordinateTool />;
      case "inverse": return <InverseBaziTool onApplyChartTime={onApplyBaziTime ? (dt, g) => { onApplyBaziTime(dt, g); onClose(); } : undefined} />;
      case "pattern": return <BaziPatternTool />;
      case "gua": return <GuaSymBoard />;
      case "gong": return <Gong12Board />;
      case "rules": return <BaziPithyBoard />;
    }
  };
  return <AppModal open={open} onClose={onClose} title="小工具" width={1050} className="small-tools-dialog" keepMounted>
    <Tabs unstyled className="small-tools" value={active} orientation={narrow ? "horizontal" : "vertical"}
      onValueChange={value => {
        if (typeof value !== "string" || !TOOLS.some(([key]) => key === value)) return;
        const next = value as ToolKey; setActive(next); setVisited(previous => previous.includes(next) ? previous : [...previous, next]);
      }}>
      <TabsList unstyled aria-label="小工具分类" className="small-tools-tabs">
        {TOOL_GROUPS.map((group) => (
          <div key={group.label} className={narrow ? "contents" : "flex flex-col gap-1"}>
            {!narrow && <div className="px-2 pt-2 pb-0.5 text-[11px] font-medium tracking-wider text-xy-text-muted">{group.label}</div>}
            {group.items.map(([key, label]) => <TabsTrigger unstyled key={key} value={key} className="small-tools-tab">{label}</TabsTrigger>)}
          </div>
        ))}
      </TabsList>
      {TOOLS.map(([key]) => <TabsContent unstyled key={key} value={key} keepMounted className="small-tools-content">
        {visited.includes(key) ? content(key) : null}
      </TabsContent>)}
    </Tabs>
  </AppModal>;
}
