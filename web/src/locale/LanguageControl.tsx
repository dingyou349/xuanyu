import { Button } from "@/components/ui/button";
import { useState, useSyncExternalStore } from "react";
import { RadioSegmentedControl } from "../components/ui/segmented-control";
import { ToastNotice } from "../components/shared/ToastHost";
import { currentScriptMode, setScriptMode, SCRIPT_APPLIED_EVENT, type ScriptMode } from "./scriptMode.js";
import "./locale.css";

function subscribe(onChange: () => void) {
  window.addEventListener(SCRIPT_APPLIED_EVENT, onChange);
  return () => window.removeEventListener(SCRIPT_APPLIED_EVENT, onChange);
}

export function LanguageControl({ compact = false }: { compact?: boolean }) {
  const mode = useSyncExternalStore(subscribe, currentScriptMode, () => "hans" as const);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const change = async (next: ScriptMode) => {
    if (busy || next === mode) return;
    setBusy(true);
    setNotice("");
    try {
      const result = await setScriptMode(next);
      if (result.mode !== next) setNotice("语言暂未切换，请稍后重试");
      else if (!result.persisted) setNotice("本次已切换，偏好未能保存");
    } finally {
      setBusy(false);
    }
  };
  const target: ScriptMode = mode === "hans" ? "hant" : mode === "hant" ? "en" : "hans";
  const actionLabel =
    target === "hant" ? "切换为繁體" : target === "en" ? "Switch to English" : "切换为简体";
  const compactBadge = mode === "hant" ? "繁" : mode === "en" ? "EN" : "简";

  return (
    <div className={`xy-language-control${compact ? " is-compact" : ""}`} aria-busy={busy}>
      {compact ? (
        <Button variant="ghost" size="sm" aria-label={actionLabel} title={actionLabel} disabled={busy} onClick={() => void change(target)} type="button">
          <span className="xuanyu-script-keep">{compactBadge}</span>
        </Button>
      ) : (
        <>
          <span className="xy-language-label">界面语言</span>
          <div className="xuanyu-script-keep">
            <RadioSegmentedControl<ScriptMode>
              value={mode}
              ariaLabel="界面语言"
              size="sm"
              options={[
                { value: "hans", label: "简体", disabled: busy },
                { value: "hant", label: "繁體", disabled: busy },
                { value: "en", label: "English", disabled: busy },
              ]}
              onChange={next => void change(next)}
            />
          </div>
        </>
      )}
      <ToastNotice message={notice} tone="warning" onConsumed={() => setNotice("")} />
    </div>
  );
}
