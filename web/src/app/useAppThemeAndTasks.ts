import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { getSession, isSessionCurrent } from "../api";
import { resolveThemeId } from "../design/theme";
import {
  SOLAR_TERM_PREF_EVENT,
  applySolarTermTheme,
  readEffectiveSolarTerm,
  readSolarTermPref,
} from "../design/solarTerms";
import {
  applyPaperTone,
  readPaperTone,
  savePaperTone,
  type PaperTone,
} from "../shell/appearance";
import { applyThemeCssVariables, getThemeTokens, type ThemeId } from "../theme";
import { ScheduledTaskRunner } from "../ai/scheduledTaskRunner";
import {
  publishTaskTrigger,
  readTaskTrigger,
  TASK_TRIGGER_EVENT,
} from "../ai/taskSchedule";
import { GoalTaskRunner } from "../ai/goalTaskRunner";
import { goalTaskStore } from "../ai/goalTaskStore";
import {
  browserDesktopNotificationEnvironment,
  DesktopTaskNotifier,
} from "../ai/desktopTaskNotifications";
import { scheduledTaskStore } from "../ai/scheduledTaskStore";
import { scheduledOwner } from "../ai/scheduledOwner";
import type { Session } from "../types";
import type { AppToastTone } from "../components/shared/ToastHost";

export type ToastNotify = (
  message: string,
  tone?: AppToastTone,
) => void;

/**
 * Manages the active app theme (`ink` / `paper`), daytime paper tone (`xuan` / `snow`),
 * CSS variable injection, and live 24-solar-term micro-spectrum synchronization.
 */
export function useAppTheme() {
  const [theme, setTheme] = useState<ThemeId>(() => {
    if (typeof window !== "undefined") {
      try {
        const queryTheme = new URLSearchParams(window.location.search).get("theme");
        if (queryTheme === "snow") return "paper";
        if (queryTheme) return resolveThemeId(queryTheme);
        const stored = localStorage.getItem("xuanyu-theme");
        if (stored) return resolveThemeId(stored);
        const siteTheme = localStorage.getItem("xuanyu-site-theme");
        if (siteTheme === "snow" || siteTheme === "paper") return "paper";
        if (siteTheme === "ink") return "ink";
      } catch {
        // Ignore storage restrictions in private browsing.
      }
    }
    return "paper";
  });
  const [paperTone, setPaperTone] = useState<PaperTone>(() => {
    if (typeof window !== "undefined") {
      try {
        const queryTheme = new URLSearchParams(window.location.search).get("theme");
        if (queryTheme === "snow") {
          savePaperTone("snow");
          return "snow";
        }
        if (queryTheme === "paper") {
          savePaperTone("xuan");
          return "xuan";
        }
        const storedTone = localStorage.getItem("xuanyu.paper.tone");
        if (!storedTone && localStorage.getItem("xuanyu-site-theme") === "snow") {
          return "snow";
        }
      } catch {
        // Ignore storage restrictions.
      }
    }
    return readPaperTone();
  });
  const themeRef = useRef<ThemeId>(theme);
  themeRef.current = theme;

  useLayoutEffect(() => {
    const root = document.documentElement;
    root.setAttribute("data-theme-switching", "true");
    const normalized = resolveThemeId(theme);
    const isDark = getThemeTokens(normalized).meta.isDark;
    if (isDark) {
      applyPaperTone(normalized, paperTone, root);
      applyThemeCssVariables(normalized, root);
    } else {
      applyThemeCssVariables(normalized, root);
      applyPaperTone(normalized, paperTone, root);
    }
    const rafId = window.requestAnimationFrame(() => {
      root.removeAttribute("data-theme-switching");
    });
    try {
      localStorage.setItem("xuanyu-theme", normalized);
      localStorage.setItem("xuanyu-site-theme", isDark ? "ink" : paperTone === "snow" ? "snow" : "paper");
    } catch {
      // Ignore storage write errors.
    }
    return () => {
      window.cancelAnimationFrame(rafId);
      root.removeAttribute("data-theme-switching");
    };
  }, [theme, paperTone]);

  useEffect(() => {
    const repaint = () => {
      const normalized = resolveThemeId(themeRef.current);
      applySolarTermTheme(readEffectiveSolarTerm(), document.documentElement, {
        isDark: getThemeTokens(normalized).meta.isDark,
        mode: readSolarTermPref().mode,
      });
    };
    window.addEventListener(SOLAR_TERM_PREF_EVENT, repaint);
    return () => window.removeEventListener(SOLAR_TERM_PREF_EVENT, repaint);
  }, []);

  return { theme, setTheme, paperTone, setPaperTone, themeRef };
}

/**
 * Supervises background ScheduledTaskRunner, GoalTaskRunner, and DesktopTaskNotifier
 * tied to the current account session and generation epoch.
 */
export function useBackgroundTaskRunners(
  session: Session | null,
  generation: number,
  toast: ToastNotify,
) {
  const startupTaskTriggerSent = useRef(false);

  useEffect(() => {
    const owner = scheduledOwner(session);
    let active = true;
    const current = () =>
      active &&
      isSessionCurrent(generation) &&
      scheduledOwner(getSession()) === owner;
    let errorShown = false;
    const runner = new ScheduledTaskRunner({
      store: scheduledTaskStore,
      owner,
      execute: async (task, signal) => {
        const { executeCurrentScheduledTask } = await import("../ai/scheduledTaskRuntime");
        return executeCurrentScheduledTask(task, generation, signal);
      },
      onError: () => {
        if (
          !errorShown &&
          isSessionCurrent(generation) &&
          scheduledOwner(getSession()) === owner
        ) {
          errorShown = true;
          toast("定时任务运行器无法读取或保存任务，请检查本机存储。", "warning");
        }
      },
      onFinished: (task, ok) => {
        if (!current()) return;
        if (ok && task.schedule.type !== "event") {
          publishTaskTrigger("task-done", generation);
        }
        if (task.notify) {
          toast(
            `定时任务「${task.title}」${ok ? "已完成" : "未完成"}，可在任务中心查看。`,
            ok ? "success" : "warning",
          );
        }
      },
    });
    const sessionChanged = () => {
      if (
        !isSessionCurrent(generation) ||
        scheduledOwner(getSession()) !== owner
      ) {
        runner.stop();
      }
    };
    const taskTrigger = (event: Event) => {
      const detail = (event as CustomEvent<{ generation: number }>).detail;
      const trigger = readTaskTrigger(detail);
      if (!trigger || detail.generation !== generation || !current()) return;
      void scheduledTaskStore
        .queueEvent(owner, trigger, Date.now(), current)
        .catch(() => {
          if (current()) toast("未能加入事件任务，请检查本机存储。", "warning");
        });
    };
    window.addEventListener("xuanyu:session", sessionChanged);
    window.addEventListener(TASK_TRIGGER_EVENT, taskTrigger);
    runner.start();
    if (!startupTaskTriggerSent.current) {
      queueMicrotask(() => {
        if (startupTaskTriggerSent.current || !current()) return;
        startupTaskTriggerSent.current = true;
        publishTaskTrigger("app-start", generation);
      });
    }
    return () => {
      active = false;
      window.removeEventListener("xuanyu:session", sessionChanged);
      window.removeEventListener(TASK_TRIGGER_EVENT, taskTrigger);
      runner.stop();
    };
  }, [generation, session?.user.id, toast]);

  useEffect(() => {
    const owner = scheduledOwner(session);
    const isCurrent = () =>
      isSessionCurrent(generation) && scheduledOwner(getSession()) === owner;
    let errorShown = false;
    const runner = new GoalTaskRunner({
      store: goalTaskStore,
      owner,
      work: async (task, signal) => {
        const { currentGoalDependencies, executeGoalWork } = await import("../ai/goalTaskExecution");
        return executeGoalWork(task, currentGoalDependencies(owner, generation), signal);
      },
      judge: async (task, signal) => {
        const { currentGoalDependencies, executeGoalJudge } = await import("../ai/goalTaskExecution");
        return executeGoalJudge(task, currentGoalDependencies(owner, generation), signal);
      },
      onError: () => {
        if (
          !errorShown &&
          isSessionCurrent(generation) &&
          scheduledOwner(getSession()) === owner
        ) {
          errorShown = true;
          toast("目标任务运行器无法读取或保存任务，请检查本机存储。", "warning");
        }
      },
      onFinished: (task) => {
        if (!isCurrent()) return;
        if (task.status === "done") publishTaskTrigger("task-done", generation);
        toast(
          `目标任务「${task.goal.slice(0, 30)}」${task.status === "done" ? "的模型自检已完成" : "已停止"}，可在任务中心查看。`,
          task.status === "done" ? "success" : "warning",
        );
      },
    });
    const sessionChanged = () => {
      if (
        !isSessionCurrent(generation) ||
        scheduledOwner(getSession()) !== owner
      ) {
        runner.stop();
      }
    };
    window.addEventListener("xuanyu:session", sessionChanged);
    runner.start();
    return () => {
      window.removeEventListener("xuanyu:session", sessionChanged);
      runner.stop();
    };
  }, [generation, session?.user.id, toast]);

  useEffect(() => {
    const owner = scheduledOwner(session);
    const current = () =>
      isSessionCurrent(generation) && scheduledOwner(getSession()) === owner;
    const environment = browserDesktopNotificationEnvironment(current);
    if (!environment) return;
    let errorShown = false;
    const notifier = new DesktopTaskNotifier(
      owner,
      scheduledTaskStore,
      goalTaskStore,
      environment,
      () => {
        if (!errorShown && current()) {
          errorShown = true;
          toast("系统通知不可用，请检查权限或本机存储。", "warning");
        }
      },
    );
    const sessionChanged = () => {
      if (!current()) notifier.stop();
    };
    window.addEventListener("xuanyu:session", sessionChanged);
    notifier.start();
    return () => {
      window.removeEventListener("xuanyu:session", sessionChanged);
      notifier.stop();
    };
  }, [generation, session?.user.id, toast]);
}
