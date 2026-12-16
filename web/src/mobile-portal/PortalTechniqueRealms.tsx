import { Button as ShadcnButton } from "@/components/ui/button";
import {
  TechniqueGlyph,
  getTechniqueThemedStyle,
  type ThemeType,
} from "../components/TechniqueGlyph";
import { METAPHYSICAL_REALMS, TECHNIQUE_METADATA } from "../domainRegistry";
import type { ModuleDefinition } from "../types";
import { getMobileTechniqueShortName } from "./cosmicSnapshot";

interface PortalTechniqueRealmsProps {
  kind: string;
  theme: ThemeType | string;
  activeRealmTab: string;
  realmModulesMap: Record<string, ModuleDefinition[]>;
  onScrollToRealm: (realmId: string) => void;
  onSelectTechnique: (chosenKind: string) => void;
  onOpenMobileSecondary?: () => void;
}

export function PortalTechniqueRealms({
  kind,
  theme,
  activeRealmTab,
  realmModulesMap,
  onScrollToRealm,
  onSelectTechnique,
  onOpenMobileSecondary,
}: PortalTechniqueRealmsProps) {
  return (
    <section className="mobile-portal-techniques-section" aria-label="全系术数技法专区">
      <nav className="mobile-realms-sticky-navbar" aria-label="主境界快速定位">
        {METAPHYSICAL_REALMS.map((realm) => {
          const isTabActive = activeRealmTab === realm.id;
          const count = realmModulesMap[realm.id]?.length ?? 0;
          return (
            <ShadcnButton
              variant={isTabActive ? "seal" : "pill"}
              size="compact"
              key={realm.id}
              type="button"
              className={`realm-sticky-tab-btn ${isTabActive ? "active" : ""}`}
              aria-current={isTabActive ? "location" : undefined}
              onClick={() => onScrollToRealm(realm.id)}
            >
              <span className="tab-badge">{realm.badge}</span>
              <span className="tab-name">{realm.shortName}</span>
              <span className="tab-count">({count})</span>
            </ShadcnButton>
          );
        })}
        {onOpenMobileSecondary && (
          <ShadcnButton
            variant="ghost"
            size="compact"
            type="button"
            className="realm-all-library-link-btn"
            onClick={onOpenMobileSecondary}
            title="进入全系技法库二级页面"
          >
            全部 ❯
          </ShadcnButton>
        )}
      </nav>

      <div className="mobile-realms-streams-container">
        {METAPHYSICAL_REALMS.map((realm) => {
          const realmModules = realmModulesMap[realm.id] || [];
          if (realmModules.length === 0) return null;

          return (
            <div
              key={realm.id}
              id={`mobile-realm-block-${realm.id}`}
              className="mobile-realm-category-block"
            >
              <div className="mobile-realm-title-fixed-bar">
                <div className="realm-title-badge-wrap">
                  <span className="realm-fixed-badge">{realm.badge}</span>
                  <h3 className="realm-fixed-heading">{realm.shortName}</h3>
                </div>
                <span className="realm-row-scroll-tip">左右滑动单列 ❯</span>
              </div>

              <div
                className="mobile-realm-single-row-scroll"
                role="region"
                aria-label={`${realm.shortName}技法横向滑动条`}
              >
                {realmModules.map((m) => {
                  const isSelected = kind === m.kind;
                  const meta = TECHNIQUE_METADATA[m.kind];
                  const shortName = getMobileTechniqueShortName(m.kind, m.label);
                  const themedStyle = getTechniqueThemedStyle(m.kind, theme);

                  return (
                    <ShadcnButton
                      variant="ghost"
                      key={m.kind}
                      type="button"
                      className={`mobile-technique-app-tile h-auto flex-col ${isSelected ? "selected active" : ""}`}
                      onClick={() => onSelectTechnique(m.kind)}
                      aria-pressed={isSelected}
                      data-kind={m.kind}
                      title={`${m.label}: ${meta?.subTitle ?? m.description}`}
                    >
                      <div
                        className="tile-icon-box"
                        style={{
                          background: themedStyle.background,
                          borderColor: themedStyle.borderColor,
                          boxShadow: isSelected ? undefined : themedStyle.boxShadow,
                        }}
                      >
                        <TechniqueGlyph kind={m.kind} theme={theme} size={24} className="tile-glyph" />
                        {isSelected && <span className="tile-selected-glow" aria-hidden="true" />}
                      </div>

                      <span className="tile-label-text">{shortName}</span>
                      {isSelected && <span className="tile-active-check" aria-hidden="true">✓</span>}
                    </ShadcnButton>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
