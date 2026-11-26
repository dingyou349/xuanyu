import { REDUCED_MOTION } from "./motion";

const OPAQUE_SURFACE = "(forced-colors: active), (prefers-contrast: more), (prefers-reduced-transparency: reduce)";
const REST_LIGHT = { x: 34, y: 22 };
const DEG_TO_RAD = Math.PI / 180;
const MAX_TILT = 4;
const FOIL_DEPTH = -3;
const ACTIVE_LIFT = 2;
const ACTIVE_OPACITY_GAIN = 0.042;

type Spring = { value: number; velocity: number };
type Point = { x: number; y: number };
type TrackedPointer = Point & { id: number; contact: boolean };
export type HolographicMotionMode = "card" | "material";

const springAt = (value = 0): Spring => ({ value, velocity: 0 });
const clamp = (value: number, limit: number) => Math.max(-limit, Math.min(limit, value));
const springSettled = (spring: Spring, target: number, tolerance: number) =>
  Math.abs(spring.value - target) < tolerance && Math.abs(spring.velocity) < tolerance * 5;

function stepSpring(spring: Spring, target: number, stiffness: number, damping: number, seconds: number) {
  spring.velocity += ((target - spring.value) * stiffness - spring.velocity * damping) * seconds;
  spring.value += spring.velocity * seconds;
}

function prepareCard(host: HTMLElement, mode: HolographicMotionMode) {
  const card = mode === "material" ? host : host.querySelector<HTMLElement>(":scope > .xy-holographic-card");
  const foil = card?.querySelector<HTMLElement>(".xy-holographic-foil");
  const glare = card?.querySelector<HTMLElement>(".xy-holographic-glare");
  const rim = card?.querySelector<HTMLElement>(".xy-holographic-rim > span");
  if (!card || !foil || !glare || !rim) return;
  return {
    host, card, foil, glare, rim,
    pitch: springAt(), yaw: springAt(),
    lightX: springAt(REST_LIGHT.x), lightY: springAt(REST_LIGHT.y),
    highlight: 0,
  };
}

type AnimatedCard = NonNullable<ReturnType<typeof prepareCard>>;

function clearCard({ host, card, foil, glare, rim }: AnimatedCard) {
  delete host.dataset.holographicMotion;
  if (host !== card) card.style.removeProperty("transform");
  rim.style.removeProperty("transform");
  for (const node of [foil, glare]) {
    node.style.removeProperty("transform");
    node.style.removeProperty("opacity");
  }
}

function paintCard(surface: AnimatedCard, pointer: Point | null, seconds: number) {
  const { host, card, foil, glare, rim, pitch, yaw, lightX, lightY } = surface;
  let targetPitch = 0;
  let targetYaw = 0;
  let targetX = REST_LIGHT.x;
  let targetY = REST_LIGHT.y;
  if (pointer) {
    targetPitch = -pointer.y * MAX_TILT;
    targetYaw = pointer.x * MAX_TILT;
    targetX = (pointer.x + 1) * 50;
    targetY = (pointer.y + 1) * 50;
  }

  // Substeps keep the springs consistent across refresh rates.
  const steps = Math.max(1, Math.ceil(seconds * 120));
  const step = seconds / steps;
  for (let index = 0; index < steps; index++) {
    stepSpring(pitch, targetPitch, 140, 15, step);
    stepSpring(yaw, targetYaw, 140, 15, step);
    stepSpring(lightX, targetX, 160, 25.3, step);
    stepSpring(lightY, targetY, 160, 25.3, step);
  }
  const targetHighlight = pointer ? 1 : 0;
  surface.highlight += (targetHighlight - surface.highlight) * (1 - Math.exp(-7 * seconds));

  const xAngle = clamp(pitch.value, MAX_TILT);
  const yAngle = clamp(yaw.value, MAX_TILT);
  if (host !== card) {
    const lift = ACTIVE_LIFT * surface.highlight;
    card.style.transform = `translateY(${(-lift).toFixed(3)}px) rotateX(${xAngle.toFixed(3)}deg) rotateY(${yAngle.toFixed(3)}deg)`;
  }
  // Shift the painted light using transforms in the clipped layer, leaving the card face opaque.
  const xLight = ((lightX.value - 50) / 2).toFixed(3);
  const yLight = ((lightY.value - 50) / 2).toFixed(3);
  const lightTransform = `translate3d(${xLight}%, ${yLight}%, 0)`;
  const xFoil = (FOIL_DEPTH * Math.sin(yAngle * DEG_TO_RAD)).toFixed(3);
  const yFoil = (-FOIL_DEPTH * Math.sin(xAngle * DEG_TO_RAD)).toFixed(3);
  const opacity = `calc(var(--xy-holographic-opacity) + ${(ACTIVE_OPACITY_GAIN * surface.highlight).toFixed(3)})`;
  foil.style.transform = `${lightTransform} translate(${xFoil}px, ${yFoil}px)`;
  foil.style.opacity = opacity;
  glare.style.transform = lightTransform;
  glare.style.opacity = opacity;
  rim.style.transform = lightTransform;

  return springSettled(pitch, targetPitch, 0.025) && springSettled(yaw, targetYaw, 0.025)
    && springSettled(lightX, targetX, 0.15) && springSettled(lightY, targetY, 0.15)
    && Math.abs(surface.highlight - targetHighlight) < 0.01;
}

export function attachHolographicMotion(scope: HTMLElement, mode: HolographicMotionMode = "card") {
  const document = scope.ownerDocument;
  const view = document.defaultView;
  if (!view?.matchMedia || !view.requestAnimationFrame) return;
  if (view.CSS && (!view.CSS.supports("transform-style", "preserve-3d")
    || !view.CSS.supports("color", "color-mix(in srgb, red, white)")
    || !view.CSS.supports("mask-image", "radial-gradient(black, transparent)"))) return;

  const reduced = view.matchMedia(REDUCED_MOTION);
  const opaque = view.matchMedia(OPAQUE_SURFACE);
  const media = [reduced, opaque];
  if (media.some(query => !query.addEventListener)) return;

  // Chart cells act as their own stationary hit area when only their material moves.
  const hostSelector = mode === "material" ? ".xy-holographic-card" : ".xy-holographic-slot";
  const cards = new Map<HTMLElement, AnimatedCard>();
  let disposed = false;
  let active: AnimatedCard | undefined;
  let pointer: TrackedPointer | null = null;
  let bounds: DOMRect | null = null;
  let frame: number | null = null;
  let lastTime: number | null = null;
  const enabled = () => !disposed && !reduced.matches && !opaque.matches && !document.hidden;

  const start = (host: HTMLElement) => {
    const existing = cards.get(host);
    if (existing) return existing;
    const surface = prepareCard(host, mode);
    if (surface) cards.set(host, surface);
    return surface;
  };

  const release = () => {
    if (active) active.host.dataset.holographicMotion = "returning";
    active = undefined;
    pointer = null;
    bounds = null;
  };

  const reset = () => {
    if (frame !== null) view.cancelAnimationFrame(frame);
    frame = null;
    lastTime = null;
    release();
    cards.forEach(clearCard);
    cards.clear();
  };

  const schedule = () => {
    if (frame === null) frame = view.requestAnimationFrame(draw);
  };

  function draw(time: number) {
    frame = null;
    if (!enabled()) {
      reset();
      return;
    }
    const seconds = lastTime === null ? 1 / 60 : Math.min(0.05, (time - lastTime) / 1000);
    lastTime = time;
    let target: Point | null = null;
    if (active && pointer) {
      // Measure the stationary slot, so tilting the inner surface cannot move the hit area.
      bounds ??= active.host.getBoundingClientRect();
      if (bounds.width > 0 && bounds.height > 0 && pointer.x >= bounds.left
        && pointer.x <= bounds.right && pointer.y >= bounds.top && pointer.y <= bounds.bottom) {
        target = {
          x: clamp(2 * (pointer.x - bounds.left) / bounds.width - 1, 1),
          y: clamp(2 * (pointer.y - bounds.top) / bounds.height - 1, 1),
        };
      } else {
        release();
      }
    }

    let running = false;
    for (const [host, surface] of cards) {
      if (scope.contains(host)) {
        const settled = paintCard(surface, surface === active ? target : null, seconds);
        if (!settled) running = true;
        if (surface === active || !settled) continue;
      }
      if (surface === active) release();
      clearCard(surface);
      cards.delete(host);
    }
    if (running && cards.size) schedule();
    else lastTime = null;
  }

  const sync = () => {
    if (!enabled()) reset();
  };
  const updatePointer = (event: PointerEvent, contact: boolean) => {
    pointer = { x: event.clientX, y: event.clientY, id: event.pointerId, contact };
    schedule();
  };
  const trackCard = (event: PointerEvent, contact: boolean) => {
    if (!(event.target instanceof view.Element)) return;
    const host = event.target.closest<HTMLElement>(hostSelector);
    if (!host || !scope.contains(host)) return;
    if (active?.host !== host) {
      release();
      active = start(host);
      if (!active) return;
    }
    const state = mode === "material" && !contact ? "hovering" : "tracking";
    if (host.dataset.holographicMotion !== state) host.dataset.holographicMotion = state;
    updatePointer(event, contact);
  };
  const follow = (event: PointerEvent) => {
    if (!enabled()) return;
    if (pointer?.contact) {
      if (event.type === "pointermove" && event.pointerId === pointer.id) updatePointer(event, true);
      return;
    }
    if (event.pointerType === "mouse") trackCard(event, false);
  };
  const press = (event: PointerEvent) => {
    const isContact = event.pointerType === "touch" || event.pointerType === "pen";
    if (isContact && event.isPrimary && !pointer?.contact && enabled()) trackCard(event, true);
  };
  const settle = () => {
    release();
    schedule();
  };
  const leave = (event: PointerEvent) => {
    if (!active || event.pointerId !== pointer?.id) return;
    if (event.type === "pointerout" && event.relatedTarget instanceof view.Node && active.host.contains(event.relatedTarget)) return;
    settle();
  };
  const endPointer = (event: PointerEvent) => {
    if (pointer && event.pointerId === pointer.id && (pointer.contact || event.type === "pointercancel")) settle();
  };
  const invalidateBounds = () => {
    bounds = null;
    if (active) schedule();
  };
  const handleScroll = () => {
    if (pointer?.contact) settle();
    else invalidateBounds();
  };
  const size = view.ResizeObserver ? new view.ResizeObserver(invalidateBounds) : null;
  // Passive contact tracking leaves tap, scroll and zoom gestures to the browser.
  const passive = { passive: true };
  const capture = { capture: true, passive: true };
  size?.observe(scope);
  media.forEach(query => query.addEventListener("change", sync));
  document.addEventListener("visibilitychange", sync);
  scope.addEventListener("pointerdown", press, passive);
  scope.addEventListener("pointerover", follow, passive);
  scope.addEventListener("pointermove", follow, passive);
  scope.addEventListener("pointerout", leave, passive);
  scope.addEventListener("pointerleave", leave, passive);
  view.addEventListener("pointerup", endPointer, capture);
  view.addEventListener("pointercancel", endPointer, capture);
  view.addEventListener("lostpointercapture", endPointer, capture);
  view.addEventListener("resize", invalidateBounds);
  view.addEventListener("scroll", handleScroll, capture);

  return () => {
    disposed = true;
    reset();
    size?.disconnect();
    media.forEach(query => query.removeEventListener("change", sync));
    document.removeEventListener("visibilitychange", sync);
    scope.removeEventListener("pointerdown", press);
    scope.removeEventListener("pointerover", follow);
    scope.removeEventListener("pointermove", follow);
    scope.removeEventListener("pointerout", leave);
    scope.removeEventListener("pointerleave", leave);
    view.removeEventListener("pointerup", endPointer, true);
    view.removeEventListener("pointercancel", endPointer, true);
    view.removeEventListener("lostpointercapture", endPointer, true);
    view.removeEventListener("resize", invalidateBounds);
    view.removeEventListener("scroll", handleScroll, true);
  };
}
