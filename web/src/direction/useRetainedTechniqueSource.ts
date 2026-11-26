import {useRef} from 'react';

/** Keep a visited technique's source stable until the technique is active again. */
export function useRetainedTechniqueSource<TChart, TParams>(
  active: boolean,
  chart: TChart | null | undefined,
  chartParams: TParams,
) {
  const retained = useRef<{chart: TChart; chartParams: TParams} | null>(null);
  if (active && chart) {
    retained.current = {chart, chartParams};
  }
  return {
    source: retained.current,
    sourceValid: !!chart && chart === retained.current?.chart,
  };
}
