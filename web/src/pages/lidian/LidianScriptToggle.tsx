import { useState, useSyncExternalStore } from "react";
import { SegmentedControl, type SegmentedOption } from "@/components/ui/segmented-control";
import { saveDianjiState } from "../../dianji/dianjiState";
import {
  currentScriptMode,
  SCRIPT_APPLIED_EVENT,
  setScriptMode,
  type ScriptMode,
} from "../../locale/scriptMode.js";

function subscribeScriptMode(onChange: () => void) {
  if (typeof window === "undefined") return () => {};
  window.addEventListener(SCRIPT_APPLIED_EVENT, onChange);
  return () => window.removeEventListener(SCRIPT_APPLIED_EVENT, onChange);
}

export function useGlobalScriptMode(): ScriptMode {
  return useSyncExternalStore(subscribeScriptMode, currentScriptMode, () => "hans" as const);
}

const SCRIPT_OPTIONS: readonly SegmentedOption<ScriptMode>[] = [
  { value: "hans", label: "简体" },
  { value: "hant", label: "繁體" },
  { value: "en", label: "English" },
];

export interface LidianScriptToggleProps {
  className?: string;
}

/**
 * Compact Simplified / Traditional switcher for the Lidian masthead.
 * Defaults to Simplified Chinese (`hans`) and keeps Dianji's display script in sync.
 */
export function LidianScriptToggle({ className = "" }: LidianScriptToggleProps) {
  const mode = useGlobalScriptMode();
  const [busy, setBusy] = useState(false);

  const handleChange = async (next: ScriptMode) => {
    if (busy || next === mode) return;
    setBusy(true);
    try {
      const result = await setScriptMode(next);
      if (result.mode === next) {
        saveDianjiState({ scriptDisplay: next === "hant" ? "hant" : "hans" });
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className={`xy-lidian-script-toggle xuanyu-script-keep ${className}`.trim()}
      aria-busy={busy}
    >
      <span className="xy-lidian-script-label">字形</span>
      <SegmentedControl<ScriptMode>
        ariaLabel="界面语言切换"
        size="xs"
        value={mode}
        onValueChange={(next) => void handleChange(next)}
        options={SCRIPT_OPTIONS.map((opt) => ({ ...opt, disabled: busy }))}
      />
    </div>
  );
}
