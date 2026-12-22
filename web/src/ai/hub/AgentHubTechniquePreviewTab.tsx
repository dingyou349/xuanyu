import type { ReactNode } from "react";
import type { Chart } from "../../types";
import type { AiLocalMaterial, AiWorkspaceBundle } from "../aiWorkspaceStore";
import type { AiTechniqueMountSettingsTarget } from "../AiTechniqueMountSettingsDrawer";
import { AiTechniqueContextPreview, type TechniquePreviewLayer } from "../AiTechniqueSelector";
import { AgentHubMountRefsSection } from "./AgentHubMountRefsSection";

export interface AgentHubTechniquePreviewTabProps {
  effectiveSelf: Chart | null;
  effectivePartner: Chart | null;
  selectedTechniques: string[];
  techniqueContext: { summary: string; fullText: string; sourceText?: string };
  previewLayers: TechniquePreviewLayer[];
  previewLoading?: boolean;
  sourceLoading?: boolean;
  materials?: AiLocalMaterial[];
  bundles?: AiWorkspaceBundle[];
  selectedRefs?: Set<string>;
  missingRefs?: string[];
  sessionSystemPrompt?: string;
  onChangeRefs?: (ids: string[]) => void;
  onChangeSessionPrompt?: (text: string) => void;
  onBlurSessionPrompt?: () => void;
  onOpenLibrary?: () => void;
  onRetryPreview: () => void;
  onOpenTechniqueSettings: (target: AiTechniqueMountSettingsTarget) => void;
  sendPreviewNode?: ReactNode;
}

export function AgentHubTechniquePreviewTab({
  effectiveSelf,
  effectivePartner,
  selectedTechniques,
  techniqueContext,
  previewLayers,
  previewLoading,
  sourceLoading,
  materials = [],
  bundles = [],
  selectedRefs,
  missingRefs = [],
  sessionSystemPrompt = "",
  onChangeRefs,
  onChangeSessionPrompt,
  onBlurSessionPrompt,
  onOpenLibrary,
  onRetryPreview,
  onOpenTechniqueSettings,
  sendPreviewNode,
}: AgentHubTechniquePreviewTabProps) {
  return (
    <div className="xy-tech-dlg-panel">
      {onChangeRefs && onChangeSessionPrompt && onBlurSessionPrompt && onOpenLibrary && (
        <section className="xy-tech-dlg-block" aria-label="命主实况与参考资料">
          <AgentHubMountRefsSection
            effectiveSelf={effectiveSelf}
            effectivePartner={effectivePartner}
            materials={materials}
            bundles={bundles}
            selectedRefs={selectedRefs ?? new Set<string>()}
            missingRefs={missingRefs}
            sessionSystemPrompt={sessionSystemPrompt}
            disabled={Boolean(sourceLoading)}
            onChangeRefs={onChangeRefs}
            onChangePrompt={onChangeSessionPrompt}
            onBlurPrompt={onBlurSessionPrompt}
            onOpenLibrary={onOpenLibrary}
          />
        </section>
      )}

      <section className="xy-tech-dlg-block" aria-label="实算依据预览区">
        <p className="xy-tech-dlg-sec-hint">
          各技法实算正文默认折叠，点击任意条目即可展开核对，或点右侧齿轮精简纳入分段。
        </p>
        <AiTechniqueContextPreview
          techniqueContext={techniqueContext}
          currentChart={effectiveSelf}
          selectedTechniques={selectedTechniques}
          previewLayers={previewLayers}
          previewSourceText={
            "sourceText" in techniqueContext && typeof techniqueContext.sourceText === "string"
              ? techniqueContext.sourceText
              : techniqueContext.fullText
          }
          previewEnabled
          previewLoading={previewLoading}
          sourceLoading={sourceLoading}
          defaultCollapsed
          onRetryPreview={onRetryPreview}
          onOpenTechniqueSettings={onOpenTechniqueSettings}
        />
      </section>

      {sendPreviewNode && <section className="xy-tech-dlg-block">{sendPreviewNode}</section>}
    </div>
  );
}
