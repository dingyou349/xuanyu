import { useCallback, useEffect, useRef } from "react";
import { useXuanyuQueryClient } from "../hooks/useXuanyuQuery";
import type { XuanShiEventsMetaDynasty } from "./dataService";
import {
  xuanshiEventsListQueryOptions,
  xuanshiEventsMetaQueryOptions,
} from "./xuanshiQueries";

export interface UseXuanShiEventsPrefetchOptions {
  tradition: string;
  dynasty: string;
  history: string;
  q: string;
  allDyn: readonly XuanShiEventsMetaDynasty[];
  pageSize?: number;
}

/**
 * 朝代/史书/传统/分页的轻量化零阻塞预热：
 * - 指针悬停或键盘聚焦时立即预取目标首页（跳过已命中缓存项）；
 * - 非测试环境下，在首屏稳定后的空闲帧分批预热当前传统下的全部朝代第 1 页，
 *   让点击朝代瞬间与胶囊滑块在同一渲染帧同步起跑。
 */
export function useXuanShiEventsPrefetch({
  tradition,
  dynasty,
  history,
  q,
  allDyn,
  pageSize = 20,
}: UseXuanShiEventsPrefetchOptions) {
  const queryClient = useXuanyuQueryClient();
  const latestRef = useRef({ tradition, dynasty, history, q });
  useEffect(() => {
    latestRef.current = { tradition, dynasty, history, q };
  }, [tradition, dynasty, history, q]);

  const prefetchList = useCallback(
    (params: { tradition: string; dynasty: string; history: string; q: string; page: number }) => {
      const opts = xuanshiEventsListQueryOptions({ ...params, pageSize });
      if (queryClient.getQueryData(opts.queryKey) !== undefined) return;
      void queryClient.prefetchQuery(opts);
    },
    [pageSize, queryClient],
  );

  const prefetchTradition = useCallback(
    (nextTrad: string) => {
      const metaOpts = xuanshiEventsMetaQueryOptions(nextTrad);
      if (queryClient.getQueryData(metaOpts.queryKey) === undefined) {
        void queryClient.prefetchQuery(metaOpts);
      }
      prefetchList({ tradition: nextTrad, dynasty: "", history: "", q: latestRef.current.q, page: 1 });
    },
    [prefetchList, queryClient],
  );

  const prefetchDynasty = useCallback(
    (nextDyn: string) => {
      const cur = latestRef.current;
      prefetchList({ tradition: cur.tradition, dynasty: nextDyn, history: "", q: cur.q, page: 1 });
    },
    [prefetchList],
  );

  const prefetchHistory = useCallback(
    (nextHist: string) => {
      const cur = latestRef.current;
      prefetchList({ tradition: cur.tradition, dynasty: cur.dynasty, history: nextHist, q: cur.q, page: 1 });
    },
    [prefetchList],
  );

  const prefetchPage = useCallback(
    (nextPage: number) => {
      const cur = latestRef.current;
      prefetchList({ tradition: cur.tradition, dynasty: cur.dynasty, history: cur.history, q: cur.q, page: nextPage });
    },
    [prefetchList],
  );

  useEffect(() => {
    if (import.meta.env.MODE === "test" || q || allDyn.length === 0) return;

    let cancelled = false;
    let idleId: number | null = null;
    let timerId: ReturnType<typeof setTimeout> | null = null;
    const queue = ["", ...allDyn.map((d) => d.name)];
    let cursor = 0;

    const step = () => {
      if (cancelled || cursor >= queue.length) return;
      const targetDyn = queue[cursor++]!;
      prefetchList({ tradition, dynasty: targetDyn, history: "", q: "", page: 1 });
      if (cursor < queue.length) {
        timerId = setTimeout(step, 36);
      }
    };

    const start = () => {
      if (cancelled) return;
      step();
    };

    if (typeof window !== "undefined" && typeof window.requestIdleCallback === "function") {
      idleId = window.requestIdleCallback(start, { timeout: 600 });
    } else {
      timerId = setTimeout(start, 240);
    }

    return () => {
      cancelled = true;
      if (idleId !== null && typeof window !== "undefined" && typeof window.cancelIdleCallback === "function") {
        window.cancelIdleCallback(idleId);
      }
      if (timerId !== null) clearTimeout(timerId);
    };
  }, [allDyn, prefetchList, q, tradition]);

  return {
    prefetchTradition,
    prefetchDynasty,
    prefetchHistory,
    prefetchPage,
  };
}

/**
 * 仅在列表锚点已被卷出顶栏上方时平滑回顶，放在 post-paint 阶段避免点击同步回流。
 */
export function scrollAnchorIfClipped(el: HTMLElement | null): void {
  if (!el || typeof el.getBoundingClientRect !== "function") return;
  if (el.getBoundingClientRect().top < 72 && typeof el.scrollIntoView === "function") {
    const reduced =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
  }
}

/**
 * 首帧优先调度（Paint-First）：
 * 将次级重渲染推迟到当前点击帧 Paint/Composite 完成后再执行（rAF -> setTimeout(0)），
 * 确保按钮液态浸润动画在 Frame 0 零掉帧起播，且快速连点时自动合并丢弃过时调度。
 */
export function usePaintFirstSchedule(): (task: () => void) => void {
  const rafRef = useRef<number | null>(null);
  const timerRef = useRef<number | null>(null);

  const cancel = useCallback(() => {
    if (rafRef.current != null && typeof cancelAnimationFrame === "function") {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (timerRef.current != null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  useEffect(() => cancel, [cancel]);

  return useCallback((task: () => void) => {
    cancel();
    if (typeof requestAnimationFrame !== "function") {
      task();
      return;
    }
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = null;
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        task();
      }, 0);
    });
  }, [cancel]);
}
