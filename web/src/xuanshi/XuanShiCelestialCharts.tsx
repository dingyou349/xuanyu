import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ResultFeedback } from "@/components/ui/feedback";
import { fetchDecadeOmens, formatCount, type DecadeOmensData } from "./dataService";
import { gregYearShort } from "./xuanshiDate";
import { CanvasDynastyHeatmap } from "./charts/CanvasDynastyHeatmap";
import echarts, { type EChartsType } from "./echartsCore";

export interface CelestialSummary {
  total?: number;
  with_year?: number;
  has_crosswalk?: number;
  in_chapter?: number;
  by_dynasty?: [string, number][];
  by_omen?: [string, number][];
  by_history?: [string, number][];
  by_source?: [string, number][];
  by_decade?: [number, number][];
  matrix_omens?: string[];
  matrix_rows?: { macro: string; total: number; cells: { omen: string; n: number }[] }[];
  max_cell?: number;
  max_decade_n?: number;
}

export function CelestialHeatmap({ summary, dynasty, omen, onFilter }: {
  summary: CelestialSummary;
  dynasty: string;
  omen: string;
  onFilter: (filter: { dynasty: string; omen: string }) => void;
}) {
  const { matrix_rows: rows, matrix_omens: columns, max_cell: max = 1 } = summary;
  const hintId = useId();
  if (!rows?.length || !columns?.length) return null;
  const title = "朝代 × 天象类 热图矩阵";
  return (
    <Card as="section" className="xuanshi-cel-panel" aria-label="朝代与天象热图">
      <header className="xuanshi-cel-panel-head">
        <h2 className="xuanshi-cel-heading">{title}</h2>
        <span className="xuanshi-cel-heat-legend">
          数量少 <span aria-hidden="true" /> 多
        </span>
      </header>
      <p id={hintId} className="xuanshi-cel-note">
        合计包含全部天象类。点选表格可筛选记录。<span className="xuanshi-cel-heat-scroll-hint">横向滑动查看更多。</span>
      </p>
      <CanvasDynastyHeatmap
        rows={rows}
        columns={columns}
        maxCell={max}
        selectedDynasty={dynasty}
        selectedOmen={omen}
        onFilter={onFilter}
      />
      {/* 屏幕阅读器与键盘无障碍统一语义表代理（视觉隐藏，零绘制与合成层开销） */}
      <Table
        aria-label={title}
        aria-describedby={hintId}
        containerProps={{ className: "sr-only" }}
      >
        <TableHeader>
          <TableRow>
            <TableHead scope="col">朝代</TableHead>
            {columns.map((name) => (
              <TableHead key={name} scope="col">
                <button type="button" aria-pressed={omen === name} onClick={() => onFilter({ dynasty: "", omen: name })}>
                  {name}
                </button>
              </TableHead>
            ))}
            <TableHead scope="col">合计</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => (
            <TableRow key={row.macro}>
              <TableHead scope="row">
                <button type="button" aria-pressed={dynasty === row.macro} onClick={() => onFilter({ dynasty: row.macro, omen: "" })}>
                  {row.macro}
                </button>
              </TableHead>
              {row.cells.map((cell) => {
                const label = [row.macro, cell.omen, `${formatCount(cell.n)} 条`].join(" · ");
                return (
                  <TableCell key={cell.omen}>
                    {cell.n > 0 ? (
                      <button
                        type="button"
                        aria-label={label}
                        aria-pressed={dynasty === row.macro && omen === cell.omen}
                        onClick={() => onFilter({ dynasty: row.macro, omen: cell.omen })}
                      >
                        {formatCount(cell.n)}
                      </button>
                    ) : (
                      <span aria-label={label}>—</span>
                    )}
                  </TableCell>
                );
              })}
              <TableCell>{formatCount(row.total)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Card>
  );
}

// 三套主题各自标定的宋画低饱和矿物图表色板（定义于 xuanshi.css 的 --xs-chart-1..10）。
const CHART_TOKENS = [
  "--xs-chart-1", "--xs-chart-2", "--xs-chart-3", "--xs-chart-4", "--xs-chart-5",
  "--xs-chart-6", "--xs-chart-7", "--xs-chart-8", "--xs-chart-9", "--xs-chart-10",
] as const;

export function CelestialDecadeChart() {
  const [data, setData] = useState<DecadeOmensData | null>(null);
  const [request, setRequest] = useState(0);
  const [error, setError] = useState(false);
  const elementRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    fetchDecadeOmens()
      .then(result => { if (active) setData(result); })
      .catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [request]);

  useEffect(() => {
    const element = elementRef.current;
    if (!element || !data?.decades?.length) return;
    let chart: EChartsType | undefined;
    const applyTheme = () => {
      if (!chart) return;
      const style = getComputedStyle(element);
      const color = (token: string) => style.getPropertyValue(token).trim();
      const text = color("--xy-text-secondary");
      const border = color("--xy-border");
      const accent = color("--xy-accent");
      const palette = CHART_TOKENS.map(token => color(token)).filter(Boolean);
      chart.setOption({
        animation: false,
        color: palette.length ? palette : [accent || "currentColor"],
        tooltip: {
          trigger: "axis", axisPointer: { type: "shadow" },
          backgroundColor: color("--xy-surface-raised"), borderColor: border,
          textStyle: { color: color("--xy-text") }, confine: true,
        },
        legend: {
          type: "scroll", bottom: 0, textStyle: { color: text, fontSize: 12 },
          pageTextStyle: { color: text }, pageIconColor: accent,
        },
        grid: { left: 49, right: 12, top: 14, bottom: 42 },
        xAxis: {
          type: "category", data: data.decades.map(year => gregYearShort(year)),
          axisLabel: { color: text, fontSize: 12, hideOverlap: true },
          axisLine: { lineStyle: { color: border } },
        },
        yAxis: {
          type: "value", axisLabel: { color: text, fontSize: 12 },
          splitLine: { lineStyle: { color: border } },
        },
        series: (data.series ?? []).map(series => ({
          name: series.omen || series.name, type: "line", stack: "all", data: series.data,
          areaStyle: { opacity: 0.42 }, smooth: 0.2, symbol: "none", emphasis: { focus: "series" },
        })),
      });
    };
    const resize = () => {
      if (element.clientWidth === 0 || element.clientHeight === 0) return;
      if (chart) chart.resize();
      else {
        chart = echarts.init(element, null, { renderer: "canvas" });
        applyTheme();
      }
    };
    resize();
    const size = typeof ResizeObserver === "function" ? new ResizeObserver(resize) : null;
    size?.observe(element);
    const theme = new MutationObserver(applyTheme);
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ["data-horosa-appearance", "data-xuanyu-tone", "data-theme", "style"] });
    return () => {
      size?.disconnect();
      theme.disconnect();
      chart?.dispose();
    };
  }, [data]);

  return (
    <Card as="section" className="xuanshi-cel-panel">
      <header className="xuanshi-cel-panel-head">
        <h2 className="xuanshi-cel-heading">公历十年期 × 天象类 时序</h2>
        <span className="xuanshi-cel-note">面积表示各十年期事件数</span>
      </header>
      {error ? <ResultFeedback error="时序图载入失败" action={<Button type="button" size="sm" variant="outline"
          onClick={() => { setError(false); setRequest(value => value + 1); }}>重试</Button>} />
        : !data ? <ResultFeedback compact loading loadingText="载入天象时序…" />
        : data.decades?.length ? <div ref={elementRef} className="xuanshi-cel-area-chart" role="img" aria-label="各十年期天象记录数量堆叠图" />
        : <ResultFeedback compact empty="暂无时序数据。" />}
    </Card>
  );
}
