import { useEffect, useMemo, useState, type MutableRefObject } from "react";
import { sourceSignature } from "../ai/sourceIdentity";
import type { WorkspaceChunkStatus } from "../components/WorkspaceChunk";
import type { Chart, ResultProvenance, SavedCalculation } from "../types";
import { chartWithSanshiOptions, type useAppWorkspaceUpdaters } from "./appWorkspaceUpdaters";

export function useAppDerivedAiState({
  page,
  generation,
  chart,
  provenance,
  aiUsesDirectionSource,
  reuseAiChart,
  aiSourceLaunchId,
  directionContext,
  directionRecoveryRequired,
  directionWorkspaceStatus,
  directionCurrentChart,
  updaters,
  pendingSave,
  setSaveChart,
}: {
  page: string;
  generation: number;
  chart: Chart | null;
  provenance: ResultProvenance;
  aiUsesDirectionSource: boolean;
  reuseAiChart: boolean;
  aiSourceLaunchId: number;
  directionContext: boolean;
  directionRecoveryRequired: boolean;
  directionWorkspaceStatus: WorkspaceChunkStatus;
  directionCurrentChart: Chart | null;
  updaters: ReturnType<typeof useAppWorkspaceUpdaters>;
  pendingSave: MutableRefObject<{
    chart: SavedCalculation;
    provenance: ResultProvenance;
    directionSourceSignature?: string;
  } | null>;
  setSaveChart: (v: SavedCalculation | null) => void;
}) {
  const liveAiOptions = updaters.liveSanshiOptions.current;
  const chartForAi = useMemo(() => {
    const baseChart = aiUsesDirectionSource
      ? directionCurrentChart
      : chart?.kind === "heluo" && liveAiOptions?.source === chart
        ? chartWithSanshiOptions(chart, liveAiOptions.options, liveAiOptions.workspace)
        : chart;
    if (baseChart?.kind === "guazhan") {
      const snapshot = updaters.liveLiuyaoSave.current;
      const params = snapshot?.source === baseChart ? snapshot.params : baseChart.params;
      return params ? { ...baseChart, params, recordType: "case" as const } : null;
    }
    return updaters.currentSanshiChart(baseChart);
  }, [aiUsesDirectionSource, directionCurrentChart, chart, liveAiOptions, page, updaters.caseModuleTick]);

  const directionAi = page === "ai" && aiUsesDirectionSource;
  const showAiWorkspace =
    page === "ai" &&
    (!directionAi || (!directionRecoveryRequired && directionWorkspaceStatus === "ready" && Boolean(directionCurrentChart)));
  const aiSourceSignature = directionAi && directionCurrentChart ? sourceSignature(directionCurrentChart) : undefined;
  const aiProvenance = aiUsesDirectionSource ? undefined : provenance;
  const aiInput = useMemo(
    () => ({
      generation,
      chart: chartForAi,
      provenance: aiProvenance,
      sourceSignature: aiSourceSignature,
      launchId: aiSourceLaunchId,
    }),
    [generation, chartForAi, aiProvenance, aiSourceSignature, aiSourceLaunchId],
  );
  const [lastAiInput, setLastAiInput] = useState<typeof aiInput | null>(null);
  const previousAiInput = lastAiInput?.generation === generation ? lastAiInput : null;
  const reuseAiInput = reuseAiChart && !directionAi && previousAiInput && previousAiInput.sourceSignature === undefined;
  const aiWorkspace = showAiWorkspace && !reuseAiInput ? aiInput : previousAiInput;
  if (aiWorkspace !== lastAiInput) setLastAiInput(aiWorkspace);

  const directionSaveSignature = pendingSave.current?.directionSourceSignature;
  const validSaveDraft =
    !directionSaveSignature ||
    Boolean(directionContext && directionCurrentChart && sourceSignature(directionCurrentChart) === directionSaveSignature);
  useEffect(() => {
    if (validSaveDraft) return;
    pendingSave.current = null;
    setSaveChart(null);
  }, [validSaveDraft, pendingSave, setSaveChart]);

  return {
    chartForAi,
    directionAi,
    showAiWorkspace,
    aiSourceSignature,
    aiProvenance,
    aiWorkspace,
    validSaveDraft,
  };
}
