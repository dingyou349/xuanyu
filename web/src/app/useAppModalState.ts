import { useEffect, useRef, useState } from "react";
import { getSessionGeneration, isSessionCurrent, logout } from "../api";
import { resolveThemeId } from "../design/theme";
import type { ProfileEditorEntry } from "../profile/ProfileModal";
import { APPEARANCE_CHANGED_EVENT, OPEN_ABOUT_MODAL_EVENT } from "../settings/settingsEvents";
import {
  normalizeAppearanceMode,
  resolveThemeForAppearance,
  saveAppearanceMode,
  savePaperTone,
  type PaperTone,
} from "../shell/appearance";
import type { AppearanceMode } from "../shell/PrecisionTopRail";
import { getThemeTokens, type ThemeId } from "../theme";

export function useAppModalState({
  theme,
  setTheme,
  setPaperTone,
  setNotice,
}: {
  theme: ThemeId;
  setTheme: (next: ThemeId) => void;
  setPaperTone: (tone: PaperTone) => void;
  setNotice: (msg: string) => void;
}) {
  const [showHelp, setShowHelp] = useState(false);
  const [openedHelp, setOpenedHelp] = useState(false);
  const [showSmallTools, setShowSmallTools] = useState(false);
  const [openedSmallTools, setOpenedSmallTools] = useState(false);
  const [quickAskVisited, setQuickAskVisited] = useState(false);
  const [quickAskOpen, setQuickAskOpen] = useState(false);
  const [quickAskOrigin, setQuickAskOrigin] = useState<"tabbar" | "workbench">("tabbar");
  const [quickHandoff, setQuickHandoff] = useState<{ id: string; chatId?: string | null; draft?: string } | null>(null);

  const [showProfileModal, setShowProfileModal] = useState(false);
  const [quickProfileOpen, setQuickProfileOpen] = useState(false);
  const [quickProfileVisited, setQuickProfileVisited] = useState(false);
  const quickProfileTrigger = useRef<HTMLElement | undefined>(undefined);
  const [profileEditorEntry, setProfileEditorEntry] = useState<ProfileEditorEntry>();
  const profileModalTrigger = useRef<HTMLElement | undefined>(undefined);

  const [showAboutModal, setShowAboutModal] = useState(false);
  const [aboutModalTab, setAboutModalTab] = useState<"about" | "legal">("about");
  const [showWheelDatePicker, setShowWheelDatePicker] = useState(false);
  const [showWheelCityPicker, setShowWheelCityPicker] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [auth, setAuth] = useState<"login" | "register" | null>(null);

  const isDarkAppearance = getThemeTokens(resolveThemeId(theme)).meta.isDark;

  const openProfileModal = (trigger?: HTMLElement) => {
    profileModalTrigger.current = trigger;
    setShowProfileModal(true);
  };
  const openTechniquePicker = () => {
    setCommandPaletteOpen(false);
    setPickerOpen(true);
  };
  const openCommandPalette = () => {
    setPickerOpen(false);
    setCommandPaletteOpen(true);
  };
  const openSmallTools = () => {
    setOpenedSmallTools(true);
    setShowSmallTools(true);
  };
  const openHelp = () => {
    setOpenedHelp(true);
    setShowHelp(true);
  };
  const openAbout = () => {
    setAboutModalTab("about");
    setShowAboutModal(true);
  };

  const changePaperTone = (nextTone: PaperTone) => {
    setPaperTone(nextTone);
    savePaperTone(nextTone);
  };
  const selectAppearance = (appearanceMode: AppearanceMode) => {
    const normalized = normalizeAppearanceMode(appearanceMode);
    saveAppearanceMode(normalized);
    setTheme(resolveThemeForAppearance(normalized));
  };

  const selectAppearanceRef = useRef(selectAppearance);
  selectAppearanceRef.current = selectAppearance;
  useEffect(() => {
    const onAppearance = (event: Event) => {
      const mode = (event as CustomEvent<string>).detail;
      if (mode) {
        event.preventDefault();
        selectAppearanceRef.current(normalizeAppearanceMode(mode));
      }
    };
    const onOpenAbout = (event: Event) => {
      const detail = (event as CustomEvent<"about" | "legal" | undefined>).detail;
      event.preventDefault();
      setAboutModalTab(detail === "legal" ? "legal" : "about");
      setShowAboutModal(true);
    };
    window.addEventListener(APPEARANCE_CHANGED_EVENT, onAppearance);
    window.addEventListener(OPEN_ABOUT_MODAL_EVENT, onOpenAbout);
    return () => {
      window.removeEventListener(APPEARANCE_CHANGED_EVENT, onAppearance);
      window.removeEventListener(OPEN_ABOUT_MODAL_EVENT, onOpenAbout);
    };
  }, []);
  const toggleAppearance = () => selectAppearance(isDarkAppearance ? "light" : "dark");

  async function signOutFromTopBar() {
    const pending = logout();
    const origin = getSessionGeneration();
    await pending;
    if (isSessionCurrent(origin)) setNotice("已退出登录");
  }

  return {
    showHelp, setShowHelp, openedHelp,
    showSmallTools, setShowSmallTools, openedSmallTools,
    quickAskVisited, setQuickAskVisited, quickAskOpen, setQuickAskOpen,
    quickAskOrigin, setQuickAskOrigin, quickHandoff, setQuickHandoff,
    showProfileModal, setShowProfileModal, quickProfileOpen, setQuickProfileOpen,
    quickProfileVisited, setQuickProfileVisited, quickProfileTrigger,
    profileEditorEntry, setProfileEditorEntry, profileModalTrigger,
    showAboutModal, setShowAboutModal, aboutModalTab, setAboutModalTab,
    showWheelDatePicker, setShowWheelDatePicker, showWheelCityPicker, setShowWheelCityPicker,
    moreOpen, setMoreOpen, pickerOpen, setPickerOpen, commandPaletteOpen, setCommandPaletteOpen,
    auth, setAuth, isDarkAppearance,
    openProfileModal, openTechniquePicker, openCommandPalette, openSmallTools, openHelp, openAbout,
    changePaperTone, selectAppearance, toggleAppearance, signOutFromTopBar,
  };
}
