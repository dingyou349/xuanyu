import * as THREE from "three";
import type { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { drawPlanetGlyphOnCanvas, resolvePlanetGlyph } from "../components/shared/PlanetIcon";
import { drawZodiacGlyphOnCanvas } from "../components/shared/ZodiacIcon";

export const SPHERE_RADIUS = 135;

export function skyDirectionPosition(
  longitude: number,
  latitude: number,
  distance: number,
): THREE.Vector3 {
  const lon = (longitude * Math.PI) / 180;
  const lat = (latitude * Math.PI) / 180;
  return new THREE.Vector3(
    distance * Math.cos(lat) * Math.cos(lon),
    distance * Math.sin(lat),
    -distance * Math.cos(lat) * Math.sin(lon),
  );
}

export function orientSkyCamera(
  camera: THREE.PerspectiveCamera,
  controls: OrbitControls,
  longitude: number,
  latitude: number,
) {
  const distance = Math.max(300, camera.position.distanceTo(controls.target));
  camera.position.copy(skyDirectionPosition(longitude, latitude, distance));
  controls.target.set(0, 0, 0);
  controls.update();
}

export function createStarSpriteTexture(isPaper: boolean): THREE.CanvasTexture | null {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 30);
  if (isPaper) {
    gradient.addColorStop(0, "rgba(255, 255, 255, 1)");
    gradient.addColorStop(0.45, "rgba(255, 255, 255, 0.88)");
    gradient.addColorStop(0.78, "rgba(255, 255, 255, 0.18)");
    gradient.addColorStop(1, "rgba(255, 255, 255, 0)");
  } else {
    gradient.addColorStop(0, "rgba(255, 255, 255, 1)");
    gradient.addColorStop(0.3, "rgba(255, 255, 255, 0.72)");
    gradient.addColorStop(0.68, "rgba(255, 255, 255, 0.16)");
    gradient.addColorStop(1, "rgba(255, 255, 255, 0)");
  }
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 64, 64);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function createAuraTexture(colorHex: number, alpha = 0.55): THREE.CanvasTexture | null {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const c = new THREE.Color(colorHex);
  const rgb = `${Math.round(c.r * 255)}, ${Math.round(c.g * 255)}, ${Math.round(c.b * 255)}`;
  const glow = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  glow.addColorStop(0, `rgba(${rgb}, ${alpha})`);
  glow.addColorStop(0.35, `rgba(${rgb}, ${alpha * 0.42})`);
  glow.addColorStop(1, `rgba(${rgb}, 0)`);
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 128, 128);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function createCircleMesh(
  radius: number,
  color: number,
  opacity = 0.85,
  segments = 128,
): THREE.Line {
  const curve = new THREE.EllipseCurve(0, 0, radius, radius, 0, 2 * Math.PI, false, 0);
  const pts = curve.getPoints(segments).map((p) => new THREE.Vector3(p.x, 0, p.y));
  const geom = new THREE.BufferGeometry().setFromPoints(pts);
  const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity });
  return new THREE.Line(geom, mat);
}

export function createTextSprite(
  text: string,
  color: string,
  size: number,
  haloStroke: string,
): THREE.Sprite | null {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.clearRect(0, 0, 256, 256);
  const planetSpec = resolvePlanetGlyph(text);
  if (planetSpec) {
    drawPlanetGlyphOnCanvas(ctx, planetSpec.id, {
      x: 128,
      y: 128,
      size: 168,
      color,
      shadowColor: haloStroke,
      shadowBlur: 18,
    });
    drawPlanetGlyphOnCanvas(ctx, planetSpec.id, { x: 128, y: 128, size: 168, color });
  } else {
    ctx.font = "bold 164px 'Segoe UI Symbol', sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineJoin = "round";
    ctx.strokeStyle = haloStroke;
    ctx.lineWidth = 12;
    ctx.strokeText(text, 128, 134);
    ctx.fillStyle = color;
    ctx.fillText(text, 128, 134);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const item = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false }),
  );
  item.scale.set(size, size, 1);
  return item;
}

export function createZodiacSprite(
  signId: string,
  color: string,
  size: number,
  haloStroke: string,
): THREE.Sprite | null {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.clearRect(0, 0, 256, 256);
  drawZodiacGlyphOnCanvas(ctx, signId, {
    x: 128,
    y: 128,
    size: 172,
    color,
    shadowColor: haloStroke,
    shadowBlur: 18,
  });
  drawZodiacGlyphOnCanvas(ctx, signId, { x: 128, y: 128, size: 172, color });
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const item = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false }),
  );
  item.scale.set(size, size, 1);
  return item;
}

export function buildAmbientDust(
  isPaper: boolean,
  dustOpacity: number,
  starTexture: THREE.CanvasTexture | null,
  count: number,
  radiusMin: number,
  radiusMax: number,
  maxLatDeg: number,
  tilt?: [number, number, number],
): THREE.Points {
  const dustPositions: number[] = [];
  const dustColors: number[] = [];
  const tempPalette = isPaper
    ? [new THREE.Color(0x7c7468), new THREE.Color(0x57655f), new THREE.Color(0x8e795e)]
    : [new THREE.Color(0xbfd7ff), new THREE.Color(0xfff2d6), new THREE.Color(0xe8c57b)];
  for (let i = 0; i < count; i++) {
    const t1 = ((i * 0.61803398875) % 1) * Math.PI * 2;
    const t2 = (((i * 0.38196601125 + 0.17) % 1) * 2 - 1) * ((maxLatDeg * Math.PI) / 180);
    const r = radiusMin + ((i * 0.7548776662) % 1) * (radiusMax - radiusMin);
    dustPositions.push(
      r * Math.cos(t2) * Math.cos(t1),
      r * Math.sin(t2),
      -r * Math.cos(t2) * Math.sin(t1),
    );
    const col = tempPalette[i % tempPalette.length];
    dustColors.push(col.r, col.g, col.b);
  }
  const geom = new THREE.BufferGeometry();
  geom.setAttribute("position", new THREE.Float32BufferAttribute(dustPositions, 3));
  geom.setAttribute("color", new THREE.Float32BufferAttribute(dustColors, 3));
  const mat = new THREE.PointsMaterial({
    vertexColors: true,
    size: isPaper ? 1.55 : 2.0,
    ...(starTexture ? { map: starTexture } : {}),
    transparent: true,
    opacity: dustOpacity,
    depthWrite: false,
    alphaTest: 0.02,
  });
  const pts = new THREE.Points(geom, mat);
  if (tilt) pts.rotation.set(...tilt);
  return pts;
}

function disposeResource(resource: unknown) {
  if (
    resource &&
    typeof resource === "object" &&
    "dispose" in resource &&
    typeof (resource as { dispose?: unknown }).dispose === "function"
  ) {
    (resource as { dispose: () => void }).dispose();
  }
}

export function disposeThreeScene(scene: THREE.Scene) {
  scene.traverse((item) => {
    if ("geometry" in item) {
      disposeResource((item as { geometry?: unknown }).geometry);
    }
    if ("material" in item) {
      const rawMat = (item as { material?: unknown }).material;
      const materials = Array.isArray(rawMat) ? rawMat : [rawMat];
      for (const material of materials) {
        if (material && typeof material === "object" && "map" in material) {
          disposeResource((material as { map?: unknown }).map);
        }
        disposeResource(material);
      }
    }
  });
}
