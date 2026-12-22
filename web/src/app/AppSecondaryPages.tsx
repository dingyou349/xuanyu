import { lazy, Suspense, type ReactNode, type RefObject } from "react";
import { commercialFeaturesEnabled, communityEnabled } from "../cloudCapabilities";
import type { CaseLaunch } from "../ai/caseConversation";
import { WorkspaceChunk, WorkspaceFailure, type WorkspaceChunkStatus } from "../components/WorkspaceChunk";
import type { TechniqueMenuItem, TechniqueSubtab } from "../design/techniqueMenu";
import { resolveThemeId } from "../design/theme";
import { techniqueLabelForKind } from "../design/workbench";
import type { useTechniqueCalculation } from "../hooks/useTechniqueCalculation";
import type { PcChart } from "../pc/contract";
import type { ProfileEditorEntry } from "../profile/ProfileModal";
import type { UserProfile } from "../profile/profileManager";
import { resolveHelpKey } from "../renderers/help/helpKeys";
import type { Route } from "../routes/appRoute";
import type { PushStackFallbackPage } from "../routes/workbenchNavigationHistory";
import type { PaperTone } from "../shell/appearance";
import type { ThemeId } from "../theme";
import type { Chart, Kind, ModuleDefinition, ResultProvenance, SavedCalculation, Session } from "../types";
import { AppKnowledgePages } from "./AppKnowledgePages";
import { AppProfileAndLidianPages } from "./AppProfileAndLidianPages";

const HelpSheet = lazy(() => import("../renderers/help/HelpSheet").then((m) => ({ default: m.HelpSheet })));
const WanxiangPage = lazy(() => import("../pages/technique/WanxiangPage").then((m) => ({ default: m.WanxiangPage })));
const AIPanel = lazy(() => import("../AIPanel").then((m) => ({ default: m.AIPanel })));
const Membership = lazy(() => import("../Membership").then((m) => ({ default: m.Membership })));
const AlipayReturnPage = lazy(() =>
  import("../membership/AlipayReturnPage").then((m) => ({ default: m.AlipayReturnPage })),
);
const CommunityPage = lazy(() =>
  import("../pages/community/CommunityPage").then((m) => ({ default: m.CommunityPage })),
);

export interface AppSecondaryPagesProps {
  page: string;
  isDesktopLayout: boolean;
  isDarkAppearance: boolean;
  theme: ThemeId;
  paperTone: PaperTone;
  setTheme: (next: ThemeId) => void;
  activeProfile: UserProfile;
  setActiveProfile: (profile: UserProfile) => void;
  applyingProfile: { current: boolean };
  identityForProfile: (profile: UserProfile) => string;
  session: Session | null;
  generation: number;
  modules: ModuleDefinition[];
  kind: Kind;
  setKind: (next: Kind) => void;
  chart: Chart | null;
  pcChart: PcChart | null;
  topBarKindLabel: string;
  activeMenu?: TechniqueMenuItem;
  activeSubtab?: TechniqueSubtab;
  directionTab: string;
  directionContext: boolean;
  directionAi: boolean;
  directionRecoveryRequired: boolean;
  directionRecovery: ReactNode;
  directionWorkspaceStatus: WorkspaceChunkStatus;
  directionRadixStatus: string;
  showAiWorkspace: boolean;
  aiWorkspace: {
    generation: number;
    chart: Chart | null;
    provenance: ResultProvenance | undefined;
    sourceSignature: string | undefined;
    launchId: number;
  } | null;
  aiCaseLaunch: (CaseLaunch & { generation: number }) | null;
  quickHandoff: { id: string; chatId?: string | null; draft?: string } | null;
  lidianSubtab?: string;
  xuanshiSubtab?: string;
  astrodataHostRef: RefObject<HTMLDivElement | null>;
  astrodataEdgeRef: RefObject<HTMLDivElement | null>;
  openedHelp: boolean;
  showHelp: boolean;
  setShowHelp: (open: boolean) => void;
  route: { current: Route };
  calculateEpoch: { current: number };
  setCalculating: (busy: boolean) => void;
  setFormDraft: (draft: Record<string, string>) => void;
  setWorkspaceWide: (wide: boolean) => void;
  setMoreOpen: (open: boolean) => void;
  setAboutModalTab: (tab: "about" | "legal") => void;
  setShowAboutModal: (open: boolean) => void;
  setProfileEditorEntry: (entry: ProfileEditorEntry | undefined) => void;
  setNotice: (message: string) => void;
  push: (next: Route) => void;
  show: (view: null) => void;
  navigate: (next: string) => void;
  navigatePushStackBack: (fallback: PushStackFallbackPage) => void;
  exitAskPage: () => void;
  openAuth: () => void;
  openProfileModal: (trigger?: HTMLElement) => void;
  openAiForChart: () => void;
  openAiCase: (value: SavedCalculation, source: ResultProvenance) => void;
  openResult: (value: SavedCalculation, source: ResultProvenance) => void;
  prepareSave: (value: SavedCalculation, source: ResultProvenance) => void;
  quickCastQimen: () => void;
  openPickerTarget: (menuId: string, subtabId?: string, view?: string) => void;
  applyProfileToForm: (profile: UserProfile) => void;
  autoStartTechnique: (
    nextKind: string,
    nextMenu?: string,
    nextSubtab?: string,
    request?: {
      moment?: { date: string; time: string; zone?: string };
      freshProfile?: boolean;
      profileOverride?: UserProfile;
    },
  ) => void;
  triggerTechnique: ReturnType<typeof useTechniqueCalculation>["triggerTechnique"];
}

export function AppSecondaryPages(props: AppSecondaryPagesProps) {
  const {
    page,
    isDesktopLayout,
    isDarkAppearance,
    theme,
    paperTone,
    setTheme,
    activeProfile,
    setActiveProfile,
    applyingProfile,
    identityForProfile,
    session,
    generation,
    modules,
    kind,
    setKind,
    chart,
    pcChart,
    topBarKindLabel,
    activeMenu,
    activeSubtab,
    directionTab,
    directionContext,
    directionAi,
    directionRecoveryRequired,
    directionRecovery,
    directionWorkspaceStatus,
    directionRadixStatus,
    showAiWorkspace,
    aiWorkspace,
    aiCaseLaunch,
    quickHandoff,
    lidianSubtab,
    xuanshiSubtab,
    astrodataHostRef,
    astrodataEdgeRef,
    openedHelp,
    showHelp,
    setShowHelp,
    route,
    calculateEpoch,
    setCalculating,
    setFormDraft,
    setWorkspaceWide,
    setMoreOpen,
    setAboutModalTab,
    setShowAboutModal,
    setProfileEditorEntry,
    setNotice,
    push,
    show,
    navigate,
    navigatePushStackBack,
    exitAskPage,
    openAuth,
    openProfileModal,
    openAiForChart,
    openAiCase,
    openResult,
    prepareSave,
    quickCastQimen,
    openPickerTarget,
    applyProfileToForm,
    autoStartTechnique,
    triggerTechnique,
  } = props;

  const resolvedTheme = resolveThemeId(theme);

  return (
    <>
      {page === "techniques" && (
        <div>
          <WorkspaceChunk label="万象" skeleton={{ page: "techniques" }}>
            <WanxiangPage
              mobile={!isDesktopLayout}
              activeProfile={activeProfile}
              activeChartLabel={
                chart && !pcChart
                  ? (techniqueLabelForKind(chart.kind) ??
                    modules.find((item) => item.kind === chart.kind)?.label ??
                    topBarKindLabel)
                  : directionContext
                    ? "星运推运"
                    : undefined
              }
              onReturnToChart={
                (chart && !pcChart) || directionContext
                  ? () =>
                      push({
                        ...route.current,
                        page: "chart",
                        step: "result",
                        modal: undefined,
                        save: undefined,
                      })
                  : undefined
              }
              onSwitchProfile={() => openProfileModal()}
              onOpenCustomInput={() => {
                push({
                  page: "chart",
                  step: "input",
                  inputKind: kind,
                  ...(activeMenu?.id ? { menu: activeMenu.id } : {}),
                  ...(activeSubtab?.id ? { subtab: activeSubtab.id } : {}),
                });
              }}
              onNavigatePage={navigate}
              onQuickCast={quickCastQimen}
              onOpenAi={openAiForChart}
              onOpenAbout={() => {
                setAboutModalTab("about");
                setShowAboutModal(true);
              }}
              onOpenLegal={() => {
                setAboutModalTab("legal");
                setShowAboutModal(true);
              }}
              directory={{
                modules,
                kind,
                menuId: activeMenu?.id,
                subtabId: activeSubtab?.id,
                theme: resolvedTheme,
                onSelectTechnique: (chosenKind) => {
                  autoStartTechnique(chosenKind);
                },
                onSelectTarget: openPickerTarget,
              }}
            />
          </WorkspaceChunk>
        </div>
      )}

      {directionAi && !showAiWorkspace && (
        <div className="xy-ai-transition">
          {directionRecoveryRequired ? (
            directionRecovery
          ) : directionWorkspaceStatus === "error" ? (
            <WorkspaceFailure label="星运工作台" />
          ) : directionWorkspaceStatus === "loading" ? (
            <p role="status">正在加载星运工作台…</p>
          ) : (
            <p role={directionRadixStatus === "error" ? "alert" : "status"}>
              {directionRadixStatus === "error"
                ? "本命盘计算失败，请返回星运重试。"
                : "正在计算本命盘，请稍候。"}
            </p>
          )}
        </div>
      )}

      {aiWorkspace && (
        <div className="xy-ai-transition" hidden={!showAiWorkspace}>
          <WorkspaceChunk key={generation} label="AI 解读" skeleton={{ page: "ai" }}>
            <AIPanel
              visible={showAiWorkspace}
              session={session}
              currentChart={aiWorkspace.chart}
              currentProvenance={aiWorkspace.provenance}
              caseLaunch={aiCaseLaunch?.generation === generation ? aiCaseLaunch : undefined}
              requiredSourceSignature={aiWorkspace.sourceSignature}
              sourceLaunchId={aiWorkspace.launchId}
              quickHandoff={quickHandoff}
              onLogin={openAuth}
              onExit={exitAskPage}
              onLaunchTechnique={(nextKind, nextMenu, nextSubtab) =>
                autoStartTechnique(nextKind, nextMenu, nextSubtab)
              }
              dark={isDarkAppearance}
            />
          </WorkspaceChunk>
        </div>
      )}

      {page === "member" && commercialFeaturesEnabled() && (
        <div>
          <WorkspaceChunk label="会员页面" skeleton={{ page: "member" }}>
            <Membership key={generation} session={session} onLogin={openAuth} notice={setNotice} />
          </WorkspaceChunk>
        </div>
      )}

      {page === "payment-return" && commercialFeaturesEnabled() && (
        <div>
          <WorkspaceChunk label="支付结果" skeleton={{ page: "member" }}>
            <AlipayReturnPage session={session} onLogin={openAuth} onNavigate={navigate} />
          </WorkspaceChunk>
        </div>
      )}

      {page === "community" && communityEnabled() && (
        <div>
          <WorkspaceChunk label="星社" skeleton={{ page: "community" }}>
            <CommunityPage
              session={session}
              activeProfile={activeProfile}
              initialPostId={route.current.communityPostId}
              initialInviteCode={route.current.inviteCode}
              onLogin={openAuth}
              onNotice={setNotice}
              onLaunchTechnique={(tk) => autoStartTechnique(tk)}
            />
          </WorkspaceChunk>
        </div>
      )}

      <AppProfileAndLidianPages
        page={page}
        isDesktopLayout={isDesktopLayout}
        resolvedTheme={resolvedTheme}
        setTheme={setTheme}
        activeProfile={activeProfile}
        identityForProfile={identityForProfile}
        session={session}
        generation={generation}
        modules={modules}
        setKind={setKind}
        lidianSubtab={lidianSubtab}
        profileTab={route.current.tab}
        setFormDraft={setFormDraft}
        setMoreOpen={setMoreOpen}
        setProfileEditorEntry={setProfileEditorEntry}
        setNotice={setNotice}
        push={push}
        navigate={navigate}
        openAuth={openAuth}
        openProfileModal={openProfileModal}
        openAiCase={openAiCase}
        openResult={openResult}
        prepareSave={prepareSave}
        applyProfileToForm={applyProfileToForm}
        autoStartTechnique={autoStartTechnique}
      />

      <AppKnowledgePages
        page={page}
        lidianSubtab={lidianSubtab}
        xuanshiSubtab={xuanshiSubtab}
        resolvedTheme={resolvedTheme}
        paperTone={paperTone}
        activeProfile={activeProfile}
        setActiveProfile={setActiveProfile}
        onLaunchTechnique={(tk) => autoStartTechnique(tk)}
        applyingProfile={applyingProfile}
        session={session}
        kind={kind}
        astrodataHostRef={astrodataHostRef}
        astrodataEdgeRef={astrodataEdgeRef}
        calculateEpoch={calculateEpoch}
        setCalculating={setCalculating}
        setWorkspaceWide={setWorkspaceWide}
        setNotice={setNotice}
        push={push}
        show={show}
        navigate={navigate}
        navigatePushStackBack={navigatePushStackBack}
        openAuth={openAuth}
        triggerTechnique={triggerTechnique}
      />

      {openedHelp && (
        <Suspense fallback={null}>
          <HelpSheet
            open={showHelp}
            kind={resolveHelpKey(page, page === "chart" ? (activeMenu?.helpKey ?? kind) : kind, {
              menu: activeMenu?.id,
              subtab: activeSubtab?.id,
            })}
            ctx={{
              currentTab: activeMenu?.id,
              currentSubTab: activeMenu?.id === "direction" ? directionTab : activeSubtab?.id,
              hostTechnique: activeMenu?.id === "mingother" ? activeSubtab?.id : kind,
            }}
            onClose={() => setShowHelp(false)}
          />
        </Suspense>
      )}
    </>
  );
}
