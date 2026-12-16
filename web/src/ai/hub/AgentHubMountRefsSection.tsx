import { useEffect, useState } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import type { Chart } from "../../types";
import type { AiLocalMaterial, AiWorkspaceBundle } from "../aiWorkspaceStore";
import { AiMountReferences } from "../AiMountReferences";
import {
  SUBJECT_FACTS_EVENT,
  buildSubjectFacts,
  isSubjectFactsEnabled,
  setSubjectFactsEnabled,
  subjectFactsKey,
} from "../subjectFacts";

export interface AgentHubMountRefsSectionProps {
  effectiveSelf: Chart | null;
  effectivePartner: Chart | null;
  materials: AiLocalMaterial[];
  bundles: AiWorkspaceBundle[];
  selectedRefs: Set<string>;
  missingRefs: string[];
  sessionSystemPrompt: string;
  disabled: boolean;
  onChangeRefs: (ids: string[]) => void;
  onChangePrompt: (text: string) => void;
  onBlurPrompt: () => void;
  onOpenLibrary: () => void;
}

export function AgentHubMountRefsSection({
  effectiveSelf,
  effectivePartner,
  materials,
  bundles,
  selectedRefs,
  missingRefs,
  sessionSystemPrompt,
  disabled,
  onChangeRefs,
  onChangePrompt,
  onBlurPrompt,
  onOpenLibrary,
}: AgentHubMountRefsSectionProps) {
  const [, setFactsTick] = useState(0);

  useEffect(() => {
    const bump = () => setFactsTick((n) => n + 1);
    window.addEventListener(SUBJECT_FACTS_EVENT, bump);
    return () => window.removeEventListener(SUBJECT_FACTS_EVENT, bump);
  }, []);

  const renderFactsToggle = (chart: Chart | null, role: "本人" | "对方") => {
    if (!chart || chart.recordType === "case" || !subjectFactsKey(chart)) return null;
    const enabled = isSubjectFactsEnabled(chart);
    const facts = buildSubjectFacts(chart);
    return (
      <div
        key={role}
        className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-xy-hairline bg-xy-surface px-2.5 py-1.5 text-xs"
        data-testid={`subject-facts-${role}`}
      >
        <label className="flex cursor-pointer items-center gap-2 font-medium text-xy-text">
          <Checkbox
            aria-label={`发送命主实况：${role}`}
            checked={enabled}
            disabled={disabled}
            onCheckedChange={(checked) => setSubjectFactsEnabled(chart, Boolean(checked))}
          />
          <span>发送命主实况：{role}（{chart.name || role}）</span>
        </label>
        <span className="text-xy-text-secondary">
          {facts.count > 0 ? `已填 ${facts.count} 项${enabled ? " · 本轮附带" : " · 默认不发"}` : "暂无实况记录"}
        </span>
      </div>
    );
  };

  return (
    <div className="flex flex-col gap-3">
      {(effectiveSelf || effectivePartner) && (
        <div className="flex flex-col gap-1.5" role="group" aria-label="命主实况附带开关">
          {renderFactsToggle(effectiveSelf, "本人")}
          {renderFactsToggle(effectivePartner, "对方")}
        </div>
      )}

      <AiMountReferences
        materials={materials}
        bundles={bundles}
        selected={selectedRefs}
        prompt={sessionSystemPrompt}
        disabled={disabled}
        missing={missingRefs}
        onChange={onChangeRefs}
        onPromptChange={onChangePrompt}
        onPromptBlur={onBlurPrompt}
        onOpenLibrary={onOpenLibrary}
      />
    </div>
  );
}
