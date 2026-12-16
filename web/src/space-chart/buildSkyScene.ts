import * as THREE from "three";
import { ZODIAC_SIGNS } from "../renderers/astro/astroConstants";
import { ASTRO_STAR_CATALOG, normalizeStarId } from "../renderers/astroSettings/astroSettingsConstants";
import type { ResolvedSpacePalette } from "../renderers/space/spaceAppearance";
import type { SpaceHoverBody } from "../renderers/space/SpaceBodyHint";
import type { SpaceSkyModel } from "../renderers/space/spaceSkyModel";
import { classifyAspectDegree } from "./spaceDataModel";
import {
  buildAmbientDust,
  createAuraTexture,
  createCircleMesh,
  createTextSprite,
  createZodiacSprite,
  SPHERE_RADIUS,
} from "./threeTextures";
import type { SpaceAspectLineEntry, SpaceDepthFadeItem } from "./types";

interface SkySceneParams {
  scene: THREE.Scene;
  sky: SpaceSkyModel;
  palette: ResolvedSpacePalette;
  isPaper: boolean;
  sunLight: THREE.DirectionalLight;
  starTexture: THREE.CanvasTexture | null;
  planetAuraTexture: THREE.CanvasTexture | null;
  displayFlags: number[];
  virtual28: boolean;
  hide28: boolean;
  hidePolar: boolean;
  hideFixed: boolean;
  showDipperLine: boolean;
  hoverTargets: Map<THREE.Object3D, SpaceHoverBody | SpaceHoverBody[]>;
  bodyPositions: Map<string, THREE.Vector3>;
  aspectLines: SpaceAspectLineEntry[];
  depthFadeItems: SpaceDepthFadeItem[];
}

export function buildGeocentricSkyScene({
  scene,
  sky,
  palette,
  isPaper,
  sunLight,
  starTexture,
  planetAuraTexture,
  displayFlags,
  virtual28,
  hide28,
  hidePolar,
  hideFixed,
  showDipperLine,
  hoverTargets,
  bodyPositions,
  aspectLines,
  depthFadeItems,
}: SkySceneParams) {
  scene.add(
    buildAmbientDust(isPaper, palette.dustOpacity, starTexture, 240, SPHERE_RADIUS + 56, SPHERE_RADIUS + 82, 16),
  );
  scene.add(
    buildAmbientDust(
      isPaper,
      palette.dustOpacity,
      starTexture,
      320,
      SPHERE_RADIUS + 64,
      SPHERE_RADIUS + 88,
      12,
      [1.05, 0.42, 0.3],
    ),
  );

  const at = (lon: number, lat: number, radius = SPHERE_RADIUS) => {
    const a = (lon * Math.PI) / 180;
    const b = (lat * Math.PI) / 180;
    return new THREE.Vector3(
      radius * Math.cos(b) * Math.cos(a),
      radius * Math.sin(b),
      -radius * Math.cos(b) * Math.sin(a),
    );
  };

  const gridMat = new THREE.LineBasicMaterial({ color: palette.gridColor, transparent: true, opacity: 0.72 });
  const zodiacCircle = createCircleMesh(SPHERE_RADIUS, new THREE.Color(palette.gridColor).getHex(), 0.72, 160);
  zodiacCircle.userData.spaceGrid = true;
  scene.add(zodiacCircle);

  // Degree ticks (1°, 5°, 10°, 30°) and twelve signs share the selected zodiac's offset.
  const ticks: number[] = [];
  for (let degree = 0; degree < 360; degree++) {
    const half = degree % 30 === 0 ? 2.8 : degree % 10 === 0 ? 1.8 : degree % 5 === 0 ? 1.15 : 0.55;
    const a = at(degree + sky.offset, -half);
    const b = at(degree + sky.offset, half);
    ticks.push(a.x, a.y, a.z, b.x, b.y, b.z);
  }
  const tickGeometry = new THREE.BufferGeometry();
  tickGeometry.setAttribute("position", new THREE.Float32BufferAttribute(ticks, 3));
  const tickLines = new THREE.LineSegments(tickGeometry, gridMat);
  tickLines.userData.spaceGrid = true;
  scene.add(tickLines);

  ZODIAC_SIGNS.forEach((sign, index) => {
    const label = createZodiacSprite(sign.id, palette.zodiacColors[index % 4], 13.5, palette.haloStroke);
    if (label) {
      label.position.copy(at(index * 30 + 15 + sky.offset, -6, SPHERE_RADIUS + 2));
      scene.add(label);
    }
  });

  for (const house of sky.houses) {
    const housePlane = new THREE.Group();
    const circle = createCircleMesh(
      SPHERE_RADIUS,
      new THREE.Color(palette.gridColor).getHex(),
      palette.frontHouseOpacity,
    );
    circle.userData.spaceGrid = true;
    circle.rotation.x = Math.PI / 2;
    housePlane.rotation.y = (house.sceneLon * Math.PI) / 180;
    housePlane.add(circle);
    scene.add(housePlane);
    depthFadeItems.push({
      material: circle.material as THREE.LineBasicMaterial,
      dir: at(house.sceneLon, 0, 1).normalize(),
      frontOpacity: palette.frontHouseOpacity,
      backOpacity: palette.backHouseOpacity,
    });
    const label = createTextSprite(house.id.slice(5), palette.textColor, 8.5, palette.haloStroke);
    if (label) {
      const midLon = house.sceneLon + (house.size ?? 0) / 2;
      label.userData.spaceText = true;
      label.position.copy(at(midLon, 30, SPHERE_RADIUS - 30));
      scene.add(label);
      depthFadeItems.push({
        material: label.material,
        dir: at(midLon, 30, 1).normalize(),
        frontOpacity: 0.96,
        backOpacity: isPaper ? 0.14 : 0.2,
      });
    }
  }

  const positions = new Map<string, THREE.Vector3>();
  const nearbyGroup = new THREE.Group();
  nearbyGroup.userData.spaceNearby = true;
  scene.add(nearbyGroup);

  for (const body of sky.planets) {
    const position = at(body.sceneLon, body.lat);
    positions.set(body.id, position);
    bodyPositions.set(body.id, position.clone());
    if (body.id === "Sun") {
      sunLight.position.copy(position);
      const sunCorona = createAuraTexture(new THREE.Color(palette.sunColor).getHex(), isPaper ? 0.52 : 0.88);
      if (sunCorona) {
        const halo = new THREE.Sprite(
          new THREE.SpriteMaterial({ map: sunCorona, transparent: true, depthWrite: false }),
        );
        halo.userData.spaceSunHalo = true;
        halo.scale.set(34, 34, 1);
        halo.position.copy(position);
        scene.add(halo);
      }
    }
    const item = ASTRO_STAR_CATALOG.find((star) => star.id === normalizeStarId(body.id));
    const signIndex = ZODIAC_SIGNS.findIndex((sign) => sign.id === body.sign);
    const bodyFallback = palette.planetColors[normalizeStarId(body.id)] ?? palette.eclipticColor;
    const bodyHex =
      displayFlags.includes(16) && signIndex >= 0
        ? new THREE.Color(palette.zodiacColors[signIndex % 4]).getHex()
        : isPaper
          ? bodyFallback
          : item?.color
            ? new THREE.Color(item.color).getHex()
            : bodyFallback;

    const marker = new THREE.Mesh(
      new THREE.SphereGeometry(body.id === "Sun" ? 2.8 : 2.1, 18, 18),
      new THREE.MeshStandardMaterial({
        color: bodyHex,
        emissive: bodyHex,
        emissiveIntensity: isPaper ? 0.25 : 0.55,
        roughness: 0.25,
        metalness: 0.2,
      }),
    );
    marker.position.copy(position);
    scene.add(marker);
    hoverTargets.set(marker, body);

    const rim = new THREE.Mesh(
      new THREE.SphereGeometry(body.id === "Sun" ? 3.8 : 2.9, 16, 16),
      new THREE.MeshBasicMaterial({
        color: bodyHex,
        transparent: true,
        opacity: palette.planetRimStrength * 0.45,
        side: THREE.BackSide,
        depthWrite: false,
      }),
    );
    marker.add(rim);

    if (body.id === "Saturn") {
      const saturnRing = new THREE.Mesh(
        new THREE.RingGeometry(2.8, 4.7, 36),
        new THREE.MeshBasicMaterial({
          color: palette.saturnRingColor,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.8,
        }),
      );
      saturnRing.rotation.set(Math.PI / 2.6, 0.28, 0);
      marker.add(saturnRing);
    }

    if (planetAuraTexture && body.id !== "Sun") {
      const aura = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: planetAuraTexture,
          color: bodyHex,
          transparent: true,
          opacity: isPaper ? 0.35 : 0.55,
          depthWrite: false,
        }),
      );
      aura.scale.set(14, 14, 1);
      aura.position.copy(position);
      scene.add(aura);
    }

    const nearby = createTextSprite(
      item?.symbol || body.id,
      `#${bodyHex.toString(16).padStart(6, "0")}`,
      9,
      palette.haloStroke,
    );
    if (nearby) {
      nearby.position.copy(at(body.sceneLon, body.lat, SPHERE_RADIUS - 20));
      nearbyGroup.add(nearby);
      hoverTargets.set(nearby, body);
    }
  }

  for (const aspect of sky.aspects) {
    const a = positions.get(aspect.a);
    const b = positions.get(aspect.b);
    if (!a || !b) continue;
    const lineGeom = new THREE.BufferGeometry().setFromPoints([a, b]);
    const aspectColor = palette.aspectColors[classifyAspectDegree(aspect.degree)];
    const lineMat = new THREE.LineBasicMaterial({ color: aspectColor, transparent: true, opacity: 0.42 });
    const lineObj = new THREE.Line(lineGeom, lineMat);
    scene.add(lineObj);
    aspectLines.push({ a: aspect.a, b: aspect.b, line: lineObj, material: lineMat });
  }

  if (displayFlags.includes(128)) {
    const axes = new Map(sky.axes.map((point) => [point.id, at(point.sceneLon, point.lat)]));
    for (const [a, b] of [["Asc", "Desc"], ["MC", "IC"]]) {
      const start = axes.get(a);
      const end = axes.get(b);
      if (!start || !end) continue;
      const line = new THREE.BufferGeometry().setFromPoints([start, end]);
      scene.add(
        new THREE.Line(
          line,
          new THREE.LineBasicMaterial({ color: palette.axesColor, transparent: true, opacity: 0.65 }),
        ),
      );
    }
  }

  const usedStars = new Set<string>();
  const starGroup = new THREE.Group();
  starGroup.userData.spaceStarGroup = true;
  scene.add(starGroup);
  const groups = [
    {
      layer: "su28",
      entries: virtual28 && sky.stars.virtual28.length ? sky.stars.virtual28 : sky.stars.su28,
      hidden: hide28,
      color: palette.starColors.su28,
      size: 2.6,
    },
    { layer: "polar", entries: sky.stars.polar, hidden: hidePolar, color: palette.starColors.polar, size: 3.6 },
    { layer: "dipper", entries: sky.stars.dipper, hidden: hidePolar, color: palette.starColors.dipper, size: 3.1 },
    { layer: "fixed", entries: sky.stars.fixed, hidden: hideFixed, color: palette.starColors.fixed, size: 1.9 },
  ] as const;

  for (const group of groups) {
    const vertices: number[] = [];
    const targets: SpaceHoverBody[] = [];
    for (const star of group.entries) {
      if (usedStars.has(star.id)) continue;
      usedStars.add(star.id);
      if (group.hidden) continue;
      const p = at(star.sceneLon, star.lat, SPHERE_RADIUS + 50);
      vertices.push(p.x, p.y, p.z);
      bodyPositions.set(star.id, p.clone());
      targets.push({ ...star, layer: group.layer });
    }
    if (vertices.length) {
      const stars = new THREE.BufferGeometry();
      stars.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
      const points = new THREE.Points(
        stars,
        new THREE.PointsMaterial({
          color: group.color,
          size: group.size,
          ...(starTexture ? { map: starTexture } : {}),
          transparent: true,
          depthWrite: false,
          alphaTest: 0.02,
        }),
      );
      points.userData.spaceStar = true;
      points.userData.baseColor = group.color;
      points.userData.baseSize = group.size;
      starGroup.add(points);
      hoverTargets.set(points, targets);
    }
  }

  if (showDipperLine) {
    const a = sky.stars.dipper.find((star) => star.id === "Mizar");
    const b = sky.stars.dipper.find((star) => star.id === "Alkaid");
    if (a && b) {
      const u = at(a.sceneLon, a.lat, 1).normalize();
      const v = at(b.sceneLon, b.lat, 1).normalize();
      const normal = new THREE.Vector3().crossVectors(u, v).normalize();
      if (normal.lengthSq() > 0) {
        const tangent = new THREE.Vector3().crossVectors(normal, u).normalize();
        const points = Array.from({ length: 73 }, (_, i) =>
          u
            .clone()
            .multiplyScalar(Math.cos((i * Math.PI) / 36))
            .addScaledVector(tangent, Math.sin((i * Math.PI) / 36))
            .multiplyScalar(SPHERE_RADIUS + 50),
        );
        starGroup.add(
          new THREE.Line(
            new THREE.BufferGeometry().setFromPoints(points),
            new THREE.LineBasicMaterial({ color: palette.dipperLineColor }),
          ),
        );
      }
    }
  }
}
