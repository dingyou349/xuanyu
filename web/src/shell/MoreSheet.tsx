import { BottomSheet } from "../components/ui/adaptive-dialog";
import { ListRow } from "../components/shared/ListRow";
import { StudioIdentityPreferenceControl } from "../components/workbench/StudioIdentityPreferenceControl";
import { LanguageControl } from "../locale/LanguageControl";
import { haptic } from "../mobile/mobileHaptics";
import type { AppearanceMode } from "./PrecisionTopRail";

export interface MoreSheetProps {
  open: boolean;
  onClose: () => void;
  onNavigate?: (page: string) => void;
  isDark?: boolean;
  onToggleTheme?: () => void;
  activeAppearance?: AppearanceMode;
  onSelectAppearance?: (mode: AppearanceMode) => void;
  onOpenHelp?: () => void;
  onOpenTools?: () => void;
  onOpenAbout?: () => void;
}

const MOBILE_APPEARANCE_OPTIONS: readonly {
  id: AppearanceMode;
  label: string;
  desc: string;
}[] = [
  { id: "ink", label: "松墨", desc: "暖黑大漆" },
  { id: "xuan", label: "宣纸", desc: "宋瓷暖笺" },
  { id: "snow", label: "素白", desc: "纯净画廊" },
];

/**
 * 全局次级工具与偏好面板：不重复一级与历典可达页面，内置三态外观快切与全局辅助入口。
 */
export function MoreSheet({
  open,
  onClose,
  isDark = false,
  onToggleTheme,
  activeAppearance,
  onSelectAppearance,
  onOpenHelp,
  onOpenTools,
  onOpenAbout,
}: MoreSheetProps) {
  const runAndClose = (action?: () => void) => {
    haptic("selection");
    onClose();
    action?.();
  };

  const hasGuideActions = Boolean(onOpenTools || onOpenHelp || onOpenAbout);

  return (
    <BottomSheet open={open} title="更多与偏好" onClose={onClose}>
      <div className="xy-more-list">
        <section className="xy-more-section" aria-labelledby="xy-more-prefs-title">
          <h3 id="xy-more-prefs-title" className="xy-more-section-title">外观与偏好</h3>
          {onSelectAppearance ? (
            <div
              className="xy-more-appearance-grid"
              role="radiogroup"
              aria-label="外观主题切换"
            >
              {MOBILE_APPEARANCE_OPTIONS.map((option) => {
                const selected = activeAppearance === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    className={`xy-more-appearance-btn${selected ? " is-active" : ""}`}
                    onClick={() => {
                      haptic("selection");
                      onSelectAppearance(option.id);
                    }}
                  >
                    <span
                      className="xy-rail-theme-swatch xy-more-appearance-swatch"
                      data-tone={option.id}
                      aria-hidden="true"
                    />
                    <span className="xy-more-appearance-label">{option.label}</span>
                    <span className="xy-more-appearance-desc">{option.desc}</span>
                  </button>
                );
              })}
            </div>
          ) : null}
          <div className="xy-more-group">
            <div className="px-3 py-2.5">
              <StudioIdentityPreferenceControl compact />
            </div>
            <LanguageControl />
            {!onSelectAppearance && onToggleTheme ? (
              <ListRow
                icon={isDark ? "sun" : "moon"}
                title={isDark ? "切换浅色外观" : "切换深色外观"}
                subtitle="切换当前界面的明暗外观"
                onClick={() => runAndClose(onToggleTheme)}
              />
            ) : null}
          </div>
        </section>

        {hasGuideActions ? (
          <section className="xy-more-section" aria-labelledby="xy-more-guides-title">
            <h3 id="xy-more-guides-title" className="xy-more-section-title">工具与指南</h3>
            <div className="xy-more-group">
              {onOpenTools ? (
                <ListRow
                  icon="compass"
                  title="实用小工具"
                  subtitle="日常测算与实用辅助工具"
                  onClick={() => runAndClose(onOpenTools)}
                />
              ) : null}
              {onOpenHelp ? (
                <ListRow
                  icon="book"
                  title="操作手册"
                  subtitle="各技法说明与使用指南"
                  onClick={() => runAndClose(onOpenHelp)}
                />
              ) : null}
              {onOpenAbout ? (
                <ListRow
                  icon="star"
                  title="关于玄语"
                  subtitle="版本信息与开源致谢"
                  onClick={() => runAndClose(onOpenAbout)}
                />
              ) : null}
            </div>
          </section>
        ) : null}
      </div>
    </BottomSheet>
  );
}
