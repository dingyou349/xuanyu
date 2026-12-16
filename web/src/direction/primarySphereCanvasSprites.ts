import * as THREE from "three";
import { resolveZodiacSign } from "../components/shared/ZodiacIcon";
import { resolvePlanetGlyph } from "../components/shared/PlanetIcon";
import { resolveAspectGlyph } from "../components/shared/AspectIcon";
import type { Vec3 } from "./astroPrimarySphereGeometry";
import type { PrimarySpherePalette } from "./primarySphereTheme";

export interface SphereGlyphDrawOpts {
  x: number;
  y: number;
  size: number;
  color: string;
  shadowColor?: string;
  shadowBlur?: number;
}

export interface SphereGlyphPainters {
  drawZodiacGlyphOnCanvas: (ctx: CanvasRenderingContext2D, signId: string, opts: SphereGlyphDrawOpts) => void;
  drawPlanetGlyphOnCanvas: (ctx: CanvasRenderingContext2D, planetId: string, opts: SphereGlyphDrawOpts) => void;
  drawAspectGlyphOnCanvas: (ctx: CanvasRenderingContext2D, aspectId: string, opts: SphereGlyphDrawOpts) => void;
}

export const vec3At = (p: Vec3, r: number): THREE.Vector3 => new THREE.Vector3(p.x * r, p.y * r, p.z * r);

export interface SpriteFactoryContext {
  radius: number;
  originalRadius: number;
  palette: PrimarySpherePalette;
  glyphPainters: SphereGlyphPainters;
  add: (object: THREE.Object3D) => void;
}

export function createSphereSpriteFactories(ctxObj: SpriteFactoryContext) {
  const { radius, originalRadius, palette, glyphPainters, add } = ctxObj;

  const label = (
    p: Vec3,
    caption: string,
    color: string,
    scale = 0.18,
    font = "24px sans-serif",
    radiusFactor = 1.09,
  ): THREE.Sprite | undefined => {
    const canvas = document.createElement("canvas");
    canvas.width = 192;
    canvas.height = 64;
    const ctx = canvas.getContext("2d");
    if (!ctx) return undefined;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.font = font;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineWidth = 3;
    ctx.strokeStyle = palette.labelHalo;
    ctx.strokeText(caption, 96, 32);
    ctx.fillStyle = color;
    ctx.fillText(caption, 96, 32);
    const texture = new THREE.CanvasTexture(canvas);
    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false }),
    );
    sprite.position.copy(vec3At(p, radius * radiusFactor));
    sprite.scale.set(scale, scale / 3, 1);
    add(sprite);
    return sprite;
  };

  const pointGlyph = (
    p: Vec3,
    txt: string,
    cssColor: string,
    size: number,
    astroFont = false,
    minOriginalSize = 0,
    paintColor?: string,
  ): THREE.Sprite | null => {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    const ink = paintColor || "#ffffff";
    const vectorPlanet = astroFont ? resolvePlanetGlyph(txt) : null;
    const vectorAspect = astroFont && !vectorPlanet ? resolveAspectGlyph(txt) : null;
    const vectorZodiac = astroFont && !vectorPlanet && !vectorAspect ? resolveZodiacSign(txt) : null;
    if (vectorPlanet || vectorAspect || vectorZodiac) {
      const dim = 192;
      canvas.width = dim;
      canvas.height = dim;
      const drawOpts: SphereGlyphDrawOpts = { x: dim / 2, y: dim / 2, size: 132, color: ink };
      const glowOpts: SphereGlyphDrawOpts = {
        x: dim / 2,
        y: dim / 2,
        size: 132,
        color: ink,
        shadowColor: ink,
        shadowBlur: 22,
      };
      if (vectorPlanet) {
        glyphPainters.drawPlanetGlyphOnCanvas(ctx, vectorPlanet.id, glowOpts);
        glyphPainters.drawPlanetGlyphOnCanvas(ctx, vectorPlanet.id, drawOpts);
      } else if (vectorAspect) {
        glyphPainters.drawAspectGlyphOnCanvas(ctx, vectorAspect.id, glowOpts);
        glyphPainters.drawAspectGlyphOnCanvas(ctx, vectorAspect.id, drawOpts);
      } else if (vectorZodiac) {
        glyphPainters.drawZodiacGlyphOnCanvas(ctx, vectorZodiac.id, glowOpts);
        glyphPainters.drawZodiacGlyphOnCanvas(ctx, vectorZodiac.id, drawOpts);
      }
    } else {
      const family = astroFont ? "ywastrochart" : '-apple-system, "PingFang SC", sans-serif';
      let px = 128;
      let pad = Math.ceil(px * 0.24);
      ctx.font = `${px}px ${family}`;
      let metrics = ctx.measureText(txt);
      let left = Number.isFinite(metrics.actualBoundingBoxLeft) ? metrics.actualBoundingBoxLeft : 0;
      let right = Number.isFinite(metrics.actualBoundingBoxRight)
        ? metrics.actualBoundingBoxRight
        : metrics.width;
      if (Math.ceil(Math.max(metrics.width, left + right)) + pad * 2 > 2048) {
        px = Math.max(32, Math.floor((px * (2048 - pad * 2)) / Math.max(metrics.width, left + right)));
        pad = Math.ceil(px * 0.24);
        ctx.font = `${px}px ${family}`;
        metrics = ctx.measureText(txt);
        left = Number.isFinite(metrics.actualBoundingBoxLeft) ? metrics.actualBoundingBoxLeft : 0;
        right = Number.isFinite(metrics.actualBoundingBoxRight)
          ? metrics.actualBoundingBoxRight
          : metrics.width;
      }
      canvas.width = Math.min(2048, Math.ceil(Math.max(metrics.width, left + right)) + pad * 2);
      canvas.height = Math.ceil(px * 1.3) + pad;
      ctx.font = `${px}px ${family}`;
      ctx.textBaseline = "top";
      ctx.fillStyle = ink;
      ctx.shadowColor = ink;
      ctx.shadowBlur = px * 0.18;
      const x = pad + Math.max(0, left);
      const y = px * 0.1 + pad * 0.4;
      ctx.fillText(txt, x, y);
      ctx.shadowBlur = 0;
      ctx.fillText(txt, x, y);
      ctx.fillText(txt, x, y);
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    const mat = new THREE.SpriteMaterial({
      map: texture,
      color: new THREE.Color(paintColor ? "#ffffff" : cssColor),
      transparent: true,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.position.copy(vec3At(p, radius));
    const height = radius * Math.max(size, minOriginalSize / originalRadius);
    sprite.scale.set((height * canvas.width) / canvas.height, height, 1);
    add(sprite);
    return sprite;
  };

  const eventLabel = (text: string, color: string, height: number): THREE.Sprite | null => {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    let px = 128;
    let pad = Math.ceil(px * 0.24);
    ctx.font = `${px}px sans-serif`;
    let metrics = ctx.measureText(text);
    let left = Number.isFinite(metrics.actualBoundingBoxLeft) ? metrics.actualBoundingBoxLeft : 0;
    let right = Number.isFinite(metrics.actualBoundingBoxRight)
      ? metrics.actualBoundingBoxRight
      : metrics.width;
    if (Math.ceil(Math.max(metrics.width, left + right)) + pad * 2 > 2048) {
      px = Math.max(32, Math.floor((px * (2048 - pad * 2)) / Math.max(metrics.width, left + right)));
      pad = Math.ceil(px * 0.24);
      ctx.font = `${px}px sans-serif`;
      metrics = ctx.measureText(text);
      left = Number.isFinite(metrics.actualBoundingBoxLeft) ? metrics.actualBoundingBoxLeft : 0;
      right = Number.isFinite(metrics.actualBoundingBoxRight)
        ? metrics.actualBoundingBoxRight
        : metrics.width;
    }
    canvas.width = Math.min(2048, Math.ceil(Math.max(metrics.width, left + right)) + pad * 2);
    canvas.height = Math.ceil(px * 1.3) + pad;
    ctx.font = `${px}px sans-serif`;
    ctx.textBaseline = "top";
    ctx.fillStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = px * 0.18;
    ctx.fillText(text, pad + Math.max(0, left), px * 0.1 + pad * 0.4);
    ctx.shadowBlur = 0;
    ctx.fillText(text, pad + Math.max(0, left), px * 0.1 + pad * 0.4);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true }));
    sprite.scale.set((height * canvas.width) / canvas.height, height, 1);
    add(sprite);
    return sprite;
  };

  const zodiacSpriteLabel = (
    p: Vec3,
    signKey: string,
    color: string,
    scale = 0.095,
    radiusFactor = 1.09,
  ): THREE.Sprite | undefined => {
    const canvas = document.createElement("canvas");
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext("2d");
    if (!ctx) return undefined;
    ctx.clearRect(0, 0, 128, 128);
    glyphPainters.drawZodiacGlyphOnCanvas(ctx, signKey, {
      x: 64,
      y: 64,
      size: 86,
      color,
      shadowColor: palette.labelHalo,
      shadowBlur: 8,
    });
    glyphPainters.drawZodiacGlyphOnCanvas(ctx, signKey, { x: 64, y: 64, size: 86, color });
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false }),
    );
    sprite.position.copy(vec3At(p, radius * radiusFactor));
    sprite.scale.set(scale, scale, 1);
    add(sprite);
    return sprite;
  };

  const mundaneEncounterRing = (center: THREE.Vector3, cardColor: string): void => {
    const canvas = document.createElement("canvas");
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.strokeStyle = cardColor;
    ctx.lineWidth = 128 * 0.14;
    ctx.shadowColor = cardColor;
    ctx.shadowBlur = 128 * 0.09;
    ctx.beginPath();
    ctx.arc(64, 64, 128 * (0.5 - 0.14) - 2, 0, Math.PI * 2);
    ctx.stroke();
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const ring = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false }),
    );
    const size = radius * Math.max(9 / originalRadius, 0.065);
    ring.position.copy(center);
    ring.scale.set(size, size, 1);
    add(ring);
  };

  return { label, pointGlyph, eventLabel, zodiacSpriteLabel, mundaneEncounterRing };
}
