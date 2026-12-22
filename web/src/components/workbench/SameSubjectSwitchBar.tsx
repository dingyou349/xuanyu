import { cn } from "../../design/cn";
import "./same-subject-switch-bar.css";

export interface NatalQuickSwitchItem {
  id: string;
  kind: string;
  menuId: string;
  label: string;
}

export const NATAL_QUICK_SWITCH_ITEMS: readonly NatalQuickSwitchItem[] = [
  { id: "bazi", kind: "bazi", menuId: "bazi", label: "八字" },
  { id: "ziwei", kind: "ziwei", menuId: "ziwei", label: "紫微" },
  { id: "astrochart", kind: "astrology", menuId: "astrochart", label: "占星" },
  { id: "guolao", kind: "qizhengkin", menuId: "guolao", label: "七政" },
  { id: "indiachart", kind: "india", menuId: "indiachart", label: "印占" },
];

export interface SameSubjectSwitchBarProps {
  activeMenuId?: string;
  activeKind?: string;
  profileName?: string;
  onSwitch: (kind: string, menuId: string) => void;
  className?: string;
}

/**
 * Astrolog / Wenzhen style single-subject natal quick-switch strip.
 * Only mounted on desktop standalone natal workbenches (strictly capability-isolated).
 */
export function SameSubjectSwitchBar({
  activeMenuId,
  activeKind,
  profileName,
  onSwitch,
  className,
}: SameSubjectSwitchBarProps) {
  return (
    <nav
      className={cn("xy-natal-switch-bar", className)}
      aria-label={profileName ? `${profileName}同命主快捷切盘` : "同命主快捷切盘"}
      data-testid="same-subject-switch-bar"
    >
      {NATAL_QUICK_SWITCH_ITEMS.map((item) => {
        const isActive = activeMenuId === item.menuId || activeKind === item.kind;
        return (
          <button
            key={item.id}
            type="button"
            className={cn("xy-natal-switch-pill", isActive && "is-active")}
            aria-current={isActive ? "page" : undefined}
            title={`以当前命主切换至${item.label}`}
            onClick={() => {
              if (!isActive) onSwitch(item.kind, item.menuId);
            }}
          >
            {item.label}
          </button>
        );
      })}
    </nav>
  );
}
