import { useCallback, useState } from "react";
import { useCompactViewport } from "../../hooks/useCompactViewport";
import { useFoldViewport } from "../../hooks/useFoldViewport";
import type { DianjiUiState } from "../dianjiState";
import type { DianjiInspectorTab } from "../dianjiTypes";

/**
 * 典籍阅读器折叠屏/中屏左右侧栏自适应控制：
 * - 手机竖屏与窄折叠屏：卷目与研读辅助均走不挤占正文的液态玻璃抽屉且彼此互斥；
 * - 双折叠横屏 / 书本态 / 三折叠（< 1280px）：右侧研读辅助改为液态玻璃浮层抽屉，彻底消除三栏同屏挤压；
 * - 1280–1379px 较窄桌面：左右常驻栏互斥，保证正文阅读行宽稳定 >= 480px。
 */
export function useDianjiReaderPanels(
  state: DianjiUiState,
  onPatchState: (patch: Partial<DianjiUiState>) => void,
  setFocusMode: (next: boolean) => void,
) {
  const fold = useFoldViewport();
  const baseCompactViewport = useCompactViewport();
  const isCompactViewport =
    baseCompactViewport && fold.posture !== "book" && fold.formFactor !== "fold-inner-landscape";

  const [compactTocOpen, setCompactTocOpen] = useState(false);
  const [compactToolsOpen, setCompactToolsOpen] = useState(
    () => !isCompactViewport && fold.width >= 1024 && Boolean(state.toolsOpen),
  );

  const useOverlayToolsRail = isCompactViewport || fold.width < 1280 || fold.posture === "book";
  const useOverlayTocRail = isCompactViewport || (fold.width < 1024 && fold.posture !== "book");
  const isNarrowDockedBand = !useOverlayTocRail && !useOverlayToolsRail && fold.width < 1380;

  const tocVisible = useOverlayTocRail ? compactTocOpen : state.tocOpen;
  const toolsVisible = useOverlayToolsRail ? compactToolsOpen : state.toolsOpen;

  const setTocVisible = useCallback(
    (next: boolean) => {
      if (useOverlayTocRail) {
        setCompactTocOpen(next);
        if (next && useOverlayToolsRail) setCompactToolsOpen(false);
      } else {
        onPatchState(next && isNarrowDockedBand ? { tocOpen: true, toolsOpen: false } : { tocOpen: next });
      }
    },
    [useOverlayTocRail, useOverlayToolsRail, isNarrowDockedBand, onPatchState],
  );

  const setToolsVisible = useCallback(
    (next: boolean) => {
      if (useOverlayToolsRail) {
        setCompactToolsOpen(next);
        if (next && useOverlayTocRail) setCompactTocOpen(false);
      } else {
        onPatchState(next && isNarrowDockedBand ? { toolsOpen: true, tocOpen: false } : { toolsOpen: next });
      }
    },
    [useOverlayToolsRail, useOverlayTocRail, isNarrowDockedBand, onPatchState],
  );

  const openInspectorTab = useCallback(
    (tab: DianjiInspectorTab) => {
      setFocusMode(false);
      if (useOverlayToolsRail) {
        onPatchState({ inspectorTab: tab });
        setCompactToolsOpen(true);
        if (useOverlayTocRail) setCompactTocOpen(false);
        return;
      }
      onPatchState({
        inspectorTab: tab,
        toolsOpen: true,
        ...(isNarrowDockedBand ? { tocOpen: false } : {}),
      });
    },
    [useOverlayToolsRail, useOverlayTocRail, isNarrowDockedBand, onPatchState, setFocusMode],
  );

  return {
    isCompactViewport,
    useOverlayTocRail,
    useOverlayToolsRail,
    tocVisible,
    toolsVisible,
    setTocVisible,
    setToolsVisible,
    openInspectorTab,
  };
}
