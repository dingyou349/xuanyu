/**
 * 宿盘盘面宿主 —— 移动端外壳（非原版代码）。
 *
 * 盘面**绘制**全部由随包的原版类完成（与原版 SuZhanChart.js 同一调用序列：
 * new SZChart(svgid, null, fields, tooltipId) → 设 chartDisp/planetDisp/chart → draw()），
 * 本文件只负责：① React 侧 SVG 生命周期；② 把用户的盘型/外盘型写进原版全局
 * SZConst.SZChart（原版由 SuZhanInput 写入）；③ 给出显式布局尺寸。
 *
 * 工具提示层不移植：原版 setupToolTip/genTooltip 在 divTooltip=null 时整体早退，
 * 故传 null —— 不伪造任何提示内容（见 ./helper.js 头注）。
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import SZChart from "../../platform/suzhan/SZChart.js";
import * as SZConst from "../../platform/suzhan/SZConst.js";
import { SUZHAN_TRADITION_OBJECTS } from "../../platform/suzhan/adapters";
import { randomStr } from "../../platform/suzhan/helper.js";
import { currentAppearance, syncChartPalette } from "../../platform/acg/appearance.js";
import { watchChartAppearance } from "../../platform/acg/chartDrawGuard.js";

export interface SuzhanBoardProps {
  /** 盘对象：{fixedStarSu28, objects, houses, nongli?, aspects?, lots?} */
  chart: unknown;
  /** 原版字段包（见 fieldsAdapter.buildSuzhanFields） */
  fields: unknown;
  /** 外盘型 0..7（SZConst.SZChart_*） */
  szchart: number;
  /** 盘型 0=圆 1=方 */
  szshape: number;
  /** 原版 chartDisplay 数值数组（累加成 flags，与 SuZhanChart.drawChart 同式） */
  chartDisplay?: number[];
  planetDisplay?: string[] | null;
  /** 显式边长（布局 px） */
  size: number;
  /** Lay out at the requested size before fitting the SVG into a narrow view. */
  fixedDrawSize?: boolean;
  className?: string;
}

const SVG_NS = "http://www.w3.org/2000/svg";

/**
 * 让原版 SZChart.draw() 的 `svgdom.clientWidth/clientHeight` 读到外壳已设定的尺寸。
 * 真实浏览器/WebView 里显式 width/height 的 svg 本就返回该值；jsdom 等无布局测量的宿主
 * 返回 0 —— 此处按**已设属性**补齐，绝不取 SZChart 内部的 740 兜底去冒充真实盘面尺寸。
 */
function ensureMeasurable(el: Element, width: number, height: number): void {
  try {
    if (!(el as HTMLElement).clientWidth) {
      Object.defineProperty(el, "clientWidth", { value: width, configurable: true });
    }
    if (!(el as HTMLElement).clientHeight) {
      Object.defineProperty(el, "clientHeight", { value: height, configurable: true });
    }
  } catch {
    /* 宿主对象不可扩展：交由 SZChart.draw() 的既有 0 尺寸守卫早退 */
  }
}

export function SuzhanBoard({
  chart,
  fields,
  szchart,
  szshape,
  chartDisplay,
  planetDisplay,
  size,
  fixedDrawSize = false,
  className = "",
}: SuzhanBoardProps): ReactNode {
  const [svgId] = useState(() => `suzhan-svg-${randomStr(8)}`);
  const svgRef = useRef<SVGSVGElement>(null);
  const px = Math.max(120, Math.floor(Number(size) || 0));
  const flags = (chartDisplay || []).reduce((acc, v) => acc + Number(v || 0), 0);
  const dispKey = JSON.stringify(planetDisplay || null);

  useEffect(() => {
    if (!chart) {
      return undefined;
    }
    const svgdom = svgRef.current;
    if (!svgdom) {
      return undefined;
    }
    svgdom.setAttribute("width", String(px));
    svgdom.setAttribute("height", String(px));
    ensureMeasurable(svgdom, px, px);
    const SZChartCtor = SZChart as unknown as new (
      svgId: string,
      chart: unknown,
      fields: unknown,
      tooltipId: string | null,
    ) => {
      chartDisp: number;
      planetDisp: Set<string>;
      fields: unknown;
      chart: unknown;
      draw: () => void;
    };
    const szchartObj = new SZChartCtor(svgId, null, fields, null);
    szchartObj.chartDisp = flags;
    // 空选择与分布表一致：按原版传统星曜集显示；圆盘相位绘制也需要 Set。
    szchartObj.planetDisp = new Set(planetDisplay?.length ? planetDisplay : SUZHAN_TRADITION_OBJECTS);
    szchartObj.fields = fields;
    szchartObj.chart = chart;
    const draw = () => {
      // 全局分派值可能被其他宿盘改写；每次重画都恢复本盘的设置。
      SZConst.SZChart.chart = Number(szchart);
      SZConst.SZChart.shape = Number(szshape);
      const svg = svgdom;
      const previous = {
        width: svg.style.width,
        height: svg.style.height,
        minWidth: svg.style.minWidth,
        minHeight: svg.style.minHeight,
        maxWidth: svg.style.maxWidth,
        maxHeight: svg.style.maxHeight,
        flexShrink: svg.style.flexShrink,
      };
      if (fixedDrawSize) {
        svg.style.width = `${px}px`;
        svg.style.height = `${px}px`;
        svg.style.minWidth = `${px}px`;
        svg.style.minHeight = `${px}px`;
        svg.style.maxWidth = "none";
        svg.style.maxHeight = "none";
        svg.style.flexShrink = "0";
      }
      try {
        szchartObj.draw();
        svgdom.setAttribute("viewBox", `0 0 ${svgdom.clientWidth} ${svgdom.clientHeight}`);
      } finally {
        if (fixedDrawSize) {
          svg.style.width = previous.width;
          svg.style.height = previous.height;
          svg.style.minWidth = previous.minWidth;
          svg.style.minHeight = previous.minHeight;
          svg.style.maxWidth = previous.maxWidth;
          svg.style.maxHeight = previous.maxHeight;
          svg.style.flexShrink = previous.flexShrink;
        }
      }
    };
    syncChartPalette(currentAppearance());
    draw();
    const detachAppearance = watchChartAppearance(draw);
    return () => {
      detachAppearance();
      svgdom.replaceChildren();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chart, fields, px, flags, dispKey, szchart, szshape, svgId, fixedDrawSize]);

  return (
    <div className={`suzhan-board-host ${className}`.trim()}>
      <svg
        ref={svgRef}
        id={svgId}
        className="suzhan-board-svg"
        width={px}
        height={px}
        viewBox={`0 0 ${px} ${px}`}
        xmlns={SVG_NS}
        role="img"
        aria-label="宿盘（二十八宿宿占盘）"
        style={{ display: "block", maxWidth: "100%" }}
      />
    </div>
  );
}
