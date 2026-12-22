import React, { createContext, useContext, type ReactNode } from "react";
import { ArrowLeft, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { RESPONSIVE_QUERIES } from "@/design/breakpoints";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import "./xuanshi-mobile.css";

export interface XuanShiEmbedState {
  embedded: boolean;
  isPhoneOverride?: boolean;
}

const XuanShiEmbedContext = createContext<XuanShiEmbedState>({ embedded: false });

export function XuanShiEmbedProvider({
  embedded = true,
  isPhone,
  children,
}: {
  embedded?: boolean;
  isPhone?: boolean;
  children: ReactNode;
}) {
  return (
    <XuanShiEmbedContext.Provider value={{ embedded, isPhoneOverride: isPhone }}>
      {children}
    </XuanShiEmbedContext.Provider>
  );
}

/**
 * 统一判断玄学史子页是否处于手机端视口。
 * compactHeader = phone：手机端顶部已提供分馆选择条，隐藏冗余桌面面包屑与大标题，释放首屏空间。
 */
export function useXuanShiMobile() {
  const ctx = useContext(XuanShiEmbedContext);
  const queriedPhone = useMediaQuery(RESPONSIVE_QUERIES.workbenchPhone, false, { widthFallback: true });
  const phone = ctx.isPhoneOverride ?? queriedPhone;
  return {
    embedded: ctx.embedded,
    phone,
    compactHeader: phone,
  };
}

export interface XuanShiMobileBackBarProps {
  backLabel?: string;
  title?: string;
  onBack: () => void;
  action?: ReactNode;
}

/**
 * 移动端详情页吸顶返回条：长文滚动到任意位置都可单手一键返回列表并操作收藏。
 */
export function XuanShiMobileBackBar({
  backLabel = "返回列表",
  title,
  onBack,
  action,
}: XuanShiMobileBackBarProps) {
  return (
    <div className="xy-xs-m-backbar" data-testid="xuanshi-mobile-backbar">
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="xy-xs-m-backbar-btn"
        onClick={onBack}
      >
        <ArrowLeft className="size-4 shrink-0" aria-hidden="true" />
        <span>{backLabel}</span>
      </Button>
      {title && <span className="xy-xs-m-backbar-title">{title}</span>}
      {action && <div className="xy-xs-m-backbar-action">{action}</div>}
    </div>
  );
}

export interface XuanShiMobileActionDockProps {
  ariaLabel?: string;
  children: ReactNode;
}

/**
 * 移动端详情页底部拇指操作栏（悬浮于手机端悬浮底栏上方，含排盘/观星/问灵枢等高频入口）。
 */
export function XuanShiMobileActionDock({
  ariaLabel = "详情快捷操作",
  children,
}: XuanShiMobileActionDockProps) {
  return (
    <div className="xy-xs-m-action-dock" role="toolbar" aria-label={ariaLabel} data-testid="xuanshi-mobile-action-dock">
      {children}
    </div>
  );
}

export interface ActiveFilterTag {
  key: string;
  label: string;
  onRemove: () => void;
}

/**
 * 移动端已选筛选条件的可一键移除标签条（紧贴搜索筛选行下方，清晰可见当前生效的筛选项）。
 */
export function XuanShiActiveFilterStrip({
  tags,
  onClearAll,
}: {
  tags: ActiveFilterTag[];
  onClearAll?: () => void;
}) {
  if (!tags.length) return null;
  return (
    <div className="xy-xs-m-active-tags" role="list" aria-label="已选筛选条件">
      {tags.map((tag) => (
        <button
          key={tag.key}
          type="button"
          className="xy-xs-m-active-tag"
          onClick={tag.onRemove}
          aria-label={`移除筛选 ${tag.label}`}
        >
          <span>{tag.label}</span>
          <X className="size-3 shrink-0" aria-hidden="true" />
        </button>
      ))}
      {tags.length > 1 && onClearAll && (
        <button type="button" className="xy-xs-m-clear-all" onClick={onClearAll}>
          清空全部
        </button>
      )}
    </div>
  );
}
