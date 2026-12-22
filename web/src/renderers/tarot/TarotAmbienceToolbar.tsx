import React, { useEffect, useId, useRef, useState } from "react";
import { Check, ChevronDown, Volume2, VolumeX } from "lucide-react";
import {
  TAROT_ALTAR_CLOTH_OPTIONS,
  type TarotAltarCloth,
} from "./tarotRitualPrefs";

export interface TarotAmbienceToolbarProps {
  soundEnabled: boolean;
  onToggleSound: () => void;
  altarCloth: TarotAltarCloth;
  onChangeAltarCloth: (cloth: TarotAltarCloth) => void;
  compact?: boolean;
}

/**
 * Compact Apple-style ambience popover trigger mounted on the Tarot ritual stage & reading altar:
 * collapses the 4 altar cloth presets and procedural foley switch into a single quiet pill
 * with a floating glass panel, freeing horizontal space and first-fold breathing room.
 */
export function TarotAmbienceToolbar({
  soundEnabled,
  onToggleSound,
  altarCloth,
  onChangeAltarCloth,
  compact = false,
}: TarotAmbienceToolbarProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const panelId = useId();
  const activeOption =
    TAROT_ALTAR_CLOTH_OPTIONS.find((opt) => opt.id === altarCloth) ??
    TAROT_ALTAR_CLOTH_OPTIONS[0];

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Node | null;
      if (target && rootRef.current && !rootRef.current.contains(target)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("touchstart", handlePointerDown, { passive: true });
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("touchstart", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  return (
    <div
      ref={rootRef}
      className={`tarot-ambience-toolbar${open ? " is-open" : ""}`}
      role="group"
      aria-label="占卜氛围与音效设置"
    >
      <button
        type="button"
        className="tarot-altar-ghost-btn tarot-ambience-trigger"
        aria-haspopup="true"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label="桌布与音效氛围设置"
        title={`当前桌布：${activeOption.label} · ${soundEnabled ? "拟音已开启" : "拟音已静音"}`}
        onClick={() => setOpen((prev) => !prev)}
      >
        <span className={`tarot-cloth-dot is-${altarCloth}`} aria-hidden="true" />
        <span>{compact ? "氛围" : activeOption.shortLabel}</span>
        {!soundEnabled ? <VolumeX size={12} className="tarot-ambience-muted-icon" aria-hidden="true" /> : null}
        <ChevronDown size={12} className={`tarot-ambience-chevron${open ? " is-open" : ""}`} aria-hidden="true" />
      </button>

      {open ? (
        <div
          id={panelId}
          className="tarot-ambience-popover"
          role="region"
          aria-label="桌布与拟音菜单"
        >
          <div className="tarot-ambience-section">
            <span className="tarot-ambience-section-label">占卜桌布</span>
            <div className="tarot-cloth-popover-grid" role="radiogroup" aria-label="占卜桌布氛围">
              {TAROT_ALTAR_CLOTH_OPTIONS.map((opt) => {
                const active = altarCloth === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    title={opt.desc}
                    className={`tarot-cloth-option-btn${active ? " is-active" : ""}`}
                    data-cloth-swatch={opt.id}
                    onClick={() => onChangeAltarCloth(opt.id)}
                  >
                    <span className={`tarot-cloth-dot is-${opt.id}`} aria-hidden="true" />
                    <span className="tarot-cloth-option-copy">
                      <strong>{opt.label}</strong>
                      <small>{opt.desc}</small>
                    </span>
                    {active ? <Check size={13} className="tarot-cloth-check" aria-hidden="true" /> : null}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="tarot-ambience-divider" aria-hidden="true" />

          <button
            type="button"
            className={`tarot-ambience-sound-row${soundEnabled ? " is-sound-on" : ""}`}
            aria-pressed={soundEnabled}
            aria-label={soundEnabled ? "关闭塔罗仪式音效" : "开启塔罗仪式音效"}
            onClick={onToggleSound}
          >
            <span className="tarot-ambience-sound-left">
              {soundEnabled ? (
                <Volume2 size={14} aria-hidden="true" />
              ) : (
                <VolumeX size={14} aria-hidden="true" />
              )}
              <span>洗牌与翻牌拟音</span>
            </span>
            <span className={`tarot-ambience-switch-pill${soundEnabled ? " is-on" : ""}`} aria-hidden="true">
              <span className="tarot-ambience-switch-thumb" />
            </span>
          </button>
        </div>
      ) : null}
    </div>
  );
}
