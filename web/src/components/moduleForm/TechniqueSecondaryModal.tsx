import { Input as ShadcnInput } from "@/components/ui/input";
import { Button as ShadcnButton } from "@/components/ui/button";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Dialog, DialogOverlay, DialogPopup, DialogPortal, DialogTitle } from "@/components/ui/dialog";
import React, { useEffect, useMemo } from "react";
import type { ModuleDefinition } from "../../types";
import { METAPHYSICAL_REALMS, TECHNIQUE_METADATA } from "../../domainRegistry";
import { TechniqueGlyph, type ThemeType } from "../TechniqueGlyph";

export interface TechniqueSecondaryModalProps {
  isOpen: boolean;
  onClose: () => void;
  modules: ModuleDefinition[];
  kind: string;
  theme?: ThemeType | string;
  onSelectModule: (selectedKind: string) => void;
  onOpenCelebrity: () => void;
  children?: React.ReactNode;
  finalFocus?: React.RefObject<HTMLElement | null>;
}

export function TechniqueSecondaryModal({
  isOpen,
  onClose,
  modules,
  kind,
  theme = "ink",
  onSelectModule,
  onOpenCelebrity,
  children,
  finalFocus,
}: TechniqueSecondaryModalProps) {
  const [selectedRealm, setSelectedRealm] = React.useState<"fate" | "shusuan" | "oracle" | "cosmos">("fate");
  const [selectedClusterId, setSelectedClusterId] = React.useState<string>("natal");
  const [searchQuery, setSearchQuery] = React.useState("");

  // Sync realm and cluster when kind changes or modal opens
  useEffect(() => {
    if (isOpen) {
      const meta = TECHNIQUE_METADATA[kind];
      const r = meta?.realm ?? "fate";
      const c = meta?.clusterId ?? "natal";
      setSelectedRealm(r);
      setSelectedClusterId(c);
      setSearchQuery("");
    }
  }, [isOpen, kind]);

  const activeRealmObj = useMemo(
    () => METAPHYSICAL_REALMS.find((r) => r.id === selectedRealm) || METAPHYSICAL_REALMS[0],
    [selectedRealm]
  );

  const activeClusters = activeRealmObj.clusters;
  const activeModule = modules.find((m) => m.kind === kind) || modules[0];
  const selectRealm = (id: typeof selectedRealm) => {
    const realm = METAPHYSICAL_REALMS.find((entry) => entry.id === id);
    if (!realm) return;
    setSelectedRealm(id);
    setSelectedClusterId(realm.clusters[0]?.id ?? "all");
    setSearchQuery("");
  };

  const visibleModules = useMemo(() => {
    if (selectedRealm === "shusuan" && !searchQuery.trim()) {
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
      const existingMap = new Map(modules.map((m) => [m.kind, m]));
      return shusuanOrder.map((k) =>
        existingMap.get(k) || {
          kind: k,
          label: fallbackDefs[k] || k,
          group: "数算",
          description: `${fallbackDefs[k] || k}推演`,
          coverage: "complete-core",
          optionFields: [],
        }
      );
    }

    return modules.filter((m) => {
      const meta = TECHNIQUE_METADATA[m.kind];
      if (searchQuery.trim()) {
        const query = searchQuery.trim().toLowerCase();
        const kw = meta?.keywords ?? "";
        const desc = m.description ?? "";
        return `${m.label} ${m.group} ${m.kind} ${kw} ${desc}`.toLowerCase().includes(query);
      }
      const mRealm =
        meta?.realm ??
        (m.group === "传统术数"
          ? "oracle"
          : m.group === "历法与空间"
          ? "cosmos"
          : m.group === "数算"
          ? "shusuan"
          : "fate");
      if (mRealm !== selectedRealm) return false;
      if (selectedClusterId !== "all") {
        const mCluster = meta?.clusterId ?? "natal";
        if (mCluster !== selectedClusterId) return false;
      }
      return true;
    });
  }, [modules, selectedRealm, selectedClusterId, searchQuery]);

  return <Dialog open={isOpen} onOpenChange={(open) => { if (!open) onClose(); }}>
    <DialogPortal>
    <div className="xy-overlay xy-overlay-dialog technique-secondary-overlay">
      <DialogOverlay unstyled className="xy-overlay-backdrop" />
      <DialogPopup className="xy-dialog technique-secondary-modal" aria-label="排盘门派与全部技法选择" aria-labelledby={undefined} finalFocus={finalFocus}
        style={{ width: "min(100%, 1080px)" }}>
        {/* Mobile Drag Pill */}
        <div className="modal-drag-indicator" aria-hidden="true" />

        {/* Header */}
        <div className="secondary-modal-header xy-overlay-head">
          <div className="secondary-header-title-wrap">
            <span className="eyebrow">01 / METAPHYSICAL DISCIPLINES & TECHNIQUES</span>
            <div className="secondary-header-heading">
              <DialogTitle unstyled render={<h3 />}>排盘门派与技法库</DialogTitle>
              <span className="secondary-header-badge">{modules.length} 项全系术数</span>
            </div>
            <p className="secondary-header-sub">
              精选西方占星、东方四柱八字、紫微斗数、古法六壬、七政四余等全部门派，点击任意磁贴即刻切换
            </p>
          </div>

          <div className="secondary-header-actions">
            <div className="secondary-search-box">
              <span className="search-icon" aria-hidden="true"></span>
              <ShadcnInput unstyled
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="按学派、技法检索（如：太阳弧、洛书、吠陀、中点、铁板）…"
                aria-label="搜索术数排盘技法"
                autoFocus
              />
              {searchQuery && (
                <ShadcnButton unstyled
                  type="button"
                  className="clear-search-btn"
                  onClick={() => setSearchQuery("")}
                  aria-label="清空搜索"
                >
                  ×
                </ShadcnButton>
              )}
            </div>

            <ShadcnButton unstyled
              type="button"
              className="secondary-celeb-trigger-btn"
              onClick={onOpenCelebrity}
              title="载入世界先贤权威案例档案"
            >
              ✦ 先贤案卷
            </ShadcnButton>

            <ShadcnButton unstyled
              type="button"
              className="secondary-close-btn"
              onClick={onClose}
              title="关闭二级技法面板 (Esc)"
              aria-label="关闭二级技法面板"
            >
              ✕
            </ShadcnButton>
          </div>
        </div>

        {/* Body */}
        <div className="secondary-modal-body xy-overlay-body">
          {/* Grand Master Realm Hierarchy Tabs (三大主境界) */}
          <RadioGroup liquidTabs className="realm-master-tabs" aria-label="玄学主境界" value={selectedRealm}
            style={{ display: "block" }} onValueChange={(value) => selectRealm(value as typeof selectedRealm)}>
            {METAPHYSICAL_REALMS.map((realm) => {
              const isActive = selectedRealm === realm.id;
              return (
                <RadioGroupItem variant="segment" nativeButton render={<button type="button" />}
                  key={realm.id}
                  value={realm.id}
                  className={`realm-tab-item ${isActive ? "active" : ""}`}
                  onClick={() => { if (isActive) selectRealm(realm.id); }}
                >
                  <span className="realm-badge">{realm.badge}</span>
                  <span className="realm-name">{realm.name}</span>
                </RadioGroupItem>
              );
            })}
          </RadioGroup>

          {/* Sub-Cluster Filter Pills (专业流派分类) - Only when not searching */}
          {!searchQuery && activeClusters.length > 0 && (
            <RadioGroup className="sub-cluster-bar" aria-label="专业流派分类" value={selectedClusterId}
              style={{ display: "block" }} onValueChange={(value) => { if (typeof value === "string") setSelectedClusterId(value); }}>
              <RadioGroupItem variant="segment" nativeButton render={<button type="button" />}
                value="all"
                className={`cluster-pill ${selectedClusterId === "all" ? "active" : ""}`}
              >
                全部流派
              </RadioGroupItem>
              {activeClusters.map((cluster) => {
                const isActive = selectedClusterId === cluster.id;
                const count = modules.filter((m) => {
                  const meta = TECHNIQUE_METADATA[m.kind];
                  const mRealm = meta?.realm ?? (m.group === "传统术数" ? "oracle" : m.group === "历法与空间" ? "cosmos" : "fate");
                  if (mRealm !== selectedRealm) return false;
                  const cId = meta?.clusterId ?? "natal";
                  return cId === cluster.id;
                }).length;
                return (
                  <RadioGroupItem variant="segment" nativeButton render={<button type="button" />}
                    key={cluster.id}
                    value={cluster.id}
                    className={`cluster-pill ${isActive ? "active" : ""}`}
                    title={cluster.description}
                  >
                    <span className="cluster-icon" aria-hidden="true">{cluster.icon}</span>
                    <span>{cluster.name}</span>
                    {count > 0 && <span className="cluster-pill-count">{count}</span>}
                  </RadioGroupItem>
                );
              })}
            </RadioGroup>
          )}

          {/* Technique Cards Grid (三级具体技法精致磁贴) */}
          <div className="technique-cards-wrapper" role="group" aria-label="术数技法选择">
            {searchQuery ? (
              <>
                <div className="search-results-summary">
                  <span>检索结果 · 匹配 <strong>{visibleModules.length}</strong> 项技法</span>
                </div>
                <div className="technique-cards-grid">
                  {visibleModules.map((m) => {
                    const isSelected = kind === m.kind;
                    const meta = TECHNIQUE_METADATA[m.kind];
                    return (
                      <ShadcnButton unstyled
                        key={m.kind}
                        type="button"
                        className={`technique-card ${isSelected ? "selected" : ""}`}
                        onClick={() => onSelectModule(m.kind)}
                        aria-pressed={isSelected}
                      >
                        <div className="card-top">
                          <TechniqueGlyph kind={m.kind} theme={theme} size={22} className="card-glyph" />
                          <span className="card-tag">{meta?.tag ?? m.group}</span>
                        </div>
                        <div className="card-title">{m.label}</div>
                        <div className="card-subtitle">
                          {meta?.subTitle ?? m.description}
                        </div>
                        {isSelected && (
                          <span className="card-active-pill">✓ 当前使用中</span>
                        )}
                        {isSelected && <span className="card-active-glow" aria-hidden="true" />}
                      </ShadcnButton>
                    );
                  })}
                </div>
              </>
            ) : selectedClusterId === "all" ? (
              <div className="technique-cluster-sections">
                {activeClusters.map((cluster) => {
                  const clusterModules = visibleModules.filter((m) => {
                    const meta = TECHNIQUE_METADATA[m.kind];
                    return (meta?.clusterId ?? "natal") === cluster.id;
                  });
                  if (clusterModules.length === 0) return null;
                  return (
                    <div key={cluster.id} className="cluster-section">
                      <div className="cluster-section-header">
                        <span className="cluster-section-icon">{cluster.icon}</span>
                        <span className="cluster-section-title">{cluster.name}</span>
                        <span className="cluster-section-count">{clusterModules.length}</span>
                      </div>
                      <div className="technique-cards-grid">
                        {clusterModules.map((m) => {
                          const isSelected = kind === m.kind;
                          const meta = TECHNIQUE_METADATA[m.kind];
                          return (
                            <ShadcnButton unstyled
                              key={m.kind}
                              type="button"
                              className={`technique-card ${isSelected ? "selected" : ""}`}
                              onClick={() => onSelectModule(m.kind)}
                              aria-pressed={isSelected}
                            >
                              <div className="card-top">
                                <TechniqueGlyph kind={m.kind} theme={theme} size={22} className="card-glyph" />
                                <span className="card-tag">{meta?.tag ?? m.group}</span>
                              </div>
                              <div className="card-title">{m.label}</div>
                              <div className="card-subtitle">
                                {meta?.subTitle ?? m.description}
                              </div>
                              {isSelected && (
                                <span className="card-active-pill">✓ 当前使用中</span>
                              )}
                              {isSelected && <span className="card-active-glow" aria-hidden="true" />}
                            </ShadcnButton>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="technique-cards-grid">
                {visibleModules.map((m) => {
                  const isSelected = kind === m.kind;
                  const meta = TECHNIQUE_METADATA[m.kind];
                  return (
                    <ShadcnButton unstyled
                      key={m.kind}
                      type="button"
                      className={`technique-card ${isSelected ? "selected" : ""}`}
                      onClick={() => onSelectModule(m.kind)}
                      aria-pressed={isSelected}
                    >
                      <div className="card-top">
                        <TechniqueGlyph kind={m.kind} theme={theme} size={22} className="card-glyph" />
                        <span className="card-tag">{meta?.tag ?? m.group}</span>
                      </div>
                      <div className="card-title">{m.label}</div>
                      <div className="card-subtitle">
                        {meta?.subTitle ?? m.description}
                      </div>
                      {isSelected && (
                        <span className="card-active-pill">✓ 当前使用中</span>
                      )}
                      {isSelected && <span className="card-active-glow" aria-hidden="true" />}
                    </ShadcnButton>
                  );
                })}
              </div>
            )}

            {visibleModules.length === 0 && (
              <div className="no-techniques-found">
                <p>未发现符合条件的术数技法，请尝试更改搜索词。</p>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="secondary-modal-footer xy-overlay-foot">
          <span className="footer-hint">
             点击任意技法磁贴即刻切换并返回 · 按 <kbd>Esc</kbd> 或点击遮罩随时返回
          </span>
          <div className="footer-current-technique">
            <span>当前使用：</span>
            <strong>{activeModule.label}</strong>
          </div>
        </div>
        {children}
      </DialogPopup>
    </div>
    </DialogPortal>
  </Dialog>;
}
