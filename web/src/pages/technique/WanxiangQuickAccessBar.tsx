import { useEffect, useState } from "react";
import { Star } from "lucide-react";
import { Icon } from "../../design/icons";
import { menuById } from "../../design/workbench";
import {
  getQuickAccessTechniques,
  PINNED_TECHNIQUES_EVENT,
  togglePinnedTechnique,
  type QuickAccessTechniqueItem,
} from "../../routes/recentTechniques";
import { prefetchTechniqueWorkspace } from "../../routes/routePrefetch";
import "./wanxiang-quick-access.css";

export interface WanxiangQuickAccessBarProps {
  onSelectTarget: (menu: string, subtab?: string) => void;
}

export function WanxiangQuickAccessBar({ onSelectTarget }: WanxiangQuickAccessBarProps) {
  const [items, setItems] = useState<QuickAccessTechniqueItem[]>(() => getQuickAccessTechniques(4));

  useEffect(() => {
    const sync = () => setItems(getQuickAccessTechniques(4));
    window.addEventListener(PINNED_TECHNIQUES_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(PINNED_TECHNIQUES_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  if (items.length === 0) return null;

  const hasPinnedOrRecent = items.some((item) => item.source !== "starter");

  return (
    <section className="xy-wx-quick-bar" aria-label="最近用过与我的置顶">
      <div className="xy-wx-quick-head">
        <span className="xy-wx-quick-label">
          {hasPinnedOrRecent ? "常用与最近" : "新手常看"}
        </span>
        <span className="xy-wx-quick-hint">点星标置顶</span>
      </div>
      <div className="xy-wx-quick-grid">
        {items.map((item) => {
          const menu = menuById(item.menuId);
          const tab = item.subtabId ? menu?.subtabs?.find((sub) => sub.id === item.subtabId) : menu?.subtabs?.[0];
          const warm = () => {
            const targetKind = tab?.kind ?? menu?.kind ?? "";
            const targetVariant = tab?.variant ?? (targetKind === "zeri" ? tab?.id : undefined);
            prefetchTechniqueWorkspace(targetKind, targetVariant, item.menuId);
          };
          return (
            <div
              key={`${item.menuId}:${item.subtabId ?? ""}`}
              className={`xy-wx-quick-chip${item.pinned ? " is-pinned" : ""}`}
            >
              <button
                type="button"
                className="xy-wx-quick-launch"
                onPointerEnter={warm}
                onFocus={warm}
                onPointerDown={warm}
                onTouchStart={warm}
                onClick={() => onSelectTarget(item.menuId, item.subtabId)}
              >
                <span className="xy-wx-quick-icon" aria-hidden="true">
                  <Icon name={menu?.icon ?? "sparkle"} size={15} />
                </span>
                <span className="xy-wx-quick-name">{item.label}</span>
              </button>
              <button
                type="button"
                className={`xy-wx-quick-pin${item.pinned ? " is-pinned" : ""}`}
                aria-label={item.pinned ? `取消置顶${item.label}` : `置顶${item.label}`}
                aria-pressed={item.pinned}
                title={item.pinned ? "取消置顶" : "置顶到常用"}
                onClick={() => {
                  togglePinnedTechnique(item.menuId, item.subtabId);
                  setItems(getQuickAccessTechniques(4));
                }}
              >
                <Star className="size-3.5" fill={item.pinned ? "currentColor" : "none"} aria-hidden="true" />
              </button>
            </div>
          );
        })}
      </div>
    </section>
  );
}
