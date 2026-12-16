import { Button } from "@/components/ui/button";
import { forwardRef, useEffect, useImperativeHandle, useMemo, useState } from "react";
import { relativePeopleFrom, relativeSecondFields, type RelativePeople } from "../../platform/relative/pairPeople";
import { asRecord } from "../astro/astroTypes";
import { RelativePairFields } from "./RelativePairFields";

export type RelativePairSelectorHandle = { apply: () => void; swap: () => void };

export interface RelativePairDraftState {
  people: RelativePeople;
  error: string;
  canSwap: boolean;
  isDirty: boolean;
  disabled: boolean;
  choose: (changes: RelativePeople) => void;
  apply: () => void;
  swap: (immediate?: boolean) => void;
}

/** Shared draft-pair state hook so CommandBar and Settings drawer stay synced without portals. */
export function useRelativePairDraft({
  chart,
  onRecalculate,
  settings = {},
  disabled = false,
}: {
  chart: { name?: string; params?: Record<string, unknown> };
  onRecalculate?: (params: Record<string, unknown>, name?: string) => void;
  settings?: Record<string, unknown>;
  disabled?: boolean;
}): RelativePairDraftState {
  const chartKey = JSON.stringify([chart.name, chart.params]);
  const initial = useMemo(() => relativePeopleFrom(chart.params, chart.name), [chartKey]);
  const [people, setPeople] = useState(initial);
  const [error, setError] = useState("");
  useEffect(() => { setPeople(initial); setError(""); }, [initial]);

  const commit = (pair: RelativePeople) => {
    if (disabled || !onRecalculate) return;
    const [a, b] = pair;
    if (!a || !b) { setError("请选择两张完整命盘"); return; }
    const second = { ...relativeSecondFields(b), secondAd: b.date.startsWith("-") ? -1 : 1, secondBirth: `${b.date} ${b.time}` };
    onRecalculate({
      ...settings, ...a, ad: a.date.startsWith("-") ? -1 : 1,
      birth: `${a.date} ${a.time}`, lat: a.latitude, lon: a.longitude, place: a.cityName,
      ...second,
      options: { ...asRecord(chart.params?.options), ...asRecord(settings.options), ...second },
    }, a.name);
  };

  const apply = () => commit(people);
  const swap = (immediate = false) => {
    if (disabled || !people[0] || !people[1]) return;
    const swapped: RelativePeople = [people[1], people[0]];
    setPeople(swapped);
    setError("");
    if (immediate) commit(swapped);
  };
  const choose = ([a, b]: RelativePeople) => {
    setPeople((previous) => [a ?? previous[0], b ?? previous[1]]);
    setError("");
  };
  const canSwap = !disabled && Boolean(people[0] && people[1]);
  const isDirty = Boolean(
    people[0] && people[1] && (
      JSON.stringify(people[0]) !== JSON.stringify(initial[0]) ||
      JSON.stringify(people[1]) !== JSON.stringify(initial[1])
    ),
  );

  return { people, error, canSwap, isDirty, disabled, choose, apply, swap };
}

export function RelativePairSelectorView({
  draft,
  compact = false,
}: {
  draft: RelativePairDraftState;
  compact?: boolean;
}) {
  return <div className={compact ? "relative-pair-selector-compact" : "min-w-0 flex-none p-2"}>
    <RelativePairFields
      people={draft.people}
      compact={compact}
      onSwap={() => draft.swap(compact)}
      swapDisabled={!draft.canSwap}
      onChoose={draft.choose}
      action={
        !compact || draft.isDirty ? (
          <Button
            type="button"
            size={compact ? "sm" : undefined}
            variant="default"
            disabled={draft.disabled}
            onClick={draft.apply}
          >
            排盘
          </Button>
        ) : undefined
      }
    />
    {draft.error && <p className="mt-2 text-sm text-xy-danger" role="alert">{draft.error}</p>}
  </div>;
}

/** The two chosen records remain drafts until the user recalculates. */
export const RelativePairSelector = forwardRef<RelativePairSelectorHandle, {
  chart: { name?: string; params?: Record<string, unknown> };
  onRecalculate: (params: Record<string, unknown>, name?: string) => void;
  settings?: Record<string, unknown>;
  disabled?: boolean;
  compact?: boolean;
}>(function RelativePairSelector({ chart, onRecalculate, settings = {}, disabled = false, compact = false }, ref) {
  const draft = useRelativePairDraft({ chart, onRecalculate, settings, disabled });
  useImperativeHandle(ref, () => ({ apply: draft.apply, swap: () => draft.swap(compact) }));
  return <RelativePairSelectorView draft={draft} compact={compact} />;
});
