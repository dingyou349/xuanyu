import type { Dispatch, MutableRefObject, SetStateAction } from "react";
import { publicApi } from "../api";
import { isClientComputedKind } from "../platform/clientPanels";
import { preloadResultWorkspace } from "../resultWorkspaceLoaders";
import type { Chart, Kind, ModuleDefinition, OptionValue, ResultProvenance, SavedCalculation } from "../types";
import { techniqueCalculationErrorMessage } from "../utils/techniqueCalculationError";
import { saveRecentSynastryPair } from "./synastryRecentPair";

export interface SubmitTechniqueCalculationArgs {
  formData: FormData;
  kind: Kind;
  selectedModule: ModuleDefinition;
  options: Record<string, OptionValue>;
  effCityName: string | undefined;
  astroCalibParams: Record<string, number>;
  submittedGender: string;
  requestProfileKey: string | undefined;
  temporaryOwnerKey: string | undefined;
  activeProfileName: string;
  profileIdentity: string;
  epoch: number;
  calculateEpoch: MutableRefObject<number>;
  setCalculating: Dispatch<SetStateAction<boolean>>;
  setFormError: Dispatch<SetStateAction<string>>;
  openResult: (
    value: SavedCalculation,
    source: ResultProvenance,
    calculationProfileKey?: string,
    temporaryOwnerKey?: string,
    replaceSource?: Chart,
  ) => void;
  hasManticOptions: boolean;
}

export function submitTechniqueCalculation({
  formData,
  kind,
  selectedModule,
  options,
  effCityName,
  astroCalibParams,
  submittedGender,
  requestProfileKey,
  temporaryOwnerKey,
  activeProfileName,
  profileIdentity,
  epoch,
  calculateEpoch,
  setCalculating,
  setFormError,
  openResult,
  hasManticOptions,
}: SubmitTechniqueCalculationArgs) {
  if (isClientComputedKind(kind)) {
    const nowIso = new Date().toISOString();
    const clientChart: Chart = {
      kind,
      name: String(formData.get("name") || (selectedModule ? selectedModule.label : "排盘")),
      coreVersion: "client-interactive-1.0",
      calculatedAt: nowIso,
      params: {
        date: String(formData.get("date") || nowIso.slice(0, 10)),
        time:
          String(formData.get("time")).length === 5
            ? `${formData.get("time")}:00`
            : String(formData.get("time") || "12:00:00"),
        zone: String(formData.get("zone") || "+08:00"),
        gender: submittedGender,
        latitude: Number(formData.get("latitude") || 39.9),
        longitude: Number(formData.get("longitude") || 116.4),
        cityName: effCityName,
        place: effCityName,
        ...astroCalibParams,
        ...(selectedModule?.optionFields?.length ? { options } : {}),
      },
      result: {},
    };
    setCalculating(false);
    openResult(clientChart, { origin: "anonymous" }, requestProfileKey, temporaryOwnerKey);
    return;
  }

  const requestParams = {
    date: formData.get("date"),
    time: String(formData.get("time")).length === 5 ? `${formData.get("time")}:00` : formData.get("time"),
    zone: formData.get("zone"),
    latitude: Number(formData.get("latitude")),
    longitude: Number(formData.get("longitude")),
    cityName: effCityName,
    place: effCityName,
    gender: submittedGender,
    ...astroCalibParams,
    ...(hasManticOptions || selectedModule.optionFields.length ? { options } : {}),
  };
  preloadResultWorkspace(kind);
  publicApi<Chart>("/charts/calculate", "POST", { kind, name: formData.get("name"), params: requestParams })
    .then(async (data) => {
      if (epoch !== calculateEpoch.current) return;
      const computed =
        kind === "bazi"
          ? (await import("../platform/bazi/baziChartEnrich")).enrichBaziChart(data, requestParams)
          : data;
      if (epoch !== calculateEpoch.current) return;
      const pairLabels =
        kind === "synastry" || kind === "composite"
          ? {
              name: String(formData.get("name") ?? ""),
              secondName: String(formData.get("option.secondName") ?? ""),
              secondCityName: String(formData.get("option.secondCityName") ?? ""),
            }
          : {};
      const chartWithLocation = {
        ...computed,
        params: { ...computed.params, cityName: effCityName, place: effCityName, ...pairLabels },
      };
      if (kind === "synastry") {
        saveRecentSynastryPair(
          profileIdentity,
          chartWithLocation.name || activeProfileName,
          chartWithLocation.params as Record<string, unknown>,
        );
      }
      openResult(chartWithLocation, { origin: "anonymous" }, requestProfileKey, temporaryOwnerKey);
    })
    .catch((error) => {
      if (epoch === calculateEpoch.current) {
        setFormError(techniqueCalculationErrorMessage(error, kind, selectedModule.label));
      }
    })
    .finally(() => {
      if (epoch === calculateEpoch.current) setCalculating(false);
    });
}
