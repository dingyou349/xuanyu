import { useRef, type MutableRefObject } from "react";
import { sourceSignature } from "../ai/sourceIdentity";
import { DIRECTION_TECHNIQUES } from "../direction/directionConstants";
import type { AiExportFormat } from "../platform/aiExport";
import type { Chart, Kind } from "../types";
import type { TechniqueMenuItem, TechniqueSubtab } from "../design/techniqueMenu";

export interface AppAiExportDeps {
  canExportCurrent: boolean;
  directionContext: boolean;
  directionTab: string;
  directionCurrentChart: Chart | null;
  directionProfileName: string;
  activeProfileName: string;
  page: string;
  step: string;
  kind: Kind;
  chart: Chart | null;
  aiExportChart: Chart | null;
  activeMenu?: TechniqueMenuItem;
  activeSubtab?: TechniqueSubtab;
  routeEpoch: MutableRefObject<number>;
  resolveCurrentSanshiChart: (source: Chart | null) => Promise<Chart | null>;
  setNotice: (message: string) => void;
}

export function useAppAiExport(deps: AppAiExportDeps) {
  const {
    canExportCurrent,
    directionContext,
    directionTab,
    directionCurrentChart,
    directionProfileName,
    activeProfileName,
    page,
    step,
    kind,
    chart,
    aiExportChart,
    activeMenu,
    activeSubtab,
    routeEpoch,
    resolveCurrentSanshiChart,
    setNotice,
  } = deps;

  const exportIdentity = `${routeEpoch.current}:${page}:${step}:${activeMenu?.id}:${activeSubtab?.id}:${sourceSignature(
    directionContext ? directionCurrentChart : aiExportChart,
  )}`;
  const latestExportIdentity = useRef(exportIdentity);
  latestExportIdentity.current = exportIdentity;

  async function preparedExportDocument() {
    const identity = exportIdentity;
    if (!directionContext && page === "chart" && activeMenu?.id === "auxchart" && activeSubtab?.id === "relocation") {
      setNotice("正在准备重定位盘完整资料…");
      try {
        const { prepareTechniqueSnapshot } = await import("../ai/prepareTechniqueSnapshot");
        await prepareTechniqueSnapshot("relocation", sourceSignature(chart));
      } catch (error) {
        if (latestExportIdentity.current === identity) {
          setNotice(error instanceof Error ? error.message : "重定位盘资料准备失败，请重试");
        }
        return null;
      }
    }
    const aiExportMod = await import("../platform/aiExport");
    const resolvedChart = directionContext
      ? directionCurrentChart
      : page === "ai"
        ? aiExportChart
        : await resolveCurrentSanshiChart(chart);
    if (latestExportIdentity.current !== identity) return null;
    const fromDirection = directionContext;
    const technique = DIRECTION_TECHNIQUES.find((item) => item.key === directionTab);
    const auxiliary =
      !fromDirection && page === "chart" && activeMenu?.id === "auxchart"
        ? aiExportMod.buildAuxiliaryExportDocument({ subtab: activeSubtab, chart, profileName: activeProfileName })
        : null;
    const resolvedExportKind = fromDirection
      ? (directionTab === "progressions" ? "prog" : directionTab)
      : page === "ai"
        ? (aiExportChart?.kind ?? kind)
        : (activeMenu?.id === "zeri" || activeMenu?.id === "calendar") && activeSubtab?.id
          ? activeSubtab.id
          : kind;
    const doc = auxiliary ?? aiExportMod.buildAiExportDocument({
      kind: resolvedExportKind,
      menuId: fromDirection ? "direction" : page === "chart" ? activeMenu?.id : undefined,
      subtabId: fromDirection ? undefined : page === "chart" ? activeSubtab?.id : undefined,
      chart: resolvedChart,
      profileName: fromDirection ? directionProfileName : activeProfileName,
      ...(fromDirection
        ? { requireMatchingChart: true, label: technique?.name ?? "星运" }
        : (activeMenu?.id === "zeri" || activeMenu?.id === "calendar") && activeSubtab?.label
          ? { label: activeSubtab.label }
          : {}),
    });
    return { doc, aiExportMod };
  }

  async function copyAiExport() {
    if (!canExportCurrent) return;
    const prepared = await preparedExportDocument();
    if (!prepared) return;
    const ok = await prepared.aiExportMod.copyAiExportText(prepared.doc.text);
    setNotice(ok ? "已复制判读文本到剪贴板" : "复制失败：浏览器未授权剪贴板，请改用「导出 TXT」");
  }

  async function exportAi(format: AiExportFormat) {
    if (!canExportCurrent) return;
    const prepared = await preparedExportDocument();
    if (!prepared) return;
    const delivery = await prepared.aiExportMod.exportAiDocument(prepared.doc, format);
    const label = format === "word" ? "Word（.docx）" : format.toUpperCase();
    const hint = prepared.doc.hasSnapshot ? "" : "（该技法暂无排盘解读文稿，正文只含命盘参数）";
    setNotice(
      delivery === "print"
        ? "未能直接生成 PDF，已打开打印视图；请选择“另存为 PDF”" + hint
        : delivery === "download"
          ? "已生成 " + label + hint
          : "导出失败：请检查浏览器下载和弹窗权限后重试",
    );
  }

  return { copyAiExport, exportAi };
}
