import { navigateAppPath } from "../../routes/router";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button as ShadcnButton } from "@/components/ui/button";
import { AlertCircle, ArrowUpRight, BookOpen, User } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { useMediaQuery } from "../../hooks/useMediaQuery";
import {
  getActiveProfile,
  isSampleProfile,
  SAMPLE_PROFILE_TOOLTIP,
  setActiveProfileId,
  touchProfileLastUsed,
  type UserProfile,
} from "../../profile/profileManager";
import { QuickProfileDrawer } from "../../profile/QuickProfileDrawer";
import { type TermPromptCard } from "../AiSolarTermChrome";
import type { AiNoModelPreview } from "../AiChatStreamView";
import { AgentFollowupBar } from "../hub/AgentFollowupBar";
import "./zen-oracle-opening.css";

export interface ZenOracleOpeningProps {
  /** Mounted chart or profile display name, if any. */
  mountedName?: string | null;
  /** Optional explicit active profile override. */
  activeProfile?: UserProfile | null;
  /** Optional callback to open profile editor/switcher. */
  onOpenProfile?: () => void;
  /** Short quiet subtitle beneath the Song serif prompt heading. */
  subtitle?: string;
  /** The centered sculptural OracleCommandBar rendered directly inside the Zen cover. */
  composerSlot: ReactNode;
  /** Up to 3 curated hairline contextual prompts. */
  prompts: readonly TermPromptCard[];
  disabled?: boolean;
  onSelectPrompt: (prompt: string) => void;
  onDirectSendPrompt?: (prompt: string) => void;
  /** One-click full life codex (一键起全盘命书) trigger. */
  onLaunchCodexBook?: () => void;
  /** Optional minimal notice (e.g. when model needs API setup or handoff came from Observation). */
  handoffSlot?: ReactNode;
  /** Optional no-model offline preview guide when neither cloud nor custom model is connected. */
  noModelPreview?: AiNoModelPreview | null;
  /** Optional structured followup chips rendered below prompts. */
  followups?: string[];
}

/**
 * Zen Oracle Opening Cover (宋刻留白 × 居中指挥舱)
 * ---------------------------------------------------------------------------
 * Replaces legacy stacked technique/personalization form cards with a calm,
 * museum-grade Song editorial opening centered around the sculptural composer.
 */
export function ZenOracleOpening({
  mountedName,
  activeProfile: activeProfileProp,
  onOpenProfile,
  subtitle,
  composerSlot,
  prompts,
  disabled = false,
  onSelectPrompt,
  onDirectSendPrompt,
  onLaunchCodexBook,
  handoffSlot,
  noModelPreview,
  followups,
}: ZenOracleOpeningProps) {
  const [storedProfile, setStoredProfile] = useState<UserProfile>(() => getActiveProfile());
  const [quickDrawerOpen, setQuickDrawerOpen] = useState(false);
  const supportsFinePointer = useMediaQuery("(hover: hover) and (pointer: fine)");

  useEffect(() => {
    if (activeProfileProp !== undefined || typeof window === "undefined") return undefined;
    const sync = () => setStoredProfile(getActiveProfile());
    window.addEventListener("xuanyu:active_profile_changed", sync);
    window.addEventListener("xuanyu:profiles_changed", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("xuanyu:active_profile_changed", sync);
      window.removeEventListener("xuanyu:profiles_changed", sync);
      window.removeEventListener("storage", sync);
    };
  }, [activeProfileProp]);

  const effectiveProfile = activeProfileProp ?? storedProfile;
  const profileIsSample = isSampleProfile(effectiveProfile) && (!mountedName || mountedName === effectiveProfile.name);
  const displayProfileName = mountedName || effectiveProfile.name || "未命名档案";
  const visiblePrompts = prompts.slice(0, 3);
  const heading = mountedName ? `观「${mountedName}」星历，欲解何惑？` : "以星为镜，今问何事？";
  const statusSubtitle = subtitle || "排盘与历典可离线使用，可直接提问或关联命盘推演。";

  const handleProfileClick = () => {
    if (onOpenProfile) {
      onOpenProfile();
      return;
    }
    if (typeof window === "undefined") return;
    const openQuickEvent = new CustomEvent("xuanyu:open-quick-profile", { cancelable: true });
    const handledByShell = !window.dispatchEvent(openQuickEvent);
    if (!handledByShell) {
      setQuickDrawerOpen(true);
    }
  };

  return (
    <div className="xy-zen-opening">
      <header className="xy-zen-opening-head">
        <ShadcnButton
          type="button"
          variant="ghost"
          size="xs"
          className="xy-zen-profile-pill"
          data-liquid-glass="pill"
          onClick={handleProfileClick}
          title={profileIsSample ? SAMPLE_PROFILE_TOOLTIP : "点此切换或新建生辰档案"}
          aria-label={
            profileIsSample
              ? `${SAMPLE_PROFILE_TOOLTIP}，当前档案 ${displayProfileName}`
              : `当前活动档案 ${displayProfileName}，点此切换档案`
          }
        >
          <User size={13} aria-hidden="true" className="xy-zen-profile-icon" />
          <span className="xy-zen-profile-name">{displayProfileName}</span>
          <span className="xy-zen-profile-date xy-telemetry-num">
            {effectiveProfile.date} {(effectiveProfile.time || "").slice(0, 5)}
          </span>
          {profileIsSample && <span className="xy-zen-sample-tag">示例</span>}
        </ShadcnButton>

        <h2 className="xy-zen-motto">{heading}</h2>
        <p className="xy-zen-subtitle">{statusSubtitle}</p>
      </header>

      {handoffSlot && <div className="xy-zen-handoff">{handoffSlot}</div>}

      {noModelPreview && (
        <div className="xy-zen-handoff">
          <Alert variant="default">
            <AlertCircle className="size-4" aria-hidden="true" />
            <AlertTitle>{noModelPreview.title}</AlertTitle>
            <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
              <span>{noModelPreview.message}</span>
              <div className="flex flex-wrap gap-2">
                {noModelPreview.onPrimary && (
                  <ShadcnButton type="button" size="xs" variant="default" onClick={noModelPreview.onPrimary}>
                    {noModelPreview.primaryLabel || "先排出真盘概览"}
                  </ShadcnButton>
                )}
                {noModelPreview.onSecondary && (
                  <ShadcnButton type="button" size="xs" variant="outline" onClick={noModelPreview.onSecondary}>
                    {noModelPreview.secondaryLabel || "去设置模型 / 登录"}
                  </ShadcnButton>
                )}
              </div>
            </AlertDescription>
          </Alert>
        </div>
      )}

      <div className="xy-zen-composer-stage">{composerSlot}</div>

      <div className="xy-zen-suggestions-area">
        {visiblePrompts.length > 0 && (
          <section className="xy-zen-prompt-list" aria-label="情境发问">
            {visiblePrompts.map((card) => (
              <ShadcnButton
                key={card.key}
                type="button"
                variant="ghost"
                size="xs"
                className="xy-zen-prompt-row"
                disabled={disabled}
                title={onDirectSendPrompt && supportsFinePointer ? "点击预填，Ctrl / ⌘ + 点击直接发问" : undefined}
                onClick={(event) => {
                  if (onDirectSendPrompt && (event.metaKey || event.ctrlKey)) {
                    onDirectSendPrompt(card.prompt);
                    return;
                  }
                  onSelectPrompt(card.prompt);
                }}
              >
                {card.tag && <span className="xy-zen-prompt-tag">{card.tag}</span>}
                <span className="xy-zen-prompt-title">{card.title}</span>
                <ArrowUpRight size={14} className="xy-zen-prompt-arrow" aria-hidden="true" />
              </ShadcnButton>
            ))}
          </section>
        )}

        {followups && followups.length > 0 && (
          <AgentFollowupBar
            followups={followups}
            disabled={disabled}
            onSelectFollowup={(q) => (onDirectSendPrompt ?? onSelectPrompt)(q)}
          />
        )}

        {onLaunchCodexBook && (
          <div className="xy-zen-codex-row">
            <ShadcnButton
              type="button"
              variant="ghost"
              size="xs"
              className="xy-zen-codex-trigger"
              disabled={disabled}
              onClick={onLaunchCodexBook}
            >
              <BookOpen size={14} aria-hidden="true" />
              <span className="xy-zen-codex-label">一键起全盘命书</span>
              <span className="xy-zen-codex-hint">全景详批 · 可导出海报</span>
              <ArrowUpRight size={13} className="xy-zen-prompt-arrow" aria-hidden="true" />
            </ShadcnButton>
          </div>
        )}
      </div>
      {quickDrawerOpen && (
        <QuickProfileDrawer
          isOpen={quickDrawerOpen}
          selectedId={effectiveProfile.id}
          onClose={() => setQuickDrawerOpen(false)}
          onSelectProfile={(profile) => {
            setActiveProfileId(profile.id);
            void touchProfileLastUsed(profile.id);
            setStoredProfile(profile);
          }}
          onManage={() => {
            navigateAppPath("/profile");
          }}
        />
      )}
    </div>
  );
}
