import * as THREE from "three";
import type { ResolvedSpacePalette } from "../renderers/space/spaceAppearance";
import type { SpaceHoverBody } from "../renderers/space/SpaceBodyHint";
import type { SpaceGeometry } from "../renderers/space/spaceGeometry";
import { isDirectionOnly, type SpaceCoordinate } from "../renderers/space/spaceProjectionModel";
import { buildAmbientDust, createCircleMesh, SPHERE_RADIUS } from "./threeTextures";
import type { SpaceLayersState, SpaceOrbitEntry } from "./types";

const CENTER_IDS: Record<string, string> = {
  geo: "Earth",
  helio: "Sun",
  moon: "Moon",
  mercury: "Mercury",
  venus: "Venus",
  mars: "Mars",
  jupiter: "Jupiter",
  saturn: "Saturn",
  uranus: "Uranus",
  neptune: "Neptune",
  pluto: "Pluto",
};

interface BaseSceneParams {
  scene: THREE.Scene;
  palette: ResolvedSpacePalette;
  isPaper: boolean;
  skyMode: boolean;
  center: unknown;
  showEarth: boolean;
  showEarthAxis: boolean;
  geometry: SpaceGeometry;
  layers: SpaceLayersState;
  hoverTargets: Map<THREE.Object3D, SpaceHoverBody | SpaceHoverBody[]>;
  bodyPositions: Map<string, THREE.Vector3>;
}

export function buildBaseArmillaryScene({
  scene,
  palette,
  isPaper,
  skyMode,
  center,
  showEarth,
  showEarthAxis,
  geometry,
  layers,
  hoverTargets,
  bodyPositions,
}: BaseSceneParams): {
  sunLight: THREE.DirectionalLight;
  layerGroups: Record<string, THREE.Object3D>;
  selectionRing: THREE.Group;
} {
  const hemiLight = new THREE.HemisphereLight(
    isPaper ? 0xfffdf8 : 0xd8e2f4,
    isPaper ? 0xc8bfa8 : 0x101522,
    isPaper ? 0.85 : 0.55,
  );
  scene.add(hemiLight);

  const ambientLight = new THREE.AmbientLight(palette.ambientColor, 0.7);
  ambientLight.name = "space-ambient";
  scene.add(ambientLight);

  const sunLight = new THREE.DirectionalLight(palette.sunColor, 1.3);
  sunLight.name = "space-sun-light";
  sunLight.position.set(120, 200, 150);
  scene.add(sunLight);

  // Center Sphere (Earth or Sun)
  const centerRadius = skyMode ? 3.2 : center === "helio" ? 14 : 10;
  const centerId = CENTER_IDS[String(center)];
  const centerColor = palette.planetColors[centerId || "Earth"] ?? palette.axesColor;
  const centerMesh = new THREE.Mesh(
    new THREE.SphereGeometry(centerRadius, 32, 32),
    new THREE.MeshStandardMaterial({
      color: centerColor,
      emissive: centerColor,
      emissiveIntensity: isPaper ? 0.18 : 0.3,
      roughness: 0.3,
      metalness: 0.2,
    }),
  );
  centerMesh.visible = !skyMode || showEarth;
  scene.add(centerMesh);
  if (centerId) {
    hoverTargets.set(centerMesh, { id: centerId, center: true });
    bodyPositions.set(centerId, new THREE.Vector3(0, 0, 0));
  }

  // The axis is drawn only when the ephemeris supplies the true obliquity.
  if (geometry.equator && center === "geo" && (!skyMode || showEarthAxis)) {
    const axisDir = new THREE.Vector3(...geometry.equator);
    const axisRadius = skyMode ? SPHERE_RADIUS + 30 : centerRadius * 1.8;
    scene.add(
      new THREE.ArrowHelper(
        axisDir,
        axisDir.clone().multiplyScalar(-axisRadius),
        axisRadius * 2,
        palette.eclipticColor,
        3,
        2,
      ),
    );
  }

  const layerGroups: Record<string, THREE.Object3D> = {};

  // 1. Sculpted Metallic Ecliptic Armillary Ring
  const eclipticGroup = new THREE.Group();
  const eclipticTorus = new THREE.Mesh(
    new THREE.TorusGeometry(SPHERE_RADIUS, 0.92, 16, 160),
    new THREE.MeshStandardMaterial({
      color: palette.armillaryMetalColor,
      metalness: isPaper ? 0.62 : 0.78,
      roughness: isPaper ? 0.36 : 0.26,
      emissive: palette.armillaryMetalColor,
      emissiveIntensity: isPaper ? 0.08 : 0.14,
    }),
  );
  eclipticTorus.rotation.x = Math.PI / 2;
  eclipticGroup.add(eclipticTorus);
  eclipticGroup.add(createCircleMesh(SPHERE_RADIUS - 3.6, palette.armillaryMetalColor, 0.28, 144));
  eclipticGroup.add(createCircleMesh(SPHERE_RADIUS + 3.6, palette.armillaryMetalColor, 0.28, 144));
  for (let i = 0; i < 12; i++) {
    const rad = (i * 30 * Math.PI) / 180;
    const x1 = (SPHERE_RADIUS - 5.5) * Math.cos(rad);
    const z1 = -(SPHERE_RADIUS - 5.5) * Math.sin(rad);
    const x2 = (SPHERE_RADIUS + 5.5) * Math.cos(rad);
    const z2 = -(SPHERE_RADIUS + 5.5) * Math.sin(rad);
    const rayGeom = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(x1, 0, z1),
      new THREE.Vector3(x2, 0, z2),
    ]);
    const rayMat = new THREE.LineBasicMaterial({ color: palette.eclipticColor, transparent: true, opacity: 0.72 });
    eclipticGroup.add(new THREE.Line(rayGeom, rayMat));
  }
  scene.add(eclipticGroup);
  eclipticGroup.visible = layers.ecliptic;
  layerGroups.ecliptic = eclipticGroup;

  // 2–5. Celestial Equator, True Horizon, Meridian, Prime Vertical
  const circleSpecs: Array<{
    key: "equator" | "horizon" | "meridian" | "primeVertical";
    color: number;
    normal: [number, number, number] | null;
  }> = [
    { key: "equator", color: palette.equatorColor, normal: geometry.equator },
    { key: "horizon", color: palette.horizonColor, normal: geometry.horizon },
    { key: "meridian", color: palette.meridianColor, normal: geometry.meridian },
    { key: "primeVertical", color: palette.primeVerticalColor, normal: geometry.primeVertical },
  ];

  for (const spec of circleSpecs) {
    const group = new THREE.Group();
    group.add(createCircleMesh(SPHERE_RADIUS, spec.color, 0.78));
    if (spec.normal) {
      group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...spec.normal));
    }
    group.visible = layers[spec.key] && Boolean(spec.normal);
    scene.add(group);
    layerGroups[spec.key] = group;
  }

  // Billboarded double-reticle selection/hover pulse ring
  const selectionRing = new THREE.Group();
  const innerReticle = new THREE.Mesh(
    new THREE.RingGeometry(4.4, 5.4, 48),
    new THREE.MeshBasicMaterial({
      color: palette.aspectColors.tense,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.94,
      depthWrite: false,
    }),
  );
  const outerReticle = new THREE.Mesh(
    new THREE.RingGeometry(6.1, 6.8, 48),
    new THREE.MeshBasicMaterial({
      color: palette.armillaryAccentColor,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    }),
  );
  selectionRing.add(innerReticle, outerReticle);
  selectionRing.visible = false;
  scene.add(selectionRing);

  return { sunLight, layerGroups, selectionRing };
}

interface OrbitSceneParams {
  scene: THREE.Scene;
  palette: ResolvedSpacePalette;
  isPaper: boolean;
  starTexture: THREE.CanvasTexture | null;
  planetAuraTexture: THREE.CanvasTexture | null;
  bodies: SpaceCoordinate[];
  orbits: SpaceOrbitEntry[];
  maxDistance: number;
  hoverTargets: Map<THREE.Object3D, SpaceHoverBody | SpaceHoverBody[]>;
  bodyPositions: Map<string, THREE.Vector3>;
}

export function buildOrbitBodiesScene({
  scene,
  palette,
  isPaper,
  starTexture,
  planetAuraTexture,
  bodies,
  orbits,
  maxDistance,
  hoverTargets,
  bodyPositions,
}: OrbitSceneParams) {
  const radialRatio = (p: SpaceCoordinate): number =>
    isDirectionOnly(p) ? 1 : p.dist / maxDistance;

  scene.add(buildAmbientDust(isPaper, palette.dustOpacity, starTexture, 180, 290, 420, 68));

  bodies.forEach((body) => {
    const lonRad = (body.lon * Math.PI) / 180;
    const latRad = (body.lat * Math.PI) / 180;
    const scaledDist = 40 + Math.min(150, radialRatio(body) * 140);
    const x = scaledDist * Math.cos(latRad) * Math.cos(lonRad);
    const y = scaledDist * Math.sin(latRad);
    const z = -scaledDist * Math.cos(latRad) * Math.sin(lonRad);
    const pos = new THREE.Vector3(x, y, z);
    if (body.id) bodyPositions.set(body.id, pos);

    const col = palette.planetColors[body.id || ""] ?? palette.axesColor;
    const planetMesh = new THREE.Mesh(
      new THREE.SphereGeometry(body.id === "Sun" ? 4.8 : 3.8, 24, 24),
      new THREE.MeshStandardMaterial({
        color: col,
        emissive: col,
        emissiveIntensity: isPaper ? 0.25 : 0.45,
        roughness: 0.2,
        metalness: 0.28,
      }),
    );
    planetMesh.position.copy(pos);
    scene.add(planetMesh);
    hoverTargets.set(planetMesh, body);

    if (body.id === "Saturn") {
      const saturnRing = new THREE.Mesh(
        new THREE.RingGeometry(5.2, 8.6, 48),
        new THREE.MeshBasicMaterial({
          color: palette.saturnRingColor,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.8,
        }),
      );
      saturnRing.rotation.set(Math.PI / 2.6, 0.28, 0);
      planetMesh.add(saturnRing);
    }

    if (planetAuraTexture) {
      const aura = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: planetAuraTexture,
          color: col,
          transparent: true,
          opacity: body.id === "Sun" ? 0.85 : isPaper ? 0.35 : 0.55,
          depthWrite: false,
        }),
      );
      aura.scale.set(body.id === "Sun" ? 26 : 16, body.id === "Sun" ? 26 : 16, 1);
      aura.position.copy(pos);
      scene.add(aura);
    }

    const projGeom = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(x, 0, z),
      pos,
    ]);
    const projMat = new THREE.LineDashedMaterial({
      color: palette.dustColor,
      dashSize: 2,
      gapSize: 2,
      transparent: true,
      opacity: isPaper ? 0.48 : 0.35,
    });
    const projLine = new THREE.Line(projGeom, projMat);
    projLine.computeLineDistances();
    scene.add(projLine);
  });

  orbits.forEach((orbit) => {
    if (orbit.points.length < 2) return;
    const orbitPts = orbit.points.map((p) => {
      const lonRad = (p.lon * Math.PI) / 180;
      const latRad = (p.lat * Math.PI) / 180;
      const scaledDist = 40 + Math.min(150, (p.dist / Math.max(1, maxDistance)) * 140);
      return new THREE.Vector3(
        scaledDist * Math.cos(latRad) * Math.cos(lonRad),
        scaledDist * Math.sin(latRad),
        -scaledDist * Math.cos(latRad) * Math.sin(lonRad),
      );
    });
    const orbitGeom = new THREE.BufferGeometry().setFromPoints(orbitPts);
    const orbitMat = new THREE.LineBasicMaterial({
      color: palette.axesColor,
      transparent: true,
      opacity: isPaper ? 0.42 : 0.34,
    });
    scene.add(new THREE.Line(orbitGeom, orbitMat));
  });
}
