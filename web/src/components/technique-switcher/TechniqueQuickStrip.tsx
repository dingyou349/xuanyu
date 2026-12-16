import { Icon } from "../../design/icons";
import type { TechniqueMenuItem, TechniqueSubtab } from "../../design/techniqueMenu";
import type { SceneFilterSpec } from "../../pages/technique/wanxiangPlainGuide";
import "./technique-switcher-shared.css";
import "./technique-switcher-sheet.css";

export interface QuickTechniqueItem {
  menu: TechniqueMenuItem;
  tab?: TechniqueSubtab;
  label: string;
}

export interface TechniqueQuickStripProps {
  compact: boolean;
  quickLabel: string;
  quickItems: readonly QuickTechniqueItem[];
  hasFavorites: boolean;
  hasRecent: boolean;
  showRecent: boolean;
  currentMenuId?: string;
  currentSubtabId?: string;
  onSwitchQuickSection: (section: "favorites" | "recent") => void;
  onSelectQuick: (menu: TechniqueMenuItem, tab?: TechniqueSubtab) => void;
  scenes?: readonly SceneFilterSpec[];
  activeSceneId?: string | null;
  onToggleScene?: (sceneId: string) => void;
}

/**
 * Shared quick-launch bar combining "我的常用 / 最近打开" chips and everyday
 * scene quick-filter pills. Preserves listbox/option semantics on desktop and
 * touch-safe region/button semantics on mobile.
 */
export function TechniqueQuickStrip({
  compact,
  quickLabel,
  quickItems,
  hasFavorites,
  hasRecent,
  showRecent,
  currentMenuId,
  currentSubtabId,
  onSwitchQuickSection,
  onSelectQuick,
  scenes,
  activeSceneId,
  onToggleScene,
}: TechniqueQuickStripProps) {
  const showQuickSection = quickItems.length > 0;
  const showScenes = Boolean(scenes?.length && onToggleScene);
  if (!showQuickSection && !showScenes) return null;

  return (
    <div className="xy-ts-quick-bar">
      {showQuickSection ? (
        <div className="xy-ts-quick-row">
          {hasFavorites && hasRecent ? (
            <div role="group" aria-label="快捷技法" className="xy-ts-quick-switch">
              <button
                type="button"
                aria-pressed={!showRecent}
                className="xy-ts-quick-tab"
                onClick={() => onSwitchQuickSection("favorites")}
              >
                我的常用
              </button>
              <button
                type="button"
                aria-pressed={showRecent}
                className="xy-ts-quick-tab"
                onClick={() => onSwitchQuickSection("recent")}
              >
                最近打开
              </button>
            </div>
          ) : (
            <h3 className="xy-ts-quick-heading">{quickLabel}</h3>
          )}

          {compact ? (
            <section key={quickLabel} aria-label={quickLabel} className="xy-ts-quick-chips">
              {quickItems.map(({ menu, tab, label }) => {
                const isCurrent = menu.id === currentMenuId && (!tab || tab.id === currentSubtabId);
                return (
                  <button
                    key={`${menu.id}/${tab?.id ?? ""}`}
                    type="button"
                    className="xy-ts-quick-chip"
                    aria-current={isCurrent ? "page" : undefined}
                    onClick={() => onSelectQuick(menu, tab)}
                  >
                    <Icon name={menu.icon} size={14} aria-hidden="true" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </section>
          ) : (
            <div
              key={quickLabel}
              role="listbox"
              aria-label={quickLabel}
              aria-orientation="horizontal"
              className="xy-ts-quick-chips"
            >
              {quickItems.map(({ menu, tab, label }) => {
                const isCurrent = menu.id === currentMenuId && (!tab || tab.id === currentSubtabId);
                return (
                  <div
                    key={`${menu.id}/${tab?.id ?? ""}`}
                    role="option"
                    tabIndex={0}
                    aria-selected={isCurrent}
                    aria-current={isCurrent ? "page" : undefined}
                    className="xy-ts-quick-chip"
                    onClick={() => onSelectQuick(menu, tab)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        onSelectQuick(menu, tab);
                      }
                    }}
                  >
                    <Icon name={menu.icon} size={13} aria-hidden="true" />
                    <span>{label}</span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : null}

      {showScenes && scenes && onToggleScene ? (
        <div role="group" aria-label="按生活场景快筛" className="xy-ts-scene-row">
          {scenes.map((scene) => {
            const active = activeSceneId === scene.id;
            return (
              <button
                key={scene.id}
                type="button"
                className="xy-ts-scene-pill"
                aria-pressed={active}
                onClick={() => onToggleScene(scene.id)}
              >
                <Icon name={scene.icon} size={13} aria-hidden="true" />
                <span>{scene.label}</span>
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
