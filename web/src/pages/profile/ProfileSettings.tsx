import { Button as ShadcnButton } from "@/components/ui/button";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import type { ThemeId } from "../../design/tokens";
import { APP_THEMES } from "../../design/tokens";
import { usesBrowserCalculation } from "../../platform/apiTransport";
import { BrowserCalculationCacheSettings } from "../../shell/BrowserCalculationCacheSettings";
import { ProfileSolarTermPanel } from "./ProfileSolarTermPanel";

export function ProfileSettings({
  theme,
  onThemeChange,
  version,
  onOpenAbout,
  onOpenLegal,
}: {
  theme: ThemeId;
  onThemeChange: (theme: ThemeId) => void;
  version: string;
  onOpenAbout: () => void;
  onOpenLegal: () => void;
}) {
  return (
    <section aria-label="设置与外观">
      <div className="xy-profile-section-title">
        <h2>外观</h2>
        <span className="xy-muted" style={{ fontSize: 12 }}>跟随你的阅读环境</span>
      </div>
      <RadioGroup className="xy-theme-grid" aria-label="主题选择" value={theme}
        onValueChange={(value) => onThemeChange(value as ThemeId)}>
        {(Object.values(APP_THEMES) as (typeof APP_THEMES)[ThemeId][]).map((item) => (
          <RadioGroupItem variant="segment" nativeButton render={<button type="button" />}
            key={item.meta.id}
            value={item.meta.id}
            className={`xy-theme-card ${theme === item.meta.id ? "is-active" : ""}`}
            onClick={() => {
              if (theme === item.meta.id) onThemeChange(item.meta.id);
            }}
          >
            <span className="xy-theme-swatch" aria-hidden="true">
              <span style={{ background: item.colors.bg }} />
              <span style={{ background: item.colors.surface }} />
              <span style={{ background: item.colors.accent }} />
            </span>
            <strong>{item.meta.name}</strong>
            <small className="xy-muted">{item.meta.title}</small>
          </RadioGroupItem>
        ))}
      </RadioGroup>

      <ProfileSolarTermPanel />

      {usesBrowserCalculation() && (
        <div className="mt-[var(--xy-space-8)]">
          <BrowserCalculationCacheSettings />
        </div>
      )}

      <div className="xy-profile-section-title" style={{ marginTop: "var(--xy-space-8)" }}>
        <h2>关于</h2>
      </div>
      <div className="xy-profile-list">
        <ShadcnButton unstyled type="button" className="xy-list-row" onClick={onOpenAbout}>开源致谢与项目介绍</ShadcnButton>
        <ShadcnButton unstyled type="button" className="xy-list-row" onClick={onOpenLegal}>法律与隐私政策</ShadcnButton>
        <div className="xy-list-row">版本 <span className="xy-muted">{version}</span></div>
      </div>
    </section>
  );
}
