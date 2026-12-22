import { useEffect, useState } from "react";
import { RESPONSIVE_QUERIES } from "@/design/breakpoints";
import type { Chart } from "../../types";
import { SlideDrawer } from "../../components/shared";
import { StudioWorkspaceShell } from "../../components/workbench";
import {
  findAnchorElementByText,
  pulseAnchorElement,
  useChartAnchorFocus,
} from "../../components/workbench/useChartAnchorFocus";
import { useCompactViewport } from "../../hooks/useCompactViewport";
import {
  studioPinnedSidebarStorageKey,
  studioPreferenceStorageKey,
  studioViewModeStorageKey,
  useStudioBooleanPreference,
  useStudioPreferences,
} from "../../hooks/useStudioPreferences";
import { haptic } from "../../mobile/mobileHaptics";
import type { JinKouBirth } from "../../platform/jinkou/birth";
import type { TimePlaceValue } from "../../components/time/TimePlaceControls";
import { ResultShell } from "../result-shell/ResultShell";
import { LiuRenInspectorCard } from "./LiuRenInspectorCard";
import {
  LiuRenDualDeck,
  type PlainDeckTab,
  type ProDeckTab,
} from "./LiuRenDualDeck";
import { LiuRenSettingsSidebar } from "./LiuRenSettingsSidebar";
import { LiuRenStudioCommandBar } from "./LiuRenStudioCommandBar";
import { LiuRenStudioStage } from "./LiuRenStudioStage";
import { useLiuRenCourseState } from "./useLiuRenCourseState";
import "../../styles/modules/liuren/liuren-studio.css";
import "../../styles/modules/liuren/liuren-ios27.css";

const LIUREN_BRANCHES = ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"] as const;

export const LIUREN_VIEW_MODE_STORAGE_KEY = studioViewModeStorageKey("liuren");
export const LIUREN_PINNED_SIDEBAR_STORAGE_KEY = studioPinnedSidebarStorageKey("liuren");
export const LIUREN_WUXING_TINT_STORAGE_KEY = studioPreferenceStorageKey("liuren", "wuxingTint");
const LIUREN_GROUND_BRANCH_STORAGE_KEY = studioPreferenceStorageKey("liuren", "showGroundBranch");
const LEGACY_WUXING_TINT_KEYS = ["xuanyu.liureng.wuxingTint"] as const;
const LEGACY_GROUND_BRANCH_KEYS = ["xuanyu.liureng.showGroundBranch"] as const;

export function LiuRenStudio({
  chart,
  onRecalculate,
  onSave,
  calculating = false,
  onWorkspaceOptionsChange,
}: {
  chart: Chart;
  onRecalculate?: (params: Record<string, unknown>) => void;
  onSave?: () => void;
  calculating?: boolean;
  onWorkspaceOptionsChange?: (options: Record<string, string | number | boolean>) => void;
}) {
  const state = useLiuRenCourseState({
    chart,
    onRecalculate,
    onSave,
    calculating,
    onWorkspaceOptionsChange,
  });

  // 双视角与工作台偏好（通过共享钩子持久化并透明迁移旧存储键）
  const {
    viewMode,
    setViewMode: changeViewMode,
    pinnedSidebar,
    setPinnedSidebar,
    isWideDesktop,
  } = useStudioPreferences("liuren");
  const [wuxingTint, setWuxingTint] = useStudioBooleanPreference(
    LIUREN_WUXING_TINT_STORAGE_KEY,
    false,
    LEGACY_WUXING_TINT_KEYS,
  );
  const [showGroundBranch, setShowGroundBranch] = useStudioBooleanPreference(
    LIUREN_GROUND_BRANCH_STORAGE_KEY,
    true,
    LEGACY_GROUND_BRANCH_KEYS,
  );

  const [plainTab, setPlainTab] = useState<PlainDeckTab>("plain-trend");
  const [proTab, setProTab] = useState<ProDeckTab>("pro-geju");
  const [selectedBranch, setSelectedBranch] = useState("");
  const [settingsDrawerOpen, setSettingsDrawerOpen] = useState(false);

  useEffect(() => {
    setSelectedBranch("");
  }, [state.source]);

  const phone = useCompactViewport(RESPONSIVE_QUERIES.workbenchPhone);
  const compact = useCompactViewport(RESPONSIVE_QUERIES.shellCompact);
  const canPinSidebar = !phone && !compact && (viewMode === "pro" || isWideDesktop);
  const isPinnedLeft = canPinSidebar && pinnedSidebar;

  const togglePinnedSidebar = () => {
    const next = !pinnedSidebar;
    setPinnedSidebar(next);
    if (next) setSettingsDrawerOpen(false);
  };

  const toggleWuxingTint = () => setWuxingTint(!wuxingTint);
  const toggleGroundBranch = () => setShowGroundBranch(!showGroundBranch);

  const handleSelectBranch = (branch: string) => {
    if (!branch) return;
    haptic("selection");
    setSelectedBranch((prev) => (prev === branch ? "" : branch));
  };

  const handleJumpToXiang = () => {
    if (viewMode === "plain") setPlainTab("plain-xiang");
    else setProTab("pro-xiang");
    // 移动端跳转后保留高亮但关闭底弹精判卡，避免遮挡取象正文
    if (phone) {
      const target = selectedBranch;
      setSelectedBranch("");
      window.setTimeout(() => {
        const el = document.querySelector(`[data-liuren-xiang-branch="${target}"]`);
        if (el && typeof (el as HTMLElement).scrollIntoView === "function") {
          try {
            (el as HTMLElement).scrollIntoView({ block: "center", behavior: "smooth" });
          } catch {
            /* ignore */
          }
        }
      }, 60);
    }
  };

  useChartAnchorFocus(["liureng-gods", "liureng", "liuren"], (anchor) => {
    const hint = `${anchor.entityKey ?? ""} ${anchor.highlightText ?? ""} ${anchor.label ?? ""}`.trim();
    let targetBranch = LIUREN_BRANCHES.find((b) => hint.includes(b)) || "";
    if (!targetBranch) {
      for (const [jiang, branch] of Object.entries(state.jiangToBranch)) {
        if (jiang && hint.includes(jiang)) {
          targetBranch = branch;
          break;
        }
      }
    }
    if (!targetBranch && state.course?.sanChuan?.chuan) {
      const chuan = state.course.sanChuan.chuan;
      if (hint.includes("初传") && chuan[0]?.zhi) targetBranch = String(chuan[0].zhi);
      else if (hint.includes("中传") && chuan[1]?.zhi) targetBranch = String(chuan[1].zhi);
      else if (hint.includes("末传") && chuan[2]?.zhi) targetBranch = String(chuan[2].zhi);
    }
    if (targetBranch) {
      setSelectedBranch(targetBranch);
    }
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        const studio = document.querySelector(".liuren-studio");
        const targetEl =
          (targetBranch ? studio?.querySelector(`[data-branch="${targetBranch}"]`) : null) ||
          findAnchorElementByText(studio, anchor.highlightText || targetBranch) ||
          studio?.querySelector(".liuren-board-stage, .liuren-course-stage");
        pulseAnchorElement(targetEl);
      });
    });
  });

  const handlePlaceChange = (next: TimePlaceValue, action: string) => {
    state.setPlace(next);
    if (
      action === "quick" ||
      action === "step" ||
      action === "now" ||
      action === "location" ||
      action === "confirm"
    ) {
      if (action === "step" || action === "now") haptic("light");
      state.cast(next);
    }
  };

  const handleBirthConfirm = (next: JinKouBirth | null) => {
    state.confirmBirth(next);
    setSelectedBranch("");
  };

  return (
    <ResultShell
      kind="liureng-gods"
      title={false}
      className={`liuren-studio ${viewMode === "pro" ? "is-pro" : "is-plain"} ${phone ? "is-phone" : "is-desktop"}`}
      ariaLabel="六壬工作台"
    >
      <StudioWorkspaceShell
        className="liuren-workspace-shell"
        bodyClassName="liuren-studio-body"
        stageClassName="liuren-stage-col"
        deckClassName="liuren-deck-col"
        dataMode={viewMode}
        commandBar={
          <LiuRenStudioCommandBar
            viewMode={viewMode}
            onChangeViewMode={changeViewMode}
            phone={phone}
            style={state.style}
            onChangeStyle={state.changeStyle}
            showGroundBranch={showGroundBranch}
            onToggleGroundBranch={toggleGroundBranch}
            wuxingTint={wuxingTint}
            onToggleWuxingTint={toggleWuxingTint}
            hasCourse={Boolean(state.course)}
            dirty={state.dirty}
            calculating={calculating}
            canRecalculate={Boolean(onRecalculate)}
            onCast={() => state.cast()}
            onNowCast={state.nowCast}
            onSave={onSave ? state.save : undefined}
            canPinSidebar={canPinSidebar}
            isPinnedLeft={isPinnedLeft}
            onTogglePin={togglePinnedSidebar}
            settingsDrawerOpen={settingsDrawerOpen}
            onOpenDrawer={() => setSettingsDrawerOpen(true)}
          />
        }
        stage={
          <LiuRenStudioStage
            current={state.current}
            frozenInvalid={state.frozenStatus === "invalid"}
            resultError={state.result.error}
            course={state.course}
            timeAlg={state.options.timeAlg}
            displayTime={state.displayTime}
            style={state.style}
            viewMode={viewMode}
            selectedBranch={selectedBranch}
            wuxingTint={wuxingTint}
            showGroundBranch={showGroundBranch}
            onSelectBranch={handleSelectBranch}
            onRetry={state.retryCourse}
          />
        }
        deck={
          state.course ? (
            <>
              {!phone && selectedBranch && (
                <LiuRenInspectorCard
                  course={state.course}
                  selectedBranch={selectedBranch}
                  viewMode={viewMode}
                  onClose={() => setSelectedBranch("")}
                  onJumpToXiang={handleJumpToXiang}
                />
              )}
              <LiuRenDualDeck
                panels={state.course.panels}
                viewMode={viewMode}
                activePlainTab={plainTab}
                onPlainTabChange={setPlainTab}
                activeProTab={proTab}
                onProTabChange={setProTab}
                category={state.options.zhanCategory}
                onCategoryChange={(v) => state.updateOption("zhanCategory", v)}
                selectedBranch={selectedBranch}
                onSelectBranch={handleSelectBranch}
                jiangToBranch={state.jiangToBranch}
              />
            </>
          ) : null
        }
        settings={
          <LiuRenSettingsSidebar
            source={state.source}
            viewMode={viewMode}
            inDrawer={!isPinnedLeft}
            isPinned={isPinnedLeft}
            onTogglePin={!phone && !compact ? togglePinnedSidebar : undefined}
            onSwitchToPro={() => changeViewMode("pro")}
            place={state.place}
            onPlaceChange={handlePlaceChange}
            onCast={state.cast}
            gender={state.gender}
            onGenderChange={state.setGender}
            style={state.style}
            onStyleChange={state.changeStyle}
            options={state.options}
            onUpdateOption={state.updateOption}
            birth={state.birth}
            onBirthConfirm={handleBirthConfirm}
            birthError={state.currentBirth?.status === "error" ? state.currentBirth.error : undefined}
            onBirthRetry={state.retryBirth}
            dirty={state.dirty}
            calculating={calculating}
            canRecalculate={Boolean(onRecalculate)}
            canSave={Boolean(state.course && !state.dirty && !calculating && onSave)}
            onSave={state.save}
            error={state.error}
          />
        }
        pinnedSidebar={isPinnedLeft}
        pinnedAriaLabel="六壬固定参数栏"
        stageAriaLabel="六壬式盘主舞台"
        deckAriaLabel="六壬解读舱"
        settingsDrawerOpen={settingsDrawerOpen}
        onSettingsDrawerClose={() => setSettingsDrawerOpen(false)}
        settingsDrawerTitle="六壬参数设置"
        settingsDrawerAriaLabel="六壬参数设置"
        settingsDrawerPlacement={phone ? "bottom" : "left"}
        settingsDrawerWidth="min(340px, 92vw)"
        settingsDrawerClassName="liuren-settings-drawer"
        overlays={
          phone && state.course ? (
            <SlideDrawer
              open={Boolean(selectedBranch)}
              onClose={() => setSelectedBranch("")}
              closable={false}
              aria-label="宫神精判抽屉"
              placement="bottom"
              className="liuren-inspector-drawer"
            >
              <LiuRenInspectorCard
                course={state.course}
                selectedBranch={selectedBranch}
                viewMode={viewMode}
                onClose={() => setSelectedBranch("")}
                onJumpToXiang={handleJumpToXiang}
              />
            </SlideDrawer>
          ) : null
        }
      />
    </ResultShell>
  );
}
