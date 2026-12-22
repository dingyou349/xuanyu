import { useEffect, type Dispatch, type SetStateAction } from "react";
import { communityEnabled } from "../cloudCapabilities";
import { setScriptMode } from "../locale/scriptMode.js";
import { stripAppBasepath } from "../routes/appRoute";
import { navigateAppPath } from "../routes/router";
import { APPEARANCE_CHANGED_EVENT, openUnifiedSettings } from "../settings/settingsEvents";
import { APPEARANCE_LABELS, readAppearanceMode } from "./appearance";
import { registerCommands, type RegisteredCommand } from "./commandRegistry";
import { eventMatchesKeys } from "./commandShortcuts";
import { canGoBack, canGoForward, stepPage, visitPage } from "./navHistory";
import { installTruncatedTextTitle } from "./truncatedTextTitle";
import type { AppearanceMode } from "./PrecisionTopRail";

export interface UseV317ShellCommandsDeps {
  page: string;
  setPickerOpen: Dispatch<SetStateAction<boolean>>;
  setCommandPaletteOpen: Dispatch<SetStateAction<boolean>>;
  setNotice: Dispatch<SetStateAction<string>>;
}

const APPEARANCE_ORDER: readonly AppearanceMode[] = ["light", "dark", "system"];

function isEditableTarget(target: HTMLElement | null): boolean {
  if (!target) return false;
  const tag = target.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
  if (target.isContentEditable) return true;
  return Boolean(target.closest?.('[contenteditable="true"], [contenteditable=""]'));
}

function navigateRoute(target: string): void {
  navigateAppPath(target.startsWith("/") ? target : `/${target.replace(/^#/, "")}`);
}

function currentAppearanceMode(): AppearanceMode {
  return readAppearanceMode();
}

function dispatchAppearance(mode: AppearanceMode, setNotice: (msg: string) => void): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<AppearanceMode>(APPEARANCE_CHANGED_EVENT, { detail: mode, cancelable: true }));
  setNotice(`已切换为${APPEARANCE_LABELS[mode]}外观`);
}

function cycleAppearance(setNotice: (msg: string) => void): void {
  const curr = currentAppearanceMode();
  const idx = APPEARANCE_ORDER.indexOf(curr);
  const next = APPEARANCE_ORDER[(idx + 1) % APPEARANCE_ORDER.length] ?? "light";
  dispatchAppearance(next, setNotice);
}

/**
 * Wires v3.17.0 unified command registry, navigation history, truncated-text title tooltips,
 * and OS-adaptive global shortcuts (Mod+/, Mod+[, Mod+], Mod+Shift+L).
 */
export function useV317ShellCommands({
  page,
  setPickerOpen,
  setCommandPaletteOpen,
  setNotice,
}: UseV317ShellCommandsDeps): void {
  // 1. Track route history for Mod+[ / Mod+] and AI navigation commands.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const recordCurrent = () => {
      const localPath = stripAppBasepath(window.location.pathname);
      visitPage(`${localPath}${window.location.search}` || `/${page || "home"}`);
    };
    recordCurrent();
    window.addEventListener("popstate", recordCurrent);
    return () => {
      window.removeEventListener("popstate", recordCurrent);
    };
  }, [page]);

  // 2. Automatically reveal truncated text on pointer hover or keyboard focus.
  useEffect(() => installTruncatedTextTitle(), []);

  // 3. Register single-source app commands shared by Command Palette, Shortcuts, and AI page tools.
  useEffect(() => {
    const go = (target: string) => () => navigateRoute(target);
    const stepHistory = (delta: -1 | 1) => () => {
      const target = stepPage(delta);
      if (!target) {
        return { ok: false, message: delta < 0 ? "已经是第一页" : "已经是最新一页" };
      }
      navigateRoute(target.route);
      return { ok: true, message: target.route };
    };

    return registerCommands("xuanyu-app-shell", (): RegisteredCommand[] => [
      {
        id: "nav.back",
        title: "返回上一页",
        group: "当前页",
        keywords: "后退 返回 上一页 back history",
        keys: "Mod+[",
        disabled: !canGoBack(),
        disabledReason: "当前没有可返回的上一页",
        agent: "ui",
        run: stepHistory(-1),
      },
      {
        id: "nav.forward",
        title: "前进下一页",
        group: "当前页",
        keywords: "前进 下一页 forward history",
        keys: "Mod+]",
        disabled: !canGoForward(),
        disabledReason: "当前没有可前进的下一页",
        agent: "ui",
        run: stepHistory(1),
      },
      {
        id: "page.recalculate",
        title: "重算当前盘面",
        group: "当前页",
        keywords: "重算 刷新 复位 recalculate refresh",
        keys: "Shift+R",
        agent: "ui",
        run: () => {
          window.dispatchEvent(new CustomEvent("xuanyu:recalculate-chart", { cancelable: true }));
          setNotice("已触发盘面复位 / 重算");
        },
      },
      { id: "nav.home", title: "前往问策星台", group: "前往", keywords: "首页 问策 星台 home ai", keys: "Alt+1", agent: "ui", run: go("/home") },
      { id: "nav.techniques", title: "前往排盘技法库", group: "前往", keywords: "排盘 技法 万象 techniques", keys: "Alt+2", agent: "ui", run: go("/techniques") },
      { id: "nav.lidian", title: "前往历典通书", group: "前往", keywords: "历典 黄历 节气 通书 lidian", keys: "Alt+3", agent: "ui", run: go("/lidian") },
      { id: "nav.dianji", title: "前往典籍书房", group: "前往", keywords: "典籍 古籍 书房 书库 dianji classics", agent: "ui", run: go("/dianji") },
      { id: "nav.xuanshi", title: "前往中国玄学史", group: "前往", keywords: "玄学史 中国玄学史 玄史 历史 天象 xuanshi history", agent: "ui", run: go("/xuanshi") },
      ...(communityEnabled()
        ? [{ id: "nav.community", title: "前往星社", group: "前往" as const, keywords: "星社 社区 community", agent: "ui" as const, run: go("/community") }]
        : ([] as RegisteredCommand[])),
      { id: "nav.profile", title: "前往档案中心", group: "前往", keywords: "档案 个人中心 生辰 profile", keys: "Alt+4", agent: "ui", run: go("/profile") },
      { id: "nav.history", title: "前往命盘存档", group: "前往", keywords: "命盘 存档 历史 history archive", agent: "ui", run: go("/profile?tab=charts") },
      { id: "nav.planetarium", title: "前往 3D 天文馆", group: "前往", keywords: "天文馆 3D 星空 planetarium", agent: "ui", run: go("/lidian/planetarium") },
      { id: "nav.astrodata", title: "前往名人星盘库", group: "前往", keywords: "名人 星盘 数据库 astrodata", agent: "ui", run: go("/lidian/astrodata") },
      { id: "nav.verify", title: "前往命题验证", group: "前往", keywords: "验证 统计 回访 verify", agent: "ui", run: go("/lidian/verify") },
      {
        id: "ui.techniquePicker",
        title: "打开技法全览切换台",
        group: "命盘与事盘",
        keywords: "技法 切换 排盘 picker",
        keys: "Alt+T",
        agent: "ui",
        run: () => {
          setCommandPaletteOpen(false);
          setPickerOpen(true);
        },
      },
      {
        id: "ui.switchProfile",
        title: "切换生辰档案",
        group: "命盘与事盘",
        keywords: "档案 切换 生辰 profile",
        keys: "Alt+P",
        agent: "ui",
        run: () => {
          window.dispatchEvent(new CustomEvent("xuanyu:open-quick-profile", { cancelable: true }));
        },
      },
      {
        id: "ui.theme.light",
        title: "切换为浅色外观",
        group: "界面",
        keywords: "外观 主题 浅色 亮色 light paper",
        agent: "ui",
        run: () => dispatchAppearance("light", setNotice),
      },
      {
        id: "ui.theme.dark",
        title: "切换为深色外观",
        group: "界面",
        keywords: "外观 主题 深色 暗色 dark ink",
        agent: "ui",
        run: () => dispatchAppearance("dark", setNotice),
      },
      {
        id: "ui.theme.system",
        title: "外观跟随系统",
        group: "界面",
        keywords: "外观 主题 跟随系统 自动 system auto",
        agent: "ui",
        run: () => dispatchAppearance("system", setNotice),
      },
      {
        id: "ui.theme.cycle",
        title: "切换下一套外观",
        group: "界面",
        keywords: "外观 主题 切换 循环 theme cycle",
        keys: "Mod+Shift+L",
        agent: "ui",
        run: () => cycleAppearance(setNotice),
      },
      {
        id: "ui.lang.hans",
        title: "界面语言：简体中文",
        group: "界面",
        keywords: "语言 简体 中文 simplified hans",
        agent: "ui",
        run: () => {
          setScriptMode("hans");
          setNotice("界面语言已切换为简体中文");
        },
      },
      {
        id: "ui.lang.hant",
        title: "界面语言：繁體中文",
        group: "界面",
        keywords: "语言 繁体 繁體 中文 traditional hant",
        agent: "ui",
        run: () => {
          setScriptMode("hant");
          setNotice("界面语言已切换为繁體中文");
        },
      },
      {
        id: "ui.lang.en",
        title: "界面语言：English",
        group: "界面",
        keywords: "语言 英文 English en language",
        agent: "ui",
        run: () => {
          setScriptMode("en");
          setNotice("界面语言已切换为 English");
        },
      },
      {
        id: "settings.open",
        title: "打开全局设置",
        group: "设置",
        keywords: "设置 偏好 settings preferences",
        agent: "ui",
        run: () => openUnifiedSettings(),
      },
      {
        id: "help.palette",
        title: "打开灵枢指令盘",
        group: "帮助",
        keywords: "命令面板 指令盘 搜索 palette",
        keys: "Mod+K",
        overDialog: true,
        agent: "ui",
        run: () => {
          setPickerOpen(false);
          setCommandPaletteOpen(true);
        },
      },
      {
        id: "help.shortcuts",
        title: "打开快捷键速查",
        group: "帮助",
        keywords: "快捷键 键盘 帮助 shortcuts help",
        keys: "Mod+/",
        overDialog: true,
        agent: "ui",
        run: () => {
          window.dispatchEvent(new CustomEvent("xuanyu:open-shortcuts", { cancelable: true }));
        },
      },
    ]);
  }, [setCommandPaletteOpen, setNotice, setPickerOpen]);

  // 4. Listen for new v3.17.0 OS-adaptive global shortcuts.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.isComposing || event.keyCode === 229) return;
      if (eventMatchesKeys(event, "Mod+/")) {
        event.preventDefault();
        window.dispatchEvent(new CustomEvent("xuanyu:open-shortcuts", { cancelable: true }));
        return;
      }
      if (isEditableTarget(event.target as HTMLElement | null)) return;
      if (eventMatchesKeys(event, "Mod+[")) {
        event.preventDefault();
        const target = stepPage(-1);
        if (target) navigateRoute(target.route);
        return;
      }
      if (eventMatchesKeys(event, "Mod+]")) {
        event.preventDefault();
        const target = stepPage(1);
        if (target) navigateRoute(target.route);
        return;
      }
      if (eventMatchesKeys(event, "Mod+Shift+L")) {
        event.preventDefault();
        cycleAppearance(setNotice);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [setNotice]);
}
