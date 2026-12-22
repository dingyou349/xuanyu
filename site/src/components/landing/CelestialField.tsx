import { useEffect, useRef, useState } from "react";
import { useThemeMode } from "../../theme";

interface Star {
  angle: number;
  radiusRatio: number;
  size: number;
  alpha: number;
  phase: number;
  tint: "gold" | "ivory" | "seal" | "emerald";
}

function buildStars(count: number): Star[] {
  const stars: Star[] = [];
  let seed = 202612;
  const next = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < count; i += 1) {
    const roll = next();
    stars.push({
      angle: next() * Math.PI * 2,
      radiusRatio: 0.14 + Math.sqrt(next()) * 0.88,
      size: 0.55 + Math.pow(next(), 2.6) * 1.45,
      alpha: 0.18 + next() * 0.58,
      phase: next() * Math.PI * 2,
      tint: roll > 0.45 ? "gold" : roll > 0.14 ? "ivory" : roll > 0.05 ? "emerald" : "seal",
    });
  }
  return stars;
}

const STARS = buildStars(88);

interface Props {
  pauseLabel: string;
  resumeLabel: string;
  targetSelector?: string;
}

/**
 * 暗室天文台星轨画布：60fps 轻量 Canvas 2D，含微光黄道星弧与显式 WCAG 2.2.2 暂停键。
 */
export function CelestialField({ pauseLabel, resumeLabel, targetSelector = ".hero" }: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const { resolved } = useThemeMode();
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    const host = canvasRef.current?.closest(targetSelector);
    if (!host) return;
    host.setAttribute("data-celestial-paused", paused ? "true" : "false");
    return () => host.removeAttribute("data-celestial-paused");
  }, [paused, targetSelector]);

  useEffect(() => {
    const media = typeof window.matchMedia === "function" ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
    if (media?.matches) setPaused(true);
    const onChange = (event: MediaQueryListEvent) => {
      if (event.matches) setPaused(true);
    };
    media?.addEventListener?.("change", onChange);
    return () => media?.removeEventListener?.("change", onChange);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let raf = 0;
    let width = 0;
    let height = 0;
    let rotation = 0;
    let elapsed = 0;
    let lastTs = performance.now();

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = Math.max(1, rect.width);
      height = Math.max(1, rect.height);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const drawFrame = (rot: number, timeSec: number) => {
      ctx.clearRect(0, 0, width, height);
      const cx = width * 0.68;
      const cy = height * 0.48;
      const maxR = Math.hypot(width * 0.65, height * 0.65);
      const isDark = resolved === "ink";

      // Subtle ecliptic concentric hairlines
      ctx.save();
      ctx.strokeStyle = isDark ? "rgba(226, 185, 110, 0.065)" : "rgba(139, 101, 40, 0.065)";
      ctx.lineWidth = 0.75;
      for (const frac of [0.28, 0.48, 0.7]) {
        ctx.beginPath();
        ctx.arc(cx, cy, maxR * frac, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();

      for (const star of STARS) {
        const theta = star.angle + rot;
        const r = star.radiusRatio * maxR;
        const x = cx + Math.cos(theta) * r;
        const y = cy + Math.sin(theta) * r;
        if (x < -10 || x > width + 10 || y < -10 || y > height + 10) continue;

        const twinkle = paused ? 1 : 0.76 + 0.24 * Math.sin(timeSec * 0.9 + star.phase);
        const alpha = (isDark ? star.alpha * 0.68 : star.alpha * 0.24) * twinkle;

        // Micro orbital trail
        ctx.beginPath();
        ctx.strokeStyle = isDark
          ? `rgba(226, 185, 110, ${(alpha * 0.16).toFixed(3)})`
          : `rgba(92, 68, 36, ${(alpha * 0.12).toFixed(3)})`;
        ctx.lineWidth = Math.max(0.5, star.size * 0.42);
        ctx.arc(cx, cy, r, theta - 0.026, theta);
        ctx.stroke();

        // Star core
        ctx.beginPath();
        if (isDark) {
          if (star.tint === "gold") ctx.fillStyle = `rgba(226, 185, 110, ${(alpha * 0.95).toFixed(3)})`;
          else if (star.tint === "seal") ctx.fillStyle = `rgba(224, 104, 78, ${(alpha * 0.8).toFixed(3)})`;
          else if (star.tint === "emerald") ctx.fillStyle = `rgba(116, 198, 157, ${(alpha * 0.72).toFixed(3)})`;
          else ctx.fillStyle = `rgba(246, 241, 231, ${(alpha * 0.85).toFixed(3)})`;
        } else {
          ctx.fillStyle =
            star.tint === "gold"
              ? `rgba(148, 104, 38, ${alpha.toFixed(3)})`
              : `rgba(34, 31, 28, ${(alpha * 0.85).toFixed(3)})`;
        }
        ctx.arc(x, y, star.size, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    resize();
    drawFrame(rotation, elapsed);

    const onResize = () => {
      resize();
      drawFrame(rotation, elapsed);
    };
    const onVisibility = () => {
      if (!document.hidden) lastTs = performance.now();
    };
    window.addEventListener("resize", onResize, { passive: true });
    document.addEventListener("visibilitychange", onVisibility);

    const tick = (now: number) => {
      const dt = Math.min(80, now - lastTs);
      lastTs = now;
      if (!paused && !document.hidden) {
        rotation += dt * 0.000012;
        elapsed += dt * 0.001;
        drawFrame(rotation, elapsed);
      }
      if (!paused) {
        raf = window.requestAnimationFrame(tick);
      }
    };

    if (!paused) {
      raf = window.requestAnimationFrame(tick);
    }

    return () => {
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", onVisibility);
      if (raf) window.cancelAnimationFrame(raf);
    };
  }, [paused, resolved]);

  return (
    <>
      <canvas ref={canvasRef} className="xy-celestial-canvas" aria-hidden="true" />
      <button
        type="button"
        className="xy-celestial-toggle"
        onClick={() => setPaused((prev) => !prev)}
        aria-pressed={paused}
        aria-label={paused ? resumeLabel : pauseLabel}
        title={paused ? resumeLabel : pauseLabel}
      >
        <span className={`xy-celestial-toggle__dot${paused ? " is-paused" : ""}`} aria-hidden="true" />
        <span>{paused ? resumeLabel : pauseLabel}</span>
      </button>
    </>
  );
}
