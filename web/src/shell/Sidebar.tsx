import { Button as ShadcnButton } from "@/components/ui/button";
import { BrandMark } from "@/components/shared/BrandMark";
import { useRef, type ReactNode } from "react";
import { Icon, type IconName } from "../design/icons";
import { useSolarTerm } from "../design/useSolarTerm";
import { bottomTabForPage } from "../routes/appRoute";
import { LanguageControl } from "../locale/LanguageControl";
import { PrimaryNavIndicator } from "./PrimaryNavIndicator";

interface NavItem {
  id: string;
  label: string;
  icon: IconName;
  page: string;
}

const PRIMARY_ITEMS: NavItem[] = [
  { id: "home", label: "观象", icon: "home", page: "home" },
  { id: "technique", label: "万象", icon: "technique", page: "techniques" },
  { id: "ai", label: "问策", icon: "ai", page: "ai" },
  { id: "lidian", label: "历典", icon: "compass", page: "lidian" },
  { id: "profile", label: "我的", icon: "user", page: "profile" },
];

const CONTENT_ITEMS: NavItem[] = [
  { id: "astrodata", label: "名人星盘数据库", icon: "database", page: "astrodata" },
  { id: "xuanshi", label: "中国玄学史", icon: "book", page: "xuanshi" },
  { id: "member", label: "会员与订单", icon: "wallet", page: "member" },
];

export interface SidebarProps {
  page: string;
  onNavigate: (page: string) => void;
  collapsed?: boolean;
  onToggle?: () => void;
  className?: string;
  account?: ReactNode;
}

/**
 * Desktop primary navigation. Collapses to an icon rail while keeping every
 * control accessible via its label/title.
 *
 * The header also carries the active solar-term eyebrow: 节气 is the app's
 * time signature, so the rail always states which term and pentad is in force.
 */
export function Sidebar({
  page,
  onNavigate,
  collapsed = false,
  onToggle,
  className = "",
  account,
}: SidebarProps) {
  const activeTab = bottomTabForPage(page);
  const solarTerm = useSolarTerm();
  const keyboard = useRef(false);

  const renderItem = (item: NavItem, isActive: boolean, primary = false) => (
    <ShadcnButton unstyled
      key={item.id}
      type="button"
      className={`xy-sidebar-item ${isActive ? "is-active" : ""}`.trim()}
      aria-label={item.label}
      aria-current={isActive ? "page" : undefined}
      title={collapsed ? item.label : undefined}
      onClick={(event) => { keyboard.current = event.detail === 0; onNavigate(item.page); }}
    >
      <Icon name={item.icon} size={20} />
      <span className="xy-sidebar-label">{item.label}</span>
      {primary && <span data-primary-nav-anchor aria-hidden="true" />}
    </ShadcnButton>
  );

  return (
    <aside
      className={`xy-sidebar ${collapsed ? "is-collapsed" : ""} ${className}`.trim()}
      aria-label="侧栏导航"
      data-collapsed={collapsed ? "true" : "false"}
    >
      <div className="xy-sidebar-head">
        <ShadcnButton unstyled
          type="button"
          className="xy-sidebar-brand"
          aria-label="玄语首页"
          onClick={() => onNavigate("home")}
        >
          <BrandMark />
          <span className="xy-sidebar-brand-copy">
            <strong>玄语</strong>
            <small>观星识己</small>
          </span>
        </ShadcnButton>
        {onToggle && (
          <ShadcnButton unstyled
            type="button"
            className="xy-sidebar-toggle"
            aria-label={collapsed ? "展开侧栏" : "收起侧栏"}
            title={collapsed ? "展开侧栏" : "收起侧栏"}
            aria-expanded={!collapsed}
            onClick={onToggle}
          >
            <Icon name={collapsed ? "chevron" : "back"} size={18} />
          </ShadcnButton>
        )}
      </div>

      <div
        className="xy-sidebar-term"
        aria-label={`当前节气 ${solarTerm.current.name}`}
        title={`${solarTerm.current.name} · ${solarTerm.pentad.label}${solarTerm.pentad.name} · ${solarTerm.current.traditionalColor}`}
      >
        <span className="xy-sidebar-term-dot" aria-hidden="true" />
        <span>{solarTerm.current.name} · {solarTerm.pentad.label}</span>
        <small className="xy-sidebar-term-color">{solarTerm.current.traditionalColor}</small>
      </div>

      <nav className="xy-sidebar-nav" aria-label="主导航">
        {PRIMARY_ITEMS.map((item) => renderItem(item, activeTab === item.id, true))}
        <PrimaryNavIndicator active={activeTab} axis="y" collapsed={collapsed} keyboard={keyboard} />
      </nav>

      <div className="xy-sidebar-group">
        <span className="xy-sidebar-group-label">内容</span>
        <nav className="xy-sidebar-nav" aria-label="内容">
          {CONTENT_ITEMS.map((item) => renderItem(item, page === item.id))}
        </nav>
      </div>

      <div className="xy-sidebar-language"><LanguageControl compact={collapsed} /></div>
      {account ? <div className="xy-sidebar-account">{account}</div> : null}
    </aside>
  );
}
