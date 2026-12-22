import { useEffect, useState } from "react";
import { Radio } from "@base-ui/react/radio";
import { Button as ShadcnButton } from "@/components/ui/button";
import { RadioGroup } from "@/components/ui/radio-group";
import type { ThemeId } from "../../design/tokens";
import { APP_THEMES } from "../../design/tokens";
import {
  applyPaperTone,
  readAppearanceMode,
  resolveThemeForAppearance,
  saveAppearanceMode,
  subscribeAppearanceMode,
  type PaperTone,
} from "../../shell/appearance";
import type { AppearanceMode } from "../../shell/PrecisionTopRail";
import { usesBrowserCalculation } from "../../platform/apiTransport";
import { BrowserCalculationCacheSettings } from "../../shell/BrowserCalculationCacheSettings";
import { DianjiOfflineCacheSettings } from "../../shell/DianjiOfflineCacheSettings";
import { StudioIdentityPreferenceControl } from "../../components/workbench/StudioIdentityPreferenceControl";
import { ReadingScalePreferenceControl } from "../../components/workbench/ReadingScalePreferenceControl";
import { ProfileSolarTermPanel } from "./ProfileSolarTermPanel";

interface AppearanceCardOption {
  id: AppearanceMode;
  name: string;
  title: string;
  colors: {
    bg: string;
    surface: string;
    surfaceRaised: string;
    border: string;
    borderStrong: string;
    text: string;
    accent: string;
  };
}

const APPEARANCE_CARDS: readonly AppearanceCardOption[] = [
  {
    id: "light",
    name: "浅色",
    title: "纯净中性浅灰 · 系统蓝",
    colors: APP_THEMES.paper.colors,
  },
  {
    id: "dark",
    name: "深色",
    title: "纯净深黑底色 · 系统蓝",
    colors: APP_THEMES.ink.colors,
  },
  {
    id: "system",
    name: "跟随系统",
    title: "随当前设备明暗自动切换",
    colors: APP_THEMES.paper.colors,
  },
];

export function ProfileSettings({
  theme,
  paperTone: _paperToneProp,
  activeAppearance: activeAppearanceProp,
  onThemeChange,
  onSelectAppearance,
  version,
  onOpenAbout,
  onOpenLegal,
}: {
  theme: ThemeId;
  paperTone?: PaperTone;
  activeAppearance?: AppearanceMode;
  onThemeChange: (theme: ThemeId) => void;
  onSelectAppearance?: (mode: AppearanceMode) => void;
  version: string;
  onOpenAbout: () => void;
  onOpenLegal: () => void;
}) {
  const [storedMode, setStoredMode] = useState<AppearanceMode>(() => readAppearanceMode());

  useEffect(() => subscribeAppearanceMode(setStoredMode), []);

  const activeAppearance: AppearanceMode =
    activeAppearanceProp ?? (storedMode === "system" ? "system" : theme === "ink" ? "dark" : "light");

  const selectAppearance = (mode: AppearanceMode) => {
    setStoredMode(mode);
    if (onSelectAppearance) {
      onSelectAppearance(mode);
      return;
    }
    saveAppearanceMode(mode);
    const nextTheme = resolveThemeForAppearance(mode);
    applyPaperTone(nextTheme);
    onThemeChange(nextTheme);
  };

  return (
    <section className="xy-settings-stack" aria-label="设置与外观">
      <div className="xy-settings-group">
        <div className="xy-profile-section-title">
          <h2>外观</h2>
          <span className="xy-settings-section-hint">跟随你的阅读环境</span>
        </div>
        <div className="xy-settings-card">
          <RadioGroup className="xy-theme-grid sm:grid-cols-3!" aria-label="主题选择" value={activeAppearance}
            onValueChange={(value) => selectAppearance(value as AppearanceMode)}>
            {APPEARANCE_CARDS.map((item) => (
              <Radio.Root
                data-slot="radio-group-item"
                nativeButton
                render={<button type="button" />}
                inputRef={(node) => { node?.classList.add("star-sr-input"); }}
                key={item.id}
                value={item.id}
                className={`xy-theme-card ${activeAppearance === item.id ? "is-active" : ""}`}
                onClick={() => {
                  if (activeAppearance === item.id) selectAppearance(item.id);
                }}
              >
                <span
                  className="xy-theme-preview"
                  aria-hidden="true"
                  style={{ background: item.colors.bg, borderColor: item.colors.border }}
                >
                  <span
                    className="xy-theme-preview-bar"
                    style={{ background: item.colors.surfaceRaised, borderColor: item.colors.border }}
                  >
                    <span className="xy-theme-preview-dot" style={{ background: item.colors.accent }} />
                    <span className="xy-theme-preview-dot" style={{ background: item.colors.borderStrong }} />
                  </span>
                  <span className="xy-theme-preview-body">
                    <span
                      className="xy-theme-preview-sheet"
                      style={{ background: item.colors.surface, borderColor: item.colors.border }}
                    >
                      <span className="xy-theme-preview-line is-primary" style={{ background: item.colors.text }} />
                      <span className="xy-theme-preview-line is-accent" style={{ background: item.colors.accent }} />
                    </span>
                  </span>
                </span>
                <span className="xy-theme-card-copy">
                  <strong>{item.name}</strong>
                  <small className="xy-muted">{item.title}</small>
                </span>
              </Radio.Root>
            ))}
          </RadioGroup>
          <div className="mt-4 pt-4 border-t border-xy-hairline">
            <ReadingScalePreferenceControl />
          </div>
        </div>
      </div>

      <div className="xy-settings-group">
        <ProfileSolarTermPanel />
      </div>

      <div className="xy-settings-group">
        <StudioIdentityPreferenceControl />
      </div>

      {usesBrowserCalculation() && (
        <div className="xy-settings-group">
          <BrowserCalculationCacheSettings />
        </div>
      )}

      <div className="xy-settings-group">
        <DianjiOfflineCacheSettings />
      </div>

      <div className="xy-settings-group">
        <div className="xy-profile-section-title">
          <h2>关于</h2>
        </div>
        <div className="xy-profile-list xy-settings-grouped-list">
          <ShadcnButton unstyled type="button" className="xy-list-row" onClick={onOpenAbout}>开源致谢与项目介绍</ShadcnButton>
          <ShadcnButton unstyled type="button" className="xy-list-row" onClick={onOpenLegal}>法律与隐私政策</ShadcnButton>
          <div className="xy-list-row">版本 <span className="xy-muted xy-telemetry-num">{version}</span></div>
        </div>
      </div>
    </section>
  );
}
