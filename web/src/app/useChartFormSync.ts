import { useEffect, type Dispatch, type SetStateAction } from "react";
import type { Chart } from "../types";

export function useChartFormSync(
  chart: Chart | null,
  setFormDraft: Dispatch<SetStateAction<Record<string, string>>>,
) {
  useEffect(() => {
    if (!chart) return;
    const params = (chart.params ?? {}) as unknown as Record<string, unknown>;
    const form = document.querySelector("#xy-technique-form") as HTMLFormElement | null;
    if (form?.dataset.techniqueKind && form.dataset.techniqueKind !== chart.kind) return;
    const draft: Record<string, string> = {};
    const setField = (name: string, value: unknown) => {
      if (value === undefined || value === null || value === "") return;
      const text = String(value);
      draft[name] = text;
      const field = form?.elements.namedItem(name) as HTMLInputElement | null;
      if (field) field.value = text;
    };
    setField("date", params.date);
    setField("time", params.time);
    setField("zone", params.zone);
    setField("latitude", params.latitude);
    setField("longitude", params.longitude);
    setField("gender", params.gender);
    setField("cityName", params.cityName ?? params.place);
    setField("place", params.place ?? params.cityName);
    if (chart.kind === "synastry" || chart.kind === "composite") {
      setField("name", params.name ?? chart.name);
      const pairOptions = chart.params.options ?? {};
      for (const [key, value] of Object.entries(pairOptions)) setField(`option.${key}`, value);
      draft["option.secondName"] = String(params.secondName ?? pairOptions.secondName ?? "");
      draft["option.secondCityName"] = String(params.secondCityName ?? pairOptions.secondCityName ?? "");
    }
    if (Object.keys(draft).length) setFormDraft((previous) => ({ ...previous, ...draft }));
  }, [chart, setFormDraft]);
}
