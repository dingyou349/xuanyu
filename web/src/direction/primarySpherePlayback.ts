import * as THREE from "three";
import { originalPrimaryPointVisual } from "./astroPrimaryPointVisualsOriginal";
import { readBooleanStorage } from "./directionPanelHelpers";
import {
  spherical,
  rotateByArc,
  originalPromissorSpin,
  originalPlayDuration,
  originalEaseInOutCubic,
  originalAutoResetSpin,
  originalPrimaryPulseLineMix,
  originalPrimaryPulseEmissive,
  originalPrimaryScrubFraction,
  originalPrimaryDrawRange,
  ORIGINAL_PULSE_MS,
  ORIGINAL_SCRUB_MS,
} from "./astroPrimarySphereGeometry";
import {
  trueMotionPoint,
  appendOriginalTrail,
  originalTrailGradient,
  originalTrailFade,
  type MotionEntry,
  type TrailPoint,
} from "./astroPrimaryTrueMotion";
import type { PrimarySpherePalette, PrimarySphereThemeId } from "./primarySphereTheme";
import { vec3At, type createSphereSpriteFactories } from "./primarySphereCanvasSprites";
import type { PulseTarget } from "./primarySphereFrameBuilder";

export interface SpherePlaybackParams {
  radius: number;
  obliquity: number;
  arc: number;
  category: string;
  significatorId: string;
  laneColor: number;
  palette: PrimarySpherePalette;
  sphereTheme: PrimarySphereThemeId;
  promKind?: string;
  promEq: { ra: number; decl: number } | null;
  moving: THREE.Sprite | null;
  virtualPromSide: THREE.Group | null;
  promCard: THREE.Sprite | null;
  coordinateCard: THREE.Sprite | null;
  progress: THREE.Line | null;
  beacons: THREE.Sprite[];
  pulseTargets: PulseTarget[];
  motionEntries: MotionEntry[];
  showTrueMotion: boolean;
  sprites: ReturnType<typeof createSphereSpriteFactories>;
  add: (object: THREE.Object3D) => void;
  wake: (frames?: number) => void;
  onPlayingChange: (playing: boolean) => void;
  onScrubPercentChange: (percent: number) => void;
  onResetView: () => void;
}

export function createPrimarySpherePlayback(params: SpherePlaybackParams) {
  const {
    radius,
    obliquity,
    arc,
    category,
    significatorId,
    laneColor,
    palette,
    sphereTheme,
    promKind,
    promEq,
    moving,
    virtualPromSide,
    promCard,
    coordinateCard,
    progress,
    beacons,
    pulseTargets,
    motionEntries,
    showTrueMotion,
    sprites,
    add,
    wake,
    onPlayingChange,
    onScrubPercentChange,
    onResetView,
  } = params;

  const trueModels: Array<{
    entry: MotionEntry;
    mesh: THREE.Sprite;
    driftLine?: THREE.Line;
    frozen?: THREE.Vector3;
  }> = [];
  if (showTrueMotion) {
    for (const entry of motionEntries) {
      const visual = originalPrimaryPointVisual(
        entry.id,
        entry.isProm && promKind === "aspect" ? "aspect" : "planet",
        sphereTheme,
      );
      const mesh = sprites.pointGlyph(
        spherical(0, 0),
        visual.text,
        palette.trueMotionInk,
        entry.isProm ? 0.054 : 0.05,
        visual.astroFont,
        entry.isProm ? 7.5 : 7,
      );
      if (!mesh) continue;
      mesh.userData.keepTrueMotionSize = true;
      mesh.material.opacity = entry.isProm ? 0.95 : 0.9;
      mesh.visible = false;
      let driftLine: THREE.Line | undefined;
      let frozen: THREE.Vector3 | undefined;
      if (entry.isProm && promEq) {
        frozen = vec3At(spherical(promEq.ra, promEq.decl), radius);
        driftLine = new THREE.Line(
          new THREE.BufferGeometry().setFromPoints([frozen, frozen]),
          new THREE.LineBasicMaterial({ color: laneColor, transparent: true, opacity: 0.8 }),
        );
        driftLine.visible = false;
        add(driftLine);
      }
      trueModels.push({ entry, mesh, driftLine, frozen });
    }
  }

  const applyTrueMotion = (fraction: number) => {
    const show = showTrueMotion && fraction > 1e-4;
    for (const en of trueModels) {
      en.mesh.visible = show;
      if (!show) {
        if (en.driftLine) en.driftLine.visible = false;
        continue;
      }
      const eq = trueMotionPoint(en.entry.lon, en.entry.lat, obliquity, en.entry.mu, arc, fraction);
      const location = vec3At(spherical(eq.ra, eq.decl), radius);
      en.mesh.position.copy(location);
      if (en.driftLine && en.frozen) {
        const arr = en.driftLine.geometry.attributes.position as THREE.BufferAttribute;
        arr.setXYZ(0, en.frozen.x, en.frozen.y, en.frozen.z);
        arr.setXYZ(1, location.x, location.y, location.z);
        arr.needsUpdate = true;
        en.driftLine.visible = true;
      }
    }
  };

  let trailPts: TrailPoint[] = [];
  const trailMaterial = new THREE.LineBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const trailLine = new THREE.Line(new THREE.BufferGeometry(), trailMaterial);
  trailLine.visible = false;
  add(trailLine);

  let fadeId = 0;
  let playId = 0;
  let pulseId = 0;
  let stop = false;
  let currentFraction = 0;

  const clearTrail = () => {
    if (fadeId) {
      cancelAnimationFrame(fadeId);
      fadeId = 0;
    }
    trailPts = [];
    trailLine.visible = false;
    trailMaterial.opacity = 0.9;
  };
  const appendTrail = () => {
    if (!moving) return;
    const pos = moving.position;
    trailPts = appendOriginalTrail(trailPts, { x: pos.x, y: pos.y, z: pos.z });
    if (trailPts.length < 2) return;
    const color = new THREE.Color(laneColor);
    const points = trailPts.map((q) => new THREE.Vector3(q.x, q.y, q.z));
    const intensities = originalTrailGradient(points.length);
    const colors = new Float32Array(points.length * 3);
    intensities.forEach((k, i) => {
      colors[i * 3] = color.r * k;
      colors[i * 3 + 1] = color.g * k;
      colors[i * 3 + 2] = color.b * k;
    });
    const newGeom = new THREE.BufferGeometry().setFromPoints(points);
    newGeom.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    trailLine.geometry.dispose();
    trailLine.geometry = newGeom;
    trailLine.visible = true;
  };
  const fadeTrail = (startAt: number) => {
    const fade = (now: number) => {
      if (stop) return;
      trailMaterial.opacity = originalTrailFade(now - startAt);
      if (now - startAt < 900) fadeId = requestAnimationFrame(fade);
      else {
        fadeId = 0;
        trailLine.visible = false;
      }
      wake(1);
    };
    fadeId = requestAnimationFrame(fade);
  };

  const restorePulse = () => {
    for (const p of pulseTargets) {
      if (p.mode === "emissive") p.material.emissiveIntensity = 1;
      else p.material.color.copy(p.original);
    }
  };
  const cancelPulse = () => {
    if (pulseId) {
      cancelAnimationFrame(pulseId);
      pulseId = 0;
    }
    restorePulse();
  };
  const pulseSelection = (at: number) => {
    cancelPulse();
    if (pulseTargets.length === 0) return;
    const pulse = (now: number) => {
      if (stop) return;
      const dt = Math.max(0, now - at);
      for (const p of pulseTargets) {
        if (p.mode === "emissive") p.material.emissiveIntensity = originalPrimaryPulseEmissive(dt);
        else
          p.material.color
            .copy(p.original)
            .lerp(new THREE.Color(0xffffff), originalPrimaryPulseLineMix(dt));
      }
      wake(1);
      if (dt < ORIGINAL_PULSE_MS) pulseId = requestAnimationFrame(pulse);
      else {
        pulseId = 0;
        restorePulse();
      }
    };
    pulseId = requestAnimationFrame(pulse);
  };

  const applyFraction = (fraction: number) => {
    currentFraction = Math.max(0, Math.min(1, fraction));
    if (moving && promEq) {
      const spin = originalPromissorSpin(arc, significatorId, category);
      const at = rotateByArc(promEq, currentFraction * spin);
      if (virtualPromSide) virtualPromSide.rotation.y = (currentFraction * spin * Math.PI) / 180;
      moving.position.copy(vec3At(spherical(at.ra, at.decl), radius));
      promCard?.position.copy(vec3At(spherical(at.ra, Math.min(84, at.decl + 10)), radius * 1.1));
      coordinateCard?.position.copy(
        vec3At(spherical(at.ra, Math.min(80, at.decl + 16)), radius * 1.1),
      );
    }
    applyTrueMotion(currentFraction);
    if (progress) {
      progress.geometry.setDrawRange(
        0,
        currentFraction < 1e-9 ? 0 : originalPrimaryDrawRange(currentFraction),
      );
    }
    onScrubPercentChange(Math.round(currentFraction * 100));
    wake(1);
  };

  const stopPlay = () => {
    if (playId) {
      cancelAnimationFrame(playId);
      playId = 0;
    }
    for (const beacon of beacons) beacon.material.opacity = 0.45;
    cancelPulse();
    clearTrail();
    onPlayingChange(false);
  };

  const start = () => {
    if (stop || !moving || !promEq || playId) return;
    stopPlay();
    applyFraction(0);
    const t0 = performance.now();
    for (const beacon of beacons) beacon.material.opacity = 1;
    onPlayingChange(true);
    const step = (now: number) => {
      if (stop) return;
      const elapsed = Math.max(0, now - t0);
      const fraction = originalEaseInOutCubic(elapsed / originalPlayDuration(arc));
      applyFraction(fraction);
      appendTrail();
      if (fraction < 1) {
        playId = requestAnimationFrame(step);
      } else {
        playId = 0;
        for (const beacon of beacons) beacon.material.opacity = 0.45;
        fadeTrail(now);
        pulseSelection(now);
        const autoReset = readBooleanStorage("horosa.pdsphere.autoResetAfterPlay", (v) => v === "1", false);
        if (!autoReset) {
          onPlayingChange(false);
          return;
        }
        const endAt = now;
        const back = (atMs: number) => {
          if (stop) return;
          const rest = originalAutoResetSpin(1, atMs - endAt);
          applyFraction(rest);
          if (atMs < endAt + 1500) playId = requestAnimationFrame(back);
          else {
            playId = 0;
            applyFraction(0);
            onPlayingChange(false);
          }
        };
        playId = requestAnimationFrame(back);
      }
    };
    playId = requestAnimationFrame(step);
  };

  const seek = (to: number) => {
    if (stop || !moving || !promEq) return;
    const from = currentFraction;
    stopPlay();
    const targetFraction = Math.max(0, Math.min(1, to));
    const t0 = performance.now();
    onPlayingChange(true);
    const step = (now: number) => {
      if (stop) return;
      const elapsed = Math.max(0, now - t0);
      applyFraction(originalPrimaryScrubFraction(from, targetFraction, elapsed));
      if (elapsed < ORIGINAL_SCRUB_MS) playId = requestAnimationFrame(step);
      else {
        playId = 0;
        applyFraction(targetFraction);
        onPlayingChange(false);
      }
    };
    playId = requestAnimationFrame(step);
  };

  const reset = () => {
    stopPlay();
    applyFraction(0);
    onResetView();
  };

  const dispose = () => {
    stop = true;
    if (playId) cancelAnimationFrame(playId);
    if (fadeId) cancelAnimationFrame(fadeId);
    if (pulseId) cancelAnimationFrame(pulseId);
    restorePulse();
  };

  return { start, seek, reset, dispose };
}
