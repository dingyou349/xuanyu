// @vitest-environment jsdom
import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DateTime } from "../src/planetarium/dateTime";
import { NADIR_FADE_TOP, NADIR_PATCH, NADIR_SOLID_FROM } from "../src/planetarium/planetariumMath";
import {
  buildRequestParams,
  isStarOnlyReason,
  sceneRequestSignature,
  sceneTimeKey,
  STALE_SCENE_SIG,
} from "../src/planetarium/planetariumParams";
import { paintSkySurface, SKY_POLE_SEAL } from "../src/planetarium/planetariumTextures";
import PlanetariumRenderer from "../src/planetarium/PlanetariumRenderer";
import PlanetariumBabylon from "../src/planetarium/PlanetariumBabylon";
import * as planetariumService from "../src/planetarium/planetariumService";
import { rareSafeCanvasText, setRareGlyphProbe } from "../src/platform/rareChars";
import {
  LABEL_SPOT_CANDIDATES,
  LABEL_SPOT_CLEAR,
  originalEclipticLabelLon,
  originalEclipticPoint,
  originalEquatorLabelRa,
  originalPrimaryFrameAnnotations,
  pickLabelSpot,
  pointObstacles,
  spherical,
} from "../src/direction/astroPrimarySphereGeometry";

const WEB_ROOT = path.resolve(__dirname, "..");
const readSrc = (rel: string) => fs.readFileSync(path.join(WEB_ROOT, rel), "utf8");

afterEach(() => {
  setRareGlyphProbe(null);
  vi.restoreAllMocks();
  vi.useRealTimers();
  delete (window as any).BABYLON;
});

describe("v3.16.1 PD 3D Sphere — pdLabelSpot widest-empty-arc ring label placement", () => {
  const onEquator = (deg: number) => spherical(deg, 0);
  const minGap = (deg: number, obs: Array<{ x: number; y: number; z: number }>) =>
    Math.min(
      ...obs.map((o) => {
        const v = onEquator(deg);
        return (Math.acos(Math.max(-1, Math.min(1, v.x * o.x + v.y * o.y + v.z * o.z))) * 180) / Math.PI;
      }),
    );

  it("keeps default 100° when unobstructed or clear (>= 12°)", () => {
    expect(pickLabelSpot(onEquator, [], 100)).toBe(100);
    expect(pickLabelSpot(onEquator, [spherical(100 + LABEL_SPOT_CLEAR + 1, 0)], 100)).toBe(100);
  });

  it("moves to widest empty candidate when default 100° is crowded", () => {
    const obs = [spherical(101, 0), spherical(250, 2), spherical(10, -1)];
    const got = pickLabelSpot(onEquator, obs, 100);
    expect(got).not.toBe(100);
    expect(LABEL_SPOT_CANDIDATES).toContain(got);
    expect(minGap(got, obs)).toBeGreaterThan(minGap(100, obs));
    for (const c of LABEL_SPOT_CANDIDATES) {
      expect(minGap(got, obs)).toBeGreaterThanOrEqual(minGap(c, obs) - 1e-9);
    }
  });

  it("uses 24 candidates at 30k+10 and 30k+20 avoiding 30° ticks and 15° zodiac glyphs", () => {
    expect(LABEL_SPOT_CANDIDATES).toHaveLength(24);
    for (const c of LABEL_SPOT_CANDIDATES) {
      const m = ((c % 30) + 30) % 30;
      expect(m === 10 || m === 20).toBe(true);
    }
  });

  it("collects ra/decl and raZ/declZ obstacles, skips term/antiscia and null/empty values", () => {
    const obsMap = pointObstacles({
      Sun: { ra: 10, decl: 5, raZ: 12, declZ: 4 },
      Pars: { ra: 200, decl: -3 },
      Bad: { ra: "x", decl: 0 },
      Nil: null,
      NullRa: { ra: null, decl: null },
      EmptyRa: { ra: "", decl: "" },
      Term: { kind: "term", ra: 50, decl: 1 },
      Anti: { kind: "antiscia", ra: 60, decl: 1 },
      Asp: { kind: "aspect", ra: 70, decl: 1 },
    });
    expect(obsMap).toHaveLength(4);

    const obsArr = pointObstacles([
      { kind: "planet", ra: 10, decl: 5, raZ: 12, declZ: 4 },
      { kind: "term", ra: 100, decl: 0 },
      { kind: "antiscia", ra: 100, decl: 0 },
      { kind: "aspect", ra: 100, decl: 0 },
    ]);
    expect(obsArr).toHaveLength(3);
    expect(pointObstacles(null)).toEqual([]);
  });

  it("moves 黄道 and 天赤道 labels away from chart points, equinoxes, and East/West points", () => {
    const obliquity = 23.44;
    const eclAt100 = originalEclipticPoint(100, obliquity);
    const raAt100 = (Math.atan2(-eclAt100.z, eclAt100.x) * 180) / Math.PI;
    const declAt100 = (Math.asin(eclAt100.y) * 180) / Math.PI;

    expect(originalEclipticLabelLon(obliquity, [])).toBe(100);
    const shiftedEcl = originalEclipticLabelLon(obliquity, [{ kind: "planet", ra: raAt100, decl: declAt100 }]);
    expect(shiftedEcl).not.toBe(100);
    expect(LABEL_SPOT_CANDIDATES).toContain(shiftedEcl);

    // armc = 10 puts East point (armc + 90) right at RA = 100°, forcing 天赤道 to move even with no chart points
    expect(originalEquatorLabelRa(100, [])).toBe(100);
    const shiftedEq = originalEquatorLabelRa(10, []);
    expect(shiftedEq).not.toBe(100);
    expect(LABEL_SPOT_CANDIDATES).toContain(shiftedEq);

    const annotations = originalPrimaryFrameAnnotations(10, 31.2, []);
    const eqAnno = annotations.find((a) => a.text === "天赤道")!;
    const expected = spherical(shiftedEq, 0);
    expect(eqAnno.point.x).toBeCloseTo(expected.x, 10);
    expect(eqAnno.point.y).toBeCloseTo(expected.y, 10);
    expect(eqAnno.point.z).toBeCloseTo(expected.z, 10);

    // Confirm AstroOriginalPrimaryEvent3DSphere wires pdLabelSpot while preserving VI-A vector glyphs
    const sphereSrc = readSrc("src/direction/AstroOriginalPrimaryEvent3DSphere.tsx");
    expect(sphereSrc).toContain("originalEclipticLabelLon");
    expect(sphereSrc).not.toContain("originalEclipticPoint(100,obliquity)");
    expect(sphereSrc).toContain("drawZodiacGlyphOnCanvas");
    expect(sphereSrc).toContain("drawPlanetGlyphOnCanvas");
  });
});

describe("v3.16.1 Planetarium params, sky pole sealing, and nadir math", () => {
  it("computes consistent sceneRequestSignature, sceneTimeKey, STALE_SCENE_SIG, and isStarOnlyReason", () => {
    const dt = new DateTime({ ad: 1, year: 2026, month: 5, date: 18, hour: 21, minute: 30, second: 15, zone: "+08:00" });
    const fields = {
      lat: { value: "39N54" },
      lon: { value: "116E24" },
      gpsLat: { value: 39.9 },
      gpsLon: { value: 116.4 },
      hsys: { value: 1 },
    };
    const p1 = buildRequestParams(fields, dt, { starLimit: 800, includeTrails: 0 });
    const p2 = buildRequestParams(fields, dt, { starLimit: 9000, includeTrails: 0 });
    const p3 = buildRequestParams(fields, dt, { starLimit: 9000, includeTrails: 1 });

    const s1 = sceneRequestSignature(p1);
    const s2 = sceneRequestSignature(p2);
    const s3 = sceneRequestSignature(p3);

    expect(s1.scene).toBe(s2.scene);
    expect(s1.scene).not.toBe(s3.scene);
    expect(s1.base).toBe(s3.base);
    expect(s1.time).toBe("2026-05-18|21:30:15|1");
    expect(sceneTimeKey(dt)).toBe(s1.time);
    expect(sceneTimeKey(null)).toBeNull();
    expect(Object.isFrozen(STALE_SCENE_SIG)).toBe(true);
    expect(STALE_SCENE_SIG.stale).toBe(true);
    expect(isStarOnlyReason("star-complete")).toBe(true);
    expect(isStarOnlyReason("star-complete-cache")).toBe(true);
    expect(isStarOnlyReason("planet-trails")).toBe(false);
    expect(isStarOnlyReason("jump")).toBe(false);
  });

  it("seals top and bottom sky poles with average color gradient on both normal and paperArmillary skies", () => {
    const makeFakeCtx = (width: number, height: number) => {
      const fills: Array<{ style: any; x: number; y: number; w: number; h: number }> = [];
      const reads: Array<{ x: number; y: number; w: number; h: number }> = [];
      let current: any = null;
      const ctx: any = {
        clearRect() {},
        createLinearGradient(x0: number, y0: number, x1: number, y1: number) {
          return {
            x0,
            y0,
            x1,
            y1,
            stops: [] as Array<[number, string]>,
            addColorStop(o: number, c: string) {
              this.stops.push([o, c]);
            },
          };
        },
        createRadialGradient() {
          return { addColorStop() {} };
        },
        set fillStyle(v: any) {
          current = v;
        },
        get fillStyle() {
          return current;
        },
        fillRect(x: number, y: number, w: number, h: number) {
          fills.push({ style: current, x, y, w, h });
        },
        getImageData(x: number, y: number, w: number, h: number) {
          reads.push({ x, y, w, h });
          const data = new Uint8ClampedArray(w * h * 4);
          for (let r = 0; r < h; r += 1) {
            for (let c = 0; c < w; c += 1) {
              const i = (r * w + c) * 4;
              const left = c < w / 2;
              data[i] = left ? 200 : 0;
              data[i + 1] = 10;
              data[i + 2] = left ? 0 : 100;
              data[i + 3] = 255;
            }
          }
          return { data };
        },
      };
      return { ctx, fills, reads };
    };

    const W = 1024;
    const H = 512;
    const band = Math.round(H * SKY_POLE_SEAL);
    expect(SKY_POLE_SEAL).toBe(0.06);

    const normal = makeFakeCtx(W, H);
    paintSkySurface(normal.ctx, W, H, {});
    const last2 = normal.fills.slice(-2);
    expect(last2[0]).toMatchObject({ x: 0, y: 0, w: W, h: band });
    expect(last2[1]).toMatchObject({ x: 0, y: H - band, w: W, h: band });
    expect(last2[0].style.stops).toEqual([
      [0, "rgba(100, 10, 50, 1)"],
      [1, "rgba(100, 10, 50, 0)"],
    ]);
    expect(normal.reads.every((r) => r.x === 0 && r.w === W && (r.y === 0 || r.y + r.h === H))).toBe(true);

    // paperArmillary preserves early return (fewer grain dots, no dark vignette) while also sealing poles
    const paper = makeFakeCtx(W, H);
    paintSkySurface(paper.ctx, W, H, { paperArmillary: true });
    expect(paper.fills.length).toBeLessThan(normal.fills.length);
    expect(paper.fills.slice(-2)[0]).toMatchObject({ x: 0, y: 0, w: W, h: band });

    // Tainted canvas (getImageData throws) does not crash
    const tainted = makeFakeCtx(64, 32);
    tainted.ctx.getImageData = () => {
      throw new Error("tainted");
    };
    expect(() => paintSkySurface(tainted.ctx, 64, 32, {})).not.toThrow();
  });

  it("defines nadir ground cap constants covering panorama bottom (-72°) within ground UV patch", () => {
    expect(NADIR_FADE_TOP).toBe(-62);
    expect(NADIR_SOLID_FROM).toBe(-74);
    expect(NADIR_SOLID_FROM).toBeLessThan(-72);
    expect(NADIR_FADE_TOP).toBeGreaterThan(-72);
    expect(NADIR_PATCH.v - NADIR_PATCH.dv).toBeGreaterThan(0.5);
    expect(NADIR_PATCH.v + NADIR_PATCH.dv).toBeLessThan(1);
  });
});

describe("v3.16.1 PlanetariumRenderer — flat horizonGlow, nadirCap, below-horizon hiding, rareSafeCanvasText, setViewMode", () => {
  it("keeps horizon-glow torus flat in XZ (no rotation.x = Math.PI / 2) and uses rareSafeCanvasText for asterisms", () => {
    const sceneSrc = readSrc("src/planetarium/renderer/sceneSetup.ts");
    const tradSrc = readSrc("src/planetarium/renderer/skyTraditionLayers.ts");
    const gridSrc = readSrc("src/planetarium/renderer/coordinateGrids.ts");
    const bodySrc = readSrc("src/planetarium/renderer/bodiesAndStars.ts");
    const block = sceneSrc.slice(sceneSrc.indexOf("CreateTorus('horizon-glow'"), sceneSrc.indexOf("ctx.horizonGlow = horizonGlow;"));
    expect(block).toContain("CreateTorus('horizon-glow'");
    expect(block).not.toMatch(/horizonGlow\.rotation/);
    expect(tradSrc).toMatch(/import\s*\{\s*rareSafeCanvasText\s*\}\s*from\s*['"]\.\.\/\.\.\/platform\/rareChars['"]/);
    expect(tradSrc).toContain("rareSafeCanvasText(item.name || item.pinyin || '')");
    expect(((gridSrc + "\n" + tradSrc).match(/groundAnchor:\s*marker/g) || []).length).toBe(6);
    expect(bodySrc).toContain("label.metadata = { labelKind: 'body', bodyMesh: mesh }");

    setRareGlyphProbe(() => false);
    expect(rareSafeCanvasText("𫓧")).toBe("鈇");
  });

  it("builds nadirCap with smoothstep alpha, renderingGroupId=2, alphaIndex=0, shared texture and tint", () => {
    class Vec3 {
      constructor(public x: number, public y: number, public z: number) {}
    }
    class Col3 {
      constructor(public r: number, public g: number, public b: number) {}
      clone() {
        return new Col3(this.r, this.g, this.b);
      }
      static Black() {
        return new Col3(0, 0, 0);
      }
    }
    class FakeMesh {
      vertexData: any = null;
      hasVertexAlpha = false;
      parent: any = null;
      isPickable = true;
      alwaysSelectAsActiveMesh = false;
      renderingGroupId = 0;
      alphaIndex = Number.MAX_SAFE_INTEGER;
      material: any = null;
      constructor(public name: string, public scene: any) {}
    }
    class FakeVertexData {
      positions: number[] = [];
      indices: number[] = [];
      colors: number[] = [];
      uvs: number[] = [];
      applyToMesh(mesh: FakeMesh) {
        mesh.vertexData = this;
      }
    }
    class FakeMat {
      disableLighting = false;
      diffuseColor: any = null;
      emissiveColor: any = null;
      specularColor: any = null;
      backFaceCulling = true;
      disableDepthWrite = false;
      disableDepthTest = false;
      diffuseTexture: any = null;
      emissiveTexture: any = null;
      constructor(public name: string, public scene: any) {}
    }
    (window as any).BABYLON = { Vector3: Vec3, Color3: Col3, Mesh: FakeMesh, VertexData: FakeVertexData, StandardMaterial: FakeMat };

    const sharedTex = { id: "pano-tex" };
    const parent = {
      material: {
        diffuseColor: new Col3(0.3, 0.31, 0.32),
        emissiveColor: new Col3(0.3, 0.31, 0.32),
        diffuseTexture: sharedTex,
      },
    };
    const ctx: any = {
      scene: {},
      shareNadirTexture: (PlanetariumRenderer.prototype as any).shareNadirTexture,
    };
    const cap = (PlanetariumRenderer.prototype as any).createNadirCap.call(ctx, parent, 742);

    expect(cap.parent).toBe(parent);
    expect(cap.renderingGroupId).toBe(2);
    expect(cap.alphaIndex).toBe(0);
    expect(cap.isPickable).toBe(false);
    expect(cap.hasVertexAlpha).toBe(true);
    expect(cap.material.diffuseTexture).toBe(sharedTex);
    expect(cap.material.emissiveTexture).toBe(sharedTex);
    expect(cap.material.disableDepthTest).toBe(true);
    expect(cap.material.disableDepthWrite).toBe(true);

    const pos: number[] = cap.vertexData.positions;
    const col: number[] = cap.vertexData.colors;
    const uv: number[] = cap.vertexData.uvs;
    let minAlt = 0;
    let maxAlt = -90;
    for (let i = 0; i < pos.length / 3; i += 1) {
      const x = pos[i * 3];
      const y = pos[i * 3 + 1];
      const z = pos[i * 3 + 2];
      const alt = (Math.asin(y / Math.hypot(x, y, z)) * 180) / Math.PI;
      const a = col[i * 4 + 3];
      minAlt = Math.min(minAlt, alt);
      maxAlt = Math.max(maxAlt, alt);
      if (alt <= NADIR_SOLID_FROM - 1e-6) expect(a).toBeCloseTo(1, 6);
      if (alt >= NADIR_FADE_TOP - 1e-6) expect(a).toBeCloseTo(0, 6);
    }
    expect(minAlt).toBeLessThan(-89.9);
    expect(maxAlt).toBeCloseTo(NADIR_FADE_TOP, 4);
    for (let i = 0; i < uv.length; i += 2) {
      expect(uv[i]).toBeGreaterThanOrEqual(NADIR_PATCH.u - NADIR_PATCH.du - 1e-6);
      expect(uv[i]).toBeLessThanOrEqual(NADIR_PATCH.u + NADIR_PATCH.du + 1e-6);
      expect(uv[i + 1]).toBeGreaterThan(0.5);
      expect(uv[i + 1]).toBeLessThan(1);
    }
  });

  it("hides below-horizon sky-region labels & pole sub-parts in ground mode while preserving HTML body label toggle", () => {
    const apply = (PlanetariumRenderer.prototype as any).applyLabelVisibility;
    const mkRegion = (kind: string, y: number) => ({
      metadata: { labelKind: kind },
      isVisible: true,
      getAbsolutePosition: () => ({ y }),
      setEnabled: vi.fn(),
    });
    const kinds = ["zodiacSector", "su28Sector", "su28GridName", "xingguan", "houseSector", "starName", "enclosure", "pole"];
    const belowRegions = kinds.map((k) => mkRegion(k, -25));
    const aboveRegions = kinds.map((k) => mkRegion(k, 25));
    const gridCoord = mkRegion("gridCoord", -25);

    const poleMarker = { getAbsolutePosition: () => ({ y: -400 }) };
    const poleParts = [
      { metadata: { poleId: "scp", groundAnchor: poleMarker }, isVisible: true, getAbsolutePosition: () => ({ y: 0 }), setEnabled: vi.fn() },
      { metadata: { poleId: "scp", labelKind: "pole", groundAnchor: poleMarker }, isVisible: true, getAbsolutePosition: () => ({ y: 0 }), setEnabled: vi.fn() },
    ];
    const bodyBelow = { metadata: { labelKind: "body", bodyMesh: { getAbsolutePosition: () => ({ y: -10 }) } }, setEnabled: vi.fn() };
    const bodyAbove = { metadata: { labelKind: "body", bodyMesh: { getAbsolutePosition: () => ({ y: 10 }) } }, setEnabled: vi.fn() };
    const earthBare = { metadata: { labelKind: "body" }, setEnabled: vi.fn() };

    const meshes = [...belowRegions, ...aboveRegions, gridCoord, ...poleParts, bodyBelow, bodyAbove, earthBare];

    // With HTML labels active (xuanyu default): 3D body planes stay disabled; below-horizon sky-region & pole markers hide via isVisible
    apply.call({ _htmlLabelsActive: true, viewMode: "ground", layers: { ground: true }, camera: { radius: 500 }, scene: { meshes } });
    belowRegions.forEach((m) => {
      expect(m.isVisible).toBe(false);
      expect(m.setEnabled).not.toHaveBeenCalled();
    });
    aboveRegions.forEach((m) => expect(m.isVisible).toBe(true));
    expect(gridCoord.isVisible).toBe(true);
    poleParts.forEach((m) => expect(m.isVisible).toBe(false));
    expect(bodyBelow.setEnabled).toHaveBeenLastCalledWith(false);
    expect(bodyAbove.setEnabled).toHaveBeenLastCalledWith(false);

    // With HTML labels disabled: above-horizon 3D body label & bare Earth anchor enable, below-horizon hides
    apply.call({ _htmlLabelsActive: false, viewMode: "ground", layers: { ground: true }, camera: { radius: 500 }, scene: { meshes } });
    expect(bodyBelow.setEnabled).toHaveBeenLastCalledWith(false);
    expect(bodyAbove.setEnabled).toHaveBeenLastCalledWith(true);
    expect(earthBare.setEnabled).toHaveBeenLastCalledWith(true);

    // Ground off: below-horizon sky-region & pole markers reappear
    apply.call({ _htmlLabelsActive: true, viewMode: "ground", layers: { ground: false }, camera: { radius: 500 }, scene: { meshes } });
    belowRegions.forEach((m) => expect(m.isVisible).toBe(true));
    poleParts.forEach((m) => expect(m.isVisible).toBe(true));

    // refreshGroundLayer calls applyLabelVisibility
    const refreshCtx = {
      viewMode: "ground",
      setGroundElementsEnabled: vi.fn(),
      applyLabelVisibility: vi.fn(),
      applyModeBoundVisibility: vi.fn(),
    };
    (PlanetariumRenderer.prototype as any).refreshGroundLayer.call(refreshCtx);
    expect(refreshCtx.applyLabelVisibility).toHaveBeenCalledTimes(1);
  });

  it("cancels active viewTransition and refreshes sky when setViewMode(..., false) is invoked", () => {
    const cancel = vi.fn();
    const orbitCamera = { attachControl: vi.fn(), detachControl: vi.fn() };
    const transitionCamera = { detachControl: vi.fn() };
    const ctx: any = {
      canvas: {},
      viewMode: "ground",
      camera: transitionCamera,
      transitionCamera,
      orbitCamera,
      groundCamera: {},
      scene: { activeCamera: transitionCamera },
      viewTransition: { cancel },
      lastData: { sky: { mode: "day" } },
      setGroundElementsEnabled: vi.fn(),
      updateSky: vi.fn(),
      applyLabelVisibility: vi.fn(),
      applyModeBoundVisibility: vi.fn(),
      updateMilkyWayGlowState: vi.fn(),
    };
    (PlanetariumRenderer.prototype as any).setViewMode.call(ctx, "orbit", false);
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(ctx.viewTransition).toBeNull();
    expect(ctx.camera).toBe(orbitCamera);
    expect(ctx.updateSky).toHaveBeenCalledWith(ctx.lastData);
  });
});

describe("v3.16.1 PlanetariumBabylon — stale-response discard and jump cancellation state machine", () => {
  const proto = PlanetariumBabylon.prototype as any;

  function makeHost(overrides: Record<string, any> = {}) {
    const host: any = Object.create(proto);
    const t0 = new DateTime({ ad: 1, year: 2026, month: 5, date: 18, hour: 12, minute: 0, second: 0, zone: "+08:00" });
    host.props = {
      fields: {
        date: { value: "2026-05-18" },
        time: { value: "12:00:00" },
        zone: { value: "+08:00" },
        lat: { value: "39N54" },
        lon: { value: "116E24" },
        gpsLat: { value: 39.9 },
        gpsLon: { value: 116.4 },
      },
    };
    host.state = {
      time: t0,
      data: { bodies: [], meta: { renderedCatalogCount: 8404 } },
      speed: 0,
      viewMode: "ground",
      layers: { ground: true, atmosphere: true, planetTrails: false },
      magLimit: 5.2,
      metrics: { firstReadyMs: 0 },
      perfLog: [],
    };
    host._isUnmounted = false;
    host.reqSeq = 0;
    host._jumpEpoch = 0;
    host._jumpFullPending = false;
    host._pauseByJump = false;
    host._sceneLandSeq = 0;
    host._sceneDataSig = null;
    host._recalibAfterFlight = false;
    host._pendingForceCalib = null;
    host._pendingCalib = null;
    host._scrubLostFull = false;
    host.requestInFlight = false;
    host.playbackSyncInFlight = false;
    host.sceneSyncInFlight = false;
    host.pendingRequestOptions = null;
    host.pendingFullRequest = null;
    host.pendingFullRender = null;
    host.backgroundFullTimer = null;
    host.pendingRenderTimer = null;
    host.pendingFlushTimer = null;
    host.lastInteractionAt = 0;
    host.firstReadyLogged = true;
    host.mountedAt = 0;
    host.renderer = {
      _calibJd: 2461000,
      projectableMeshes: [{ source: { _baseLon: 120, _baseLat: 1.5 } }],
      updateData: vi.fn(() => 2),
      updateProjectedTime: vi.fn(() => 1),
      applyPlaybackCalibration: vi.fn(() => 1),
    };
    host.setState = vi.fn((updater: any, cb?: () => void) => {
      const patch = typeof updater === "function" ? updater(host.state) : updater;
      if (patch) host.state = { ...host.state, ...patch };
      if (cb) cb();
    });
    host.pushPerfLog = vi.fn();
    return Object.assign(host, overrides);
  }

  it("beginDiscreteJump resets extrapolation baseline, increments epochs, and clears stale timers/queues", () => {
    const host = makeHost();
    host.state.speed = 3600;
    host.pendingFullRequest = { reason: "background-full" };
    host.pendingFullRender = { data: {} };
    host.pendingRequestOptions = { reason: "star-complete" };
    host._pendingCalib = { bodies: [] };
    host._pendingForceCalib = { time: host.state.time, opts: { force: true } };
    host._recalibAfterFlight = true;
    host.backgroundFullTimer = setTimeout(() => {}, 10_000);
    host.pendingRenderTimer = setTimeout(() => {}, 10_000);
    host.pendingFlushTimer = setTimeout(() => {}, 10_000);

    host.beginDiscreteJump();

    expect(host.renderer._calibJd).toBeNull();
    expect(host.renderer.projectableMeshes[0].source._baseLon).toBeUndefined();
    expect(host.renderer.projectableMeshes[0].source._baseLat).toBeUndefined();
    expect(host._jumpEpoch).toBe(1);
    expect(host.reqSeq).toBe(1);
    expect(host._jumpFullPending).toBe(true);
    expect(host._pauseByJump).toBe(true);
    expect(host.pendingFullRequest).toBeNull();
    expect(host.pendingFullRender).toBeNull();
    expect(host.pendingRequestOptions).toBeNull();
    expect(host._pendingCalib).toBeNull();
    expect(host._pendingForceCalib).toBeNull();
    expect(host._recalibAfterFlight).toBe(false);
    expect(host.backgroundFullTimer).toBeNull();
    expect(host.pendingRenderTimer).toBeNull();
    expect(host.pendingFlushTimer).toBeNull();
    expect(host._sceneDataSig).toBe(STALE_SCENE_SIG);
  });

  it("discards stale in-flight playback & scene calibration responses after a jump or full scene land", async () => {
    let resolveCalib!: (v: any) => void;
    vi.spyOn(planetariumService, "fetchPlanetariumState").mockImplementation(
      () => new Promise((resolve) => { resolveCalib = resolve; }),
    );

    const host = makeHost();
    const p1 = host.requestPlaybackCalibration(host.state.time, { force: true });
    expect(host.playbackSyncInFlight).toBe(true);
    // Discrete jump happens before response returns
    host.discardInFlightSceneData();
    resolveCalib({ Result: { bodies: [{ id: "Sun" }], sky: {}, events: {}, meta: {} } });
    await p1;

    expect(host.renderer.applyPlaybackCalibration).not.toHaveBeenCalled();
    expect(host.playbackSyncInFlight).toBe(false);

    // Scene calibration discarded when _sceneLandSeq advances while in flight
    let resolveScene!: (v: any) => void;
    vi.spyOn(planetariumService, "fetchPlanetariumState").mockImplementation(
      () => new Promise((resolve) => { resolveScene = resolve; }),
    );
    const p2 = host.requestSceneCalibration(host.state.time, "cache-stale");
    host._sceneLandSeq += 1;
    resolveScene({ Result: { bodies: [{ id: "Moon" }], meta: {} } });
    await p2;

    expect(host.renderer.updateData).not.toHaveBeenCalled();
    expect(host.sceneSyncInFlight).toBe(false);
  });

  it("enforces requestState queue precedence (full > narrow, user-jump > other full, two narrow -> pending-merged)", async () => {
    const host = makeHost({ requestInFlight: true });

    // Full queued cannot be overwritten by narrow star-complete / planet-trails
    await host.requestState({ reason: "observer", requestKind: "full" });
    expect(host.pendingRequestOptions.reason).toBe("observer");
    await host.requestState({ reason: "star-complete", requestKind: "full" });
    expect(host.pendingRequestOptions.reason).toBe("observer");
    await host.requestState({ reason: "planet-trails", requestKind: "full" });
    expect(host.pendingRequestOptions.reason).toBe("observer");

    // User jump cannot be overwritten by non-jump full
    await host.requestState({ reason: "jump", requestKind: "full" });
    expect(host.pendingRequestOptions.reason).toBe("jump");
    await host.requestState({ reason: "background-full", requestKind: "full" });
    expect(host.pendingRequestOptions.reason).toBe("jump");

    // Two distinct narrow requests merge into full pending-merged
    host.pendingRequestOptions = null;
    await host.requestState({ reason: "star-complete", requestKind: "full" });
    await host.requestState({ reason: "planet-trails", requestKind: "full" });
    expect(host.pendingRequestOptions.reason).toBe("pending-merged");
    expect(host.pendingRequestOptions.requestKind).toBe("full");
  });

  it("respects _pauseByJump in setupPlayback pause branch and clears playbackLastFrameTime on normal pause", () => {
    const host = makeHost({ requestPlaybackCalibration: vi.fn() });
    const frameTime = host.state.time.clone();
    frameTime.addSecond(3600);
    host.playbackLastFrameTime = frameTime;
    host._pauseByJump = true;

    host.setupPlayback();
    expect(host._pauseByJump).toBe(false);
    expect(host.playbackLastFrameTime).toBeNull();
    expect(host.renderer.updateProjectedTime).not.toHaveBeenCalled();
    expect(host.requestPlaybackCalibration).not.toHaveBeenCalled();

    // Normal pause aligns state.time, clears playbackLastFrameTime, and force-calibrates
    host.playbackLastFrameTime = frameTime;
    host.setupPlayback();
    expect(host.playbackLastFrameTime).toBeNull();
    expect(host.renderer.updateProjectedTime).toHaveBeenCalledWith(frameTime, host.props.fields);
    expect(host.requestPlaybackCalibration).toHaveBeenCalledWith(frameTime, { force: true, displayTime: frameTime });

    // Starting playback clears stale _pauseByJump
    host._pauseByJump = true;
    host.changeSpeed(3600);
    expect(host._pauseByJump).toBe(false);
  });

  it("sets _starsWantFull on cached full star catalog (>= 5000) and fires immediate full jump on applyFastSceneChange when _jumpFullPending", () => {
    const host = makeHost({ requestState: vi.fn(), scheduleBackgroundFull: vi.fn() });
    host.renderCachedState({ meta: { renderedCatalogCount: 8404 } });
    expect(host._starsWantFull).toBe(true);

    host._jumpFullPending = true;
    host.applyFastSceneChange("observer");
    expect(host.requestState).toHaveBeenCalledWith(expect.objectContaining({ reason: "jump", requestKind: "full" }));
    expect(host.scheduleBackgroundFull).not.toHaveBeenCalled();

    host.requestState.mockClear();
    host._jumpFullPending = false;
    host.applyFastSceneChange("observer");
    expect(host.scheduleBackgroundFull).toHaveBeenCalledTimes(1);
    expect(host.requestState).not.toHaveBeenCalled();
  });

  it("hardens stepTime and jumpToJd to clear playbackLastFrameTime, discard stale flight, and re-issue step-full when needed", () => {
    const host = makeHost({
      requestState: vi.fn(),
      requestPlaybackCalibration: vi.fn(),
      applyLocalPlaybackFrame: vi.fn(),
      requestInFlight: true,
    });
    const frameTime = host.state.time.clone();
    frameTime.addSecond(1800);
    host.state.speed = 60;
    host.playbackLastFrameTime = frameTime;

    host.stepTime(1, "h");
    expect(host._pauseByJump).toBe(true);
    expect(host.playbackLastFrameTime).toBeNull();
    expect(host._jumpEpoch).toBe(1);
    expect(host.requestPlaybackCalibration).toHaveBeenCalledWith(host.state.time, { force: true });
    expect(host.requestState).toHaveBeenCalledWith(expect.objectContaining({ reason: "step-full", requestKind: "full" }));

    // jumpToJd within same day invalidates stale flight and re-issues step-full when in-flight existed
    host.requestState.mockClear();
    host.requestPlaybackCalibration.mockClear();
    host.requestInFlight = true;
    const targetJd = host.state.time.jdn + 0.1;
    host.jumpToJd(targetJd);
    expect(host._jumpEpoch).toBe(2);
    expect(host.requestPlaybackCalibration).toHaveBeenCalledWith(host.state.time, { force: true });
    expect(host.requestState).toHaveBeenCalledWith(expect.objectContaining({ reason: "step-full", requestKind: "full" }));
  });

  it("hardens changeObserverGeo, clearObserverOverride, jumpNow, componentDidUpdate(fields), and finishStateData recalibration", () => {
    const host = makeHost({
      requestState: vi.fn(),
      requestPlaybackCalibration: vi.fn(),
      applyFastSceneChange: vi.fn(),
    });
    const frameTime = host.state.time.clone();
    frameTime.addSecond(7200);
    host.playbackLastFrameTime = frameTime;

    // changeObserverGeo starts from playbackLastFrameTime, clears it, and increments _jumpEpoch
    host.changeObserverGeo({ lat: 31.23, lng: 121.47, name: "上海", zone: "+08:00" });
    expect(host.playbackLastFrameTime).toBeNull();
    expect(host._jumpEpoch).toBe(1);
    expect(host.state.time.hour).toBe(14);
    expect(host.applyFastSceneChange).toHaveBeenCalledWith("observer");

    // clearObserverOverride starts from playbackLastFrameTime, clears it, and increments _jumpEpoch
    const frameTime2 = host.state.time.clone();
    frameTime2.addSecond(3600);
    host.playbackLastFrameTime = frameTime2;
    host.clearObserverOverride();
    expect(host.playbackLastFrameTime).toBeNull();
    expect(host._jumpEpoch).toBe(2);
    expect(host.state.time.hour).toBe(15);
    expect(host.applyFastSceneChange).toHaveBeenCalledWith("observer-reset");

    // jumpNow delegates to jumpToTime -> beginDiscreteJump + full requestState (never applyFastSceneChange)
    host.applyFastSceneChange.mockClear();
    host.jumpNow();
    expect(host._jumpFullPending).toBe(true);
    expect(host._sceneDataSig).toBe(STALE_SCENE_SIG);
    expect(host.requestState).toHaveBeenCalledWith(expect.objectContaining({ requestKind: "full", reason: "jump" }));
    expect(host.applyFastSceneChange).not.toHaveBeenCalled();

    // finishStateData landing while paused after moving time triggers force recalibration to sceneTime
    const movedHost = makeHost({ requestPlaybackCalibration: vi.fn() });
    movedHost.finishStateData({
      data: { bodies: [], meta: { renderedCatalogCount: 8404 } },
      requestKind: "full",
      started: 0,
      apiMs: 10,
      reason: "background-full",
      sig: { scene: "s", base: "b", time: "2026-05-18|08:00:00|1" },
    });
    expect(movedHost._sceneLandSeq).toBe(1);
    expect(movedHost._jumpFullPending).toBe(false);
    expect(movedHost.requestPlaybackCalibration).toHaveBeenCalledWith(movedHost.state.time, {
      force: true,
      displayTime: movedHost.state.time,
    });
  });
});
