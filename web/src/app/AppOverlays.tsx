import { lazy, Suspense, useEffect, useState, type MutableRefObject } from "react";
import { resolveAppearanceMode, type AppearanceMode } from "../shell/PrecisionTopRail";
import { resolveThemeId } from "../design/theme";
import { readEffectiveSolarTerm } from "../design/solarTerms";
import type { PaperTone } from "../shell/appearance";
import type { ThemeId } from "../theme";
import type { QuantifiedView } from "../design/techniqueMenu";
import { resolveTechniqueCapabilities, type TechniqueTimeKind } from "../design/techniqueCapabilities";
import type { UserProfile } from "../profile/profileManager";
import type { ProfileEditorEntry } from "../profile/ProfileModal";
import { directionProfileKey as profileKey } from "../profile/profileIdentity";
import type { SaveOperation } from "../archive/SavePanel";
import { AppModals } from "../components/modals/AppModals";
import { sourceSignature } from "../ai/sourceIdentity";
import type { Chart, Kind, ResultProvenance, SavedCalculation, Session } from "../types";
import type { Route } from "../routes/appRoute";
import type { AiExportFormat } from "../platform/aiExport";
import { OPEN_SHARE_EXPORT_EVENT, type ShareExportTab } from "../components/shareExportEvent";
import { commercialFeaturesEnabled } from "../cloudCapabilities";
import { applyCosmeticDomAttributes, getCosmeticSnapshot, refreshCosmeticCatalog } from "../cosmetics/cosmeticStore";
import { TryOnFloatingBanner } from "../cosmetics/TryOnFloatingBanner";
import { scheduleIdleTask } from "../platform/idleSchedule";

function OverlayLoadingFallback({ label }: { label: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={`正在加载${label}`}
      className="pointer-events-none fixed inset-0 z-(--xy-z-modal) flex items-center justify-center"
    >
      <div className="inline-flex items-center gap-2 rounded-full border border-xy-border-strong bg-xy-surface-raised px-3.5 py-2 text-xs font-medium text-xy-text-secondary shadow-(--xy-shadow-floating)">
        <span className="xy-spinner" aria-hidden="true" />
        <span>正在加载{label}…</span>
      </div>
    </div>
  );
}

const QuickProfileDrawer = lazy(() =>
  import("../profile/QuickProfileDrawer").then(({ QuickProfileDrawer }) => ({
    default: QuickProfileDrawer,
  })),
);
const KeyboardShortcutsModal = lazy(() =>
  import("../shell/KeyboardShortcutsModal").then(({ KeyboardShortcutsModal }) => ({
    default: KeyboardShortcutsModal,
  })),
);
const SmallToolsDialog = lazy(() => import("../tools/SmallToolsDialog"));
const QuickAskSheet = lazy(() => import("../ai/QuickAskSheet"));
const AboutModal = lazy(() =>
  import("../components/AboutModal").then((m) => ({ default: m.AboutModal })),
);
const LingShuCommandPalette = lazy(() =>
  import("../shell/LingShuCommandPalette").then((m) => ({ default: m.LingShuCommandPalette })),
);
const TechniquePicker = lazy(() =>
  import("../pages/technique/TechniquePicker").then((m) => ({ default: m.TechniquePicker })),
);
const ShareExportStudioModal = lazy(() =>
  import("../components/ShareExportStudioModal").then((m) => ({ default: m.ShareExportStudioModal })),
);

export interface AppOverlaysProps {
  pickerOpen: boolean;
  onOpenPicker?: () => void;
  onClosePicker: () => void;
  commandPaletteOpen: boolean;
  onOpenCommandPalette?: () => void;
  onCloseCommandPalette: () => void;
  onToggleShortcut?: (shortcutKey: string, menuId: string) => void;
  activeProfile: UserProfile;
  page: Route["page"];
  pickerMenuId?: string;
  pickerSubtabId?: string;
  customShortcuts: string[];
  theme: ThemeId;
  paperTone: PaperTone;
  onSelectTechnique: (
    nextKind: Kind,
    nextMenu: string,
    nextSubtab?: string,
    nextView?: QuantifiedView,
  ) => void;
  onOpenPickerTarget: (
    nextMenu: string,
    nextSubtab?: string,
    nextView?: QuantifiedView,
  ) => void;
  onApplyProfile: (profile: UserProfile) => void;
  onNotice: (text: string) => void;
  onNavigate: (page: Route["page"]) => void;
  onSelectAppearance: (mode: AppearanceMode) => void;
  onQuickCastQimen: () => void;
  onOpenSmallTools: () => void;
  onNewChart: () => void;

  quickProfileVisited: boolean;
  quickProfileOpen: boolean;
  usingProfile: boolean;
  onCloseQuickProfile: () => void;
  quickProfileTrigger: MutableRefObject<HTMLElement | undefined>;
  showProfileModal: boolean;
  onOpenProfileModal: (trigger?: HTMLElement) => void;
  onSetProfileEditorEntry: (entry: ProfileEditorEntry | undefined) => void;

  saveChart: SavedCalculation | null;
  saveKey: string;
  generation: number;
  saveOperations: SaveOperation[];
  saveProvenance: ResultProvenance;
  onOpenAuth: (mode?: "login" | "register") => void;
  onCloseModal: () => void;
  auth: "login" | "register" | null;
  onAuthenticated: (nextSession: Session, mode: "login" | "register") => void;
  onToggleAuthMode: (mode: "login" | "register") => void;
  profileEditorEntry?: ProfileEditorEntry;
  profileModalTrigger: MutableRefObject<HTMLElement | undefined>;
  onCloseProfileModal: () => void;
  handledProfileEvent: MutableRefObject<{ key: string } | null>;
  showWheelDatePicker: boolean;
  onCloseWheelDatePicker: () => void;
  datePickerTimeKind?: TechniqueTimeKind;
  allowTrueSolarTime?: boolean;
  formDraft: Record<string, string>;
  onChangeFormDraft: (next: Record<string, string>) => void;
  showWheelCityPicker: boolean;
  onCloseWheelCityPicker: () => void;

  showAboutModal: boolean;
  onCloseAboutModal: () => void;
  appVersion: string;
  aboutModalTab: "about" | "legal";

  openedSmallTools: boolean;
  showSmallTools: boolean;
  onCloseSmallTools: () => void;

  quickAskVisited: boolean;
  quickAskOpen: boolean;
  quickAskOrigin: "tabbar" | "workbench";
  chartForAi: Chart | null;
  topBarKindLabel: string;
  session: Session | null;
  onCloseQuickAsk: () => void;
  onExpandQuickAsk: (handoff: {
    id: string;
    chatId?: string | null;
    draft?: string;
    hasSourceChart: boolean;
  }) => void;
  shareUrl?: string;
  activeKind?: Kind;
  onCopyExport?: () => Promise<void> | void;
  onExportFormat?: (format: AiExportFormat) => Promise<void> | void;
}

export function AppOverlays(props: AppOverlaysProps) {
  const {
    pickerOpen, onOpenPicker, onClosePicker, commandPaletteOpen, onOpenCommandPalette, onCloseCommandPalette, onToggleShortcut, activeProfile, page,
    pickerMenuId, pickerSubtabId, customShortcuts, theme, paperTone, onSelectTechnique, onOpenPickerTarget,
    onApplyProfile, onNotice, onNavigate, onSelectAppearance, onQuickCastQimen, onOpenSmallTools, onNewChart,
    quickProfileVisited, quickProfileOpen, usingProfile, onCloseQuickProfile, quickProfileTrigger, showProfileModal,
    onOpenProfileModal, onSetProfileEditorEntry, saveChart, saveKey, generation, saveOperations, saveProvenance,
    onOpenAuth, onCloseModal, auth, onAuthenticated, onToggleAuthMode, profileEditorEntry, profileModalTrigger,
    onCloseProfileModal, handledProfileEvent, showWheelDatePicker, onCloseWheelDatePicker, datePickerTimeKind,
    allowTrueSolarTime, formDraft, onChangeFormDraft, showWheelCityPicker, onCloseWheelCityPicker, showAboutModal,
    onCloseAboutModal, appVersion, aboutModalTab, openedSmallTools, showSmallTools, onCloseSmallTools, quickAskVisited,
    quickAskOpen, quickAskOrigin, chartForAi, topBarKindLabel, session, onCloseQuickAsk, onExpandQuickAsk,
    shareUrl, activeKind, onCopyExport, onExportFormat,
  } = props;
  useEffect(() => {
    if (!commercialFeaturesEnabled()) return;
    applyCosmeticDomAttributes(getCosmeticSnapshot().effectiveLoadout);
    return scheduleIdleTask(() => { void refreshCosmeticCatalog(); }, 600);
  }, [session?.user.id]);

  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [shortcutsVisited, setShortcutsVisited] = useState(false);
  useEffect(() => {
    const onOpenShortcuts = (event: Event) => {
      event.preventDefault();
      setShortcutsVisited(true);
      setShortcutsOpen((prev) => !prev);
    };
    window.addEventListener("xuanyu:open-shortcuts", onOpenShortcuts, true);
    return () => window.removeEventListener("xuanyu:open-shortcuts", onOpenShortcuts, true);
  }, []);

  const [pickerVisited, setPickerVisited] = useState(pickerOpen);
  const [commandPaletteVisited, setCommandPaletteVisited] = useState(commandPaletteOpen);
  const [aboutModalVisited, setAboutModalVisited] = useState(showAboutModal);
  useEffect(() => { if (pickerOpen) setPickerVisited(true); }, [pickerOpen]);
  useEffect(() => { if (commandPaletteOpen) setCommandPaletteVisited(true); }, [commandPaletteOpen]);
  useEffect(() => { if (showAboutModal) setAboutModalVisited(true); }, [showAboutModal]);

  const activeCaps = resolveTechniqueCapabilities({ menuId: pickerMenuId, subtabId: pickerSubtabId, kind: activeKind });
  const activeChineseMeta = activeCaps.requiresGender && activeCaps.settingsDomains.includes("chinese-calendar");
  const selectProfileWithNotice = (profile: UserProfile) => { onApplyProfile(profile); onNotice(`已切换至档案：${profile.name}`); };
  const launchTechniqueFromOverlay = (close: () => void) => (nextKind: string, nextMenu?: string, nextSubtab?: string, nextView?: QuantifiedView) => {
    close();
    if (nextMenu === "calendar" && nextSubtab) onOpenPickerTarget(nextMenu, nextSubtab, nextView);
    else onSelectTechnique(nextKind, nextMenu ?? "astrochart", nextSubtab, nextView);
  };

  const [shareStudio, setShareStudio] = useState<{ open: boolean; tab: ShareExportTab; aiReadingText?: string; aiPrompt?: string }>({
    open: false,
    tab: "poster",
  });
  const [shareStudioVisited, setShareStudioVisited] = useState(false);
  useEffect(() => {
    const handler = (event: Event) => {
      event.preventDefault();
      const detail = (event as CustomEvent<{ tab?: ShareExportTab; aiReadingText?: string; aiPrompt?: string }>).detail;
      setShareStudioVisited(true);
      setShareStudio({
        open: true,
        tab: detail?.tab ?? "poster",
        aiReadingText: detail?.aiReadingText,
        aiPrompt: detail?.aiPrompt,
      });
    };
    window.addEventListener(OPEN_SHARE_EXPORT_EVENT, handler);
    return () => window.removeEventListener(OPEN_SHARE_EXPORT_EVENT, handler);
  }, []);

  return (
    <>
      {pickerVisited && (
        <Suspense fallback={pickerOpen ? <OverlayLoadingFallback label="技法切换台" /> : null}>
          <TechniquePicker
            open={pickerOpen} currentMenuId={pickerMenuId} currentSubtabId={pickerSubtabId}
            shortcuts={customShortcuts} onClose={onClosePicker} onToggleShortcut={onToggleShortcut}
            onOpenCommandPalette={onOpenCommandPalette}
            onSelect={launchTechniqueFromOverlay(onClosePicker)}
            onOpenTarget={(nextMenu, nextSubtab, nextView) => { onClosePicker(); onOpenPickerTarget(nextMenu, nextSubtab, nextView); }}
          />
        </Suspense>
      )}

      {commandPaletteVisited && (
        <Suspense fallback={commandPaletteOpen ? <OverlayLoadingFallback label="灵枢指令盘" /> : null}>
          <LingShuCommandPalette
            open={commandPaletteOpen} onClose={onCloseCommandPalette} onOpenTechniquePicker={onOpenPicker}
            activeProfileId={activeProfile.id} currentPage={page} currentMenuId={pickerMenuId} currentSubtabId={pickerSubtabId}
            showChineseMeta={page !== "chart" ? true : activeChineseMeta}
            shortcuts={customShortcuts} onToggleShortcut={onToggleShortcut}
            activeAppearance={resolveAppearanceMode(resolveThemeId(theme), paperTone)}
            onSelectTechnique={launchTechniqueFromOverlay(onCloseCommandPalette)}
            onOpenTarget={(nextMenu, nextSubtab, nextView) => { onCloseCommandPalette(); onOpenPickerTarget(nextMenu, nextSubtab, nextView); }}
            onSelectProfile={selectProfileWithNotice}
            onNavigatePage={(nextPage) => onNavigate(nextPage as Route["page"])}
            onSelectAppearance={onSelectAppearance} onQuickCastQimen={onQuickCastQimen}
            onOpenTools={onOpenSmallTools} onNewChart={onNewChart}
          />
        </Suspense>
      )}

      {quickProfileVisited && (
        <Suspense fallback={quickProfileOpen ? <OverlayLoadingFallback label="档案切换" /> : null}>
          <QuickProfileDrawer
            isOpen={quickProfileOpen} selectedId={usingProfile ? activeProfile.id : null}
            showChineseMeta={activeChineseMeta} onClose={onCloseQuickProfile}
            finalFocus={() => (showProfileModal ? false : quickProfileTrigger.current?.isConnected ? quickProfileTrigger.current : null)}
            onSelectProfile={selectProfileWithNotice}
            onManage={() => onOpenProfileModal(quickProfileTrigger.current)}
            onEditProfile={(profile) => { onSetProfileEditorEntry(profile); onOpenProfileModal(quickProfileTrigger.current); }}
            onCreateNew={() => { onSetProfileEditorEntry("new"); onOpenProfileModal(quickProfileTrigger.current); }}
          />
        </Suspense>
      )}

      <AppModals
        saveChart={saveChart}
        saveKey={saveKey}
        generation={generation}
        saveOperations={saveOperations}
        saveProvenance={saveProvenance}
        onOpenAuth={onOpenAuth}
        onCloseModal={onCloseModal}
        auth={auth}
        onAuthenticated={onAuthenticated}
        onToggleAuthMode={onToggleAuthMode}
        showProfileModal={showProfileModal}
        profileEditorEntry={profileEditorEntry}
        profileFinalFocus={() =>
          profileModalTrigger.current?.isConnected
            ? profileModalTrigger.current
            : null
        }
        onCloseProfileModal={onCloseProfileModal}
        onProfileSelected={(p) => {
          if (handledProfileEvent.current?.key !== profileKey(p)) {
            onApplyProfile(p);
          }
          handledProfileEvent.current = null;
          onNotice(`已切换档案：${p.name}`);
        }}
        onSaveAndChart={(p) => {
          if (handledProfileEvent.current?.key !== profileKey(p)) {
            onApplyProfile(p);
          }
          handledProfileEvent.current = null;
          onCloseProfileModal();
          if (page !== "chart") {
            onNavigate("techniques");
            onNotice(`已保存并切换档案：${p.name}，点选任意技法即可直接排盘`);
          } else {
            onNotice(`已保存并切换档案：${p.name}`);
          }
        }}
        showWheelDatePicker={showWheelDatePicker}
        onCloseWheelDatePicker={onCloseWheelDatePicker}
        datePickerTimeKind={datePickerTimeKind}
        allowTrueSolarTime={allowTrueSolarTime}
        activeProfile={activeProfile}
        draft={formDraft}
        onDateConfirm={(date, time) =>
          onChangeFormDraft({ ...formDraft, date, time })
        }
        onCityConfirm={(location) =>
          onChangeFormDraft({
            ...formDraft,
            cityName: location.fullName || location.city,
            place: location.fullName || location.city,
            latitude: String(location.latitude),
            longitude: String(location.longitude),
            zone: location.zone,
          })
        }
        showWheelCityPicker={showWheelCityPicker}
        onCloseWheelCityPicker={onCloseWheelCityPicker}
      />

      {aboutModalVisited && (
        <Suspense fallback={showAboutModal ? <OverlayLoadingFallback label="关于窗口" /> : null}>
          <AboutModal
            isOpen={showAboutModal}
            onClose={onCloseAboutModal}
            appVersion={appVersion}
            defaultTab={aboutModalTab}
          />
        </Suspense>
      )}

      {openedSmallTools && (
        <Suspense fallback={showSmallTools ? <OverlayLoadingFallback label="小工具" /> : null}>
          <SmallToolsDialog
            open={showSmallTools}
            onClose={onCloseSmallTools}
            profile={activeProfile}
            onApplyBaziTime={(dateTime, gender) => {
              const [date = "", timePart = "12:00"] = dateTime.split(" ");
              onApplyProfile({ ...activeProfile, id: `inverse-${Date.now()}`, name: `反查 ${dateTime}`, date, time: timePart.length === 5 ? `${timePart}:00` : timePart, zone: "+08:00", gender: gender === 0 ? "female" : "male" });
              onSelectTechnique("bazi", "bazi");
            }}
          />
        </Suspense>
      )}

      {quickAskVisited &&
        (() => {
          const quickAskChart =
            page === "chart" || quickAskOrigin === "workbench"
              ? chartForAi
              : null;
          const quickAskSig = quickAskChart ? sourceSignature(quickAskChart) : undefined;
          const effectiveTerm = readEffectiveSolarTerm();
          const contextKind = quickAskChart ? "chart" : activeProfile ? "profile" : "term";
          const contextLabel = quickAskChart
            ? `${topBarKindLabel} · ${quickAskChart.name || activeProfile?.name || "当前命盘"}`
            : activeProfile
              ? `${activeProfile.name} · ${effectiveTerm.current.name}`
              : `${effectiveTerm.current.name} · ${effectiveTerm.current.month}`;
          return (
            <Suspense fallback={quickAskOpen ? <OverlayLoadingFallback label="灵枢问策" /> : null}>
              <QuickAskSheet
                open={quickAskOpen}
                onClose={onCloseQuickAsk}
                onExpandFullScreen={({
                  chatId,
                  draft,
                  sourceSignature: sig,
                }) => {
                  onCloseQuickAsk();
                  onExpandQuickAsk({
                    id: `qa-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
                    chatId,
                    draft,
                    hasSourceChart: Boolean(sig && quickAskChart),
                  });
                }}
                contextKind={contextKind}
                contextLabel={contextLabel}
                sourceSignature={quickAskSig}
                currentChart={quickAskChart}
                session={session}
                onLogin={onOpenAuth}
              />
            </Suspense>
          );
        })()}

      {shareStudioVisited && (
        <Suspense fallback={shareStudio.open ? <OverlayLoadingFallback label="分享与导出" /> : null}>
          <ShareExportStudioModal
            open={shareStudio.open}
            onClose={() => setShareStudio((prev) => ({ ...prev, open: false }))}
            initialTab={shareStudio.tab}
            kind={page === "chart" ? (activeKind ?? chartForAi?.kind ?? "") : page === "ai" ? (chartForAi?.kind ?? "") : ""}
            chart={page === "chart" || page === "ai" ? chartForAi : null}
            profileName={activeProfile.name}
            aiReadingText={shareStudio.aiReadingText}
            aiPrompt={shareStudio.aiPrompt}
            shareUrl={shareUrl}
            menu={page === "chart" ? pickerMenuId : undefined}
            subtab={page === "chart" ? pickerSubtabId : undefined}
            onCopyDocument={onCopyExport}
            onExportFormat={onExportFormat}
          />
        </Suspense>
      )}
      {shortcutsVisited && (
        <Suspense fallback={null}>
          <KeyboardShortcutsModal open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
        </Suspense>
      )}
      {commercialFeaturesEnabled() ? (
        <TryOnFloatingBanner
          onOpenStore={() => {
            try {
              window.sessionStorage.setItem("xuanyu.membership.initialTab", "cosmetics");
            } catch {
              /* ignore */
            }
            window.dispatchEvent(new CustomEvent("xuanyu:membership-tab", { detail: "cosmetics" }));
            onNavigate("member");
          }}
        />
      ) : null}
    </>
  );
}
