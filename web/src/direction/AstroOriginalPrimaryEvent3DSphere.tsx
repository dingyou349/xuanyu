import { Button as ShadcnButton } from "@/components/ui/button";
/** Source-equivalent interactive three-dimensional PD event sphere.
 * Geometry from original pdSphereMath.js, real selected natal source points
 * and signed source event arc. Placidus/Topocentric sampled curves are not
 * replaced by great circles, and will show an explicit unavailable status.
 */
import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ToastNotice } from "../components/shared/ToastHost";
import { drawZodiacGlyphOnCanvas } from "../components/shared/ZodiacIcon";
import { drawPlanetGlyphOnCanvas } from "../components/shared/PlanetIcon";
import { drawAspectGlyphOnCanvas } from "../components/shared/AspectIcon";
import type { DirectedEventMarker } from "./AstroPrimaryDirectedEventPanel";
import {
  ORIGINAL_PD_FRAME_DEFAULTS,
  type OriginalPrimaryLayerKey,
} from "./astroPrimaryLayerVisibilityOriginal";
import { originalPrimarySourceIdOfBody } from "./astroPrimaryOriginalPicking";
import { readBooleanStorage, readJsonObjectStorage, writeStorage } from "./directionPanelHelpers";
import {
  originalCircleKind,
  originalSignificatorBaseId,
  originalPromissorEq,
  originalPrimaryEncounter,
  originalPrimaryAnimationEndpoint,
  originalPrimaryEncounterGap,
  originalEclipticLabelLon,
  type PrimaryCircleType,
  type OriginalPrimaryViewMode,
} from "./astroPrimarySphereGeometry";
import {
  sourceTrueMotionEntries,
  trueMotionDeltaLon,
  type SpeedBody,
} from "./astroPrimaryTrueMotion";
import { houseCusps, cuspSystemOfFrame } from "./pdHouseCuspsOriginal";
import { originalPrimaryEventAnnotations } from "./astroPrimaryEventAnnotations";
import { usePrimarySphereTheme } from "./primarySphereTheme";
import {
  mountPrimarySphereScene,
  type PrimarySphereSceneHandle,
} from "./primarySphereSceneRuntime";
import { PrimarySphereControlToggles } from "./PrimarySphereControlToggles";
import { PrimarySphereDiagnostics } from "./PrimarySphereDiagnostics";

type OriginalFrameKey = OriginalPrimaryLayerKey;
type Body = SpeedBody & { ra: number; decl: number };
type SphereMarker = Pick<DirectedEventMarker, "id" | "role" | "kind" | "natal">;

type Props = {
  ramc: number; natalRamc: number; latitude: number; obliquity: number; eventObliquity?: number;
  pdFrame?: string; labelTurn?: number; arc: number; projection: string; category: string;
  significatorId: string; objects: Body[]; markers: SphereMarker[];
  sampled?: Array<Array<{ ra: number; decl: number }>>; autoPlayToken?: number;
  sampledSignificatorLatitudeMode?: string; circleType?: PrimaryCircleType;
  sourcePoints?: Array<{ id: string; kind: string; ra: number; decl: number; raZ?: number; declZ?: number }>;
  onPickSource?: (sourceId: string) => boolean; staticMode?: boolean;
  controlsInPortal?: boolean; controlsTarget?: HTMLElement | null;
};

const GLYPH_PAINTERS = { drawZodiacGlyphOnCanvas, drawPlanetGlyphOnCanvas, drawAspectGlyphOnCanvas };

export function AstroOriginalPrimaryEvent3DSphere({
  ramc, natalRamc, latitude, obliquity, eventObliquity, pdFrame = "alcabitius", labelTurn = 0,
  arc, projection, category, significatorId, objects, markers, sampled, circleType,
  autoPlayToken = 0, onPickSource, sourcePoints, staticMode = false,
  sampledSignificatorLatitudeMode, controlsInPortal = false, controlsTarget,
}: Props) {
  const pointEps = eventObliquity ?? obliquity;
  const sphereTheme = usePrimarySphereTheme();
  const root = useRef<HTMLDivElement>(null);
  const [webgl, setWebgl] = useState<boolean | null>(null);
  const [glyphFontReady, setGlyphFontReady] = useState(
    () =>
      typeof document === "undefined" ||
      !document.fonts?.load ||
      document.fonts.check('128px "ywastrochart"'),
  );
  useEffect(() => {
    if (glyphFontReady) return;
    let active = true;
    document.fonts
      .load('128px "ywastrochart"')
      .catch(() => [])
      .finally(() => {
        if (active) setGlyphFontReady(true);
      });
    return () => {
      active = false;
    };
  }, [glyphFontReady]);

  const [contextLost, setContextLost] = useState(false);
  const [frameLayers, setFrameLayers] = useState<Record<OriginalFrameKey, boolean>>(() =>
    readJsonObjectStorage("horosa.pdsphere.frameLayers", { ...ORIGINAL_PD_FRAME_DEFAULTS }),
  );
  const changeLayer = (key: OriginalFrameKey, on: boolean) => {
    const next = { ...frameLayers, [key]: on };
    setFrameLayers(next);
    writeStorage("horosa.pdsphere.frameLayers", JSON.stringify(next));
    sceneRef.current?.layers(next, showHouses, showStarfield, showPosition);
  };
  const [showHouses, setShowHouses] = useState(() =>
    readBooleanStorage("horosa.pdsphere.showHouses", (v) => v === "1", false),
  );
  const [focusMode, setFocusMode] = useState(() =>
    readBooleanStorage("horosa.pdsphere.focusMode", (v) => v !== "all", true),
  );
  const [virtualToggles, setVirtualToggles] = useState(() =>
    readJsonObjectStorage("horosa.pdsphere.virtualToggles", {
      aspect: true,
      antiscia: false,
      term: false,
    }),
  );
  const [pickNotice, setPickNotice] = useState("");
  const pickActionRef = useRef<(id: string) => void>(() => {});
  const [showStarfield, setShowStarfield] = useState(() =>
    readBooleanStorage("horosa.pdsphere.starfield", (v) => v !== "off", true),
  );
  const [viewMode, setViewMode] = useState<OriginalPrimaryViewMode>(() => {
    try {
      const saved = localStorage.getItem("horosa.pdsphere.viewMode");
      return saved === "observer" || saved === "center" ? saved : "globe";
    } catch {
      return "globe";
    }
  });
  const originalHouses = useMemo(
    () => houseCusps(cuspSystemOfFrame(pdFrame), natalRamc, latitude, pointEps),
    [pdFrame, natalRamc, latitude, pointEps],
  );
  const [showPosition, setShowPosition] = useState(true);
  const [showTrueMotion, setShowTrueMotion] = useState(() =>
    readBooleanStorage("horosa.pdsphere.trueMotion", (v) => v !== "0", true),
  );
  const [playing, setPlaying] = useState(false);
  const [scrubPercent, setScrubPercent] = useState(0);
  const [autoReset, setAutoReset] = useState(() =>
    readBooleanStorage("horosa.pdsphere.autoResetAfterPlay", (v) => v === "1", false),
  );

  const sceneRef = useRef<PrimarySphereSceneHandle | null>(null);
  const lastAutoPlayTokenRef = useRef(0);
  const significator = markers.find((p) => p.role === "significator");
  const kind = useMemo(
    () => (significator ? circleType ?? originalCircleKind(significator.id, projection) : null),
    [significator?.id, projection, circleType],
  );
  const sampledMissing = kind === "sampled" && !sampled?.some((s) => s.length > 1);
  const promissor = markers.find((p) => p.role === "promittor");
  const pickedBodies = useMemo(
    () =>
      sourcePoints?.length
        ? sourcePoints
            .filter((o) => typeof o.id === "string" && Number.isFinite(o.ra) && Number.isFinite(o.decl))
            .map((o) => ({
              id: o.id,
              originalId: originalSignificatorBaseId(o.id),
              ra: o.ra,
              decl: o.decl,
              kind: o.kind,
            }))
        : objects
            .filter((o) => typeof o.id === "string" && Number.isFinite(o.ra) && Number.isFinite(o.decl))
            .map((o) => ({
              id: originalPrimarySourceIdOfBody(o.id),
              originalId: o.id,
              ra: o.ra,
              decl: o.decl,
              kind: "planet",
            })),
    [objects, sourcePoints],
  );

  const activatePick = (sourceId: string) => {
    if (onPickSource) {
      const found = onPickSource(sourceId);
      setPickNotice(
        (found ? "已选择真实主限事件：" : "没有该星点对应的真实应期行，不生成预测：") + sourceId,
      );
    } else if (markers.some((m) => m.id === sourceId)) {
      sceneRef.current?.start();
      setPickNotice("播放当前选中真实事件：" + sourceId);
    } else {
      setPickNotice("该基础星点尚无可用事件表，暂不生成应期：" + sourceId);
    }
  };
  pickActionRef.current = activatePick;

  const motionEntries = useMemo(
    () =>
      sourceTrueMotionEntries(
        objects,
        promissor
          ? { id: promissor.id, kind: promissor.kind, lon: promissor.natal.lon, lat: promissor.natal.lat }
          : undefined,
        category,
      ),
    [objects, promissor, category],
  );
  const motionDrifts = useMemo(
    () =>
      motionEntries
        .map((en) => ({ ...en, dLon: trueMotionDeltaLon(en.mu, arc, 1) }))
        .filter((en) => Math.abs(en.dLon) > 0.005)
        .sort((a, b) => Number(b.isProm) - Number(a.isProm) || Math.abs(b.dLon) - Math.abs(a.dLon))
        .slice(0, 4),
    [motionEntries, arc],
  );
  const encounter = useMemo(() => {
    if (!kind || !significator || !promissor) return null;
    return originalPrimaryEncounter(
      kind,
      natalRamc,
      latitude,
      pointEps,
      { ra: significator.natal.ra, decl: significator.natal.decl },
      originalPromissorEq(promissor.natal, category),
      arc,
      significatorId,
      category,
      sampled,
    );
  }, [kind, significator, promissor, natalRamc, latitude, pointEps, arc, significatorId, category, sampled]);

  const eventAnnotations = useMemo(() => {
    if (!promissor || !significator || !kind) return null;
    const eq = originalPromissorEq(promissor.natal, category);
    return originalPrimaryEventAnnotations({
      promId: promissor.id,
      sigId: significator.id,
      category,
      kind,
      lon: promissor.natal.lon,
      lat: promissor.natal.lat,
      ra: eq.ra,
      decl: eq.decl,
      labelTurn,
    });
  }, [promissor, significator, kind, category, labelTurn]);

  const animationEndpoint = useMemo(
    () => (promissor ? originalPrimaryAnimationEndpoint(promissor.natal, arc, significatorId, category) : null),
    [promissor, arc, significatorId, category],
  );
  const encounterGap = animationEndpoint ? originalPrimaryEncounterGap(animationEndpoint, encounter) : null;

  useEffect(() => setScrubPercent(0), [arc, promissor?.id, significatorId]);

  useEffect(() => {
    const target = root.current;
    if (!target || !glyphFontReady) return;
    const labelObstacles = sourcePoints?.length ? sourcePoints : objects;
    const eclipticLabelLon = originalEclipticLabelLon(obliquity, labelObstacles);
    const mounted = mountPrimarySphereScene({
      target, sphereTheme, natalRamc, latitude, obliquity, pointEps, labelTurn, eclipticLabelLon,
      arc, category, significatorId, markers, sampled, sourcePoints, pickedBodies, labelObstacles,
      originalHouseCusps: originalHouses.cusps, motionEntries, showTrueMotion, kind, significator,
      encounter, eventAnnotations, staticMode, initialViewMode: viewMode,
      initialFrameLayers: frameLayers, initialShowHouses: showHouses,
      initialShowStarfield: showStarfield, initialShowPosition: showPosition,
      initialFocusMode: focusMode, initialVirtualToggles: virtualToggles,
      glyphPainters: GLYPH_PAINTERS,
      onPick: (id) => pickActionRef.current(id),
      onPlayingChange: setPlaying,
      onScrubPercentChange: setScrubPercent,
      onContextLostChange: setContextLost,
      onWebglChange: setWebgl,
    });
    if (!mounted) return;
    sceneRef.current = mounted.handle;
    if (autoPlayToken === 0) lastAutoPlayTokenRef.current = 0;
    else if (autoPlayToken !== lastAutoPlayTokenRef.current) {
      lastAutoPlayTokenRef.current = autoPlayToken;
      sceneRef.current.start();
    }
    return () => {
      sceneRef.current = null;
      mounted.dispose();
    };
  }, [
    ramc, natalRamc, latitude, obliquity, pointEps, labelTurn, arc, projection, category,
    significatorId, objects, markers, sampled, motionEntries, showTrueMotion, originalHouses,
    pickedBodies, sourcePoints, kind, significator, encounter, eventAnnotations, staticMode,
    glyphFontReady, autoPlayToken, sphereTheme,
  ]);

  const controls = (
    <div role="group" aria-label="主限三维控制" className="primary-sky-controls">
      <PrimarySphereControlToggles
        viewMode={viewMode}
        onViewModeChange={(mode) => {
          setViewMode(mode);
          writeStorage("horosa.pdsphere.viewMode", mode);
          sceneRef.current?.view(mode);
        }}
        focusMode={focusMode}
        onFocusModeChange={(checked) => {
          setFocusMode(checked);
          sceneRef.current?.display(checked, virtualToggles);
          writeStorage("horosa.pdsphere.focusMode", checked ? "focus" : "all");
        }}
        virtualToggles={virtualToggles}
        onAspectToggleChange={(checked) => {
          const next = { ...virtualToggles, aspect: checked };
          setVirtualToggles(next);
          sceneRef.current?.display(focusMode, next);
          writeStorage("horosa.pdsphere.virtualToggles", JSON.stringify(next));
        }}
        pickedBodies={pickedBodies}
        onActivatePick={activatePick}
        showStarfield={showStarfield}
        onShowStarfieldChange={(checked) => {
          setShowStarfield(checked);
          sceneRef.current?.layers(frameLayers, showHouses, checked, showPosition);
          writeStorage("horosa.pdsphere.starfield", checked ? "on" : "off");
        }}
        frameLayers={frameLayers}
        onChangeLayer={changeLayer}
        showHouses={showHouses}
        onShowHousesChange={(checked) => {
          setShowHouses(checked);
          sceneRef.current?.layers(frameLayers, checked, showStarfield, showPosition);
          writeStorage("horosa.pdsphere.showHouses", checked ? "1" : "0");
        }}
        showPosition={showPosition}
        onShowPositionChange={(checked) => {
          setShowPosition(checked);
          sceneRef.current?.layers(frameLayers, showHouses, showStarfield, checked);
        }}
        showTrueMotion={showTrueMotion}
        onShowTrueMotionChange={(checked) => {
          setShowTrueMotion(checked);
          writeStorage("horosa.pdsphere.trueMotion", checked ? "1" : "0");
        }}
        autoReset={autoReset}
        onAutoResetChange={(checked) => {
          setAutoReset(checked);
          writeStorage("horosa.pdsphere.autoResetAfterPlay", checked ? "1" : "0");
        }}
        scrubPercent={scrubPercent}
        scrubDisabled={webgl !== true || !promissor}
        onScrubPercentChange={(percent) => {
          setScrubPercent(percent);
          sceneRef.current?.seek(percent / 100);
        }}
      />
      <ShadcnButton
        unstyled
        type="button"
        aria-label="播放所选主限弧"
        disabled={!markers.some((p) => p.role === "promittor") || webgl !== true || playing}
        onClick={() => sceneRef.current?.start()}
      >
        播放
      </ShadcnButton>
      <ShadcnButton
        unstyled
        type="button"
        disabled={webgl !== true}
        onClick={() => sceneRef.current?.reset()}
      >
        复位
      </ShadcnButton>
    </div>
  );

  return (
    <section aria-label="真实主限事件三维天球" className="primary-sky-sphere">
      {controlsInPortal ? (controlsTarget ? createPortal(controls, controlsTarget) : null) : controls}
      <ToastNotice message={pickNotice} onConsumed={() => setPickNotice("")} />
      <div ref={root} aria-label="主限三维球面画布" className="primary-sky-stage" />
      {eventAnnotations && (
        <div className="primary-sky-mobile-event" aria-label="主限天球事件标注">
          <p>{eventAnnotations.prom} → {eventAnnotations.sig}</p>
          <p>{eventAnnotations.coordinates}</p>
          {encounter && <p>{eventAnnotations.encounter}</p>}
        </div>
      )}
      {webgl === false && (
        <p role="status" aria-label="主限三维视图不可用原因">
          {contextLost
            ? "三维视图渲染暂时中断，已暂停动画；恢复后将自动重绘。"
            : "当前设备暂不支持三维视图；你仍可查看天球坐标数据，不生成虚构位置。"}
        </p>
      )}
      {sampledMissing && showPosition && (
        <p role="status">
          {projection} 位置圈须按世俗位置等值线逐赤纬采样； 当前尚无实测采样数据，未使用大圆近似替代。
        </p>
      )}
      <PrimarySphereDiagnostics
        sourcePointsCount={sourcePoints?.length ?? 0} showHouses={showHouses} pdFrame={pdFrame}
        originalHouses={originalHouses} obliquity={obliquity} pointEps={pointEps}
        viewMode={viewMode} showTrueMotion={showTrueMotion} arc={arc} motionDrifts={motionDrifts}
        animationEndpoint={animationEndpoint} encounterGap={encounterGap} encounter={encounter}
        kind={kind} natalRamc={natalRamc} latitude={latitude} category={category}
        sampledSignificatorLatitudeMode={sampledSignificatorLatitudeMode} sampled={sampled}
      />
    </section>
  );
}
