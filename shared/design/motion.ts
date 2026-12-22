/**
 * Single numeric source of truth for XuanYu Apple Liquid Motion physics & control geometry.
 *
 * Derived from damped harmonic oscillator physics (m = 1, k = ω², c = 2ζω):
 *   - Press Spring  (ω = 16, ζ = 0.60) -> stiffness: 256, damping: 19.2
 *   - Liquid X Axis (ω = 17, ζ = 0.42) -> stiffness: 289, damping: 14.28
 *   - Liquid Y Axis (ω = 12, ζ = 0.34) -> stiffness: 144, damping: 8.16
 *   - Tab Slide     (ω = 18, ζ = 0.72) -> stiffness: 324, damping: 25.92
 *
 * Intentional cross-axis frequency mismatch (ωx = 17 vs ωy = 12) decouples horizontal
 * and vertical oscillation phases so interactive surfaces feel fluid rather than rubbery.
 */

export interface SpringSpec {
  readonly type: "spring";
  readonly stiffness: number;
  readonly damping: number;
  readonly mass: number;
  /** Natural angular frequency ω (rad/s) for audit & documentation parity. */
  readonly omega: number;
  /** Damping ratio ζ for audit & documentation parity. */
  readonly zeta: number;
}

function springSpec(omega: number, zeta: number, mass = 1): SpringSpec {
  return {
    type: "spring",
    stiffness: Number((omega * omega * mass).toFixed(2)),
    damping: Number((2 * zeta * omega * mass).toFixed(2)),
    mass,
    omega,
    zeta,
  };
}

/** Crisp tactile press & settle spring (ω=16, ζ=0.60): buttons, switches, confirmations. */
export const PRESS_SPRING: SpringSpec = springSpec(16, 0.6);

/** Fast horizontal liquid spring (ωx=17, ζx=0.42): anisotropic fluid response on X. */
export const LIQUID_X_SPRING: SpringSpec = springSpec(17, 0.42);

/** Slower, lighter vertical liquid spring (ωy=12, ζy=0.34): phase-offset fluid shimmer on Y. */
export const LIQUID_Y_SPRING: SpringSpec = springSpec(12, 0.34);

/** Decisive segmented-tab slider spring (ω=18, ζ=0.72): clean glide with zero rim ghosting. */
export const TAB_SLIDE_SPRING: SpringSpec = springSpec(18, 0.72);

/**
 * Apple Study critical-damping motion specs (ζ ≈ 0.92–0.96):
 * Smooth, decisive 220–280ms settle with zero rubbery overshoot for long-form reading & study.
 */
export const STUDY_DRAWER_SPRING: SpringSpec = springSpec(20, 0.96);
export const STUDY_PANEL_SPRING: SpringSpec = springSpec(19, 0.95);
export const STUDY_PILL_SPRING: SpringSpec = springSpec(21, 0.92);
export const STUDY_CONTENT_EASE = [0.22, 1, 0.36, 1] as const;

/**
 * iOS 27 critically-damped & ultra-gentle liquid spring presets (m = 1):
 *   - IOS_SMOOTH_SPRING      (ω=14.5, ζ=0.94): dialogs, sidebars, page parallax (zero wobble)
 *   - IOS_SNAPPY_SPRING      (ω=18.5, ζ=0.88): popovers, menus, buttons, chips
 *   - IOS_SHEET_SPRING       (ω=13.5, ζ=0.96): weighted UISheetPresentationController rise
 *   - IOS_LIQUID_PILL_SPRING (ω=20.0, ζ=0.78): ~2% fluid overshoot for TabBar lens & scrubbing
 *   - IOS_DOCK_MORPH_SPRING  (ω=17.5, ζ=0.86): cohesive liquid-glass dock collapse/expand morph
 */
export const IOS_SMOOTH_SPRING: SpringSpec = springSpec(14.5, 0.94);
export const IOS_SNAPPY_SPRING: SpringSpec = springSpec(18.5, 0.88);
export const IOS_SHEET_SPRING: SpringSpec = springSpec(13.5, 0.96);
export const IOS_LIQUID_PILL_SPRING: SpringSpec = springSpec(20, 0.78);
export const IOS_DOCK_MORPH_SPRING: SpringSpec = springSpec(17.5, 0.86);

/** Isotropic iOS 27 button feedback (zero horizontal text stretch). */
export const IOS_BUTTON_HOVER = {
  scale: 1.01,
  transition: toMotionSpring(IOS_SNAPPY_SPRING),
} as const;

export const IOS_BUTTON_TAP = {
  scale: 0.968,
  transition: toMotionSpring(IOS_SNAPPY_SPRING),
} as const;

/** Strict three-tier Apple control heights (px). */
export const CONTROL_HEIGHTS = {
  sm: 32,
  md: 40,
  lg: 48,
} as const;

/** Minimum horizontal/vertical gap (px) between adjacent glass/pill controls to prevent visual adhesion. */
export const CONTROL_MIN_GAP_PX = 8 as const;

/** Strip audit-only metadata when passing to motion/react transition objects. */
export function toMotionSpring(spec: SpringSpec) {
  return {
    type: "spring" as const,
    stiffness: spec.stiffness,
    damping: spec.damping,
    mass: spec.mass,
  };
}

/** Anisotropic liquid hover physics for fine-pointer desktop buttons. */
export const ANISOTROPIC_BUTTON_HOVER = {
  scaleX: 1.016,
  scaleY: 0.992,
  transition: {
    scaleX: toMotionSpring(LIQUID_X_SPRING),
    scaleY: toMotionSpring(LIQUID_Y_SPRING),
    default: toMotionSpring(PRESS_SPRING),
  },
} as const;

/** Tactile spring compression on press (ω=16, ζ=0.60). */
export const ANISOTROPIC_BUTTON_TAP = {
  scaleX: 0.972,
  scaleY: 0.958,
  transition: toMotionSpring(PRESS_SPRING),
} as const;

/** Restrained lift & settle for interactive cards. */
export const INTERACTIVE_CARD_HOVER = {
  y: -2,
  transition: toMotionSpring(PRESS_SPRING),
} as const;

export const INTERACTIVE_CARD_TAP = {
  scale: 0.992,
  y: 0,
  transition: toMotionSpring(PRESS_SPRING),
} as const;

/** Slider magnifying-lens active expansion (anisotropic liquid lens). */
export const SLIDER_LENS_ACTIVE = {
  scaleX: 1.42,
  scaleY: 1.24,
  transition: {
    scaleX: toMotionSpring(LIQUID_X_SPRING),
    scaleY: toMotionSpring(LIQUID_Y_SPRING),
  },
} as const;

export const SLIDER_LENS_REST = {
  scaleX: 1,
  scaleY: 1,
  transition: toMotionSpring(PRESS_SPRING),
} as const;

/** SearchField pinch-off circular clear button spring transition. */
export const SEARCH_CLEAR_MOTION = {
  initial: { opacity: 0, scale: 0.56, x: -10 },
  animate: {
    opacity: 1,
    scale: 1,
    x: 0,
    transition: {
      x: toMotionSpring(LIQUID_X_SPRING),
      scale: toMotionSpring(LIQUID_Y_SPRING),
      opacity: { duration: 0.14 },
    },
  },
  exit: {
    opacity: 0,
    scale: 0.52,
    x: -10,
    transition: {
      x: toMotionSpring(PRESS_SPRING),
      scale: toMotionSpring(PRESS_SPRING),
      opacity: { duration: 0.11 },
    },
  },
} as const;
