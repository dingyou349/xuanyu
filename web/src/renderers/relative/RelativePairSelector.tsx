import { Button } from "@/components/ui/button";
import { forwardRef, useEffect, useImperativeHandle, useMemo, useState } from "react";
import { relativePeopleFrom, relativeSecondFields } from "../../platform/relative/pairPeople";
import { RelativePairFields } from "./RelativePairFields";

export type RelativePairSelectorHandle = { apply: () => void };

/** The two chosen records remain drafts until the user recalculates. */
export const RelativePairSelector = forwardRef<RelativePairSelectorHandle, {
  chart: { name?: string; params?: Record<string, any> };
  onRecalculate: (params: any, name?: string) => void;
  settings?: Record<string, unknown>;
  disabled?: boolean;
}>(function RelativePairSelector({ chart, onRecalculate, settings = {}, disabled = false }, ref) {
  const chartKey = JSON.stringify([chart.name, chart.params]);
  const initial = useMemo(() => relativePeopleFrom(chart.params, chart.name), [chartKey]);
  const [people, setPeople] = useState(initial);
  const [error, setError] = useState("");
  useEffect(() => { setPeople(initial); setError(""); }, [initial]);

  const apply = () => {
    if (disabled) return;
    const [a, b] = people;
    if (!a || !b) { setError("请选择两张完整命盘"); return; }
    const second = { ...relativeSecondFields(b), secondAd: b.date.startsWith("-") ? -1 : 1, secondBirth: `${b.date} ${b.time}` };
    onRecalculate({ ...settings, ...a, ad: a.date.startsWith("-") ? -1 : 1,
      birth: `${a.date} ${a.time}`, lat: a.latitude, lon: a.longitude, place: a.cityName,
      ...second, options: { ...(chart.params?.options || {}), ...(settings.options as Record<string, unknown> || {}), ...second } }, a.name);
  };
  useImperativeHandle(ref, () => ({ apply }));
  return <div className="min-w-0 flex-none p-2">
    <RelativePairFields people={people} onChoose={([a, b]) => {
      setPeople(previous => [a ?? previous[0], b ?? previous[1]]);
      setError("");
    }} action={<Button type="button" disabled={disabled} onClick={apply}>排盘</Button>} />
    {error && <p className="mt-2 text-sm text-xy-danger" role="alert">{error}</p>}
  </div>;
});
