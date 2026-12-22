import { useCallback, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import type { ShowcaseSlide, SiteCopy } from "../../content/types";
import { useThemeMode } from "../../theme";
import { ArrowIcon, CloseIcon, CollapseIcon, ExpandIcon, ExternalIcon, PlayIcon } from "../Icons";
import { ObsidianPlate } from "../PointerSheen";

interface Props {
  showcase: SiteCopy["home"]["showcase"];
  scrollHint: string;
  moment?: ReactNode;
  compact?: boolean;
  initialSlideId?: string;
}

const MOBILE_MEDIA = "(max-width: 767px)";

function extractAppPath(appUrl: string): string {
  const hashIndex = appUrl.indexOf("#");
  const raw = (hashIndex >= 0 ? appUrl.slice(hashIndex + 1) : appUrl).split("?")[0] ?? "";
  const stripped = raw.replace(/^\/app(?:\/|$)/, "/").replace(/^\/+/, "").replace(/\/+$/, "");
  return stripped || "home";
}

function buildEmbedUrl(tone: "ink" | "paper" | "snow", appPath: string): string {
  const normalizedPath = extractAppPath(appPath);
  return `/app/${normalizedPath}?theme=${tone}&preview=1`;
}

function isNarrowViewport(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  return window.matchMedia(MOBILE_MEDIA).matches;
}

/**
 * Apple Keynote 硬件窄边实景舞台（支持双态秒开预览 + 原地唤醒同源 /app/ 实时交互）：
 * - 悬浮 Liquid Glass 分段页签：星台 / 排盘 / 典籍 / 历典 / 验证；
 * - 顶栏一键切换松墨 / 浅色截图，点击「实时体验」原地加载真实同源 /app/ 工作台；
 * - 桌面端支持一键全屏展开（Esc 退出），移动端直接以全视窗浮层呈现。
 */
export function WorkbenchShowcase({
  showcase,
  scrollHint,
  moment,
  compact = false,
  initialSlideId,
}: Props) {
  const { slides } = showcase;
  const { mode, resolved } = useThemeMode();
  const initialSlide = slides.find((slide) => slide.id === initialSlideId) ?? slides[0];
  const [activeId, setActiveId] = useState(initialSlide?.id ?? "");
  const [previewTone, setPreviewTone] = useState<"ink" | "paper">(resolved);
  const [isLive, setIsLive] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const [iframeSrc, setIframeSrc] = useState<string | null>(null);
  const [liveHash, setLiveHash] = useState<string>(() => extractAppPath(initialSlide?.appHash ?? "/app/home"));

  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const windowRef = useRef<HTMLDivElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const iframeCleanupRef = useRef<(() => void) | null>(null);
  const previewToneRef = useRef(previewTone);
  const isExpandedRef = useRef(isExpanded);
  const liveHashRef = useRef(liveHash);
  const prevResolvedRef = useRef(resolved);

  previewToneRef.current = previewTone;
  isExpandedRef.current = isExpanded;
  liveHashRef.current = liveHash;

  const active = slides.find((slide) => slide.id === activeId) ?? slides[0];
  const displayPath = isLive ? liveHash : extractAppPath(active?.appHash ?? "/app/home");
  const openHref = `/app/${displayPath}?theme=${mode}`;

  const clearIframeListeners = useCallback(() => {
    iframeCleanupRef.current?.();
    iframeCleanupRef.current = null;
  }, []);

  const syncIframeTheme = useCallback(
    (nextTone: "ink" | "paper", allowReloadFallback = true) => {
      const frame = iframeRef.current;
      if (!frame) return;
      try {
        frame.contentWindow?.postMessage(
          { type: "xuanyu:preview-theme", theme: nextTone },
          window.location.origin,
        );
      } catch {
        // Ignore postMessage restriction
      }
      try {
        const doc = frame.contentDocument;
        if (doc) {
          const scheme = nextTone === "ink" ? "dark" : "light";
          doc.documentElement.setAttribute("data-theme", nextTone);
          doc.documentElement.setAttribute("data-horosa-appearance", scheme);
          doc.documentElement.style.colorScheme = scheme;
          if (nextTone === "ink") doc.documentElement.removeAttribute("data-xuanyu-tone");
          else doc.documentElement.setAttribute("data-xuanyu-tone", mode === "snow" ? "snow" : "xuan");
          return;
        }
      } catch {
        // Cross-origin fallback below
      }
      if (allowReloadFallback) {
        setIsLoading(true);
        setIframeSrc(buildEmbedUrl(nextTone === "ink" ? "ink" : mode === "snow" ? "snow" : "paper", liveHashRef.current));
      }
    },
    [mode],
  );

  const exitLive = useCallback(() => {
    clearIframeListeners();
    setIsExpanded(false);
    setIsLive(false);
    setIsLoading(false);
    setUnavailable(false);
    setIframeSrc(null);
  }, [clearIframeListeners]);

  const exitExpanded = useCallback(() => {
    if (isNarrowViewport()) {
      exitLive();
    } else {
      setIsExpanded(false);
    }
  }, [exitLive]);

  const enterLive = useCallback(
    (targetSlide?: ShowcaseSlide) => {
      const slide = targetSlide ?? active;
      if (!slide) return;
      const nextPath = extractAppPath(slide.appHash);
      setActiveId(slide.id);
      setLiveHash(nextPath);
      setUnavailable(false);
      setIsLive(true);
      setIsLoading(true);
      setIframeSrc(buildEmbedUrl(previewToneRef.current, nextPath));
      if (isNarrowViewport()) {
        setIsExpanded(true);
      }
    },
    [active],
  );

  const handleSelectTab = useCallback(
    (slide: ShowcaseSlide) => {
      const nextPath = extractAppPath(slide.appHash);
      setActiveId(slide.id);
      setLiveHash(nextPath);
      if (!isLive) return;
      const frame = iframeRef.current;
      if (frame) {
        try {
          const win = frame.contentWindow;
          if (win && win.location.pathname.startsWith("/app")) {
            win.history.pushState(null, "", `/app/${nextPath}${win.location.search}`);
            win.dispatchEvent(new PopStateEvent("popstate"));
            return;
          }
        } catch {
          // Fall through to src navigation
        }
      }
      setIsLoading(true);
      setIframeSrc(buildEmbedUrl(previewToneRef.current, nextPath));
    },
    [isLive],
  );

  const handleToneChange = useCallback(
    (nextTone: "ink" | "paper") => {
      setPreviewTone(nextTone);
      if (isLive) {
        syncIframeTheme(nextTone, true);
      }
    },
    [isLive, syncIframeTheme],
  );

  useEffect(() => {
    if (prevResolvedRef.current === resolved) return;
    prevResolvedRef.current = resolved;
    setPreviewTone(resolved);
    if (isLive) {
      syncIframeTheme(resolved, true);
    }
  }, [resolved, isLive, syncIframeTheme]);

  useEffect(() => {
    if (typeof document === "undefined") return;
    document.documentElement.classList.toggle("site-showcase-expanded", isExpanded);
    if (!isExpanded) return;

    previousFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const dialogEl = windowRef.current;

    // Mark background page siblings inert while expanded fullscreen (accessible modal isolation).
    const inerted: Array<{ el: HTMLElement; prevInert: boolean; prevAriaHidden: string | null }> = [];
    const markInert = (el: Element | null) => {
      if (!(el instanceof HTMLElement)) return;
      if (dialogEl && (el === dialogEl || el.contains(dialogEl) || dialogEl.contains(el))) return;
      inerted.push({ el, prevInert: el.inert, prevAriaHidden: el.getAttribute("aria-hidden") });
      el.inert = true;
      el.setAttribute("aria-hidden", "true");
    };
    const siteRoot = dialogEl?.closest(".site") ?? document.body;
    for (const child of Array.from(siteRoot.children)) {
      if (dialogEl && child.contains(dialogEl)) {
        for (const section of Array.from(child.children)) markInert(section);
      } else {
        markInert(child);
      }
    }

    const focusables = () =>
      dialogEl
        ? Array.from(
            dialogEl.querySelectorAll<HTMLElement>(
              'a[href], button:not(:disabled), iframe, input:not(:disabled), [tabindex]:not([tabindex="-1"])',
            ),
          ).filter((node) => !node.hidden && node.offsetParent !== null)
        : [];
    focusables()[0]?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        exitExpanded();
        return;
      }
      if (event.key === "Tab" && dialogEl) {
        const nodes = focusables();
        if (!nodes.length) return;
        const first = nodes[0]!;
        const last = nodes[nodes.length - 1]!;
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      for (const item of inerted) {
        item.el.inert = item.prevInert;
        if (item.prevAriaHidden === null) item.el.removeAttribute("aria-hidden");
        else item.el.setAttribute("aria-hidden", item.prevAriaHidden);
      }
      previousFocusRef.current?.focus();
    };
  }, [isExpanded, exitExpanded]);

  useEffect(() => {
    return () => {
      clearIframeListeners();
      if (typeof document !== "undefined") {
        document.documentElement.classList.remove("site-showcase-expanded");
      }
    };
  }, [clearIframeListeners]);

  const handleIframeLoad = useCallback(() => {
    clearIframeListeners();
    const frame = iframeRef.current;
    if (!frame) {
      setIsLoading(false);
      return;
    }
    try {
      const doc = frame.contentDocument;
      const win = frame.contentWindow;
      if (doc && (doc.querySelector(".site-header") || doc.querySelector(".page--not-found"))) {
        setUnavailable(true);
        setIsLoading(false);
        return;
      }
      if (win) {
        const onRouteChange = () => {
          const currentPath = extractAppPath(win.location.pathname);
          setLiveHash(currentPath);
          const matched = slides.find((item) => extractAppPath(item.appHash) === currentPath);
          if (matched) setActiveId(matched.id);
        };
        const onFrameKeyDown = (event: KeyboardEvent) => {
          if (event.key === "Escape" && isExpandedRef.current) {
            event.preventDefault();
            exitExpanded();
          }
        };
        win.addEventListener("popstate", onRouteChange);
        win.addEventListener("keydown", onFrameKeyDown);
        iframeCleanupRef.current = () => {
          try {
            win.removeEventListener("popstate", onRouteChange);
            win.removeEventListener("keydown", onFrameKeyDown);
          } catch {
            // Frame already navigated or detached
          }
        };
      }
      if (doc && doc.documentElement.getAttribute("data-theme") !== previewToneRef.current) {
        syncIframeTheme(previewToneRef.current, false);
      }
    } catch {
      // Same-origin access unavailable; still show frame cleanly
    }
    setIsLoading(false);
  }, [clearIframeListeners, exitExpanded, slides, syncIframeTheme]);

  if (!active) return null;

  return (
    <div className={`xy-showcase${compact ? " xy-showcase--compact" : ""}`}>
      <div className="xy-showcase__tabs-wrap">
        <div className="xy-showcase__tabs" role="tablist" aria-label={showcase.label}>
          {slides.map((slide) => {
            const isSelected = slide.id === active.id;
            return (
              <button
                key={slide.id}
                id={`showcase-tab-${slide.id}`}
                type="button"
                role="tab"
                aria-selected={isSelected}
                aria-controls={`showcase-panel-${slide.id}`}
                className={`xy-showcase__tab${isSelected ? " is-active" : ""}`}
                onClick={() => handleSelectTab(slide)}
              >
                <span className="xy-showcase__tab-label">{slide.tabLabel}</span>
              </button>
            );
          })}
        </div>
      </div>

      {isExpanded ? (
        <div
          className="xy-showcase__scrim"
          aria-hidden="true"
          onClick={exitExpanded}
        />
      ) : null}

      <div
        id={`showcase-panel-${active.id}`}
        role="tabpanel"
        aria-labelledby={`showcase-tab-${active.id}`}
        className="xy-showcase__stage"
      >
        <ObsidianPlate
          containerRef={windowRef}
          data-ui="window"
          className={`xy-showcase__window${isLive ? " is-live" : ""}${isExpanded ? " is-expanded" : ""}`}
          role={isExpanded ? "dialog" : undefined}
          aria-modal={isExpanded ? true : undefined}
          aria-label={isExpanded ? showcase.label : undefined}
        >
          <div className="xy-showcase__chrome">
            <div className="xy-showcase__chrome-left">
              {isLive ? (
                <span className="xy-showcase__live-status">
                  <span className="xy-showcase__live-dot" aria-hidden="true" />
                  <span>{showcase.liveBadgeLabel}</span>
                </span>
              ) : (
                <span className="xy-showcase__dots" aria-hidden="true">
                  <i />
                  <i />
                  <i />
                </span>
              )}
              <span className="xy-showcase__url">xuanyu.app/app/{displayPath}</span>
            </div>

            {isExpanded ? (
              <div className="xy-showcase__quick-tabs" role="group" aria-label={showcase.label}>
                {slides.map((slide) => (
                  <button
                    key={slide.id}
                    type="button"
                    className={slide.id === active.id ? "is-active" : undefined}
                    aria-pressed={slide.id === active.id}
                    onClick={() => handleSelectTab(slide)}
                  >
                    <span>{slide.tabLabel}</span>
                  </button>
                ))}
              </div>
            ) : null}

            <div className="xy-showcase__chrome-right">
              <div className="xy-showcase__tone-switch" role="group" aria-label={showcase.previewSwitchLabel}>
                <button
                  type="button"
                  className={previewTone === "ink" ? "is-active" : undefined}
                  aria-pressed={previewTone === "ink"}
                  onClick={() => handleToneChange("ink")}
                >
                  {showcase.inkLabel}
                </button>
                <button
                  type="button"
                  className={previewTone === "paper" ? "is-active" : undefined}
                  aria-pressed={previewTone === "paper"}
                  onClick={() => handleToneChange("paper")}
                >
                  {showcase.paperLabel}
                </button>
              </div>

              {isLive ? (
                <>
                  <button
                    type="button"
                    className="xy-showcase__ctrl xy-showcase__ctrl--expand"
                    onClick={() => (isExpanded ? exitExpanded() : setIsExpanded(true))}
                    aria-label={isExpanded ? showcase.collapseLabel : showcase.expandLabel}
                    title={isExpanded ? showcase.collapseLabel : showcase.expandLabel}
                  >
                    {isExpanded ? <CollapseIcon width={14} height={14} /> : <ExpandIcon width={14} height={14} />}
                    <span>{isExpanded ? showcase.collapseLabel : showcase.expandLabel}</span>
                  </button>
                  <button
                    type="button"
                    className="xy-showcase__ctrl xy-showcase__ctrl--exit"
                    onClick={exitLive}
                    aria-label={isExpanded ? showcase.closeSheetLabel : showcase.liveStopLabel}
                  >
                    <CloseIcon width={14} height={14} />
                    <span>{isExpanded ? showcase.closeSheetLabel : showcase.liveStopLabel}</span>
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className="xy-showcase__live-btn"
                  onClick={() => enterLive()}
                >
                  <PlayIcon width={13} height={13} />
                  <span>{showcase.liveStartLabel}</span>
                </button>
              )}

              <a
                className="xy-showcase__open"
                href={openHref}
                target={isLive ? "_blank" : undefined}
                rel={isLive ? "noopener noreferrer" : undefined}
              >
                <span>{isLive ? showcase.openFullLabel : active.ctaLabel}</span>
                {isLive ? <ExternalIcon width={13} height={13} /> : <ArrowIcon width={14} height={14} />}
              </a>
            </div>
          </div>

          <div className={`xy-showcase__viewport${isLive ? " is-live" : ""}`}>
            {slides.map((slide, index) => {
              const isSelected = slide.id === active.id;
              const showStatic = isSelected && (!isLive || isLoading || unavailable);
              const inkVisible = showStatic && previewTone === "ink";
              const paperVisible = showStatic && previewTone === "paper";
              return (
                <span key={slide.id} className="xy-dual-shot" hidden={!showStatic}>
                  <img
                    src={slide.srcInk}
                    alt={slide.alt}
                    width={slide.width}
                    height={slide.height}
                    hidden={!inkVisible}
                    loading={index === 0 ? undefined : "lazy"}
                    fetchPriority={index === 0 ? "high" : "low"}
                    decoding="async"
                  />
                  <img
                    src={slide.srcPaper}
                    alt={slide.alt}
                    width={slide.width}
                    height={slide.height}
                    hidden={!paperVisible}
                    loading="lazy"
                    fetchPriority="low"
                    decoding="async"
                  />
                </span>
              );
            })}

            {!isLive ? (
              <button
                type="button"
                className="xy-showcase__launch-surface"
                onClick={() => enterLive()}
                aria-label={`${showcase.liveOverlayLabel} · ${active.tabLabel}`}
              >
                <span className="xy-showcase__launch-pill">
                  <span className="xy-showcase__launch-dot" aria-hidden="true" />
                  <PlayIcon width={13} height={13} />
                  <span className="xy-showcase__launch-copy">
                    <strong>{showcase.liveOverlayLabel}</strong>
                    <small>{showcase.liveOverlayHint}</small>
                  </span>
                </span>
              </button>
            ) : null}

            {isLive && iframeSrc && !unavailable ? (
              <iframe
                ref={iframeRef}
                className={`xy-showcase__frame${isLoading ? " is-loading" : " is-ready"}`}
                src={iframeSrc}
                title={`${showcase.label} · ${active.tabLabel}`}
                onLoad={handleIframeLoad}
                allow="clipboard-write"
              />
            ) : null}

            {isLive && isLoading && !unavailable ? (
              <div className="xy-showcase__loading" role="status" aria-live="polite">
                <span className="xy-showcase__loading-bar" aria-hidden="true" />
                <span className="xy-showcase__loading-pill">
                  <span className="xy-showcase__live-dot" aria-hidden="true" />
                  <span>{showcase.liveLoadingLabel}</span>
                </span>
              </div>
            ) : null}

            {isLive && unavailable ? (
              <div className="xy-showcase__unavailable" role="status">
                <div className="xy-showcase__unavailable-card">
                  <strong>{showcase.unavailableTitle}</strong>
                  <p>{showcase.unavailableText}</p>
                  <div className="xy-showcase__unavailable-actions">
                    <a className="button button--primary" href={openHref}>
                      {showcase.openFullLabel}
                      <ArrowIcon width={15} height={15} />
                    </a>
                    <button type="button" className="button button--quiet" onClick={exitLive}>
                      {showcase.liveStopLabel}
                    </button>
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        </ObsidianPlate>

        {!compact ? (
          <div className="xy-showcase__meta">
            <div className="xy-showcase__copy">
              <h3>{active.title}</h3>
              <p>{active.summary}</p>
            </div>
            <div className="xy-showcase__aside">
              {moment}
              <span className="xy-showcase__swipe">{scrollHint}</span>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
