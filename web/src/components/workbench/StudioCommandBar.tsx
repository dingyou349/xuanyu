import { createContext, useContext, type ReactNode } from "react";
import { Bookmark, ChevronDown, Grid2x2, PanelLeftClose, PanelLeftOpen, Share2, SlidersHorizontal, Sparkles, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import { prefetchTechniquePicker } from "@/routes/routePrefetch";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { cn } from "../../design/cn";
import type { StudioViewMode } from "../../hooks/useStudioPreferences";
import { useWorkbenchChrome, useIsEmbeddedPreview } from "./WorkbenchChromeContext";
import { SameSubjectSwitchBar } from "./SameSubjectSwitchBar";
import "./studio-command-bar.css";

export interface StudioSegmentOption<T extends string> {
  value: T;
  label: ReactNode;
  icon?: ReactNode;
  title?: string;
  ariaLabel?: string;
  disabled?: boolean;
}

export interface StudioSegmentedControlProps<T extends string> {
  value: T;
  options: readonly StudioSegmentOption<T>[];
  onValueChange: (next: T) => void;
  onReselect?: (current: T) => void;
  ariaLabel: string;
  className?: string;
}

/** Precision segmented selector aligned with the unified sliding segmented indicator & touch floor. */
export function StudioSegmentedControl<T extends string>({
  value,
  options,
  onValueChange,
  onReselect,
  ariaLabel,
  className,
}: StudioSegmentedControlProps<T>) {
  return (
    <RadioGroup<T>
      liquidTabs
      data-shape="pill"
      className={cn("xy-segmented xy-studio-seg-group", className)}
      aria-label={ariaLabel}
      value={value}
      onValueChange={onValueChange}
    >
      {options.map((opt) => (
        <RadioGroupItem
          key={opt.value}
          variant="segment"
          nativeButton
          render={<button type="button" />}
          value={opt.value}
          disabled={opt.disabled}
          title={opt.title}
          aria-label={opt.ariaLabel}
          className="xy-studio-seg-item"
          onClick={onReselect ? () => { if (opt.value === value) onReselect(opt.value); } : undefined}
        >
          {opt.icon}
          <span>{opt.label}</span>
        </RadioGroupItem>
      ))}
    </RadioGroup>
  );
}

export interface StudioModeSwitchProps {
  value: StudioViewMode;
  onChange: (next: StudioViewMode) => void;
  ariaLabel: string;
  compact?: boolean;
  plainLabel?: string;
  proLabel?: string;
  compactPlainLabel?: string;
  compactProLabel?: string;
  className?: string;
}

/** Unified dual-persona switcher ("简明解读 / 专业研盘") shared by all flagship studios. */
export function StudioModeSwitch({
  value,
  onChange,
  ariaLabel,
  compact = false,
  plainLabel = "简明解读",
  proLabel = "专业研盘",
  compactPlainLabel = "简明",
  compactProLabel = "专业",
  className,
}: StudioModeSwitchProps) {
  return (
    <StudioSegmentedControl<StudioViewMode>
      ariaLabel={ariaLabel}
      value={value}
      onValueChange={onChange}
      className={className}
      options={[
        { value: "plain", label: compact ? compactPlainLabel : plainLabel },
        { value: "pro", label: compact ? compactProLabel : proLabel },
      ]}
    />
  );
}

export interface StudioToggleChipProps {
  pressed: boolean;
  onToggle: () => void;
  label: ReactNode;
  icon?: ReactNode;
  title?: string;
  disabled?: boolean;
  className?: string;
}

/** Micro toggle chip with 6px status indicator dot for board-level display toggles. */
export function StudioToggleChip({
  pressed,
  onToggle,
  label,
  icon,
  title,
  disabled,
  className,
}: StudioToggleChipProps) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      disabled={disabled}
      aria-pressed={pressed}
      title={title}
      onClick={onToggle}
      className={cn("xy-studio-toggle-chip", pressed && "is-on", className)}
    >
      <span className="xy-studio-toggle-dot" aria-hidden="true" />
      {icon}
      <span>{label}</span>
    </Button>
  );
}

export interface StudioActionButtonProps {
  onClick: (event: React.MouseEvent<HTMLButtonElement>) => void;
  children: ReactNode;
  variant?: "default" | "anchor" | "active";
  pressed?: boolean;
  disabled?: boolean;
  title?: string;
  ariaLabel?: string;
  ariaHasPopup?: "dialog" | "menu" | "listbox";
  ariaExpanded?: boolean;
  onPointerEnter?: () => void;
  onFocus?: () => void;
  className?: string;
}

export function StudioActionButton({
  onClick,
  children,
  variant = "default",
  pressed,
  disabled,
  title,
  ariaLabel,
  ariaHasPopup,
  ariaExpanded,
  onPointerEnter,
  onFocus,
  className,
}: StudioActionButtonProps) {
  const isEmbeddedPreview = useIsEmbeddedPreview();
  if (isEmbeddedPreview && className?.includes("xy-studio-ai-handoff-btn")) return null;
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      disabled={disabled}
      title={title}
      aria-label={ariaLabel}
      aria-pressed={pressed}
      aria-haspopup={ariaHasPopup}
      aria-expanded={ariaExpanded}
      onClick={onClick}
      onPointerEnter={onPointerEnter}
      onFocus={onFocus}
      className={cn(
        "xy-studio-action-btn",
        variant === "anchor" && "is-anchor",
        (variant === "active" || pressed) && "is-active",
        className,
      )}
    >
      {children}
    </Button>
  );
}

export function StudioCommandDivider({ className }: { className?: string }) {
  return <span className={cn("xy-studio-bar-sep", className)} aria-hidden="true" />;
}

const StudioCommandBarLeftExtraContext = createContext<ReactNode>(null);

/** Injects contextual inline view controls (e.g. 量化盘 4-view tabs) into StudioCommandBar's left flow. */
export function StudioCommandBarLeftExtraProvider({
  value,
  children,
}: {
  value: ReactNode;
  children: ReactNode;
}) {
  return (
    <StudioCommandBarLeftExtraContext.Provider value={value}>
      {children}
    </StudioCommandBarLeftExtraContext.Provider>
  );
}

/** Unified global 29-technique switcher button shared across StudioCommandBar, DirectionContextBar, and TechniqueInput. */
export function StudioTechniqueSwitcherButton({
  className,
  labelOverride,
}: {
  className?: string;
  labelOverride?: string;
}) {
  const chrome = useWorkbenchChrome();
  if (!chrome?.isDesktop) return null;
  const label = labelOverride ?? chrome.switcherLabel ?? chrome.kindLabel;
  return (
    <StudioActionButton
      ariaLabel={`切换技法：当前${label}`}
      ariaHasPopup="dialog"
      title="切换技法（Alt+T 打开全览切换台）"
      onClick={chrome.onOpenTechniquePicker ?? chrome.onOpenCommandPalette}
      onPointerEnter={prefetchTechniquePicker}
      onFocus={prefetchTechniquePicker}
      className={cn("xy-studio-technique-switcher", className)}
    >
      <Grid2x2 size={13} aria-hidden="true" />
      <span className="max-w-[152px] truncate font-medium">{label}</span>
      <ChevronDown size={11} aria-hidden="true" />
    </StudioActionButton>
  );
}

export interface StudioSidebarControlSpec {
  /** Whether the desktop pin-sidebar button should be shown (typically desktop + pro mode). */
  canPin?: boolean;
  pinned: boolean;
  onTogglePin: () => void;
  drawerOpen: boolean;
  onOpenDrawer: (trigger?: HTMLElement) => void;
  settingsLabel?: string;
  settingsAriaLabel?: string;
  pinLabel?: string;
  unpinLabel?: string;
}

export interface StudioCommandBarProps {
  ariaLabel: string;
  left: ReactNode;
  center?: ReactNode;
  quickFunctions?: ReactNode;
  actions?: ReactNode;
  sidebarControl?: StudioSidebarControlSpec;
  /** Set true when studio actions already render their own single "问灵枢" button. */
  hasStudioAiAction?: boolean;
  className?: string;
}

/**
 * Unified 42px single-row desktop precision command rail (collapsing cleanly
 * to 2 balanced rows on mobile <= 767px).
 */
export function StudioCommandBar({
  ariaLabel,
  left,
  center,
  quickFunctions,
  actions,
  sidebarControl,
  hasStudioAiAction = false,
  className,
}: StudioCommandBarProps) {
  const chrome = useWorkbenchChrome();
  const isEmbeddedPreview = useIsEmbeddedPreview();
  const contextLeftExtra = useContext(StudioCommandBarLeftExtraContext);
  const desktopChrome = chrome?.isDesktop ? chrome : null;
  const showPinButton = Boolean(sidebarControl?.canPin && !isEmbeddedPreview);
  const effectivePinned = Boolean(sidebarControl?.canPin && sidebarControl?.pinned && !isEmbeddedPreview);
  const showSettingsButton = Boolean(sidebarControl && !effectivePinned);
  const hasDesktopRight = Boolean(
    desktopChrome &&
      (desktopChrome.canSwitchProfile ||
        (desktopChrome.canAskAi && !hasStudioAiAction && !isEmbeddedPreview) ||
        desktopChrome.canSave ||
        desktopChrome.canExport),
  );
  const hasActions = Boolean(actions || hasDesktopRight || showPinButton || showSettingsButton);

  return (
    <header className={cn("xy-studio-bar", className)} aria-label={ariaLabel} data-testid={desktopChrome ? "studio-command-bar" : undefined}>
      <div className="xy-studio-bar-left">
        {desktopChrome && !desktopChrome.hideTechniqueButton ? (
          <>
            <StudioTechniqueSwitcherButton />
            {desktopChrome.natalQuickSwitch && !isEmbeddedPreview ? (
              <SameSubjectSwitchBar
                activeMenuId={desktopChrome.natalQuickSwitch.activeMenuId}
                activeKind={desktopChrome.natalQuickSwitch.activeKind}
                profileName={desktopChrome.natalQuickSwitch.profileName}
                onSwitch={desktopChrome.natalQuickSwitch.onSwitch}
              />
            ) : null}
            <StudioCommandDivider />
          </>
        ) : null}
        {left}
        {contextLeftExtra}
      </div>
      {center ? <div className="xy-studio-bar-center">{center}</div> : null}
      <div className="xy-studio-bar-right">
        {quickFunctions ? <div className="xy-studio-quick-slot">{quickFunctions}</div> : null}
        {quickFunctions && hasActions ? <span className="xy-studio-bar-sep xy-studio-bar-sep-quick" aria-hidden="true" /> : null}
        {hasActions ? (
          <div className="xy-studio-bar-actions">
            {actions}
            {desktopChrome?.chartName && desktopChrome.chartName !== desktopChrome.profileName ? (
              <span className="max-w-[136px] truncate text-xs font-medium text-xy-text-secondary">
                {desktopChrome.chartName}
              </span>
            ) : null}
            {desktopChrome?.canSwitchProfile && desktopChrome.profileName ? (
              <StudioActionButton
                ariaLabel={`切换档案：${desktopChrome.profileName}`}
                ariaHasPopup="dialog"
                title="快速切换生辰档案（Alt+P）"
                onClick={(event) => desktopChrome.onSwitchProfile(event.currentTarget)}
              >
                <User size={13} aria-hidden="true" />
                <span className="max-w-[96px] truncate">{desktopChrome.profileName}</span>
              </StudioActionButton>
            ) : null}
            {desktopChrome?.canAskAi && !hasStudioAiAction && !isEmbeddedPreview ? (
              <StudioActionButton
                ariaLabel="问灵枢"
                title="带当前盘面数据向灵枢 AI 深度追问"
                onClick={desktopChrome.onAskAi}
              >
                <Sparkles size={13} aria-hidden="true" />
                <span>问灵枢</span>
              </StudioActionButton>
            ) : null}
            {desktopChrome?.canSave ? (
              <StudioActionButton
                ariaLabel="保存"
                title="保存当前命盘或案例"
                onClick={desktopChrome.onSave}
              >
                <Bookmark size={13} aria-hidden="true" />
                <span>保存</span>
              </StudioActionButton>
            ) : null}
            {desktopChrome?.canExport ? (
              <StudioActionButton
                ariaLabel="分享与导出"
                ariaHasPopup="dialog"
                title="精美长图、文档导出与跨端二维码"
                onClick={desktopChrome.onOpenShareExport}
              >
                <Share2 size={13} aria-hidden="true" />
                <span>分享与导出</span>
              </StudioActionButton>
            ) : null}
            {showPinButton && sidebarControl ? (
              <StudioActionButton
                variant={sidebarControl.pinned ? "active" : "default"}
                pressed={sidebarControl.pinned}
                title={sidebarControl.pinned ? "收起左侧固定参数栏" : "在左侧固定参数栏"}
                onClick={() => sidebarControl.onTogglePin()}
              >
                {sidebarControl.pinned ? (
                  <PanelLeftClose size={13} aria-hidden="true" />
                ) : (
                  <PanelLeftOpen size={13} aria-hidden="true" />
                )}
                <span>
                  {sidebarControl.pinned
                    ? (sidebarControl.unpinLabel ?? "收起参数栏")
                    : (sidebarControl.pinLabel ?? "固定参数栏")}
                </span>
              </StudioActionButton>
            ) : null}
            {showSettingsButton && sidebarControl ? (
              <StudioActionButton
                variant="anchor"
                ariaLabel={sidebarControl.settingsAriaLabel}
                ariaHasPopup="dialog"
                ariaExpanded={sidebarControl.drawerOpen}
                onClick={(event) => sidebarControl.onOpenDrawer(event.currentTarget)}
              >
                <SlidersHorizontal size={13} aria-hidden="true" />
                <span>
                  {isEmbeddedPreview && sidebarControl.settingsLabel === "命盘参数"
                    ? "参数"
                    : (sidebarControl.settingsLabel ?? "参数")}
                </span>
              </StudioActionButton>
            ) : null}
          </div>
        ) : null}
      </div>
    </header>
  );
}
