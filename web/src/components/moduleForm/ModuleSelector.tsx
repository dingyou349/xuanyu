import { useMediaQuery } from "@/hooks/useMediaQuery";
import { RESPONSIVE_QUERIES } from "@/design/breakpoints";
import { Button as ShadcnButton } from "@/components/ui/button";
import { NativeSelect as ShadcnNativeSelect } from "@/components/ui/native-select";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import React, { useState, useEffect, useRef } from "react";
import type { ModuleDefinition } from "../../types";
import { CelebrityModal } from "./CelebrityModal";
import { CustomizeShortcutsModal } from "./CustomizeShortcutsModal";
import { TechniqueSecondaryModal } from "./TechniqueSecondaryModal";
import { baseModules, DEFAULT_SHORTCUT_KINDS } from "./moduleConstants";
import type { CelebrityProfile } from "../../renderers/CelebrityDirectory";
import {
  METAPHYSICAL_REALMS,
  TECHNIQUE_METADATA,
  getRealmForModule,
} from "../../domainRegistry";
import {
  TechniqueGlyph,
  getTechniqueThemedStyle,
  type ThemeType,
} from "../TechniqueGlyph";

export interface ModuleSelectorProps {
  modules: ModuleDefinition[];
  kind: string;
  onChange: (kind: string) => void;
  onSelectTechnique?: (kind: string) => void;
  onSelectCelebrity?: (celeb: CelebrityProfile) => void;
  hasChart?: boolean;
  onOpenMobileSecondary?: () => void;
  onCloseHover?: () => void;
  customShortcuts?: string[];
  onSaveCustomShortcuts?: (kinds: string[]) => void;
  theme?: ThemeType | string;
}

export function ModuleSelector({
  modules,
  kind,
  onChange,
  onSelectCelebrity,
  hasChart,
  onOpenMobileSecondary,
  customShortcuts: propCustomShortcuts,
  onSaveCustomShortcuts: propOnSaveCustomShortcuts,
  theme = "ink",
  onSelectTechnique,
  onCloseHover,
}: ModuleSelectorProps) {
  const [showCelebrity, setShowCelebrity] = useState(false);
  const [showCustomizer, setShowCustomizer] = useState(false);
  const [internalShortcuts, setInternalShortcuts] = useState<string[]>(() => {
    try {
      if (typeof window !== "undefined") {
        const stored = localStorage.getItem("horosa.custom_shortcuts");
        if (stored) {
          const parsed = JSON.parse(stored);
          if (Array.isArray(parsed)) return parsed;
        }
      }
    } catch {}
    return DEFAULT_SHORTCUT_KINDS;
  });
  const customShortcuts = propCustomShortcuts ?? internalShortcuts;
  const [editingShortcuts, setEditingShortcuts] = useState<string[]>(customShortcuts);

  useEffect(() => {
    setEditingShortcuts(customShortcuts);
  }, [customShortcuts]);

  const saveCustomShortcuts = (kinds: string[]) => {
    if (propOnSaveCustomShortcuts) {
      propOnSaveCustomShortcuts(kinds);
    } else {
      setInternalShortcuts(kinds);
      try {
        localStorage.setItem("horosa.custom_shortcuts", JSON.stringify(kinds));
      } catch {}
    }
  };

  const [isSecondaryOpen, setIsSecondaryOpen] = useState(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      return params.get("technique_modal") === "open";
    }
    return false;
  });
  const secondaryOpenerRef = useRef<HTMLElement | null>(null);
  const narrowPicker = useMediaQuery(RESPONSIVE_QUERIES.techniquePickerNarrow,false,{widthFallback:true});

  const openSecondary = (opener: HTMLElement, allowMobile = true) => {
    if (onCloseHover) onCloseHover();
    if (allowMobile && narrowPicker && onOpenMobileSecondary) {
      onOpenMobileSecondary();
    } else {
      secondaryOpenerRef.current = opener;
      setIsSecondaryOpen(true);
    }
  };

  const handleCloseSecondary = () => {
    setIsSecondaryOpen(false);
  };

  const activeModule = modules.find((m) => m.kind === kind) || modules[0];

  const handleSelectModule = (selectedKind: string) => {
    if (onSelectTechnique) {
      onSelectTechnique(selectedKind);
    } else {
      onChange(selectedKind);
    }
    const sel = document.querySelector('select[aria-label="排盘模块"]') as HTMLSelectElement | null;
    if (sel && sel.value !== selectedKind) {
      sel.value = selectedKind;
    }
    handleCloseSecondary();
    if (onCloseHover) {
      onCloseHover();
    }
    if (typeof document !== "undefined" && document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  };

  const handleSelectCeleb = (celeb: CelebrityProfile) => {
    if (onSelectCelebrity) {
      onSelectCelebrity(celeb);
    } else {
      const form = document.querySelector(".input-card form, form") as HTMLFormElement | null;
      if (form) {
        const setInput = (n: string, v: string | number) => {
          const el = form.elements.namedItem(n) as HTMLInputElement | null;
          if (el) {
            el.value = String(v);
            el.dispatchEvent(new Event("input", { bubbles: true }));
            el.dispatchEvent(new Event("change", { bubbles: true }));
          }
        };
        setInput("name", `${celeb.nameZh} (${celeb.nameEn})`);
        setInput("date", celeb.date);
        setInput("time", celeb.time);
        setInput("zone", celeb.zone);
        setInput("latitude", celeb.latitude);
        setInput("longitude", celeb.longitude);
        setInput("gender", celeb.gender);
      }
    }
    setShowCelebrity(false);
    handleCloseSecondary();
    if (onCloseHover) {
      onCloseHover();
    }
  };

  // If in fallback mode (only 3 modules available)
  if (modules.length <= 3) {
    return (
      <div className="module-selector-fallback">
        <RadioGroup liquidTabs className="tabs" aria-label="排盘类别" value={kind} style={{ display: "block" }}
          onValueChange={(value) => { if (typeof value === "string") onChange(value); }}>
          {baseModules.map((m) => (
            <RadioGroupItem variant="segment" nativeButton render={<button type="button" />}
              key={m.kind}
              value={m.kind}
              className={kind === m.kind ? "selected" : ""}
              onClick={() => { if (kind === m.kind) onChange(m.kind); }}
            >
              {m.label}
            </RadioGroupItem>
          ))}
        </RadioGroup>
      </div>
    );
  }

  return (
    <nav className="metaphysics-navigation" aria-label="玄学功能架构导航">
      {/* 1. Compact In-Line Discipline Bar · 极简紧凑技法条 (省去排盘后的冗余空间) */}
      <div className="discipline-compact-bar">
        {/* Top/Main Line: Current Discipline Trigger + Actions & Jump Button */}
        <div className="compact-bar-primary">
          <ShadcnButton unstyled
            type="button"
            className="compact-discipline-trigger"
            style={{ display: "block", padding: 0, border: 0, background: "transparent", color: "inherit", font: "inherit", textAlign: "left", cursor: "pointer" }}
            onClick={(event) => openSecondary(event.currentTarget)}
            title={`点击打开全部 ${modules.length} 项排盘门派与技法二级面板`}
            aria-label={`当前技法：${activeModule.label}，点击跳转全部技法库`}
            aria-haspopup="dialog"
            aria-expanded={isSecondaryOpen}
          >
            <span className="compact-section-badge">01 · 技法</span>
            <span className="compact-glyph-wrap" aria-hidden="true" style={{ display: "block" }}>
              <TechniqueGlyph kind={kind} theme={theme} size={18} className="compact-glyph" />
            </span>
            <span className="compact-text" style={{ display: "block" }}>
              <strong className="compact-title">{activeModule.label}</strong>
              <span className="compact-hover-indicator" aria-hidden="true">▾</span>
            </span>
          </ShadcnButton>

          <div className="compact-actions">
            {["nongli", "tarot", "fengshui", "guazhan", "fenzhi", "lingqijing"].includes(kind) && (
              <ShadcnButton unstyled
                type="button"
                className="compact-instant-btn primary"
                onClick={() => {
                  if (onCloseHover) onCloseHover();
                  const form = document.querySelector(".input-card form, form") as HTMLFormElement | null;
                  if (form) form.requestSubmit();
                }}
                title={kind === "nongli" ? "农历与节气免排盘直接查看" : `${activeModule.label}免复杂参数直接开启`}
              >
                {kind === "nongli" ? "查看" : "✦ 开启工作台"}
              </ShadcnButton>
            )}
            <ShadcnButton unstyled
              type="button"
              className="compact-jump-btn"
              onClick={(event) => openSecondary(event.currentTarget)}
              aria-haspopup="dialog"
              aria-expanded={isSecondaryOpen}
              title={`跳转至二级面板，浏览全部 ${modules.length} 项门派与技法`}
            >
              <span className="jump-label-full">全部技法 ({modules.length}) ❯</span>
              <span className="jump-label-short">全部 {modules.length} ❯</span>
            </ShadcnButton>
          </div>
        </div>

        {/* 鼠标悬浮展开区域：展现所有技法与自定义常用门派 */}
        <div className="hover-expanded-all-techniques" role="region" aria-label="全部术数技法悬浮面板">
          {/* 常用门派自定义切换条 */}
          <div className="compact-quick-pills" role="group" aria-label="常用门派快速切换">
            <span className="quick-pills-label">常用:</span>
            {customShortcuts.map((cKind) => {
              const m = modules.find((mod) => mod.kind === cKind);
              if (!m) return null;
              const isCurr = kind === cKind;
              const shortLabel =
                cKind === "fengshui"
                  ? "风水"
                  : cKind === "tarot"
                  ? "塔罗"
                  : cKind === "guazhan"
                  ? "六爻"
                  : cKind === "astrology"
                  ? "占星"
                  : cKind === "bazi"
                  ? "八字"
                  : cKind === "ziwei"
                  ? "紫微"
                  : cKind === "shusuan"
                  ? "数算"
                  : cKind === "qimen"
                  ? "奇门"
                  : cKind === "fenzhi"
                  ? "分至"
                  : m.label.replace(/星盘|神数|易数|神算|二十四山|神秘学/g, "");
              return (
                <ShadcnButton unstyled
                  key={cKind}
                  type="button"
                  className={`compact-pill ${isCurr ? "active" : ""}`}
                  aria-current={isCurr ? "true" : undefined}
                  onClick={() => handleSelectModule(cKind)}
                  title={`快速切换至 ${shortLabel}`}
                >
                  <TechniqueGlyph kind={cKind} theme={theme} size={14} className="pill-icon" />
                  <span>{shortLabel}</span>
                </ShadcnButton>
              );
            })}
            <ShadcnButton unstyled
              type="button"
              className="compact-pill compact-celeb-pill"
              onClick={() => {
                if (onCloseHover) onCloseHover();
                setShowCelebrity(!showCelebrity);
              }}
              title="打开先贤案例档案库"
              aria-label="先贤案卷"
            >
              <span className="pill-icon">✦</span>
              <span>案卷</span>
            </ShadcnButton>
            <ShadcnButton unstyled
              type="button"
              className="compact-pill compact-customize-pill"
              onClick={() => {
                if (onCloseHover) onCloseHover();
                setEditingShortcuts(customShortcuts);
                setShowCustomizer(true);
              }}
              title="自定义常用门派快捷栏"
              aria-label="自定义常用门派"
            >
              自定义
            </ShadcnButton>
          </div>

          {/* 展开所有技法：按各大主境界全景陈列 */}
          <div className="hover-all-realms-container" role="group" aria-label="全系术数技法分类一览">
            {METAPHYSICAL_REALMS.map((realm) => {
              let realmModules = modules.filter(
                (m) => (TECHNIQUE_METADATA[m.kind]?.realm ?? getRealmForModule(m.kind)) === realm.id
              );
              // 对于数算栏，确保九大技法全部完整依序呈现
              if (realm.id === "shusuan") {
                const shusuanOrder = [
                  "shaozi",
                  "tieban",
                  "fendjing",
                  "beiji",
                  "nanji",
                  "chunzi",
                  "canping",
                  "heluo",
                  "zhengchuan",
                ];
                const fallbackDefs: Record<string, string> = {
                  shaozi: "邵子神数",
                  tieban: "铁板神数",
                  fendjing: "鬼谷分定经",
                  beiji: "北极神数",
                  nanji: "南极神数",
                  chunzi: "蠢子数",
                  canping: "邵子参评数",
                  heluo: "河洛理数",
                  zhengchuan: "神数正传",
                };
                const existingMap = new Map(realmModules.map((m) => [m.kind, m]));
                realmModules = shusuanOrder.map((k) => {
                  return (
                    existingMap.get(k) || {
                      kind: k,
                      label: fallbackDefs[k] || k,
                      group: "数算",
                      description: `${fallbackDefs[k] || k}推演`,
                      coverage: "complete-core",
                      optionFields: [],
                    }
                  );
                });
              }
              if (realmModules.length === 0) return null;
              return (
                <div key={realm.id} className="hover-realm-section">
                  <div className="hover-realm-title">
                    <span className="hover-realm-badge">{realm.badge}</span>
                    <strong className="hover-realm-name">{realm.shortName}</strong>
                    <span className="hover-realm-count">({realmModules.length})</span>
                  </div>
                  <div className="hover-realm-chips">
                    {realmModules.map((m) => {
                      const isSelected = kind === m.kind || (kind === "shusuan" && m.kind === "shaozi");
                      const meta = TECHNIQUE_METADATA[m.kind];
                      const themedStyle = getTechniqueThemedStyle(m.kind, theme);
                      return (
                        <ShadcnButton unstyled
                          key={m.kind}
                          type="button"
                          className={`hover-technique-chip ${isSelected ? "active selected" : ""}`}
                          onClick={() => handleSelectModule(m.kind)}
                          title={meta?.subTitle ?? m.description}
                          aria-pressed={isSelected}
                        >
                          <div
                            className="hover-chip-icon-box"
                            style={{
                              background: themedStyle.background,
                              borderColor: themedStyle.borderColor,
                              boxShadow: isSelected ? undefined : themedStyle.boxShadow,
                            }}
                          >
                            <TechniqueGlyph kind={m.kind} theme={theme} size={20} className="hover-chip-glyph" />
                          </div>
                          <span className="chip-label">{m.label}</span>
                          {isSelected && <span className="chip-active-dot" aria-hidden="true">✓</span>}
                        </ShadcnButton>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          {/* 悬浮底栏提示 */}
          <div className="hover-footer-bar">
            <span className="hover-hint-text">鼠标移出自动收起 · 点击任意技法即刻切换</span>
            <ShadcnButton unstyled
              type="button"
              className="hover-full-drawer-link"
              onClick={(event) => openSecondary(event.currentTarget, false)}
            >
              深度搜索与学派详情 ❯
            </ShadcnButton>
          </div>
        </div>
      </div>

      {/* 2. Top-Level Celebrity Drawer Modal */}
      {!isSecondaryOpen && <CelebrityModal
        isOpen={showCelebrity}
        onClose={() => setShowCelebrity(false)}
        onSelect={handleSelectCeleb}
      />}

      {/* 3. Secondary Metaphysics Panel (二级门派与技法选择面板/抽屉) */}
      <TechniqueSecondaryModal
        isOpen={isSecondaryOpen}
        onClose={handleCloseSecondary}
        modules={modules}
        kind={kind}
        theme={theme}
        onSelectModule={handleSelectModule}
        onOpenCelebrity={() => setShowCelebrity(true)}
        finalFocus={secondaryOpenerRef}
      >
        {isSecondaryOpen && <CelebrityModal
          isOpen={showCelebrity}
          onClose={() => setShowCelebrity(false)}
          onSelect={handleSelectCeleb}
        />}
      </TechniqueSecondaryModal>

      {/* 3.5. Customize Shortcuts Modal */}
      <CustomizeShortcutsModal
        isOpen={showCustomizer}
        modules={modules}
        editingShortcuts={editingShortcuts}
        setEditingShortcuts={setEditingShortcuts}
        theme={theme}
        onClose={() => setShowCustomizer(false)}
        onSave={saveCustomShortcuts}
      />

      {/* 4. Standard Accessible & Contract-Compliant Select (保留语义测试绑定) */}
      <div className="accessible-module-picker">
        <label htmlFor="accessible-module-select">
          <span className="accessible-label-text">排盘模块</span>
          <ShadcnNativeSelect unstyled
            id="accessible-module-select"
            aria-label="排盘模块"
            value={kind}
            onChange={(e) => onChange(e.target.value)}
          >
            {[...new Set(modules.map((m) => m.group))].map((group) => (
              <optgroup key={group} label={group}>
                {modules
                  .filter((m) => m.group === group)
                  .map((m) => (
                    <option key={m.kind} value={m.kind}>
                      {m.label}
                      {m.coverage === "partial-core"
                        ? " · 部分核心"
                        : m.coverage === "unavailable"
                          ? " · 未支持"
                          : ""}
                    </option>
                  ))}
              </optgroup>
            ))}
          </ShadcnNativeSelect>
        </label>
      </div>
    </nav>
  );
}
