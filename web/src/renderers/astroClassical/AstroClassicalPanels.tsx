import { useMemo } from "react";
import { classicalValueOf } from "./classicalCommon";
import { AstroThemaMundiPanel } from "./AstroThemaMundiPanel";
import { AstroDerivedHousesPanel } from "./AstroDerivedHousesPanel";
import { AstroEminencePanel } from "./AstroEminencePanel";
import { AstroKlimataPanel } from "./AstroKlimataPanel";

/**
 * 占星右栏「古典」页签的「衍化」分节（原版 AstroChartMain 古典 TabPane 底部四卡）：
 * 世界范式盘 / 派生宫·转宫 / 显赫程度 / 七气候带 —— 与 AstroInfo 古典卡片同一卡片语汇。
 *
 * 取数纪律：一律经 classicalValueOf(chartData) 规整成面板所收的 Result 形对象
 * （chart.objects / chart.houses / angles / lots / params），缺字段显式「未取数」，禁止补造。
 * 计算层全部落在 vendored 模块（见各文件来源头），面板只做呈现。
 *
 * 说明：宫主两表 / 寿命格局 / 十二分度 亦属原版古典页，但按原版分节归入「格局补充 / 寿命 / 度数」，
 * 由 renderers/deck/DeckClassicalTab.tsx 在各自分节内直接挂载；本组件只负责「衍化」分节。
 */
export function AstroClassicalPanels({ chartData }: { chartData: any }) {
  const value = useMemo(() => classicalValueOf(chartData), [chartData]);
  return (
    <div className="astro-classical-panels" aria-label="衍化面板块">
      <AstroThemaMundiPanel />
      <AstroDerivedHousesPanel value={value} />
      <AstroEminencePanel value={value} />
      <AstroKlimataPanel value={value} />
    </div>
  );
}

export default AstroClassicalPanels;