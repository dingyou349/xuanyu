import { useEffect, useRef, useState } from "react";
import { useThemeMode } from "../../theme";

interface Star {
  angle: number;
  radiusRatio: number;
  size: number;
  alpha: number;
  tint: "gold" | "white" | "emerald";
}

function buildStars(count: number): Star[] {
  const stars: Star[] = [];
  let seed = 1337;
  const next = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < count; i += 1) {
    const roll = next();
    stars.push({
      angle: next() * Math.PI * 2,
      radiusRatio: 0.16 + Math.sqrt(next()) * 0.84,
      size: 0.55 + Math.pow(next(), 2.8) * 1.35,
      alpha: 0.16 + next() * 0.52,
      tint: roll > 0.42 ? "gold" : roll > 0.12 ? "white" : "emerald",
    });
  }
  return stars;
}

const STARS = buildStars(64);

interface Props {
  pauseLabel: string;
  resumeLabel: string;
}

/**
 * 克制的天球星轨背景画布：响应 prefers-reduced-motion 并保留显式暂停/续转按钮（WCAG 2.2.2）。
 */
export function CelestialField({ pauseLabel, resumeLabel }: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const { resolved } = useThemeMode();
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    const hero = canvasRef.current?.closest(".xy-hero");
    if (!hero) return;
    hero.setAttribute("data-celestial-paused", paused ? "true" : "false");
    return () => hero.removeAttribute("data-celestial-paused");
  }, [paused]);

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

    const drawFrame = (rot: number) => {
      ctx.clearRect(0, 0, width, height);
      const cx = width * 0.5;
      const cy = height * 0.42;
      const maxR = Math.hypot(width * 0.52, height * 0.55);
      const isDark = resolved === "ink";

      for (const star of STARS) {
        const theta = star.angle + rot;
        const r = star.radiusRatio * maxR;
        const x = cx + Math.cos(theta) * r;
        const y = cy + Math.sin(theta) * r;
        if (x < -8 || x > width + 8 || y < -8 || y > height + 8) continue;

        const alpha = isDark ? star.alpha * 0.58 : star.alpha * 0.24;
        ctx.beginPath();
        ctx.strokeStyle = isDark
          ? `rgba(245, 245, 247, ${(alpha * 0.16).toFixed(3)})`
          : `rgba(29, 29, 31, ${(alpha * 0.14).toFixed(3)})`;
        ctx.lineWidth = Math.max(0.5, star.size * 0.45);
        ctx.arc(cx, cy, r, theta - 0.022, theta);
        ctx.stroke();

        ctx.beginPath();
        if (isDark) {
          ctx.fillStyle =
            star.tint === "gold"
              ? `rgba(217, 195, 148, ${(alpha * 0.85).toFixed(3)})`
              : `rgba(245, 245, 247, ${(alpha * 0.78).toFixed(3)})`;
        } else {
          ctx.fillStyle = `rgba(29, 29, 31, ${alpha.toFixed(3)})`;
        }
        ctx.arc(x, y, star.size, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    resize();
    drawFrame(rotation);

    const onResize = () => {
      resize();
      drawFrame(rotation);
    };
    window.addEventListener("resize", onResize, { passive: true });

    const tick = (now: number) => {
      const dt = Math.min(80, now - lastTs);
      lastTs = now;
      if (!paused) {
        rotation += dt * 0.000014;
        drawFrame(rotation);
        raf = window.requestAnimationFrame(tick);
      }
    };

    if (!paused) {
      raf = window.requestAnimationFrame(tick);
    }

    return () => {
      window.removeEventListener("resize", onResize);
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
