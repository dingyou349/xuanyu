import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import {
  Compass,
  Cpu,
  Database,
  Palette,
  Plug,
  SlidersHorizontal,
  Sparkles,
  UserCheck,
  Volume2,
} from "lucide-react";
import { AppModal } from "@/components/ui/adaptive-dialog";
import { MotionContentSwap, MotionSharedPill } from "../components/motion/MotionPrimitives";
import type { ChatMessage } from "../aiModelService";
import type { AiTemplateVariable } from "../ai/aiSendContext";
import type { useHubModelRuntime } from "../ai/hub/useHubModelRuntime";
import type { useHubWorkspacePrefs } from "../ai/hub/useHubWorkspacePrefs";
import type { TechniqueSettingsDomain } from "../design/techniqueCapabilities";
import type { AppearanceMode } from "../shell/PrecisionTopRail";
import type { Chart, Session } from "../types";
import { rememberSettingsTab, type SettingsTabId } from "./settingsEvents";
import { SettingsAccountSection } from "./SettingsAccountSection";
import { SettingsAppearanceSection } from "./SettingsAppearanceSection";
import { SettingsChartSection } from "./SettingsChartSection";
import { SettingsDataSection } from "./SettingsDataSection";
import { SettingsGeneralSection } from "./SettingsGeneralSection";
import { SettingsMcpSection } from "./SettingsMcpSection";
import { SettingsModelSection } from "./SettingsModelSection";
import { SettingsPersonalizationSection } from "./SettingsPersonalizationSection";
import { SettingsSpeechSection } from "./SettingsSpeechSection";
import "./chatgpt-settings.css";

export interface UnifiedSettingsHubContext {
  runtime: ReturnType<typeof useHubModelRuntime>;
  prefs: ReturnType<typeof useHubWorkspacePrefs>;
  currentChart?: Chart | null;
  hasCoordinator: boolean;
  activeMessages?: ChatMessage[];
  previewVariables: Record<AiTemplateVariable, string>;
  onFocusStage?: () => void;
  onSaveArchive?: () => void;
  onOpenDoctor: () => void;
  onOpenTaskCenter: () => void;
  onInsertIntoComposer: (text: string) => void;
}

export interface ChatGptSettingsModalProps {
  open: boolean;
  initialTab?: SettingsTabId;
  title?: string;
  appVersion?: string;
  session?: Session | null;
  hubContext?: UnifiedSettingsHubContext;
  activeDomains?: readonly TechniqueSettingsDomain[];
  activeTechniqueLabel?: string;
  onSelectAppearance?: (mode: AppearanceMode) => void;
  onLogin?: () => void;
  onSignOut?: () => void;
  onOpenSubscription?: () => void;
  onNavigate?: (page: string) => void;
  onOpenAbout?: () => void;
  onOpenLegal?: () => void;
  onClose: () => void;
}

interface SettingsCategoryItem {
  id: SettingsTabId;
  label: string;
  icon: typeof SlidersHorizontal;
}

const SETTINGS_CATEGORIES: readonly SettingsCategoryItem[] = [
  { id: "general", label: "通用", icon: SlidersHorizontal },
  { id: "appearance", label: "外观与装扮", icon: Palette },
  { id: "model", label: "模型与推演", icon: Cpu },
  { id: "mcp", label: "AI 工具接入", icon: Plug },
  { id: "personalization", label: "个性化", icon: Sparkles },
  { id: "speech", label: "语音", icon: Volume2 },
  { id: "chart", label: "排盘与历算", icon: Compass },
  { id: "data", label: "资料与数据", icon: Database },
  { id: "account", label: "账号与安全", icon: UserCheck },
];

/**
 * ChatGPT-style unified two-column Settings Center modal:
 * Left vertical 8-category rail on desktop (sticky horizontal pills on mobile) +
 * right scrollable hairline-separated setting rows.
 */
export function ChatGptSettingsModal({
  open,
  initialTab = "general",
  title = "设置",
  appVersion,
  session = null,
  hubContext,
  activeDomains,
  activeTechniqueLabel,
  onSelectAppearance,
  onLogin,
  onSignOut,
  onOpenSubscription,
  onNavigate,
  onOpenAbout,
  onOpenLegal,
  onClose,
}: ChatGptSettingsModalProps) {
  const [activeTab, setActiveTab] = useState<SettingsTabId>(initialTab);
  const tabRefs = useRef<Partial<Record<SettingsTabId, HTMLButtonElement | null>>>({});

  useEffect(() => {
    if (open) setActiveTab(initialTab);
  }, [initialTab, open]);

  useEffect(() => {
    if (!open) return;
    rememberSettingsTab(activeTab);
    const frame = window.requestAnimationFrame(() => {
      tabRefs.current[activeTab]?.scrollIntoView?.({
        block: "nearest",
        inline: "center",
      });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [activeTab, open]);

  const handleTabKeyDown = (index: number, event: KeyboardEvent<HTMLButtonElement>) => {
    const count = SETTINGS_CATEGORIES.length;
    let nextIdx = -1;
    if (event.key === "ArrowRight" || event.key === "ArrowDown") nextIdx = (index + 1) % count;
    else if (event.key === "ArrowLeft" || event.key === "ArrowUp") nextIdx = (index - 1 + count) % count;
    else if (event.key === "Home") nextIdx = 0;
    else if (event.key === "End") nextIdx = count - 1;
    if (nextIdx >= 0) {
      event.preventDefault();
      const target = SETTINGS_CATEGORIES[nextIdx];
      if (target) {
        setActiveTab(target.id);
        tabRefs.current[target.id]?.focus();
      }
    }
  };

  return (
    <AppModal
      open={open}
      title={title}
      width={860}
      popupClassName="xy-cgpt-settings-popup"
      onClose={onClose}
    >
      <div className="xy-cgpt-settings-layout">
        <div
          className="xy-cgpt-settings-nav"
          role="tablist"
          aria-label="灵枢设置分类"
        >
          {SETTINGS_CATEGORIES.map((cat, idx) => {
            const TabIcon = cat.icon;
            const selected = activeTab === cat.id;
            return (
              <button
                key={cat.id}
                ref={(node) => {
                  tabRefs.current[cat.id] = node;
                }}
                type="button"
                role="tab"
                id={`xy-settings-tab-${cat.id}`}
                tabIndex={selected ? 0 : -1}
                aria-selected={selected}
                aria-controls={`xy-settings-panel-${cat.id}`}
                className="xy-cgpt-settings-tab has-motion-pill"
                onClick={() => setActiveTab(cat.id)}
                onKeyDown={(e) => handleTabKeyDown(idx, e)}
              >
                {selected && (
                  <MotionSharedPill
                    layoutId="xy-cgpt-settings-tab-pill"
                    variant="nav"
                    className="xy-cgpt-settings-tab-pill-bg"
                  />
                )}
                <TabIcon className="xy-cgpt-settings-tab-icon relative z-[1]" aria-hidden="true" />
                <span className="relative z-[1]">{cat.label}</span>
              </button>
            );
          })}
        </div>

        <div
          id={`xy-settings-panel-${activeTab}`}
          role="tabpanel"
          aria-labelledby={`xy-settings-tab-${activeTab}`}
          className="xy-cgpt-settings-pane"
        >
          <MotionContentSwap contentKey={activeTab} offsetY={5} className="flex flex-col">
            {activeTab === "general" ? (
              <SettingsGeneralSection
                session={session}
                appVersion={appVersion}
                onOpenAbout={onOpenAbout}
                onOpenLegal={onOpenLegal}
                onClose={onClose}
              />
            ) : null}

            {activeTab === "appearance" ? (
              <SettingsAppearanceSection onSelectAppearance={onSelectAppearance} />
            ) : null}

            {activeTab === "model" ? (
              <SettingsModelSection
                session={session}
                hubContext={hubContext}
                onLogin={onLogin}
                onOpenMcpTab={() => setActiveTab("mcp")}
                onClose={onClose}
              />
            ) : null}

            {activeTab === "mcp" ? <SettingsMcpSection /> : null}

            {activeTab === "personalization" ? (
              <SettingsPersonalizationSection
                session={session}
                hubContext={hubContext}
                onClose={onClose}
              />
            ) : null}

            {activeTab === "speech" ? <SettingsSpeechSection /> : null}

            {activeTab === "chart" ? (
              <SettingsChartSection
                open={open}
                activeDomains={activeDomains}
                activeTechniqueLabel={activeTechniqueLabel}
                onClose={onClose}
              />
            ) : null}

            {activeTab === "data" ? (
              <SettingsDataSection session={session} hubContext={hubContext} />
            ) : null}

            {activeTab === "account" ? (
              <SettingsAccountSection
                session={session}
                onLogin={onLogin}
                onSignOut={onSignOut}
                onOpenSubscription={
                  onOpenSubscription ??
                  (hubContext ? () => hubContext.runtime.setIsSubscriptionOpen(true) : undefined)
                }
                onNavigate={onNavigate}
                onClose={onClose}
              />
            ) : null}
          </MotionContentSwap>
        </div>
      </div>
    </AppModal>
  );
}
