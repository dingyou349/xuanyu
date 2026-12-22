import type { SpringSpec } from "./motion";

export interface SpringSample {
  readonly value: number;
  readonly velocity: number;
}
export interface SpringRunOptions {
  velocity?: number;
  spring: SpringSpec;
  reduced?: boolean;
  restDelta?: number;
  restSpeed?: number;
  element?: HTMLElement | null;
  buildKeyframe?: (value: number) => Keyframe;
  onUpdate?: (value: number, velocity: number) => void;
  onComplete?: () => void;
}
interface ActiveFlight {
  from: number;
  to: number;
  velocity: number;
  spring: SpringSpec;
  durationMs: number;
  startTimeMs: number;
  waapi: Animation | null;
  rafId: number | null;
}

const MIN_SPRING_DURATION_MS = 140;
const MAX_SPRING_DURATION_MS = 640;

/**
 * Analytical closed-form solution for a damped harmonic oscillator (m = 1, k = ω², c = 2ζω).
 * Returns exact displacement and instantaneous velocity at time `tSec` without numerical drift.
 */
export function evaluateSpring(
  from: number,
  to: number,
  initialVelocity: number,
  spec: SpringSpec,
  tSec: number,
): SpringSample {
  if (tSec <= 0) {
    return { value: from, velocity: initialVelocity };
  }
  const x0 = from - to;
  const v0 = initialVelocity;
  if (Math.abs(x0) < 1e-6 && Math.abs(v0) < 1e-4) {
    return { value: to, velocity: 0 };
  }

  const omega = Math.sqrt(spec.stiffness / Math.max(0.01, spec.mass));
  const zeta = spec.damping / (2 * Math.sqrt(spec.stiffness * Math.max(0.01, spec.mass)));

  let disp: number;
  let vel: number;

  if (zeta < 0.999) {
    const omegaD = omega * Math.sqrt(1 - zeta * zeta);
    const decay = Math.exp(-zeta * omega * tSec);
    const a = x0;
    const b = (v0 + zeta * omega * x0) / omegaD;
    const cos = Math.cos(omegaD * tSec);
    const sin = Math.sin(omegaD * tSec);
    disp = decay * (a * cos + b * sin);
    vel = decay * ((-zeta * omega * a + omegaD * b) * cos + (-zeta * omega * b - omegaD * a) * sin);
  } else if (zeta <= 1.001) {
    const decay = Math.exp(-omega * tSec);
    const a = x0;
    const b = v0 + omega * x0;
    disp = decay * (a + b * tSec);
    vel = decay * (b - omega * (a + b * tSec));
  } else {
    const root = Math.sqrt(zeta * zeta - 1);
    const r1 = -omega * (zeta - root);
    const r2 = -omega * (zeta + root);
    const c1 = (v0 - r2 * x0) / (r1 - r2);
    const c2 = x0 - c1;
    const e1 = Math.exp(r1 * tSec);
    const e2 = Math.exp(r2 * tSec);
    disp = c1 * e1 + c2 * e2;
    vel = c1 * r1 * e1 + c2 * r2 * e2;
  }

  return { value: to + disp, velocity: vel };
}

/**
 * Estimates the physical settle duration (ms) where both displacement and velocity
 * stay within rest thresholds.
 */
export function solveSpringDurationMs(
  from: number,
  to: number,
  initialVelocity: number,
  spec: SpringSpec,
  restDelta = 0.5,
  restSpeed = 4,
): number {
  const stepSec = 0.012;
  const maxSec = MAX_SPRING_DURATION_MS / 1000;
  let consecutiveRest = 0;

  for (let t = stepSec; t <= maxSec; t += stepSec) {
    const sample = evaluateSpring(from, to, initialVelocity, spec, t);
    if (Math.abs(sample.value - to) <= restDelta && Math.abs(sample.velocity) <= restSpeed) {
      consecutiveRest += 1;
      if (consecutiveRest >= 2) {
        return Math.round(Math.max(MIN_SPRING_DURATION_MS, Math.min(MAX_SPRING_DURATION_MS, t * 1000)));
      }
    } else {
      consecutiveRest = 0;
    }
  }
  return MAX_SPRING_DURATION_MS;
}

/**
 * Samples evenly spaced analytical spring keyframes for GPU-composited WAAPI playback.
 */
export function sampleSpringKeyframes(
  from: number,
  to: number,
  initialVelocity: number,
  spec: SpringSpec,
  durationMs: number,
  buildKeyframe: (value: number) => Keyframe,
  steps = 24,
): Keyframe[] {
  const count = Math.max(2, steps);
  const durSec = durationMs / 1000;
  const frames: Keyframe[] = [];

  for (let i = 0; i <= count; i += 1) {
    const progress = i / count;
    const val = i === 0 ? from : i === count ? to : evaluateSpring(from, to, initialVelocity, spec, progress * durSec).value;
    frames.push({ ...buildKeyframe(val), offset: progress });
  }
  return frames;
}

/**
 * Sliding-window gesture velocity estimator shared by drawers, bottom sheets, and edge-back swipes.
 * Automatically zeros velocity if the pointer paused longer than `windowMs` before release.
 */
export class GestureVelocityTracker {
  private readonly windowMs: number;
  private samples: Array<{ pos: number; t: number }> = [];
  private lastPos = 0;
  private lastTime = 0;

  constructor(windowMs = 110) {
    this.windowMs = windowMs;
  }

  reset(pos: number, now = performance.now()): void {
    this.samples = [{ pos, t: now }];
    this.lastPos = pos;
    this.lastTime = now;
  }

  push(pos: number, now = performance.now()): void {
    this.samples.push({ pos, t: now });
    while (this.samples.length > 2 && this.samples[0] && now - this.samples[0].t > this.windowMs) {
      this.samples.shift();
    }
    if (now >= this.lastTime) {
      this.lastPos = pos;
      this.lastTime = now;
    }
  }

  /** Instantaneous release velocity in px/ms (returns 0 if finger paused before release). */
  velocityPxPerMs(now = performance.now()): number {
    if (this.samples.length < 2 || now - this.lastTime > this.windowMs) return 0;
    const first = this.samples[0];
    if (!first) return 0;
    const dt = this.lastTime - first.t;
    if (dt < 6) return 0;
    return (this.lastPos - first.pos) / dt;
  }

  /** Instantaneous release velocity in px/s for physical spring handoff. */
  velocityPxPerSec(now = performance.now()): number {
    return this.velocityPxPerMs(now) * 1000;
  }
}

/**
 * Reads the live visual `translate(x, y)` of an element from its computed transform matrix
 * so retargeted transitions can pick up smoothly from mid-flight coordinates.
 */
export function readCurrentTranslate(element: HTMLElement | null): { x: number; y: number } {
  if (!element || typeof window === "undefined") return { x: 0, y: 0 };
  const transform = element.ownerDocument.defaultView?.getComputedStyle(element).transform;
  if (!transform || transform === "none") return { x: 0, y: 0 };
  if (typeof DOMMatrixReadOnly === "function") {
    try {
      const matrix = new DOMMatrixReadOnly(transform);
      return {
        x: Number.isFinite(matrix.m41) ? matrix.m41 : 0,
        y: Number.isFinite(matrix.m42) ? matrix.m42 : 0,
      };
    } catch {
      /* fall through to regex parsing */
    }
  }
  const m3d = /^matrix3d\((.+)\)$/.exec(transform);
  if (m3d?.[1]) {
    const parts = m3d[1].split(",").map(Number);
    return { x: Number.isFinite(parts[12]) ? parts[12] : 0, y: Number.isFinite(parts[13]) ? parts[13] : 0 };
  }
  const m2d = /^matrix\((.+)\)$/.exec(transform);
  if (m2d?.[1]) {
    const parts = m2d[1].split(",").map(Number);
    return { x: Number.isFinite(parts[4]) ? parts[4] : 0, y: Number.isFinite(parts[5]) ? parts[5] : 0 };
  }
  return { x: 0, y: 0 };
}

export interface InterruptibleScalarController {
  /** Current scalar value (sampled live if a spring flight is in progress). */
  getValue(): number;
  /** Current velocity in units/sec (sampled live if a spring flight is in progress). */
  getVelocity(): number;
  /** True while a spring flight is currently running. */
  isAnimating(): boolean;
  /**
   * Immediately interrupts any in-flight spring, invalidates its completion callback,
   * and returns the exact mid-flight `{ value, velocity }` for seamless gesture catch.
   */
  grab(): SpringSample;
  /** Direct 1:1 pointer drive (cancels any active spring without firing old completion). */
  drive(nextValue: number, nextVelocity?: number): void;
  /** Instant jump to a settled value with zero velocity. */
  snap(nextValue: number): void;
  /** Launches or smoothly retargets a velocity-preserving physical spring toward `target`. */
  animateTo(target: number, options: SpringRunOptions): void;
  /** Cancels any active animation and timers on unmount. */
  dispose(): void;
}

/**
 * Interruptible physical scalar controller (UIViewPropertyAnimator / SwiftUI spring parity):
 * - Preserves live position & velocity across rapid retargeting and mid-flight gesture grabs;
 * - Uses monotonically increasing generation tokens to eliminate stale timer/onfinish races;
 * - Drives compositor WAAPI keyframes when an element + keyframe builder is provided,
 *   while keeping coupled CSS custom properties / scrim opacity in frame-accurate lockstep.
 */
export function createInterruptibleScalar(initialValue = 0): InterruptibleScalarController {
  let value = initialValue;
  let velocity = 0;
  let generation = 0;
  let flight: ActiveFlight | null = null;

  const sampleFlight = (active: ActiveFlight): SpringSample => {
    let elapsedMs = performance.now() - active.startTimeMs;
    if (active.waapi && typeof active.waapi.currentTime === "number" && Number.isFinite(active.waapi.currentTime)) {
      elapsedMs = active.waapi.currentTime;
    }
    const clampedMs = Math.max(0, Math.min(active.durationMs, elapsedMs));
    if (clampedMs >= active.durationMs) {
      return { value: active.to, velocity: 0 };
    }
    return evaluateSpring(active.from, active.to, active.velocity, active.spring, clampedMs / 1000);
  };

  const stopFlight = (preserveCurrent: boolean): SpringSample => {
    generation += 1;
    if (!flight) {
      return { value, velocity };
    }
    const active = flight;
    flight = null;
    if (preserveCurrent) {
      const live = sampleFlight(active);
      value = live.value;
      velocity = live.velocity;
    }
    if (active.rafId !== null && typeof cancelAnimationFrame === "function") {
      cancelAnimationFrame(active.rafId);
    }
    if (active.waapi) {
      active.waapi.onfinish = null;
      try {
        active.waapi.cancel();
      } catch {
        /* ignore already-cancelled animation */
      }
    }
    return { value, velocity };
  };

  return {
    getValue() {
      return flight ? sampleFlight(flight).value : value;
    },
    getVelocity() {
      return flight ? sampleFlight(flight).velocity : velocity;
    },
    isAnimating() {
      return flight !== null;
    },
    grab() {
      return stopFlight(true);
    },
    drive(nextValue: number, nextVelocity = 0) {
      stopFlight(false);
      value = nextValue;
      velocity = nextVelocity;
    },
    snap(nextValue: number) {
      stopFlight(false);
      value = nextValue;
      velocity = 0;
    },
    animateTo(target: number, options: SpringRunOptions) {
      const live = stopFlight(true);
      const token = generation;
      const from = live.value;
      const startVelocity = options.velocity ?? live.velocity;
      const restDelta = options.restDelta ?? 0.5;
      const restSpeed = options.restSpeed ?? 4;

      if (
        options.reduced ||
        (Math.abs(from - target) <= restDelta && Math.abs(startVelocity) <= restSpeed)
      ) {
        value = target;
        velocity = 0;
        options.onUpdate?.(target, 0);
        options.onComplete?.();
        return;
      }

      const durationMs = solveSpringDurationMs(from, target, startVelocity, options.spring, restDelta, restSpeed);
      const startTimeMs = performance.now();

      const finish = () => {
        if (generation !== token) return;
        const active = flight;
        flight = null;
        if (active?.rafId !== null && active?.rafId !== undefined && typeof cancelAnimationFrame === "function") {
          cancelAnimationFrame(active.rafId);
        }
        value = target;
        velocity = 0;
        options.onUpdate?.(target, 0);
        if (active?.waapi) {
          active.waapi.onfinish = null;
          try {
            active.waapi.cancel();
          } catch {
            /* ignore */
          }
        }
        options.onComplete?.();
      };

      // Compositor WAAPI path when an element + keyframe builder is supplied.
      if (options.element && options.buildKeyframe) {
        if (typeof options.element.animate !== "function") {
          value = target;
          velocity = 0;
          options.onUpdate?.(target, 0);
          options.onComplete?.();
          return;
        }
        const frames = sampleSpringKeyframes(from, target, startVelocity, options.spring, durationMs, options.buildKeyframe);
        const waapi = options.element.animate(frames, {
          duration: durationMs,
          easing: "linear",
          fill: "forwards",
        });
        const active: ActiveFlight = {
          from,
          to: target,
          velocity: startVelocity,
          spring: options.spring,
          durationMs,
          startTimeMs,
          waapi,
          rafId: null,
        };
        flight = active;
        waapi.onfinish = finish;

        if (options.onUpdate && typeof requestAnimationFrame === "function") {
          const tickCoupled = () => {
            if (generation !== token || flight !== active) return;
            const s = sampleFlight(active);
            value = s.value;
            velocity = s.velocity;
            options.onUpdate?.(s.value, s.velocity);
            if (performance.now() - startTimeMs < durationMs) {
              active.rafId = requestAnimationFrame(tickCoupled);
            }
          };
          active.rafId = requestAnimationFrame(tickCoupled);
        }
        return;
      }

      // Pure scalar rAF analytical spring path (e.g. CSS custom properties like --xy-sheet-depth).
      if (typeof requestAnimationFrame !== "function") {
        value = target;
        velocity = 0;
        options.onUpdate?.(target, 0);
        options.onComplete?.();
        return;
      }

      const active: ActiveFlight = {
        from,
        to: target,
        velocity: startVelocity,
        spring: options.spring,
        durationMs,
        startTimeMs,
        waapi: null,
        rafId: null,
      };
      flight = active;

      const step = () => {
        if (generation !== token || flight !== active) return;
        const elapsedMs = performance.now() - startTimeMs;
        if (elapsedMs >= durationMs) {
          finish();
          return;
        }
        const s = evaluateSpring(from, target, startVelocity, options.spring, elapsedMs / 1000);
        value = s.value;
        velocity = s.velocity;
        options.onUpdate?.(s.value, s.velocity);
        active.rafId = requestAnimationFrame(step);
      };
      active.rafId = requestAnimationFrame(step);
    },
    dispose() {
      stopFlight(false);
    },
  };
}
