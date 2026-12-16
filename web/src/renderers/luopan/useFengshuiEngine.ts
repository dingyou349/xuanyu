import { useEffect, useRef, useState, type RefObject } from "react";
import { registerAiSnapshot } from "../../ai/snapshotRegistry";
import FengShuiEngine, { attachPointerInteraction } from "../../platform/fengshui/fengshuiEngine.js";
import { SCHOOL_CN } from "../../platform/fengshui/LiqiWorkspace.jsx";
import { loadModuleAISnapshot, subscribeModuleAISnapshot } from "../../platform/fengshui/moduleAiSnapshot.js";
import { saveMiscSnapshot } from "../../ai/original/misc/save";
import { listTechniqueSnapshots, removeTechniqueSnapshot } from "../../ai/techniqueSnapshots";
import { loadFengshuiSettings } from "./fengshuiEngineConstants";
import type { FengshuiEngineInstance, FengshuiEngineVm } from "./fengshuiEngineTypes";

const SCHOOL_CN_MAP = SCHOOL_CN as Record<string, string>;

export function useFengshuiCanvasEngine({
  canvasEverMounted,
  isCanvasSchool,
  active,
  school,
  canvasRef,
}: {
  canvasEverMounted: boolean;
  isCanvasSchool: boolean;
  active: boolean;
  school: string;
  canvasRef: RefObject<HTMLCanvasElement | null>;
}) {
  const [vm, setVm] = useState<FengshuiEngineVm | null>(null);
  const [engineReady, setEngineReady] = useState(false);
  const engineRef = useRef<FengshuiEngineInstance | null>(null);
  const schoolRef = useRef(school);
  schoolRef.current = school;

  // 引擎挂载（画布派第一次选中时；环境无 2D 画布则保持 fail-closed，不建引擎）
  useEffect(() => {
    if (!canvasEverMounted) return undefined;
    const canvas = canvasRef.current;
    if (!canvas || engineRef.current) return undefined;
    let ctx: CanvasRenderingContext2D | null = null;
    try {
      ctx = canvas.getContext("2d");
    } catch {
      ctx = null;
    }
    if (!ctx) return undefined;
    const engine = new FengShuiEngine(canvas, {
      onChange: (next: FengshuiEngineVm) => setVm(next),
    }) as unknown as FengshuiEngineInstance;
    engineRef.current = engine;
    const detachPointer = attachPointerInteraction(engine);
    if (schoolRef.current === "bagua") engine.setTechMode("bagua");
    setEngineReady(true);
    const savedSkin = loadFengshuiSettings().diskSkin;
    if (savedSkin !== "draw") engine.setDiskSkin(savedSkin);
    const host = canvas.parentElement;
    let observer: ResizeObserver | null = null;
    if (host && typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(() => engine.resize());
      observer.observe(host);
    }
    const onWindowResize = () => engine.resize();
    window.addEventListener("resize", onWindowResize);
    window.addEventListener("orientationchange", onWindowResize);
    const visualViewport = typeof window !== "undefined" ? window.visualViewport : null;
    visualViewport?.addEventListener("resize", onWindowResize);
    const timer = setTimeout(() => engine.resize(), 0);
    return () => {
      clearTimeout(timer);
      if (observer) observer.disconnect();
      window.removeEventListener("resize", onWindowResize);
      window.removeEventListener("orientationchange", onWindowResize);
      visualViewport?.removeEventListener("resize", onWindowResize);
      detachPointer();
      engine.destroy();
      engineRef.current = null;
      setEngineReady(false);
    };
  }, [canvasEverMounted, canvasRef]);

  // 画布派/顶层页签重新可见时重算画布尺寸
  useEffect(() => {
    if (!isCanvasSchool || active === false) return undefined;
    const timer = setTimeout(() => engineRef.current?.resize(), 0);
    return () => clearTimeout(timer);
  }, [isCanvasSchool, active]);

  // 键盘：⌘Z/⌘Y/⇧⌘Z/Esc 只在画布派激活时响应
  useEffect(() => {
    if (!isCanvasSchool) return undefined;
    const onKeyDown = (e: KeyboardEvent) => {
      const engine = engineRef.current;
      if (engine) engine.handleKey(e);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isCanvasSchool]);

  // AI 快照：画布起盘（房屋框完成 = rect.active）后注册；换法/撤销回空则注销
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine || !vm || !vm.rectActive) return undefined;
    const mode = vm.techMode === "bagua" ? "bagua" : "naqi";
    const id = mode === "bagua" ? "fengshui.bagua-canvas" : "fengshui.naqi-canvas";
    const title = mode === "bagua"
      ? "来源：风水画布（八卦阳宅法）· 实测排盘"
      : "来源：风水画布（纳气盘法）· 实测排盘";
    return registerAiSnapshot(id, () => ({ id, title, text: engine.buildAiSnapshotText() }));
  }, [vm, engineReady]);

  // AI 快照：理气派快照由原版 LiqiWorkspace 经 moduleAiSnapshot shim 写入，桥进注册表
  useEffect(() => {
    let unregister: (() => void) | null = null;
    const apply = () => {
      const saved = loadModuleAISnapshot("fengshui") as { content?: unknown; meta?: Record<string, unknown> } | null;
      const content = saved && saved.content ? String(saved.content) : "";
      if (unregister) {
        unregister();
        unregister = null;
      }
      if (content.trim()) {
        const metaSchool = saved?.meta?.school;
        const schoolKey = typeof metaSchool === "string" && metaSchool ? metaSchool : "unknown";
        const schoolLabel = SCHOOL_CN_MAP[schoolKey] || schoolKey;
        const persistKey = `fengshui-liqi-${schoolKey}`;
        for (const record of listTechniqueSnapshots()) {
          if (record.module === "fengshui" || (record.module.startsWith("fengshui-liqi-") && record.module !== persistKey)) {
            removeTechniqueSnapshot(record.module);
          }
        }
        saveMiscSnapshot(persistKey, content, {
          tab: "liqi",
          school: schoolKey,
          source: "liqi",
          sourceLabel: `风水理气工作台 · ${schoolLabel}（传统理气实算）`,
        });
        unregister = registerAiSnapshot("fengshui.liqi-workspace", () => ({
          id: "fengshui.liqi-workspace",
          title: `来源：风水理气工作台 · ${schoolLabel}（传统理气实算）`,
          text: content,
        }));
      }
    };
    apply();
    const off = subscribeModuleAISnapshot((key: string) => {
      if (key === "fengshui") apply();
    });
    return () => {
      if (typeof off === "function") off();
      if (unregister) unregister();
    };
  }, []);

  return { vm, engineRef };
}
