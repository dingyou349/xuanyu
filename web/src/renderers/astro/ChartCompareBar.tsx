import { navigateAppPath } from "../../routes/router";
import { useEffect, useMemo, useState } from "react";
import { CalendarClock, Compass, Sparkles, UserPlus, Users } from "lucide-react";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger } from "@/components/ui/select";
import { cn } from "../../design/cn";
import { resolveTechniqueCapabilities } from "../../design/techniqueCapabilities";
import { getActiveProfileId, getStoredProfiles, type UserProfile } from "../../profile/profileManager";
import { useIsEmbeddedPreview } from "../../components/workbench/WorkbenchChromeContext";
import { dispatchOracleAsk } from "../../ai/oracleBridge";
import "./chart-compare-bar.css";

export type ChartCompareMode = "single" | "synastry" | "transit";

export interface ChartCompareAskContext {
  mode: ChartCompareMode;
  secondaryProfile: UserProfile | null;
  prompt: string;
}

export interface ChartCompareBarProps {
  /** Western astrology technique identifier used when handing off to AI (e.g. "astrology"). */
  technique: string;
  /** Human-readable astrology label (e.g. "西洋占星"). */
  techniqueLabel: string;
  /** Primary chart / person label. */
  primaryLabel: string;
  /** Optional explicit primary profile ID to exclude from secondary profile candidates. */
  primaryProfileId?: string;
  /** Supported compare modes for the current astrology studio. Must be declared explicitly (no silent defaults). */
  supportedModes: readonly ChartCompareMode[];
  /** Controlled compare mode. */
  mode?: ChartCompareMode;
  defaultMode?: ChartCompareMode;
  onModeChange?: (next: ChartCompareMode) => void;
  /** Optional external profiles list (defaults to stored user profiles). */
  profiles?: readonly UserProfile[];
  /** Selected 2nd profile ID (controlled). */
  secondaryProfileId?: string;
  onSecondaryProfileChange?: (profile: UserProfile | null) => void;
  /** Summary text displayed in transit mode (e.g. "2026 丙午流年" or "太阳返照 / 推运"). */
  transitSummary?: string;
  /** Optional native studio action when entering or triggering synastry mode. */
  onOpenSynastry?: (secondaryProfile: UserProfile | null) => void;
  synastryActionLabel?: string;
  /** Optional native studio action when entering or triggering transit/luck mode. */
  onOpenTransit?: () => void;
  transitActionLabel?: string;
  /** Optional prompt override or handler for "✦ 问此盘 / 问对比". */
  onAskAi?: (context: ChartCompareAskContext) => void;
  /** Optional custom handler when user has no 2nd profile and clicks guide action. */
  onCreateSecondProfile?: () => void;
  /** On compact phones whose command bar already shows profile & AI CTA, hide duplicate single-mode pill & AI button. */
  compactHideSingleExtras?: boolean;
  className?: string;
}

const MODE_META: Record<ChartCompareMode, { label: string; shortLabel: string }> = {
  single: { label: "单盘", shortLabel: "单盘" },
  synastry: { label: "双人合盘", shortLabel: "合盘" },
  transit: { label: "本命×流年推运", shortLabel: "推运" },
};

function navigateToProfileSetup() {
  if (typeof window === "undefined") return;
  const evt = new CustomEvent("xuanyu:open-new-profile", { cancelable: true });
  window.dispatchEvent(evt);
  if (!evt.defaultPrevented) {
    navigateAppPath("/profile");
  }
}

/**
 * Western Astrology comparison toolbar (`单盘 / 双人合盘 / 本命×流年推运`).
 * Strictly gated by `resolveTechniqueCapabilities` and real callback handlers so
 * non-astrology studios can never silently expose unsupported synastry or transit modes.
 */
export function ChartCompareBar({
  technique,
  techniqueLabel,
  primaryLabel,
  primaryProfileId,
  supportedModes,
  mode: controlledMode,
  defaultMode = "single",
  onModeChange,
  profiles: externalProfiles,
  secondaryProfileId: controlledSecondaryId,
  onSecondaryProfileChange,
  transitSummary,
  onOpenSynastry,
  synastryActionLabel = "打开合盘工作台",
  onOpenTransit,
  transitActionLabel = "同步推运",
  onAskAi,
  onCreateSecondProfile,
  compactHideSingleExtras = false,
  className,
}: ChartCompareBarProps) {
  const embeddedPreview = useIsEmbeddedPreview();
  const capabilities = resolveTechniqueCapabilities({ kind: technique });
  const effectiveModes = useMemo<ChartCompareMode[]>(() => {
    if (!capabilities.supportsAstroCompareBar) return ["single"];
    const filtered = supportedModes.filter((itemMode) => {
      if (itemMode === "synastry") return Boolean(onOpenSynastry);
      if (itemMode === "transit") return Boolean(onOpenTransit) || Boolean(onModeChange);
      return true;
    });
    return filtered.length > 0 ? filtered : ["single"];
  }, [supportedModes, capabilities.supportsAstroCompareBar, onOpenSynastry, onOpenTransit, onModeChange]);

  const [internalMode, setInternalMode] = useState<ChartCompareMode>(() =>
    effectiveModes.includes(defaultMode) ? defaultMode : (effectiveModes[0] ?? "single"),
  );
  const rawMode = controlledMode ?? internalMode;
  const mode: ChartCompareMode = effectiveModes.includes(rawMode) ? rawMode : (effectiveModes[0] ?? "single");

  const [storedProfiles, setStoredProfiles] = useState<UserProfile[]>(() =>
    externalProfiles ? [...externalProfiles] : getStoredProfiles(),
  );
  useEffect(() => {
    if (externalProfiles) {
      setStoredProfiles([...externalProfiles]);
      return;
    }
    const sync = () => setStoredProfiles(getStoredProfiles());
    sync();
    window.addEventListener("xuanyu:profiles_changed", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("xuanyu:profiles_changed", sync);
      window.removeEventListener("storage", sync);
    };
  }, [externalProfiles]);

  const resolvedPrimaryId = primaryProfileId ?? getActiveProfileId();
  const secondaryCandidates = useMemo(
    () => storedProfiles.filter((profile) => profile.id !== resolvedPrimaryId),
    [storedProfiles, resolvedPrimaryId],
  );

  const [internalSecondaryId, setInternalSecondaryId] = useState<string>("");
  const activeSecondaryId = controlledSecondaryId ?? internalSecondaryId;
  const selectedSecondary = useMemo(() => {
    if (secondaryCandidates.length === 0) return null;
    return (
      secondaryCandidates.find((p) => p.id === activeSecondaryId) ??
      secondaryCandidates[0] ??
      null
    );
  }, [secondaryCandidates, activeSecondaryId]);

  if (embeddedPreview) return null;

  const handleModeChange = (next: ChartCompareMode) => {
    if (!effectiveModes.includes(next)) return;
    if (controlledMode === undefined) setInternalMode(next);
    onModeChange?.(next);
  };

  const handleSelectSecondary = (nextId: string | null) => {
    if (!nextId) return;
    if (controlledSecondaryId === undefined) setInternalSecondaryId(nextId);
    const found = secondaryCandidates.find((p) => p.id === nextId) ?? null;
    onSecondaryProfileChange?.(found);
  };

  const handleAsk = () => {
    let prompt: string;
    if (mode === "synastry" && selectedSecondary) {
      prompt = `请以${techniqueLabel}视角，对比分析「${primaryLabel}」与第 2 档案「${selectedSecondary.name}」（${selectedSecondary.date} ${selectedSecondary.time.slice(0, 5)}）的合盘互动、互补与注意事项。`;
    } else if (mode === "synastry") {
      prompt = `我想做${techniqueLabel}双人合盘对比，当前主盘为「${primaryLabel}」，请说明合盘主要考察哪些维度，以及需要补充第 2 位生辰的哪些信息。`;
    } else if (mode === "transit") {
      const transitDesc = transitSummary ? `（${transitSummary}）` : "";
      prompt = `请结合「${primaryLabel}」的${techniqueLabel}本命盘与当前流年推运${transitDesc}，分析近期的核心变化重点与应对建议。`;
    } else {
      prompt = `请结合「${primaryLabel}」的${techniqueLabel}单盘核心结构，为我做一次清晰的重点解读。`;
    }

    const context: ChartCompareAskContext = {
      mode,
      secondaryProfile: mode === "synastry" ? selectedSecondary : null,
      prompt,
    };

    if (onAskAi) {
      onAskAi(context);
      return;
    }

    dispatchOracleAsk({
      label:
        mode === "synastry"
          ? `${techniqueLabel}合盘 · ${primaryLabel}${selectedSecondary ? ` × ${selectedSecondary.name}` : ""}`
          : mode === "transit"
            ? `${techniqueLabel}推运 · ${primaryLabel}`
            : `${techniqueLabel} · ${primaryLabel}`,
      prompt,
      technique,
      anchor: primaryLabel,
    });
  };

  const askButtonText = mode === "single" ? "问此盘" : "问对比";
  const hideSingleExtras = compactHideSingleExtras && mode === "single";

  return (
    <div
      className={cn("xy-compare-bar", hideSingleExtras && "is-compact-single", className)}
      role="region"
      aria-label={`${techniqueLabel}多盘对比条`}
      data-compare-mode={mode}
    >
      <div className="xy-compare-left">
        {effectiveModes.length > 1 ? (
          <RadioGroup<ChartCompareMode>
            className="xy-compare-modes"
            aria-label="盘面比对模式"
            value={mode}
            onValueChange={handleModeChange}
          >
            {effectiveModes.map((itemMode) => (
              <RadioGroupItem
                key={itemMode}
                variant="segment"
                nativeButton
                render={<button type="button" />}
                value={itemMode}
                aria-label={MODE_META[itemMode].label}
                className="xy-compare-mode-btn"
              >
                {itemMode === "single" ? (
                  <Compass size={12} aria-hidden="true" />
                ) : itemMode === "synastry" ? (
                  <Users size={12} aria-hidden="true" />
                ) : (
                  <CalendarClock size={12} aria-hidden="true" />
                )}
                <span className="xy-compare-label-full">{MODE_META[itemMode].label}</span>
                <span className="xy-compare-label-short" aria-hidden="true">
                  {MODE_META[itemMode].shortLabel}
                </span>
              </RadioGroupItem>
            ))}
          </RadioGroup>
        ) : null}

        {!hideSingleExtras ? (
          <div className="xy-compare-context">
            {mode === "single" ? (
              <span className="xy-compare-pill" title={primaryLabel}>
                主盘：{primaryLabel}
              </span>
            ) : null}

          {mode === "synastry" ? (
            secondaryCandidates.length > 0 && selectedSecondary ? (
              <>
                <Select
                  value={selectedSecondary.id}
                  onValueChange={(val) => handleSelectSecondary(val ? String(val) : null)}
                >
                  <SelectTrigger
                    aria-label="选择第 2 对比档案"
                    className="xy-compare-select-trigger"
                  >
                    <span>
                      第 2 档案：{selectedSecondary.name}（
                      <span className="xy-telemetry-num">{selectedSecondary.date}</span>）
                    </span>
                  </SelectTrigger>
                  <SelectContent>
                    {secondaryCandidates.map((profile) => (
                      <SelectItem key={profile.id} value={profile.id}>
                        {profile.name} · {profile.date} {profile.time.slice(0, 5)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {onOpenSynastry ? (
                  <button
                    type="button"
                    className="xy-compare-action-btn"
                    onClick={() => onOpenSynastry(selectedSecondary)}
                  >
                    <Users size={12} aria-hidden="true" />
                    <span>{synastryActionLabel}</span>
                  </button>
                ) : null}
              </>
            ) : (
              <div className="xy-compare-empty-guide">
                <span>暂无第 2 生辰档案</span>
                <button
                  type="button"
                  className="xy-compare-action-btn"
                  onClick={() => {
                    if (onCreateSecondProfile) onCreateSecondProfile();
                    else navigateToProfileSetup();
                  }}
                >
                  <UserPlus size={12} aria-hidden="true" />
                  <span>前往新建第 2 档案</span>
                </button>
                {onOpenSynastry ? (
                  <button
                    type="button"
                    className="xy-compare-action-btn"
                    onClick={() => onOpenSynastry(null)}
                  >
                    <span>{synastryActionLabel}</span>
                  </button>
                ) : null}
              </div>
            )
          ) : null}

            {mode === "transit" ? (
              <>
                <span className="xy-compare-pill xy-telemetry-num">
                  {transitSummary ? `推运对照：${transitSummary}` : "本命盘 × 当前流年推运"}
                </span>
                {onOpenTransit ? (
                  <button
                    type="button"
                    className="xy-compare-action-btn"
                    onClick={onOpenTransit}
                  >
                    <CalendarClock size={12} aria-hidden="true" />
                    <span>{transitActionLabel}</span>
                  </button>
                ) : null}
              </>
            ) : null}
          </div>
        ) : null}
      </div>

      {!hideSingleExtras ? (
        <div className="xy-compare-right">
          <button
            type="button"
            className="xy-compare-ai-btn"
            aria-label={`AI ${askButtonText}`}
            onClick={handleAsk}
          >
            <Sparkles size={12} aria-hidden="true" />
            <span>✦ {askButtonText}</span>
          </button>
        </div>
      ) : null}
    </div>
  );
}
