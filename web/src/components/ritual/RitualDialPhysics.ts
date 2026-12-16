import { triggerRitualHaptic } from "./useRitualMotion";

export function normalizeDialAngle(deg: number): number {
  if (!Number.isFinite(deg)) return 0;
  const mod = deg % 360;
  return mod < 0 ? mod + 360 : mod;
}

/** Signed shortest angular distance in [-180, 180] from `fromDeg` to `toDeg`. */
export function shortestAngularDelta(fromDeg: number, toDeg: number): number {
  const diff = (normalizeDialAngle(toDeg) - normalizeDialAngle(fromDeg) + 540) % 360 - 180;
  return diff === -180 ? 180 : diff;
}

export function snapAngleToDetent(deg: number, stepDeg = 15): number {
  const safeStep = stepDeg > 0 ? stepDeg : 15;
  return normalizeDialAngle(Math.round(deg / safeStep) * safeStep);
}

export function detentIndexForAngle(deg: number, stepDeg = 15): number {
  const safeStep = stepDeg > 0 ? stepDeg : 15;
  return Math.floor(normalizeDialAngle(deg) / safeStep);
}

export interface RitualDialPhysicsOptions {
  /** Initial dial angle in degrees. */
  initialAngle?: number;
  /** Detent spacing in degrees (15° for 24 mountains, 30° for 12 earthly branches/houses). */
  detentStepDeg?: 15 | 30 | number;
  /** Per-frame inertial damping factor in (0, 1). */
  friction?: number;
  /** Spring stiffness when snapping to nearest detent or explicit target. */
  springStiffness?: number;
  /** Spring damping when settling onto target angle. */
  springDamping?: number;
  /** Velocity threshold (deg/frame) below which inertial coasting settles. */
  minVelocity?: number;
  /** Skip animation and settle immediately when reduced motion is preferred. */
  reducedMotion?: boolean;
  /** Emit haptic selection cue whenever a detent boundary is crossed. */
  hapticDetents?: boolean;
  onAngleChange?: (angle: number) => void;
  onDetentCross?: (detentIndex: number, snappedAngle: number) => void;
  onSettle?: (angle: number) => void;
}

export interface RitualDialController {
  getAngle: () => number;
  setAngleImmediate: (deg: number) => void;
  rotateByDelta: (deltaDeg: number) => number;
  flingWithVelocity: (degPerFrame: number) => void;
  springToAngle: (targetDeg: number) => void;
  snapToNearestDetent: () => number;
  stop: () => void;
  setReducedMotion: (reduced: boolean) => void;
}

/**
 * Reusable rotational inertia + spring detent controller for circular divination instruments
 * (Luopan 24-mountain compass, LiuRen Heaven Plate, QiMen Compass Wheel).
 * Triggers 15°/30° detent haptics and settles immediately under `prefers-reduced-motion`.
 */
export function createRitualDialPhysics(options: RitualDialPhysicsOptions = {}): RitualDialController {
  const detentStep = options.detentStepDeg && options.detentStepDeg > 0 ? options.detentStepDeg : 15;
  const friction = options.friction ?? 0.92;
  const springStiffness = options.springStiffness ?? 0.18;
  const springDamping = options.springDamping ?? 0.72;
  const minVelocity = options.minVelocity ?? 0.08;
  const hapticDetents = options.hapticDetents ?? true;

  let reducedMotion = Boolean(options.reducedMotion);
  let angle = normalizeDialAngle(options.initialAngle ?? 0);
  let velocity = 0;
  let targetAngle: number | null = null;
  let lastDetent = detentIndexForAngle(angle, detentStep);
  let rafId: number | null = null;

  const cancelFrame = () => {
    if (rafId !== null && typeof cancelAnimationFrame === "function") {
      cancelAnimationFrame(rafId);
    }
    rafId = null;
  };

  const emitAngle = (next: number) => {
    angle = normalizeDialAngle(next);
    const nextDetent = detentIndexForAngle(angle, detentStep);
    if (nextDetent !== lastDetent) {
      lastDetent = nextDetent;
      const snapped = normalizeDialAngle(nextDetent * detentStep);
      if (hapticDetents && !reducedMotion) {
        triggerRitualHaptic("selection", reducedMotion);
      }
      options.onDetentCross?.(nextDetent, snapped);
    }
    options.onAngleChange?.(angle);
  };

  const finish = (finalDeg: number) => {
    cancelFrame();
    velocity = 0;
    targetAngle = null;
    emitAngle(finalDeg);
    options.onSettle?.(angle);
  };

  const stepFrame = () => {
    rafId = null;
    if (targetAngle !== null) {
      const delta = shortestAngularDelta(angle, targetAngle);
      velocity = (velocity + delta * springStiffness) * springDamping;
      if (Math.abs(delta) < 0.15 && Math.abs(velocity) < minVelocity) {
        finish(targetAngle);
        return;
      }
      emitAngle(angle + velocity);
    } else {
      velocity *= friction;
      if (Math.abs(velocity) < minVelocity) {
        const snapped = snapAngleToDetent(angle, detentStep);
        if (Math.abs(shortestAngularDelta(angle, snapped)) < 0.25) {
          finish(snapped);
          return;
        }
        targetAngle = snapped;
      } else {
        emitAngle(angle + velocity);
      }
    }
    if (typeof requestAnimationFrame === "function") {
      rafId = requestAnimationFrame(stepFrame);
    } else {
      finish(targetAngle ?? snapAngleToDetent(angle, detentStep));
    }
  };

  const schedule = () => {
    if (rafId !== null) return;
    if (typeof requestAnimationFrame === "function") {
      rafId = requestAnimationFrame(stepFrame);
    } else {
      finish(targetAngle ?? snapAngleToDetent(angle, detentStep));
    }
  };

  return {
    getAngle: () => angle,
    setAngleImmediate(deg: number) {
      cancelFrame();
      velocity = 0;
      targetAngle = null;
      emitAngle(deg);
    },
    rotateByDelta(deltaDeg: number) {
      cancelFrame();
      targetAngle = null;
      velocity = deltaDeg;
      emitAngle(angle + deltaDeg);
      return angle;
    },
    flingWithVelocity(degPerFrame: number) {
      cancelFrame();
      if (reducedMotion || Math.abs(degPerFrame) < minVelocity) {
        finish(snapAngleToDetent(angle + degPerFrame * 2, detentStep));
        return;
      }
      velocity = degPerFrame;
      targetAngle = null;
      schedule();
    },
    springToAngle(nextTarget: number) {
      const normalizedTarget = normalizeDialAngle(nextTarget);
      if (reducedMotion) {
        finish(normalizedTarget);
        return;
      }
      targetAngle = normalizedTarget;
      schedule();
    },
    snapToNearestDetent() {
      const snapped = snapAngleToDetent(angle, detentStep);
      if (reducedMotion) {
        finish(snapped);
      } else {
        targetAngle = snapped;
        schedule();
      }
      return snapped;
    },
    stop() {
      cancelFrame();
      velocity = 0;
      targetAngle = null;
    },
    setReducedMotion(reduced: boolean) {
      reducedMotion = reduced;
      if (reduced && rafId !== null) {
        finish(targetAngle ?? snapAngleToDetent(angle, detentStep));
      }
    },
  };
}
