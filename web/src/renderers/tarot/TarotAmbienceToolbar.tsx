import React from "react";
import { Volume2, VolumeX } from "lucide-react";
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
 * Compact tactile ambience bar mounted on the Tarot ritual stage & reading altar:
 * lets the user mute/unmute procedural card foley and switch altar cloth independently
 * of the global theme (随主题 / 午夜星绒 / 温润檀麻 / 静谧雪石).
 */
export function TarotAmbienceToolbar({
  soundEnabled,
  onToggleSound,
  altarCloth,
  onChangeAltarCloth,
  compact = false,
}: TarotAmbienceToolbarProps) {
  return (
    <div className="tarot-ambience-toolbar" role="group" aria-label="占卜氛围与音效设置">
      <div className="tarot-cloth-switcher" role="radiogroup" aria-label="占卜桌布氛围">
        {TAROT_ALTAR_CLOTH_OPTIONS.map((opt) => {
          const active = altarCloth === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              role="radio"
              aria-checked={active}
              title={opt.desc}
              className={`tarot-cloth-chip${active ? " is-active" : ""}`}
              data-cloth-swatch={opt.id}
              onClick={() => onChangeAltarCloth(opt.id)}
            >
              <span className={`tarot-cloth-dot is-${opt.id}`} aria-hidden="true" />
              <span>{compact ? opt.shortLabel : opt.label}</span>
            </button>
          );
        })}
      </div>
      <button
        type="button"
        className={`tarot-altar-ghost-btn tarot-sound-toggle-btn${soundEnabled ? " is-sound-on" : ""}`}
        aria-pressed={soundEnabled}
        aria-label={soundEnabled ? "关闭塔罗仪式音效" : "开启塔罗仪式音效"}
        title={soundEnabled ? "点击静音洗牌与翻牌拟音" : "点击开启洗牌与翻牌拟音"}
        onClick={onToggleSound}
      >
        {soundEnabled ? (
          <Volume2 size={13} aria-hidden="true" />
        ) : (
          <VolumeX size={13} aria-hidden="true" />
        )}
        <span>{soundEnabled ? "音效" : "静音"}</span>
      </button>
    </div>
  );
}
