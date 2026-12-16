import * as THREE from "three";
import {
  greatCircle,
  primaryPositionCircle,
  spherical,
  zenithOf,
  eastOf,
  northOf,
  originalEclipticRing,
  originalEclipticPoint,
  originalEclipticZodiacTicks,
  originalEquatorialHourCircles,
  originalEquatorialDeclinationCircles,
  originalZodiacLabelPositions,
  originalZodiacGlyphs,
  originalPrimaryStarfield,
  originalPrimaryFrameAnnotations,
  type Vec3,
  type PrimaryCircleType,
} from "./astroPrimarySphereGeometry";
import { eclLonToEq } from "./pdHouseCuspsOriginal";
import type { PrimarySpherePalette } from "./primarySphereTheme";
import { vec3At } from "./primarySphereCanvasSprites";

export type PulseTarget =
  | {
      mode: "color";
      material: THREE.LineBasicMaterial | THREE.MeshBasicMaterial;
      original: THREE.Color;
    }
  | { mode: "emissive"; material: THREE.MeshStandardMaterial };

export interface SphereGroups {
  ecliptic: THREE.Group;
  eclipticLabels: THREE.Group;
  grid: THREE.Group;
  equator: THREE.Group;
  equatorLabels: THREE.Group;
  horizon: THREE.Group;
  horizonLabels: THREE.Group;
  meridian: THREE.Group;
  meridianLabels: THREE.Group;
  primeVertical: THREE.Group;
  primeVerticalLabels: THREE.Group;
  houses: THREE.Group;
  houseLabels: THREE.Group;
  starfield: THREE.Group;
  position: THREE.Group;
}

export interface BuildFrameGeometryParams {
  scene: THREE.Scene;
  radius: number;
  originalRadius: number;
  palette: PrimarySpherePalette;
  obliquity: number;
  pointEps: number;
  natalRamc: number;
  latitude: number;
  labelTurn: number;
  eclipticLabelLon: number;
  laneColor: number;
  kind: PrimaryCircleType | null;
  significatorNatal: { ra: number; decl: number } | null;
  sampled?: Array<Array<{ ra: number; decl: number }>>;
  originalHouseCusps: Array<number | null>;
  labelObstacles: Array<{ kind?: string; ra: number; decl: number; raZ?: number; declZ?: number }>;
  withGroup: (group: THREE.Group, create: () => void) => void;
  add: (object: THREE.Object3D) => void;
  label: (
    p: Vec3,
    caption: string,
    color: string,
    scale?: number,
    font?: string,
    radiusFactor?: number,
  ) => THREE.Sprite | undefined;
  zodiacSpriteLabel: (
    p: Vec3,
    signKey: string,
    color: string,
    scale?: number,
    radiusFactor?: number,
  ) => THREE.Sprite | undefined;
}

export function createSphereGroups(scene: THREE.Scene): SphereGroups {
  const groups: SphereGroups = {
    ecliptic: new THREE.Group(),
    eclipticLabels: new THREE.Group(),
    grid: new THREE.Group(),
    equator: new THREE.Group(),
    equatorLabels: new THREE.Group(),
    horizon: new THREE.Group(),
    horizonLabels: new THREE.Group(),
    meridian: new THREE.Group(),
    meridianLabels: new THREE.Group(),
    primeVertical: new THREE.Group(),
    primeVerticalLabels: new THREE.Group(),
    houses: new THREE.Group(),
    houseLabels: new THREE.Group(),
    starfield: new THREE.Group(),
    position: new THREE.Group(),
  };
  Object.values(groups).forEach((g) => scene.add(g));
  return groups;
}

export function buildPrimarySphereFrame(
  groups: SphereGroups,
  params: BuildFrameGeometryParams,
): { beacons: THREE.Sprite[]; pulseTargets: PulseTarget[] } {
  const {
    radius,
    originalRadius,
    palette,
    obliquity,
    pointEps,
    natalRamc,
    latitude,
    labelTurn,
    eclipticLabelLon,
    laneColor,
    kind,
    significatorNatal,
    sampled,
    originalHouseCusps,
    labelObstacles,
    withGroup,
    add,
    label,
    zodiacSpriteLabel,
  } = params;

  const pulseTargets: PulseTarget[] = [];

  const line = (points: Vec3[], color: number, opacity: number) => {
    if (points.length < 2) return undefined;
    const geometry = new THREE.BufferGeometry().setFromPoints(points.map((p) => vec3At(p, radius)));
    const material = new THREE.LineBasicMaterial({ color, transparent: true, opacity });
    add(new THREE.Line(geometry, material));
    return material;
  };

  withGroup(groups.starfield, () => {
    const samples = originalPrimaryStarfield();
    const geometry = new THREE.BufferGeometry().setFromPoints(
      samples.map((s) => vec3At(s.position, radius * 3.6)),
    );
    const colors = new Float32Array(samples.length * 3);
    samples.forEach((star, i) => {
      const base = new THREE.Color(star.mag < 0.12 ? palette.starWarm : palette.starCool);
      const k = 0.35 + 0.65 * (1 - star.mag);
      colors[i * 3] = base.r * k;
      colors[i * 3 + 1] = base.g * k;
      colors[i * 3 + 2] = base.b * k;
    });
    geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    add(
      new THREE.Points(
        geometry,
        new THREE.PointsMaterial({
          size: 2.5,
          sizeAttenuation: false,
          vertexColors: true,
          transparent: true,
          opacity: palette.starOpacity,
          depthWrite: false,
          blending: palette.isLight ? THREE.NormalBlending : THREE.AdditiveBlending,
        }),
      ),
    );
  });

  withGroup(groups.ecliptic, () => {
    line(originalEclipticRing(obliquity), new THREE.Color(palette.ecliptic).getHex(), 0.9);
    for (const tick of originalEclipticZodiacTicks(obliquity)) {
      const geom = new THREE.BufferGeometry().setFromPoints([
        vec3At(tick, radius * 0.985),
        vec3At(tick, radius * 1.03),
      ]);
      add(
        new THREE.Line(
          geom,
          new THREE.LineBasicMaterial({
            color: palette.zodiacGlyph,
            transparent: true,
            opacity: 0.8,
          }),
        ),
      );
    }
  });

  withGroup(groups.eclipticLabels, () => {
    const equinox = originalEclipticPoint(0, obliquity);
    const vernal = new THREE.Mesh(
      new THREE.SphereGeometry(radius * 0.009, 10, 10),
      new THREE.MeshBasicMaterial({ color: palette.ecliptic }),
    );
    vernal.position.copy(vec3At(equinox, radius));
    add(vernal);
    label(originalEclipticPoint(0, obliquity), "春分点", palette.ecliptic, 0.26);
    label(originalEclipticPoint(eclipticLabelLon, obliquity), "黄道", palette.eclipticLabel, 0.22);
    const zodiacGlyphs = originalZodiacGlyphs(labelTurn);
    originalZodiacLabelPositions(obliquity).forEach((point, i) => {
      zodiacSpriteLabel(point, zodiacGlyphs[i], palette.zodiacGlyph, 0.095);
    });
  });

  withGroup(groups.grid, () => {
    const gridHex = new THREE.Color(palette.grid).getHex();
    for (const meridian of originalEquatorialHourCircles()) {
      line(meridian, gridHex, palette.gridOpacity);
    }
    for (const parallel of originalEquatorialDeclinationCircles()) {
      line(parallel, gridHex, palette.gridOpacity);
    }
  });

  originalHouseCusps.forEach((lon, i) => {
    if (lon === null || !Number.isFinite(lon)) return;
    const eq = eclLonToEq(lon, pointEps);
    const point = spherical(eq.ra, eq.decl);
    const axis = [0, 3, 6, 9].includes(i);
    withGroup(groups.houses, () => {
      const geom = new THREE.BufferGeometry().setFromPoints([
        vec3At(point, radius * 0.965),
        vec3At(point, radius * (axis ? 1.05 : 1.03)),
      ]);
      add(
        new THREE.Line(
          geom,
          new THREE.LineBasicMaterial({
            color: palette.houseLine,
            transparent: true,
            opacity: axis ? 0.95 : 0.72,
          }),
        ),
      );
    });
    withGroup(groups.houseLabels, () => {
      label(point, String(i + 1), palette.houseLabel, axis ? 0.18 : 0.15);
    });
  });

  withGroup(groups.equator, () =>
    line(greatCircle(spherical(0, 0), spherical(90, 0)), new THREE.Color(palette.equator).getHex(), 0.9),
  );
  const zen = zenithOf(natalRamc, latitude);
  const east = eastOf(natalRamc);
  const north = northOf(natalRamc, latitude);
  if (north) {
    withGroup(groups.horizon, () =>
      line(greatCircle(north, east), new THREE.Color(palette.horizon).getHex(), 0.95),
    );
  }
  withGroup(groups.meridian, () =>
    line(greatCircle(zen, spherical(0, 90)), new THREE.Color(palette.meridian).getHex(), 0.8),
  );
  withGroup(groups.primeVertical, () =>
    line(greatCircle(zen, east), new THREE.Color(palette.primeVertical).getHex(), 0.8),
  );

  const beacons: THREE.Sprite[] = [];
  const layerColors: Record<string, string> = {
    equator: palette.equator,
    horizon: palette.horizon,
    meridian: palette.meridian,
    primeVertical: palette.primeVertical,
  };
  for (const annotation of originalPrimaryFrameAnnotations(natalRamc, latitude, labelObstacles)) {
    const group = groups[`${annotation.layer}Labels`];
    withGroup(group, () => {
      if (annotation.mark) {
        const marker = new THREE.Mesh(
          new THREE.SphereGeometry(radius * 0.008, 10, 10),
          new THREE.MeshBasicMaterial({ color: palette.markerDot }),
        );
        marker.position.copy(vec3At(annotation.point, radius));
        add(marker);
      }
      const sprite = label(
        annotation.point,
        annotation.text,
        palette.isLight ? layerColors[annotation.layer] || palette.markerDot : annotation.color,
        annotation.beacon ? 0.34 : annotation.mark ? 0.3 : 0.27,
        "24px sans-serif",
        annotation.beacon ? 1.14 : annotation.mark ? 1.07 : 1.05,
      );
      if (sprite && annotation.beacon) {
        sprite.position.y += radius * 0.03;
        sprite.material.opacity = 0.45;
        beacons.push(sprite);
      }
    });
  }

  if (kind && significatorNatal) {
    withGroup(groups.position, () => {
      const color = laneColor;
      for (const segment of primaryPositionCircle(
        kind,
        natalRamc,
        latitude,
        pointEps,
        significatorNatal,
        sampled,
      )) {
        try {
          let curve: THREE.Curve<THREE.Vector3>;
          let segments: number;
          let closed: boolean;
          if (kind === "sampled") {
            const points = segment.map((p) => vec3At(p, radius));
            curve = new THREE.CatmullRomCurve3(points, false, "catmullrom", 0);
            segments = Math.max(32, points.length * 2);
            closed = false;
          } else {
            const u = vec3At(segment[0], radius);
            const w = vec3At(segment[32], radius);
            curve = new (class extends THREE.Curve<THREE.Vector3> {
              constructor() {
                super();
              }
              getPoint(t: number, target = new THREE.Vector3()) {
                const angle = 2 * Math.PI * t;
                return target
                  .copy(u)
                  .multiplyScalar(Math.cos(angle))
                  .addScaledVector(w, Math.sin(angle));
              }
            })();
            segments = 220;
            closed = true;
          }
          const tubeRadius = radius * Math.max(0.42 / originalRadius, 0.0028);
          const geometry = new THREE.TubeGeometry(curve, segments, tubeRadius, 8, closed);
          const material = new THREE.MeshStandardMaterial({
            color: 0x000000,
            emissive: new THREE.Color(color),
            emissiveIntensity: 1,
            transparent: true,
            opacity: 0.92,
          });
          add(new THREE.Mesh(geometry, material));
          pulseTargets.push({ mode: "emissive", material });
        } catch {
          const material = line(segment, color, 0.95);
          if (material) pulseTargets.push({ mode: "color", material, original: material.color.clone() });
        }
      }
    });
  }

  return { beacons, pulseTargets };
}
