import * as THREE from "three";
import type { DirectedEventMarker } from "./AstroPrimaryDirectedEventPanel";
import {
  originalPrimaryPointVisual,
  originalPrimaryMovingVisual,
  originalPrimaryBodyGlyph,
  originalPrimaryLiftLuma,
  originalPrimaryAspectGlyph,
} from "./astroPrimaryPointVisualsOriginal";
import {
  originalPrimaryPickScreen,
  originalPrimaryFocusStyle,
  type OriginalPrimaryPickable,
} from "./astroPrimaryOriginalPicking";
import {
  spherical,
  originalSignificatorBaseId,
  originalPromissorEq,
  originalPrimaryArcPath,
  type OriginalPrimaryViewMode,
} from "./astroPrimarySphereGeometry";
import type { PrimarySpherePalette, PrimarySphereThemeId } from "./primarySphereTheme";
import { vec3At, type createSphereSpriteFactories } from "./primarySphereCanvasSprites";
import type { PulseTarget } from "./primarySphereFrameBuilder";

export interface SphereVirtualToggles {
  aspect: boolean;
  antiscia: boolean;
  term: boolean;
}

export interface PointLayerParams {
  radius: number;
  originalRadius: number;
  palette: PrimarySpherePalette;
  sphereTheme: PrimarySphereThemeId;
  laneHex: string;
  laneColor: number;
  arc: number;
  category: string;
  significatorId: string;
  markers: Array<Pick<DirectedEventMarker, "id" | "role" | "kind" | "natal">>;
  sourcePoints?: Array<{ id: string; kind: string; ra: number; decl: number; raZ?: number; declZ?: number }>;
  pickedBodies: Array<{ id: string; originalId: string; ra: number; decl: number; kind: string }>;
  significator: Pick<DirectedEventMarker, "id" | "role" | "kind" | "natal"> | undefined;
  encounter: { point: { x: number; y: number; z: number }; method: string; declError: number } | null;
  eventAnnotations: { prom: string; sig: string; coordinates: string; encounter: string } | null;
  staticMode: boolean;
  initialFocusMode: boolean;
  initialVirtualToggles: SphereVirtualToggles;
  getActiveView: () => OriginalPrimaryViewMode;
  withGroup: (group: THREE.Group, create: () => void) => void;
  add: (object: THREE.Object3D) => void;
  sprites: ReturnType<typeof createSphereSpriteFactories>;
  pulseTargets: PulseTarget[];
  wake: (frames?: number) => void;
}

export function buildPrimarySpherePointLayer(params: PointLayerParams) {
  const {
    radius,
    originalRadius,
    palette,
    sphereTheme,
    laneHex,
    laneColor,
    arc,
    category,
    significatorId,
    markers,
    sourcePoints,
    pickedBodies,
    significator,
    encounter,
    eventAnnotations,
    staticMode,
    getActiveView,
    withGroup,
    add,
    sprites,
    pulseTargets,
    wake,
  } = params;

  const pickables: OriginalPrimaryPickable[] = [];
  const pickableById = new Map<string, OriginalPrimaryPickable>();
  type DotEntry = {
    dot: THREE.Sprite | THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>;
    role: "promissor" | "significator" | "ambient";
    kind: string;
    isVirtual: boolean;
    baseX: number;
    baseY: number;
  };
  const pointEntries = new Map<string, DotEntry>();
  const prom = markers.find((m) => m.role === "promittor");
  const promId = prom?.id || "";
  const sigId = significator?.id || "";
  const virtualBody =
    prom && ["aspect", "antiscia", "term"].includes(prom.kind)
      ? sourcePoints?.find(
          (p) =>
            !["aspect", "antiscia", "term"].includes(p.kind) &&
            originalSignificatorBaseId(p.id) === originalSignificatorBaseId(prom.id) &&
            Number.isFinite(p.ra) &&
            Number.isFinite(p.decl),
        )
      : undefined;

  const register = (id: string, kindName: string, ra: number, decl: number) => {
    if (pointEntries.has(id) || !Number.isFinite(ra) || !Number.isFinite(decl)) return;
    const role = id === sigId ? "significator" : id === promId ? "promissor" : "ambient";
    const point = spherical(ra, decl);
    const spec = originalPrimaryPointVisual(id, kindName, sphereTheme);
    const color =
      role === "significator"
        ? laneHex
        : spec.isVirtual
          ? palette.virtualPoint
          : palette.isLight
            ? spec.color
            : originalPrimaryLiftLuma(spec.color);
    let dot: DotEntry["dot"] | null;
    if (spec.isVirtual && kindName !== "aspect") {
      dot = new THREE.Mesh(
        new THREE.SphereGeometry(radius * Math.max(0.9 / originalRadius, 0.008), 10, 10),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.22 }),
      );
      dot.position.copy(vec3At(point, radius));
      add(dot);
    } else {
      dot = sprites.pointGlyph(
        point,
        spec.text,
        color,
        spec.size,
        spec.astroFont,
        kindName === "aspect" ? 5.5 : kindName === "star" ? 6.5 : 8,
      );
    }
    if (!dot) return;
    pointEntries.set(id, {
      dot,
      role,
      kind: kindName,
      isVirtual: spec.isVirtual,
      baseX: dot.scale.x,
      baseY: dot.scale.y,
    });
    if (!spec.isVirtual) {
      const pickable = { id, position: point, visible: true };
      pickables.push(pickable);
      pickableById.set(id, pickable);
    }
  };
  for (const obj of pickedBodies) register(obj.id, obj.kind, obj.ra, obj.decl);
  for (const m of markers) {
    if (m.role === "significator") register(m.id, m.kind, m.natal.ra, m.natal.decl);
  }

  let hovered: string | null = null;
  let currentFocus = params.initialFocusMode;
  let currentVirtual = params.initialVirtualToggles;

  const display = (focus: boolean, vt: SphereVirtualToggles) => {
    currentFocus = focus;
    currentVirtual = vt;
    const activeView = getActiveView();
    pointEntries.forEach((entry, id) => {
      const sty = staticMode
        ? { visible: true, opacity: entry.isVirtual ? 0.34 : 0.82, scale: 1 }
        : originalPrimaryFocusStyle(entry.role, focus);
      const virtualKey = entry.kind as keyof SphereVirtualToggles;
      const virtualEnabled =
        !entry.isVirtual || entry.role === "significator" || Boolean(vt[virtualKey]);
      const hiddenBody = !staticMode && id === virtualBody?.id && id !== sigId;
      entry.dot.visible = sty.visible && virtualEnabled && !hiddenBody;
      entry.dot.material.opacity = entry.isVirtual && entry.role === "ambient" ? 0.22 : sty.opacity;
      const scale = sty.scale * (id === hovered && entry.dot.visible ? 1.35 : 1);
      if (entry.dot instanceof THREE.Sprite) {
        const viewScale = activeView === "center" ? 1.35 : 1;
        entry.dot.scale.set(entry.baseX * scale * viewScale, entry.baseY * scale * viewScale, 1);
      } else {
        entry.dot.scale.setScalar(scale);
      }
      const pickable = pickableById.get(id);
      if (pickable) pickable.visible = entry.dot.visible;
    });
    wake(2);
  };
  display(currentFocus, currentVirtual);

  const promEq = prom ? originalPromissorEq(prom.natal, category) : null;
  const motionPath = promEq ? originalPrimaryArcPath(promEq, arc, significatorId, category) : [];
  const movingVisual = prom ? originalPrimaryMovingVisual(prom.id, prom.kind) : null;
  const moving =
    promEq && movingVisual
      ? sprites.pointGlyph(
          spherical(promEq.ra, promEq.decl),
          movingVisual.text,
          laneHex,
          movingVisual.size,
          movingVisual.astroFont,
          movingVisual.minSize,
          prom && ["antiscia", "term"].includes(prom.kind) ? laneHex : undefined,
        )
      : null;

  let virtualPromSide: THREE.Group | null = null;
  if (prom && promEq && virtualBody) {
    const bodyEq = originalPromissorEq(virtualBody, category);
    const a = vec3At(spherical(bodyEq.ra, bodyEq.decl), radius);
    const b = vec3At(spherical(promEq.ra, promEq.decl), radius);
    virtualPromSide = new THREE.Group();
    add(virtualPromSide);
    withGroup(virtualPromSide, () => {
      const bodyGlyph = originalPrimaryBodyGlyph(virtualBody.id);
      const bodySprite = sprites.pointGlyph(
        spherical(bodyEq.ra, bodyEq.decl),
        bodyGlyph.text,
        laneHex,
        0.05,
        bodyGlyph.astroFont,
        7,
      );
      bodySprite?.position.copy(a);
      if (a.distanceTo(b) > radius * 0.004) {
        add(
          new THREE.Line(
            new THREE.BufferGeometry().setFromPoints([a, b]),
            new THREE.LineBasicMaterial({ color: laneColor, transparent: true, opacity: 0.55 }),
          ),
        );
        const aspect = originalPrimaryAspectGlyph(prom.id);
        if (aspect) {
          const midpoint = sprites.pointGlyph(spherical(0, 0), aspect, laneHex, 0.048, true, 6.5);
          midpoint?.position.copy(a.clone().add(b).multiplyScalar(0.5));
        }
      }
    });
  }

  const promCard = eventAnnotations
    ? sprites.eventLabel(eventAnnotations.prom, laneHex, radius * 0.05)
    : null;
  const coordinateCard = eventAnnotations
    ? sprites.eventLabel(eventAnnotations.coordinates, laneHex, radius * 0.036)
    : null;
  if (promEq) {
    promCard?.position.copy(vec3At(spherical(promEq.ra, Math.min(84, promEq.decl + 10)), radius * 1.1));
    coordinateCard?.position.copy(
      vec3At(spherical(promEq.ra, Math.min(80, promEq.decl + 16)), radius * 1.1),
    );
  }
  if (eventAnnotations && significator) {
    const sigCard = sprites.eventLabel(eventAnnotations.sig, laneHex, radius * 0.05);
    sigCard?.position.copy(
      vec3At(
        spherical(significator.natal.ra, Math.max(-84, significator.natal.decl - 10)),
        radius * 1.1,
      ),
    );
    if (encounter) {
      const hitTarget = vec3At(encounter.point, 1).add(
        vec3At(spherical(significator.natal.ra, significator.natal.decl), 1),
      );
      if (hitTarget.lengthSq() > 1e-12) {
        const hitCard = sprites.eventLabel(eventAnnotations.encounter, laneHex, radius * 0.048);
        hitCard?.position.copy(hitTarget.normalize().multiplyScalar(radius * 1.08));
      }
    }
  }

  let progress: THREE.Line | null = null;
  if (motionPath.length && Math.abs(arc) > 1e-9) {
    const coords = motionPath.map((p) => vec3At(p, radius * 1.004));
    const guide = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(coords),
      new THREE.LineDashedMaterial({
        color: laneColor,
        transparent: true,
        opacity: 0.5,
        dashSize: radius * 0.035,
        gapSize: radius * 0.025,
      }),
    );
    guide.computeLineDistances();
    add(guide);
    const endpoint = coords[coords.length - 1];
    const tangent = endpoint.clone().sub(coords[coords.length - 2]).normalize();
    const arrow = new THREE.Mesh(
      new THREE.ConeGeometry(
        radius * Math.max(1.4 / originalRadius, 0.014),
        radius * Math.max(3.2 / originalRadius, 0.032),
        10,
      ),
      new THREE.MeshBasicMaterial({ color: laneColor, transparent: true, opacity: 0.85 }),
    );
    arrow.position.copy(endpoint);
    arrow.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tangent);
    add(arrow);
    const traced = new THREE.BufferGeometry().setFromPoints(coords);
    traced.setDrawRange(0, 0);
    progress = new THREE.Line(
      traced,
      new THREE.LineBasicMaterial({ color: laneColor, transparent: true, opacity: 0.95 }),
    );
    add(progress);
  }

  if (encounter && significator) {
    const center = vec3At(encounter.point, radius);
    if (category === "M") sprites.mundaneEncounterRing(center, laneHex);
    const core = new THREE.Mesh(
      new THREE.SphereGeometry(radius * Math.max(1.1 / originalRadius, 0.01), 10, 10),
      new THREE.MeshBasicMaterial({ color: laneColor }),
    );
    core.position.copy(center);
    add(core);
    const coreMat = core.material as THREE.MeshBasicMaterial;
    pulseTargets.push({ mode: "color", material: coreMat, original: coreMat.color.clone() });
    if (category !== "M") {
      const star = vec3At(spherical(significator.natal.ra, significator.natal.decl), radius);
      if (center.distanceTo(star) > radius * 0.01) {
        const join = new THREE.Line(
          new THREE.BufferGeometry().setFromPoints([center, star]),
          new THREE.LineDashedMaterial({
            color: laneColor,
            transparent: true,
            opacity: 0.75,
            dashSize: radius * 0.03,
            gapSize: radius * 0.02,
          }),
        );
        join.computeLineDistances();
        add(join);
      }
    }
  }

  const pickAt = (
    ev: MouseEvent | PointerEvent,
    domElement: HTMLCanvasElement,
    camera: THREE.PerspectiveCamera,
    fallbackW: number,
    fallbackH: number,
  ) => {
    const rect = domElement.getBoundingClientRect();
    const cw = rect.width || fallbackW;
    const ch = rect.height || fallbackH;
    if (cw <= 0 || ch <= 0) return null;
    return originalPrimaryPickScreen(
      pickables,
      {
        x: camera.position.x / (radius * 1.045),
        y: camera.position.y / (radius * 1.045),
        z: camera.position.z / (radius * 1.045),
      },
      (point) => {
        const q = vec3At(point, radius * 1.045).project(camera);
        return { x: q.x, y: q.y, z: q.z };
      },
      ev.clientX - rect.left,
      ev.clientY - rect.top,
      cw,
      ch,
      getActiveView() === "center",
    );
  };

  const setHovered = (next: string | null) => {
    if (next === hovered) return false;
    hovered = next;
    display(currentFocus, currentVirtual);
    return true;
  };

  return {
    prom,
    promEq,
    moving,
    virtualPromSide,
    promCard,
    coordinateCard,
    progress,
    display,
    refreshDisplay: () => display(currentFocus, currentVirtual),
    pickAt,
    setHovered,
  };
}
