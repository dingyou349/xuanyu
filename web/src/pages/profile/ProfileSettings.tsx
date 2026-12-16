import { useEffect, useState } from "react";
import { Radio } from "@base-ui/react/radio";
import { Button as ShadcnButton } from "@/components/ui/button";
import { RadioGroup } from "@/components/ui/radio-group";
import type { ThemeId } from "../../design/tokens";
import { APP_THEMES } from "../../design/tokens";
import { applyPaperTone, getPaperToneColors, readPaperTone, savePaperTone, type PaperTone } from "../../shell/appearance";
import type { AppearanceMode } from "../../shell/PrecisionTopRail";
import { usesBrowserCalculation } from "../../platform/apiTransport";
import { BrowserCalculationCacheSettings } from "../../shell/BrowserCalculationCacheSettings";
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
    id: "ink",
    name: "松墨",
    title: "暖黑大漆 · 赤金护眼",
    colors: APP_THEMES.ink.colors,
  },
  {
    id: "xuan",
    name: "宣纸",
    title: "温润暖笺 · 宋瓷青黛",
    colors: getPaperToneColors("xuan"),
  },
  {
    id: "snow",
    name: "素白",
    title: "纯净画廊 · 清晰面差",
    colors: getPaperToneColors("snow"),
  },
];

function readActivePaperTone(): PaperTone {
  if (typeof document !== "undefined") {
    const attr = document.documentElement.getAttribute("data-xuanyu-tone");
    if (attr === "snow" || attr === "xuan") return attr;
  }
  return readPaperTone();
}

export function ProfileSettings({
  theme,
  paperTone: paperToneProp,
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
  const [domPaperTone, setDomPaperTone] = useState<PaperTone>(readActivePaperTone);

  useEffect(() => {
    if (typeof document === "undefined" || typeof MutationObserver === "undefined") return;
    const root = document.documentElement;
    const syncTone = () => setDomPaperTone(readActivePaperTone());
    syncTone();
    const observer = new MutationObserver(syncTone);
    observer.observe(root, { attributes: true, attributeFilter: ["data-xuanyu-tone", "data-theme"] });
    return () => observer.disconnect();
  }, []);

  const resolvedPaperTone = paperToneProp ?? domPaperTone;
  const activeAppearance: AppearanceMode =
    activeAppearanceProp ?? (theme === "ink" ? "ink" : resolvedPaperTone === "snow" ? "snow" : "xuan");

  const selectAppearance = (mode: AppearanceMode) => {
    if (onSelectAppearance) {
      onSelectAppearance(mode);
      return;
    }
    const nextTheme: ThemeId = mode === "ink" ? "ink" : "paper";
    const nextTone: PaperTone = mode === "snow" ? "snow" : "xuan";
    savePaperTone(nextTone);
    setDomPaperTone(nextTone);
    applyPaperTone(nextTheme, nextTone);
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
