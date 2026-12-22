import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  formatGlassFrostLabel,
  readGlassFrost,
  saveGlassFrost,
  subscribeGlassFrost,
} from "@/components/ui/liquid-glass/LiquidGlassEngine";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { useCosmetics } from "../cosmetics/cosmeticStore";
import {
  SEASONS,
  SOLAR_TERMS,
  readSolarTermPref,
  saveSolarTermPref,
  type SolarTermMode,
  type SolarTermPreference,
} from "../design/solarTerms";
import { applyAppTheme } from "../design/theme";
import { useSolarTerm } from "../design/useSolarTerm";
import {
  TAROT_ALTAR_CLOTH_OPTIONS,
  useTarotRitualPrefs,
} from "../renderers/tarot/tarotRitualPrefs";
import {
  APPEARANCE_OPTIONS as APPEARANCE_ITEMS,
  applyPaperTone,
  readAppearanceMode,
  resolveThemeForAppearance,
  saveAppearanceMode,
  subscribeAppearanceMode,
} from "../shell/appearance";
import type { AppearanceMode } from "../shell/PrecisionTopRail";
import {
  READING_SCALE_OPTIONS,
  readReadingScale,
  saveReadingScale,
  subscribeReadingScale,
  type ReadingScale,
} from "../shell/readingScale";
import { APPEARANCE_CHANGED_EVENT } from "./settingsEvents";
import { AccentColorPalette } from "./AccentColorPicker";
import { SettingsCosmeticSkinPicker } from "./SettingsCosmeticSkinPicker";



const SOLAR_MODES: readonly { value: SolarTermMode; label: string; hint: string }[] = [
  { value: "auto", label: "随节气", hint: "交节时刻实算，自动流转至下一节气" },
  { value: "pinned", label: "驻留", hint: "停在你指定的节气色韵，直到改回自动" },
  { value: "quiet", label: "静默", hint: "仅保留节气文字，不铺宣彩晕染" },
];

export interface SettingsAppearanceSectionProps {
  onSelectAppearance?: (mode: AppearanceMode) => void;
}

export function SettingsAppearanceSection({ onSelectAppearance }: SettingsAppearanceSectionProps) {
  const [appearance, setAppearance] = useState<AppearanceMode>(() => readAppearanceMode());
  const [glassFrost, setGlassFrost] = useState<number>(() => readGlassFrost());
  const [scale, setScale] = useState<ReadingScale>(() => readReadingScale());
  const solarTerm = useSolarTerm();
  const [solarPref, setSolarPref] = useState<SolarTermPreference>(readSolarTermPref);
  const { soundEnabled, altarCloth, setSoundEnabled, setAltarCloth } = useTarotRitualPrefs();
  const cosmetics = useCosmetics();

  useEffect(() => subscribeReadingScale(setScale), []);
  useEffect(() => subscribeAppearanceMode(setAppearance), []);
  useEffect(() => subscribeGlassFrost(setGlassFrost), []);

  const handleAppearance = (mode: AppearanceMode) => {
    setAppearance(mode);
    if (onSelectAppearance) {
      onSelectAppearance(mode);
      return;
    }
    if (typeof window !== "undefined") {
      const ev = new CustomEvent<AppearanceMode>(APPEARANCE_CHANGED_EVENT, {
        detail: mode,
        cancelable: true,
      });
      window.dispatchEvent(ev);
      if (ev.defaultPrevented) return;
    }
    saveAppearanceMode(mode);
    const nextTheme = resolveThemeForAppearance(mode);
    applyAppTheme(nextTheme);
    applyPaperTone(nextTheme);
  };

  const applySolar = (next: SolarTermPreference) => {
    setSolarPref(next);
    saveSolarTermPref(next);
  };

  const handleChooseSolarMode = (mode: SolarTermMode) => {
    applySolar({
      mode,
      pinnedTermName:
        mode === "pinned" ? solarPref.pinnedTermName ?? solarTerm.current.name : null,
    });
  };

  return (
    <div>
      <header className="xy-cgpt-settings-section-head">
        <h3 className="xy-cgpt-settings-section-title">外观与装扮</h3>
        <p className="xy-cgpt-settings-section-desc">
          调节浅色/深色模式、主题色、液态玻璃雾度与阅读字号，改动即时生效。
        </p>
      </header>

      <div className="xy-cgpt-row-list">
        <div className="xy-cgpt-row">
          <div className="xy-cgpt-row-copy">
            <span className="xy-cgpt-row-label">外观模式</span>
            <p className="xy-cgpt-row-hint">在浅色、深色或跟随系统之间切换</p>
          </div>
          <div className="xy-cgpt-row-control">
            <div className="xy-cgpt-seg-group" role="group" aria-label="设置外观模式">
              {APPEARANCE_ITEMS.map((item) => (
                <Button
                  key={item.mode}
                  unstyled
                  type="button"
                  className={`xy-cgpt-seg-btn${appearance === item.mode ? " is-active" : ""}`}
                  aria-pressed={appearance === item.mode}
                  onClick={() => handleAppearance(item.mode)}
                >
                  {item.label}
                </Button>
              ))}
            </div>
          </div>
        </div>

        <AccentColorPalette hasCosmeticSkin={Boolean(cosmetics.effectiveLoadout.globalThemeSku)} />

        <SettingsCosmeticSkinPicker />

        <div className="xy-cgpt-row">
          <div className="xy-cgpt-row-copy">
            <span className="xy-cgpt-row-label">
              <span>液态玻璃雾度</span>
              <span className="xy-cgpt-scope-badge">{formatGlassFrostLabel(glassFrost)}</span>
            </span>
            <p className="xy-cgpt-row-hint">
              仅调节悬浮导航、侧栏与弹出面板的通透程度；卡片与正文始终保持实底
            </p>
          </div>
          <div className="xy-cgpt-row-control w-40 min-w-[140px]">
            <Slider
              min={0}
              max={100}
              step={1}
              value={glassFrost}
              thumbLabel="液态玻璃雾度"
              thumbValueText={formatGlassFrostLabel(glassFrost)}
              onValueChange={(next) => {
                const val = Array.isArray(next) ? next[0] : next;
                setGlassFrost(saveGlassFrost(val));
              }}
            />
          </div>
        </div>

        <div className="xy-cgpt-row">
          <div className="xy-cgpt-row-copy">
            <span className="xy-cgpt-row-label">阅读字号</span>
            <p className="xy-cgpt-row-hint">
              {READING_SCALE_OPTIONS.find((o) => o.value === scale)?.hint || "同步缩放正文与阅读排版"}
            </p>
          </div>
          <div className="xy-cgpt-row-control">
            <div className="xy-cgpt-seg-group" role="group" aria-label="阅读字号">
              {READING_SCALE_OPTIONS.map((opt) => (
                <Button
                  key={opt.value}
                  unstyled
                  type="button"
                  className={`xy-cgpt-seg-btn${scale === opt.value ? " is-active" : ""}`}
                  aria-pressed={scale === opt.value}
                  onClick={() => setScale(saveReadingScale(opt.value))}
                >
                  {opt.label}
                </Button>
              ))}
            </div>
          </div>
        </div>

        <div className="xy-cgpt-row xy-cgpt-row-stack">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="xy-cgpt-row-copy">
              <span className="xy-cgpt-row-label">
                <span>时令节气氛围</span>
                <span className="xy-cgpt-scope-badge">
                  {SEASONS[solarTerm.current.season].glyph} {solarTerm.current.name} · {solarTerm.current.traditionalColor}
                </span>
              </span>
              <p className="xy-cgpt-row-hint">
                {SOLAR_MODES.find((m) => m.value === solarPref.mode)?.hint}
              </p>
            </div>
            <div className="xy-cgpt-seg-group" role="radiogroup" aria-label="节气外观模式">
              {SOLAR_MODES.map((m) => (
                <Button
                  key={m.value}
                  unstyled
                  type="button"
                  role="radio"
                  aria-checked={solarPref.mode === m.value}
                  className={`xy-cgpt-seg-btn${solarPref.mode === m.value ? " is-active" : ""}`}
                  onClick={() => handleChooseSolarMode(m.value)}
                >
                  {m.label}
                </Button>
              ))}
            </div>
          </div>

          {solarPref.mode === "pinned" ? (
            <div className="xy-cgpt-term-grid" role="radiogroup" aria-label="选择驻留节气">
              {SOLAR_TERMS.map((term) => {
                const active = solarPref.pinnedTermName === term.name;
                return (
                  <button
                    key={term.name}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    className={`xy-cgpt-term-chip${active ? " is-active" : ""}`}
                    onClick={() => applySolar({ mode: "pinned", pinnedTermName: term.name })}
                  >
                    <span>{term.name}</span>
                  </button>
                );
              })}
            </div>
          ) : null}
        </div>

        <div className="xy-cgpt-row">
          <div className="xy-cgpt-row-copy">
            <span className="xy-cgpt-row-label">塔罗仪式桌布</span>
            <p className="xy-cgpt-row-hint">
              {TAROT_ALTAR_CLOTH_OPTIONS.find((o) => o.id === altarCloth)?.desc}
            </p>
          </div>
          <div className="xy-cgpt-row-control">
            <div className="xy-cgpt-seg-group" role="group" aria-label="塔罗仪式桌布">
              {TAROT_ALTAR_CLOTH_OPTIONS.map((opt) => (
                <Button
                  key={opt.id}
                  unstyled
                  type="button"
                  className={`xy-cgpt-seg-btn${altarCloth === opt.id ? " is-active" : ""}`}
                  aria-pressed={altarCloth === opt.id}
                  onClick={() => setAltarCloth(opt.id)}
                >
                  {opt.shortLabel}
                </Button>
              ))}
            </div>
          </div>
        </div>

        <div className="xy-cgpt-row xy-cgpt-row-switch">
          <div className="xy-cgpt-row-copy">
            <span className="xy-cgpt-row-label">塔罗洗牌与翻牌音效</span>
            <p className="xy-cgpt-row-hint">开启后在洗牌、切牌与揭牌时播放柔和纸牌声效</p>
          </div>
          <div className="xy-cgpt-row-control">
            <Switch
              aria-label="塔罗洗牌与翻牌音效"
              checked={soundEnabled}
              onCheckedChange={(checked) => setSoundEnabled(Boolean(checked))}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
