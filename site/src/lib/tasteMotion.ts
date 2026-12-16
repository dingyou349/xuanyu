import { useEffect } from "react";
import type { RefObject } from "react";

const REDUCED_QUERY = "(prefers-reduced-motion: reduce)";
const PHONE_QUERY = "(max-width: 639px)";
const COLLAGE_INTERVAL_MS = 2800;

interface MomentsModule {
  mountAll?: (root?: ParentNode) => Promise<unknown>;
  unmountAll?: (root?: ParentNode) => void;
}

function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia(REDUCED_QUERY).matches;
}

function isPhoneViewport(): boolean {
  return typeof window !== "undefined" && window.matchMedia(PHONE_QUERY).matches;
}

function initHeroEntrance(root: HTMLElement): () => void {
  const hero = root.querySelector<HTMLElement>(".hero[data-enter]");
  if (!hero) return () => {};
  const html = document.documentElement;
  if (prefersReducedMotion() || html.dataset.motion === "off") {
    hero.classList.add("is-still", "is-entered");
    html.classList.add("m-enter-done");
    return () => {};
  }

  hero.classList.add("is-entering");
  const copy = hero.querySelector<HTMLElement>(".hero__copy");
  const cta = hero.querySelector<HTMLElement>(".hero__cta");
  const animations: Animation[] = [];

  const runAnim = (el: HTMLElement | null, delay: number) => {
    if (!el || typeof el.animate !== "function") return;
    animations.push(
      el.animate(
        [
          { opacity: 0, transform: "translateY(14px)" },
          { opacity: 1, transform: "translateY(0)" },
        ],
        {
          duration: 560,
          delay,
          easing: "cubic-bezier(0.22, 1, 0.36, 1)",
          fill: "backwards",
        },
      ),
    );
  };

  runAnim(copy, 40);
  runAnim(cta, 140);

  const timer = window.setTimeout(() => {
    hero.classList.remove("is-entering");
    hero.classList.add("is-entered");
    html.classList.add("m-enter-done");
  }, 760);

  return () => {
    window.clearTimeout(timer);
    for (const anim of animations) anim.cancel();
  };
}

function initTriptychCollage(root: HTMLElement): () => void {
  const collage = root.querySelector<HTMLElement>(".ly-collage");
  if (!collage) return () => {};
  const sets = Array.from(collage.querySelectorAll<HTMLElement>(".ly-collage__set"));
  const pauseBtn = collage.querySelector<HTMLButtonElement>("button.loop-pause");
  if (sets.length < 2) return () => {};

  let index = 0;
  let userPaused = false;
  let visible = true;
  let timer: number | null = null;

  const showSet = (nextIndex: number) => {
    index = ((nextIndex % sets.length) + sets.length) % sets.length;
    sets.forEach((setEl, i) => {
      const active = i === index;
      setEl.classList.toggle("is-on", active);
      setEl.setAttribute("aria-hidden", active ? "false" : "true");
    });
  };

  const stopTimer = () => {
    if (timer !== null) {
      window.clearInterval(timer);
      timer = null;
    }
  };

  const shouldRun = () =>
    !userPaused && visible && !document.hidden && !prefersReducedMotion() && !isPhoneViewport();

  const syncPlayback = () => {
    stopTimer();
    const running = shouldRun();
    collage.classList.toggle("is-m-paused", !running);
    if (running) {
      collage.classList.add("is-cycling");
      timer = window.setInterval(() => showSet(index + 1), COLLAGE_INTERVAL_MS);
    }
  };

  const syncPauseButton = () => {
    if (!pauseBtn) return;
    const pauseLabel = pauseBtn.dataset.pauseLabel || "Pause preview gallery";
    const playLabel = pauseBtn.dataset.playLabel || "Play preview gallery";
    pauseBtn.setAttribute("aria-pressed", userPaused ? "true" : "false");
    pauseBtn.setAttribute("aria-label", userPaused ? playLabel : pauseLabel);
    pauseBtn.setAttribute("title", userPaused ? playLabel : pauseLabel);
  };

  const onPauseClick = () => {
    userPaused = !userPaused;
    syncPauseButton();
    syncPlayback();
  };

  const onVisibility = () => syncPlayback();
  const onResize = () => syncPlayback();

  showSet(0);
  syncPauseButton();
  syncPlayback();

  pauseBtn?.addEventListener("click", onPauseClick);
  document.addEventListener("visibilitychange", onVisibility);
  window.addEventListener("resize", onResize, { passive: true });

  const observer =
    typeof IntersectionObserver !== "undefined"
      ? new IntersectionObserver(
          (entries) => {
            visible = Boolean(entries[0]?.isIntersecting);
            syncPlayback();
          },
          { threshold: 0.15 },
        )
      : null;
  observer?.observe(collage);

  return () => {
    stopTimer();
    pauseBtn?.removeEventListener("click", onPauseClick);
    document.removeEventListener("visibilitychange", onVisibility);
    window.removeEventListener("resize", onResize);
    observer?.disconnect();
  };
}

function initKitMoments(): () => void {
  if (typeof window === "undefined") return () => {};
  let disposed = false;
  let loadedModule: MomentsModule | null = null;
  const momentsUrl = "/moments/moments.js";

  void (import(/* @vite-ignore */ momentsUrl) as Promise<MomentsModule>)
    .then((mod) => {
      if (disposed) return;
      loadedModule = mod;
      void mod.mountAll?.(document);
    })
    .catch(() => {
      // Static fallback text remains fully visible when moments script is unavailable.
    });

  return () => {
    disposed = true;
    loadedModule?.unmountAll?.(document);
  };
}

/**
 * 挂载 tasteskill 2.5.1 首屏入场、triptych 拼贴轮播（附暂停键）
 * 与官方未改动 moments 模块（liquid-type、counter-rolls）。
 */
export function useTasteMotion(rootRef?: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const root = rootRef?.current ?? document.getElementById("main-content") ?? document.documentElement;
    const cleanups = [
      initHeroEntrance(root),
      initTriptychCollage(root),
      initKitMoments(),
    ];
    return () => {
      for (const cleanup of cleanups) cleanup();
    };
  }, [rootRef]);
}
