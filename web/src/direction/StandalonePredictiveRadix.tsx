import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Button } from "../components/ui/button";
import { TechniqueSkeleton } from "../components/workbench/TechniqueSkeleton";
import { calculateChartNative } from "../platform/tauriBridge";
import { object } from "../utils/resultValue";
import type { Chart } from "../types";

function hasNatalWheel(payload: unknown): boolean {
  const chart = object(object(payload).chart);
  return Array.isArray(chart.objects) && chart.objects.length > 0 &&
    Array.isArray(chart.houses) && chart.houses.length === 12;
}

export function StandalonePredictiveRadix({ source, children }: {
  source: Chart;
  children: (radix: Chart) => ReactNode;
}) {
  const embedded = useMemo(() => {
    const natal = object(source.result).natalChart;
    if (hasNatalWheel(natal)) return { ...source, result: natal };
    if (hasNatalWheel(source.result)) return source;
    return null;
  }, [source]);
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<{ source: Chart; attempt: number; radix?: Chart; error?: string } | null>(null);
  useEffect(() => {
    if (embedded) return;
    let current = true;
    const { targetDate, targetTime, targetZone, targetLatitude, targetLongitude, arcSource, ...options } = source.params.options ?? {};
    const params = { ...source.params, options };
    calculateChartNative<Chart>({ kind: "astrology", name: source.name, params, fullAstrology: true }).then(chart => {
      if (!hasNatalWheel(chart?.result)) throw Error("尚未取得完整的本命星体与宫位结果。");
      if (current) setState({ source, attempt, radix: { ...source, result: chart.result } });
    }).catch(error => {
      if (current) setState({ source, attempt, error: error instanceof Error ? error.message : String(error) });
    });
    return () => { current = false; };
  }, [source, embedded, attempt]);

  const settled = state?.source === source && state.attempt === attempt ? state : null;
  const radix = embedded ?? settled?.radix;
  if (radix) return children(radix);
  if (settled?.error) return <div>
    <p role="alert">暂未完成本命盘计算，需要真实本命结果：{settled.error}</p>
    <Button type="button" onClick={() => setAttempt(value => value + 1)}>重试本命计算</Button>
  </div>;
  return <TechniqueSkeleton layout="wheel" scope="stage" label="本命星盘" action="计算" />;
}
