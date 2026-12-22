import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { BookOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DIANJI_TYPOGRAPHY_PRESETS,
  loadDianjiState,
  saveDianjiState,
  type DianjiScriptDisplay,
  type DianjiUiState,
} from "../dianji/dianjiState";
import {
  CLASSICAL_GLOBALS_EVENT,
  getClassicalChartGlobals,
  setClassicalChartGlobal,
} from "../renderers/astroClassical/classicalChartGlobals.js";
import { DIANJI_STATE_CHANGED_EVENT } from "./settingsEvents";

const SUNRISE_MODE_OPTIONS = [
  { value: "center", label: "日心（不计折射）" },
  { value: "apparent", label: "视日出（含折射）" },
] as const;

const PLANETARY_HOUR_OPTIONS = [
  { value: "sunrise", label: "日出起算" },
  { value: "unequal", label: "昼夜不等时" },
  { value: "equal24", label: "廿四时等分" },
] as const;

const DIANJI_SCRIPT_ITEMS: readonly { value: DianjiScriptDisplay; label: string }[] = [
  { value: "hans", label: "简体" },
  { value: "hant", label: "繁体" },
  { value: "original", label: "古籍原字" },
];

function subscribeClassical(onChange: () => void) {
  window.addEventListener(CLASSICAL_GLOBALS_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(CLASSICAL_GLOBALS_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

function readClassicalSnapshot(): string {
  const g = getClassicalChartGlobals();
  return `${g.sunriseMode ?? "center"}|${g.planetaryHourMethod ?? "sunrise"}`;
}

export function resetClassicalSharedDefaults(): void {
  setClassicalChartGlobal("sunriseMode", "center");
  setClassicalChartGlobal("planetaryHourMethod", "sunrise");
}

export function SettingsChartExtras({ open = true }: { open?: boolean }) {
  const [dianjiState, setDianjiState] = useState<DianjiUiState>(() => loadDianjiState());
  const classicalPair = useSyncExternalStore(subscribeClassical, readClassicalSnapshot, () => "center|sunrise");
  const [sunriseMode, planetaryHourMethod] = classicalPair.split("|");

  useEffect(() => {
    if (open) setDianjiState(loadDianjiState());
  }, [open]);

  useEffect(() => {
    const syncDianji = () => setDianjiState(loadDianjiState());
    window.addEventListener(DIANJI_STATE_CHANGED_EVENT, syncDianji);
    return () => window.removeEventListener(DIANJI_STATE_CHANGED_EVENT, syncDianji);
  }, []);

  const commitDianji = useCallback((patch: Partial<DianjiUiState>) => {
    setDianjiState(saveDianjiState(patch));
  }, []);

  return (
    <>
      <section className="xy-cgpt-row xy-cgpt-row-stack" aria-label="古占与七政共享天象口径">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="xy-cgpt-row-label">古占与七政共享口径</span>
          <span className="xy-cgpt-scope-badge">作用于西洋古占 · 七政四余</span>
        </div>
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-xy-text-secondary">日出 / 日没口径</span>
            <div className="xy-cgpt-seg-group" role="group" aria-label="日出日没口径">
              {SUNRISE_MODE_OPTIONS.map((opt) => (
                <Button
                  key={opt.value}
                  unstyled
                  type="button"
                  className={`xy-cgpt-seg-btn${sunriseMode === opt.value ? " is-active" : ""}`}
                  aria-pressed={sunriseMode === opt.value}
                  onClick={() => setClassicalChartGlobal("sunriseMode", opt.value)}
                >
                  {opt.label}
                </Button>
              ))}
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-xy-text-secondary">行星时制式</span>
            <div className="xy-cgpt-seg-group" role="group" aria-label="行星时制式">
              {PLANETARY_HOUR_OPTIONS.map((opt) => (
                <Button
                  key={opt.value}
                  unstyled
                  type="button"
                  className={`xy-cgpt-seg-btn${planetaryHourMethod === opt.value ? " is-active" : ""}`}
                  aria-pressed={planetaryHourMethod === opt.value}
                  onClick={() => setClassicalChartGlobal("planetaryHourMethod", opt.value)}
                >
                  {opt.label}
                </Button>
              ))}
            </div>
          </div>
        </div>
        <p className="xy-cgpt-row-hint">
          同步作用于七政日出安命、西洋古占行星时与星盘日出没信息（印度占星始终保持恒星视地平口径）。
        </p>
      </section>

      <section className="xy-cgpt-row xy-cgpt-row-stack" aria-label="古籍历典阅读偏好">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="xy-cgpt-row-label">
            <BookOpen className="size-4 text-xy-text-secondary" aria-hidden="true" />
            <span>古籍历典默认阅读</span>
          </span>
          <span className="xy-cgpt-scope-badge">仅影响历典阅读器</span>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs text-xy-text-secondary">古籍正文繁简</span>
          <div className="xy-cgpt-seg-group" role="group" aria-label="古籍正文繁简">
            {DIANJI_SCRIPT_ITEMS.map((opt) => (
              <Button
                key={opt.value}
                unstyled
                type="button"
                className={`xy-cgpt-seg-btn${dianjiState.scriptDisplay === opt.value ? " is-active" : ""}`}
                aria-pressed={dianjiState.scriptDisplay === opt.value}
                onClick={() => commitDianji({ scriptDisplay: opt.value })}
              >
                {opt.label}
              </Button>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs text-xy-text-secondary">一键版式预设</span>
          <div className="flex flex-wrap gap-1.5">
            {DIANJI_TYPOGRAPHY_PRESETS.map((preset) => {
              const active =
                dianjiState.fontFamily === preset.fontFamily &&
                dianjiState.paperTint === preset.paperTint &&
                (preset.patch.writingMode ?? "horizontal") === dianjiState.writingMode;
              return (
                <Button
                  key={preset.id}
                  type="button"
                  variant={active ? "default" : "outline"}
                  size="xs"
                  onClick={() => commitDianji(preset.patch)}
                >
                  {preset.label}
                </Button>
              );
            })}
          </div>
        </div>
      </section>
    </>
  );
}
