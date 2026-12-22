import { useEffect, useRef } from "react";
import { readGlassFrost, subscribeGlassFrost } from "./LiquidGlassEngine";

const VERT_SRC = `
attribute vec2 a_pos;
varying vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

const FRAG_SRC = `
precision mediump float;
varying vec2 v_uv;
uniform float u_time;
uniform vec2 u_res;
uniform vec2 u_pointer;
uniform float u_scroll;
uniform float u_frost;
uniform float u_light;
uniform vec3 u_accent;
uniform vec3 u_accent2;

float lobe(vec2 p, vec2 center, vec2 radii, float angle) {
  float c = cos(angle);
  float s = sin(angle);
  vec2 d = p - center;
  vec2 r = vec2(c * d.x - s * d.y, s * d.x + c * d.y) / radii;
  return exp(-dot(r, r) * 1.45);
}

void main() {
  vec2 aspect = vec2(u_res.x / max(u_res.y, 1.0), 1.0);
  vec2 uv = v_uv;
  vec2 p = (uv - 0.5) * aspect;
  float t = u_time * 0.22;
  float drift = u_scroll * 0.00038;

  vec2 c1 = vec2(-0.34 * aspect.x + sin(t * 0.8) * 0.08, 0.28 + cos(t * 0.65) * 0.06 - mod(drift, 0.24) * 0.35);
  vec2 c2 = vec2(0.38 * aspect.x + cos(t * 0.6) * 0.09, -0.22 + sin(t * 0.72) * 0.07 + mod(drift * 0.7, 0.22) * 0.3);
  vec2 ptr = (u_pointer - 0.5) * aspect;
  vec2 c3 = mix(vec2(0.06 * aspect.x, 0.14), ptr, 0.52);

  float g1 = lobe(p, c1, vec2(0.68, 0.48), 0.35 + t * 0.15);
  float g2 = lobe(p, c2, vec2(0.62, 0.52), -0.42 - t * 0.12);
  float g3 = lobe(p, c3, vec2(0.44, 0.36), 0.18);

  // Subtle refractive caustic rim driven by gradient energy
  float caustic = smoothstep(0.18, 0.92, g1 * 0.55 + g2 * 0.45 + g3 * 0.42);
  float sheen = pow(clamp(g3 * 0.8 + g1 * 0.35, 0.0, 1.0), 2.2);

  vec3 warmGlow = mix(u_accent, u_accent2, clamp(uv.x * 0.65 + uv.y * 0.35, 0.0, 1.0));
  vec3 highlight = u_light > 0.5 ? vec3(1.0, 0.992, 0.98) : vec3(0.95, 0.96, 1.0);

  // Restrained intensity so typography contrast & DESIGN.md calm surfaces stay intact
  float frostScale = mix(1.08, 0.68, u_frost);
  float baseAlpha = u_light > 0.5 ? 0.082 : 0.096;
  float alpha = clamp((caustic * baseAlpha + sheen * (u_light > 0.5 ? 0.045 : 0.055)) * frostScale, 0.0, 0.16);
  vec3 color = mix(warmGlow, highlight, u_light > 0.5 ? 0.32 : 0.18);

  gl_FragColor = vec4(color * alpha, alpha);
}
`;

function parseCssRgb(raw: string, fallback: [number, number, number]): [number, number, number] {
  const value = raw.trim();
  if (!value) return fallback;
  const hex = value.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (hex) {
    const h = hex[1];
    if (h.length === 3) {
      return [
        parseInt(h[0] + h[0], 16) / 255,
        parseInt(h[1] + h[1], 16) / 255,
        parseInt(h[2] + h[2], 16) / 255,
      ];
    }
    return [
      parseInt(h.slice(0, 2), 16) / 255,
      parseInt(h.slice(2, 4), 16) / 255,
      parseInt(h.slice(4, 6), 16) / 255,
    ];
  }
  const nums = value.match(/\d+(?:\.\d+)?/g);
  if (nums && nums.length >= 3) {
    return [
      Math.min(1, Number(nums[0]) / 255),
      Math.min(1, Number(nums[1]) / 255),
      Math.min(1, Number(nums[2]) / 255),
    ];
  }
  return fallback;
}

function readThemePalette(): {
  isLight: boolean;
  accent: [number, number, number];
  accent2: [number, number, number];
} {
  const root = document.documentElement;
  const isLight = root.getAttribute("data-theme") === "paper";
  const cs = getComputedStyle(root);
  const probe = document.createElement("span");
  probe.style.display = "none";
  probe.style.color = "var(--xy-accent)";
  probe.style.borderColor = "var(--xy-gold, var(--xy-accent))";
  root.appendChild(probe);
  const probeCs = getComputedStyle(probe);
  const accent = parseCssRgb(probeCs.color, isLight ? [0.76, 0.37, 0.24] : [0.85, 0.47, 0.34]);
  const accent2 = parseCssRgb(
    probeCs.borderTopColor || cs.getPropertyValue("--xy-gold"),
    isLight ? [0.56, 0.62, 0.72] : [0.42, 0.56, 0.78],
  );
  probe.remove();
  return { isLight, accent, accent2 };
}

function compileShader(gl: WebGLRenderingContext, type: number, source: string): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function prefersStaticAmbient(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return true;
  return (
    window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
    window.matchMedia("(prefers-reduced-transparency: reduce)").matches ||
    window.matchMedia("(prefers-contrast: more)").matches
  );
}

/**
 * 全站单层 WebGL 液态环境背景管线（低分辨率 0.35× DPR · 空闲 650ms 自动休眠零 GPU 占用）。
 * 替代全站卡片级 backdrop-filter 与 SVG feDisplacementMap 像素回读，为内容卡提供统一流光环境底衬。
 */
export function LiquidGlassAmbientCanvas() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || typeof window === "undefined") return;

    let gl: WebGLRenderingContext | null = null;
    try {
      const attrs: WebGLContextAttributes = {
        alpha: true,
        antialias: false,
        depth: false,
        stencil: false,
        premultipliedAlpha: true,
        preserveDrawingBuffer: false,
        powerPreference: "low-power",
      };
      gl =
        (canvas.getContext("webgl2", attrs) as WebGLRenderingContext | null) ||
        (canvas.getContext("webgl", attrs) as WebGLRenderingContext | null);
    } catch {
      gl = null;
    }
    if (!gl) {
      canvas.style.display = "none";
      return;
    }

    const vert = compileShader(gl, gl.VERTEX_SHADER, VERT_SRC);
    const frag = compileShader(gl, gl.FRAGMENT_SHADER, FRAG_SRC);
    const program = vert && frag ? gl.createProgram() : null;
    if (!vert || !frag || !program) {
      canvas.style.display = "none";
      return;
    }
    gl.attachShader(program, vert);
    gl.attachShader(program, frag);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gl.deleteProgram(program);
      gl.deleteShader(vert);
      gl.deleteShader(frag);
      canvas.style.display = "none";
      return;
    }

    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const aPos = gl.getAttribLocation(program, "a_pos");
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

    const uTime = gl.getUniformLocation(program, "u_time");
    const uRes = gl.getUniformLocation(program, "u_res");
    const uPointer = gl.getUniformLocation(program, "u_pointer");
    const uScroll = gl.getUniformLocation(program, "u_scroll");
    const uFrost = gl.getUniformLocation(program, "u_frost");
    const uLight = gl.getUniformLocation(program, "u_light");
    const uAccent = gl.getUniformLocation(program, "u_accent");
    const uAccent2 = gl.getUniformLocation(program, "u_accent2");

    let palette = readThemePalette();
    let frost = readGlassFrost() / 100;
    let targetPtrX = 0.56;
    let targetPtrY = 0.62;
    let ptrX = targetPtrX;
    let ptrY = targetPtrY;
    let targetScroll = window.scrollY || 0;
    let curScroll = targetScroll;
    let rafId = 0;
    let activeUntil = 0;
    let simTime = 0;
    let lastTs = performance.now();
    let disposed = false;

    const resize = () => {
      if (!gl || disposed) return;
      const scale = Math.min(window.devicePixelRatio || 1, 2) * 0.35;
      const w = Math.max(160, Math.round(window.innerWidth * scale));
      const h = Math.max(120, Math.round(window.innerHeight * scale));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      gl.viewport(0, 0, w, h);
    };

    const drawFrame = (now: number) => {
      if (!gl || disposed) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;
      simTime += dt;
      ptrX += (targetPtrX - ptrX) * 0.14;
      ptrY += (targetPtrY - ptrY) * 0.14;
      curScroll += (targetScroll - curScroll) * 0.18;

      gl.useProgram(program);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform1f(uTime, simTime);
      gl.uniform2f(uRes, canvas.width, canvas.height);
      gl.uniform2f(uPointer, ptrX, ptrY);
      gl.uniform1f(uScroll, curScroll);
      gl.uniform1f(uFrost, frost);
      gl.uniform1f(uLight, palette.isLight ? 1.0 : 0.0);
      gl.uniform3fv(uAccent, palette.accent);
      gl.uniform3fv(uAccent2, palette.accent2);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    };

    const tick = (now: number) => {
      rafId = 0;
      if (disposed || document.hidden) return;
      drawFrame(now);
      const settled =
        Math.abs(targetPtrX - ptrX) < 0.002 &&
        Math.abs(targetPtrY - ptrY) < 0.002 &&
        Math.abs(targetScroll - curScroll) < 0.5;
      if (!prefersStaticAmbient() && (now < activeUntil || !settled)) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const wake = (durationMs = 420) => {
      if (disposed || document.hidden) return;
      const now = performance.now();
      activeUntil = Math.max(activeUntil, now + (prefersStaticAmbient() ? 0 : durationMs));
      if (!rafId) {
        lastTs = now;
        rafId = window.requestAnimationFrame(tick);
      }
    };

    resize();
    drawFrame(performance.now());

    const onResize = () => {
      resize();
      wake(160);
    };
    const onPointerMove = (ev: PointerEvent) => {
      if (prefersStaticAmbient() || ev.pointerType === "touch") return;
      targetPtrX = Math.max(0, Math.min(1, ev.clientX / Math.max(1, window.innerWidth)));
      targetPtrY = 1 - Math.max(0, Math.min(1, ev.clientY / Math.max(1, window.innerHeight)));
      wake(420);
    };
    const onScroll = () => {
      targetScroll = window.scrollY || 0;
      // 仅在窗口主滚动实际变化时轻量唤醒，避免子容器滚动重复唤醒 WebGL 主循环抢占帧预算
      if (Math.abs(targetScroll - curScroll) > 1.5) wake(280);
    };
    const onVisibility = () => {
      if (!document.hidden) wake(250);
    };

    const themeObserver = new MutationObserver(() => {
      palette = readThemePalette();
      wake(300);
    });
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme", "data-accent", "data-xuanyu-tone", "style"],
    });

    const unsubFrost = subscribeGlassFrost((next) => {
      frost = next / 100;
      wake(300);
    });

    window.addEventListener("resize", onResize, { passive: true });
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("scroll", onScroll, { passive: true });
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      disposed = true;
      if (rafId) window.cancelAnimationFrame(rafId);
      themeObserver.disconnect();
      unsubFrost();
      window.removeEventListener("resize", onResize);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("scroll", onScroll);
      document.removeEventListener("visibilitychange", onVisibility);
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
      gl.deleteShader(vert);
      gl.deleteShader(frag);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="xy-ios-ambient-canvas fixed inset-0 z-0 size-full pointer-events-none"
      data-slot="liquid-glass-ambient"
      aria-hidden="true"
    />
  );
}
