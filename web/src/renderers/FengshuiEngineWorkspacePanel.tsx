import { Card as SharedCard } from "@/components/ui/card";
import { SectionHeader } from "@/components/shared/SectionHeader";
import { INFO_CARD } from "@/components/shared/surfaces";
import { FieldRow } from "@/components/shared/FieldLayout";
import { Input as ShadcnInput } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { Button as ShadcnButton } from "@/components/ui/button";
import { NativeSelect as ShadcnNativeSelect } from "@/components/ui/native-select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode,
} from "react";
import { registerAiSnapshot } from "../ai/snapshotRegistry";
import FengShuiEngine, {
  MARKER_TYPES, BAGUA_MARKER_TYPES, DISK_SKINS, attachPointerInteraction,
} from "../platform/fengshui/fengshuiEngine.js";
import LiqiWorkspace, { SCHOOL_CN } from "../platform/fengshui/LiqiWorkspace.jsx";
import { loadModuleAISnapshot, subscribeModuleAISnapshot } from "../platform/fengshui/moduleAiSnapshot.js";
import { saveMiscSnapshot } from "../ai/original/misc/save";
import { listTechniqueSnapshots, removeTechniqueSnapshot } from "../ai/techniqueSnapshots";
import { XQSelect } from "../components/xq-ui/XQSelect";
import { XQSegmentedControl } from "../components/xq-ui/XQSegmentedControl";
import { ResponsiveWorkbench } from "../components/workbench/ResponsiveWorkbench";
import { useCompactViewport } from "../pages/home/useCompactViewport";

/**
 * 风水 · 纳气盘法 / 八卦阳宅法画布 + 理气工作台（原版引擎接线）。
 *
 * 画布两法（纳气盘法 / 八卦阳宅法）由原版 `components/fengshui/fengshuiEngine.js`（1626 行，
 * 逐字随包：web/src/platform/fengshui/fengshuiEngine.js）驱动：户型图上传、房屋框选、门向/正北
 * 划线、标记放置、纳气评分/龙虎灶台/破局危害/移动盘太极、八卦 64 卦象（应期/排位/形神/四类象），
 * 全部为原版算法实算（金标见 web/tests/fengshui-engine-liqi-original-source-parity.test.ts）。
 * 其余十八理气派由原版 `LiqiWorkspace.js`（1487 行，逐字随包）承载：左栏参数 / 中栏 SVG 盘 /
 * 右栏断事，实时重算。
 *
 * 接线纪律（对齐原版 FengShuiMain）：
 * - 画布派与理气派互斥显示；两者都保持挂载（display:none 保活），切回不丢参数与标注；
 * - 未上传户型图 = 画布全控件禁用（原版 dis = !vm.imgLoaded），绝不在无底图上生成标记；
 * - 理气派缺参数由原版 compute 返回 available:false → 画「参数不足」卡（不臆造盘面）；
 * - AI 快照：画布起盘（房屋框完成）后注册 `fengshui.naqi-canvas` / `fengshui.bagua-canvas`；
 *   理气派真实快照经 moduleAiSnapshot shim 桥进 `fengshui.liqi-workspace`。无真实结果不注册。
 */

// ── 原版 FengShuiMain.js 的文字常量（逐字复制，金标比对见 parity 测试 meta.uiConstants）──
export const LIQI_SCHOOLS = ["bazhai", "xuankong", "sanhe", "jinsuo", "qiankun", "zibai", "fuxing", "jingyin", "dagua", "xingshi", "zeri",
  "liufa", "mingli", "luopan", "daxuankong", "shuilong", "huasha", "zhaiduan"];
export const MODE_OPTIONS = [
  { value: "naqi", label: "纳气盘法" },
  { value: "bagua", label: "八卦阳宅法" },
];
export const SCHOOL_GROUPS = [
  { label: "户型图阳宅（标注）", items: [
    { value: "naqi", label: "纳气盘法" },
    { value: "bagua", label: "八卦阳宅法" },
  ] },
  { label: "理气起盘（罗盘）", items: [
    { value: "bazhai", label: "八宅 · 大游年" },
    { value: "xuankong", label: "玄空飞星" },
    { value: "sanhe", label: "三合 · 十二长生水法" },
    { value: "jinsuo", label: "金锁玉关" },
    { value: "qiankun", label: "乾坤国宝" },
    { value: "zibai", label: "紫白飞星" },
    { value: "liufa", label: "玄空六法 · 谈养吾" },
    { value: "daxuankong", label: "大玄空 · 单盘挨星" },
  ] },
  { label: "罗盘 · 命理", items: [
    { value: "luopan", label: "综合罗经 · 三针分层" },
    { value: "mingli", label: "命理派 · 以命配宅" },
  ] },
  { label: "水法 · 翻卦", items: [
    { value: "shuilong", label: "水龙 · 平洋水法" },
    { value: "fuxing", label: "辅星水法 · 翻卦九星" },
    { value: "jingyin", label: "净阴净阳 · 纳甲水法" },
  ] },
  { label: "改造 · 化煞 · 宅断", items: [
    { value: "huasha", label: "改造化煞 · 形煞/气煞" },
    { value: "zhaiduan", label: "阳宅判断 · 三方合参" },
  ] },
  { label: "易卦 · 形势 · 择日", items: [
    { value: "dagua", label: "玄空大卦 · 六十四卦" },
    { value: "xingshi", label: "形势 · 龙穴砂水向" },
    { value: "zeri", label: "择日 · 年神/造命" },
  ] },
];
export const FILTERS = [
  { key: "all", label: "全部" },
  { key: "ok", label: "位置合适" },
  { key: "wind-bad", label: "气位冲突" },
  { key: "water-bad", label: "水位冲突" },
  { key: "unknown", label: "未定位" },
];
export const TIPS = [
  "楼门朝向以卫星地图为准，门内朝门外，记录真北角度。",
  "家门方向在户型图上画出，令两箭头平行后再判定。",
  "房屋主体以矩形为准，扩大范围导致空缺大于实体时不再扩大。",
  "盘心放在太极点，八方颜色与数字即可判断气位与水位。",
];
export const BAGUA_TIPS = [
  "先框选房屋（盘心＝整层正中／太极点），再填一个「正北方向」度数即可起盘。",
  "点左栏角色或格局，再到户型图上点对应位置，自动判卦，无需填表。",
  "成員以「在家中的名分」为准：有子女＝父/母，未婚长子女＝长子/长女，依兄姐婚况顺延。",
  "卦象、应期、升降、四类象吉凶都会自动在右侧「卦象」面板生成。",
];
export const MEMBER_RULE = "成員以在家中的「名分」定卦（传统八卦阳宅法）：① 有子女→父(乾)/母(坤)（含已婚之夫/妻、未婚生子、离婚有子）；② 未婚第一子/女→长子(震)/长女(巽)；③ 自己未婚、上有 1 个未婚兄/姐→次子(坎)/次女(离)；④ 上有 2 个未婚兄/姐→三子(艮)/三女(兑)；⑤ 兄姐婚嫁后排序顺延（如姐出嫁，次女升长女）；⑥ 子女多于三者「三个一组」循环对应 1·4 / 2·5 / 3·6（即第 4 子当长子、第 4 女当长女）。";
export const BAGUA_METHODS = [
  "取卦法：名在上（人在家名分之本命卦）× 位在下（卧房在整层正中·太极点所看的方位卦）→ 得一 64 卦，依此卦之卦象读断其人事吉凶。",
  "成員定義：有子女＝父(乾)/母(坤)；未婚第一子女＝长子(震)/长女(巽)；自己未婚、上有 1 未婚兄/姐＝次子(坎)/次女(离)，上有 2 个＝三子(艮)/三女(兑)；兄姐婚嫁后顺延。",
  "三个一组：子女多于三者按 1·4 / 2·5 / 3·6 循环对应——第 4 子当长子、第 4 女当长女，以此类推。",
  "四个儿子之源：夫命有二子、妻命有二子，合为四子，故子或貌似父、或貌似母（命理统计之经验）。",
  "成格逢三：3 天~3 月起效、3 月~3 年、最慢 6 年成格；凶宅多在第三年应灾（皆“三”字出头）。",
  "形神论：名＝位（同卦）主家和万事兴；居父母位者心态早熟（男居西北乾多晚婚）。",
  "排位升降：父1 母2 长子3 长女4 次子5 次女6 三子7 三女8——居较长位则升官发财/婚期提前，居较幼位则延后。",
  "四类象：厨房＝刀象（此卦家人易血光，宜调灶口避正向）；厕所＝浊气（此卦家人易气病/破财/口舌）；客厅＝客象（聚少离多）；卧房＝即宫位（在此排 64 卦）。",
  "缺角断法：缺角超过三分之一，则该卦位对应之家人待不住此宅（如西南缺→母待不住）；宜先补全为方正再从中心测向。",
  "一层一论断：只计睡人之层；一层有厨房、另层睡人无厨房，则只算睡人那层。",
  "方位特法：东南角(巽)宜嫁女、代表无婚之女将很快出嫁；西北角(乾)为夫妻一世之位，缺则难得丈夫助力；求子东往北主生男、东往南主生女；床位脚朝吉（延年）方利健康。",
  "三代同堂：长子娶媳后父母退位、住三子之位（天山遁/屯，退隐之象），以子女之耐心奉养父母即为孝。",
];
export const CENTER_OPTIONS = [
  { value: "house", label: "房屋中心" },
  { value: "door", label: "入户门" },
  { value: "custom", label: "自定义点" },
  { value: "marker", label: "选中标记" },
];
export const PERIOD_OPTIONS = [
  { value: "current", label: "1964-2044" },
  { value: "reversed", label: "2044-2124" },
];
export const TAG_LABEL: Record<string, string> = { auspicious: "吉", mild: "小吉", neutral: "中性", caution: "宜慎" };

const SETTINGS_KEY = "horosa.fengshui.settings.v1";

const loadSettings = (): { school: string; diskSkin: string } => {
  try {
    const raw = JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}");
    // 对齐原版 FengShuiMain（默认 school: 'naqi'）：首次进入即落在真实纳气盘工作台，
    // 不再先显示「未选择」空页或简化判词报告。用户已显式选过的流派仍优先。
    const school = typeof raw.school === "string" && raw.school ? raw.school : "naqi";
    const diskSkin = typeof raw.diskSkin === "string" && raw.diskSkin ? raw.diskSkin : "draw";
    return { school, diskSkin };
  } catch {
    return { school: "naqi", diskSkin: "draw" };
  }
};
const saveSettings = (patch: { school?: string; diskSkin?: string }) => {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ ...loadSettings(), ...patch }));
  } catch {
    /* 隐私模式忽略 */
  }
};

const LIQI_STYLE = [
  ".horosa-fengshui-liqi{display:flex;gap:10px;flex-wrap:wrap;align-items:flex-start;min-width:0;max-width:100%}",
  ".horosa-fengshui-liqi-params{flex:1 1 250px;min-width:0;max-width:100%}",
  ".horosa-fengshui-liqi-chart{flex:2 1 340px;min-width:0;max-width:100%;display:flex;flex-direction:column;align-items:center;overflow-x:auto}",
  ".horosa-fengshui-liqi-panel{flex:1 1 290px;min-width:0;max-width:100%}",
  ".horosa-fengshui-liqi-field{display:block;margin:5px 0;min-width:0}",
  ".horosa-fengshui-liqi-field>span{display:block;font-size:12px;color:#7c8595}",
  ".horosa-fengshui-liqi-field select,.horosa-fengshui-liqi-field input{max-width:100%}",
  ".horosa-fengshui-liqi-card{border:1px solid rgba(148,163,184,.35);border-radius:6px;padding:8px;margin:6px 0;max-width:100%}",
  ".horosa-fengshui-liqi-card-title{font-weight:600;margin-bottom:4px}",
  ".horosa-fengshui-liqi-note{font-size:12px;color:#7c8595}",
  ".horosa-fengshui-liqi svg{max-width:100%;height:auto}",
  "@media (max-width:640px){.horosa-fengshui-liqi{display:block}.horosa-fengshui-liqi-params,.horosa-fengshui-liqi-chart,.horosa-fengshui-liqi-panel{width:100%;min-width:0;max-height:none}}",
].join("\n");

type EngineLike = any;

export interface FengshuiEngineWorkspacePanelProps {
  /** 外部（风水页签/快捷坞）请求切换到某个真实流派；处理后回调清空请求。 */
  requestedSchool?: string | null;
  onRequestedSchoolDone?: () => void;
  /** 所在顶层页签是否可见；从隐藏页签切回时重算画布尺寸（移动端壳层 ResizeObserver 不一定派发）。 */
  active?: boolean;
  /** 外层工具条节点：风水页在非引擎页签下把流派切换塞进工具条，引擎页时交回面板渲染。 */
  workspaceSelector?: ReactNode;
}

export function FengshuiEngineWorkspacePanel({
  requestedSchool = null,
  onRequestedSchoolDone,
  active = true,
  workspaceSelector,
}: FengshuiEngineWorkspacePanelProps = {}): ReactNode {
  const initial = useMemo(loadSettings, []);
  const [school, setSchool] = useState<string>(initial.school);
  // 理气派保活：切到画布派时 LiqiWorkspace 以 display:none 保留参数（对齐原版 lastLiqiSchool）。
  const [lastLiqiSchool, setLastLiqiSchool] = useState<string | null>(
    LIQI_SCHOOLS.includes(initial.school) ? initial.school : null
  );
  // 画布保活：画布派第一次选中后，切到理气派也不卸载（引擎与标注保留）。
  const [canvasEverMounted, setCanvasEverMounted] = useState<boolean>(
    initial.school === "naqi" || initial.school === "bagua"
  );
  const [vm, setVm] = useState<any>(null);
  const [engineReady, setEngineReady] = useState(false);
  const [canvasSettingsOpen, setCanvasSettingsOpen] = useState(false);
  const [canvasDetailsOpen, setCanvasDetailsOpen] = useState(false);
  const [liqiZoomed, setLiqiZoomed] = useState(false);
  const phone = useCompactViewport("(max-width: 767px)");
  const narrowWorkbench = useCompactViewport("(max-width: 1023px)");
  const desktopWorkbench = !phone && !narrowWorkbench;

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const engineRef = useRef<EngineLike | null>(null);
  const pickingCenterRef = useRef(false);

  const isLiqi = LIQI_SCHOOLS.includes(school);
  const isCanvasSchool = school === "naqi" || school === "bagua";
  const isNaqi = (vm?.techMode ?? "naqi") !== "bagua";
  const schoolRef = useRef(school);
  schoolRef.current = school;

  const onSchoolChange = useCallback((value: string) => {
    pickingCenterRef.current = false;
    setSchool(value);
    saveSettings({ school: value });
    if (value === "naqi" || value === "bagua") {
      setCanvasEverMounted(true);
      engineRef.current?.setTechMode(value);
    } else if (LIQI_SCHOOLS.includes(value)) {
      setLastLiqiSchool(value);
    }
  }, []);

  // 外部快捷入口（风水页签/底部快捷坞）请求切到真实流派：只走既有 onSchoolChange，
  // 不伪造任何盘面；请求处理后立即回调清空，避免重复触发。
  useEffect(() => {
    if (!requestedSchool) return;
    if (requestedSchool === "naqi" || requestedSchool === "bagua" || LIQI_SCHOOLS.includes(requestedSchool)) {
      onSchoolChange(requestedSchool);
    }
    onRequestedSchoolDone?.();
  }, [requestedSchool, onSchoolChange, onRequestedSchoolDone]);

  // ── 引擎挂载（画布派第一次选中时；环境无 2D 画布则保持 fail-closed，不建引擎）──
  useEffect(() => {
    if (!canvasEverMounted) return undefined;
    const canvas = canvasRef.current;
    if (!canvas || engineRef.current) return undefined;
    let ctx: any = null;
    try { ctx = canvas.getContext("2d"); } catch { ctx = null; }
    if (!ctx) return undefined;
    const engine = new FengShuiEngine(canvas, { onChange: (next: any) => setVm(next) });
    engineRef.current = engine;
    // 移动端触屏：pointer 事件接线（仅转发到引擎既有鼠标状态机，不改算法）。
    const detachPointer = attachPointerInteraction(engine);
    // 恢复出来的流派是画布派时引擎要跟上（对齐原版 componentDidMount 的 setTechMode 恢复）。
    if (schoolRef.current === "bagua") engine.setTechMode("bagua");
    setEngineReady(true);
    const savedSkin = loadSettings().diskSkin;
    if (savedSkin !== "draw") engine.setDiskSkin(savedSkin);
    const host = canvas.parentElement;
    let observer: ResizeObserver | null = null;
    if (host && typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(() => engine.resize());
      observer.observe(host);
    }
    // 移动端视口/横竖屏变化：ResizeObserver 在部分 WebView 的视口档位切换时不一定派发，
    // window.resize 兜底重算画布宿主尺寸（只重算尺寸，不改算法）。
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
  }, [canvasEverMounted]);

  // ── 画布派/顶层页签重新可见时重算画布尺寸（对齐原版 componentDidUpdate 的切回 resize）──
  useEffect(() => {
    if (!isCanvasSchool || active === false) return undefined;
    const timer = setTimeout(() => engineRef.current?.resize(), 0);
    return () => clearTimeout(timer);
  }, [isCanvasSchool, active]);

  // ── 键盘：⌘Z/⌘Y/⇧⌘Z/Esc 只在画布派激活时响应（对齐原版 isCanvasActive）──
  useEffect(() => {
    if (!isCanvasSchool) return undefined;
    const onKeyDown = (e: KeyboardEvent) => {
      const engine = engineRef.current;
      if (engine) engine.handleKey(e);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isCanvasSchool]);

  // ── AI 快照：画布起盘（房屋框完成 = rect.active）后注册；换法/撤销回空则注销 ──
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine || !vm || !vm.rectActive) return undefined;
    const mode = vm.techMode === "bagua" ? "bagua" : "naqi";
    const id = mode === "bagua" ? "fengshui.bagua-canvas" : "fengshui.naqi-canvas";
    // 快照来源必须显式：画布派与理气派、三派、诸派各用独立 id，标题写明「来源 + 流派/模式」，
    // 不合并成跨流派结论，也不让同名 fengshui 模块互相覆盖。
    const title = mode === "bagua"
      ? "来源：风水画布（八卦阳宅法）· 本地引擎实算"
      : "来源：风水画布（纳气盘法）· 本地引擎实算";
    return registerAiSnapshot(id, () => ({ id, title, text: engine.buildAiSnapshotText() }));
  }, [vm, engineReady]);

  // ── AI 快照：理气派快照由原版 LiqiWorkspace 经 moduleAiSnapshot shim 写入，桥进注册表 ──
  useEffect(() => {
    let unregister: (() => void) | null = null;
    const apply = () => {
      const saved = loadModuleAISnapshot("fengshui");
      const content = saved && saved.content ? String(saved.content) : "";
      if (unregister) { unregister(); unregister = null; }
      if (content.trim()) {
        const schoolKey = (saved && saved.meta && (saved.meta as any).school) || "unknown";
        const schoolLabel = SCHOOL_CN[schoolKey] || schoolKey;
        // 持久化模块快照按「来源 + 流派」分键：不再写通用的 fengshui 键，
        // 避免理气派与其他风水快照同名互相覆盖；AI 上下文里每条都带明确来源/流派。
        // 同时清掉旧版通用键与其它流派残留，避免 AI 把过期/跨流派快照混读成当前结论。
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
          sourceLabel: `风水理气工作台 · ${schoolLabel}（本地理气引擎实算）`,
        });
        unregister = registerAiSnapshot("fengshui.liqi-workspace", () => ({
          id: "fengshui.liqi-workspace",
          title: `来源：风水理气工作台 · ${schoolLabel}（本地理气引擎实算）`,
          text: content,
        }));
      }
    };
    apply();
    const off = subscribeModuleAISnapshot((key: string) => { if (key === "fengshui") apply(); });
    return () => { if (typeof off === "function") off(); if (unregister) unregister(); };
  }, []);

  const geo = engineRef.current ? engineRef.current.buildNeijuGeoInput() : null;

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files && e.target.files[0];
    if (file && engineRef.current) engineRef.current.loadImageFile(file);
    e.target.value = "";
  };

  const dis = !vm?.imgLoaded;
  const engine = engineRef.current;
  const closeForStage = () => {
    pickingCenterRef.current = false;
    setCanvasSettingsOpen(false);
    setCanvasDetailsOpen(false);
  };
  const startCustomCenter = () => {
    if (!engine || !vm?.rectActive) return;
    engine.handleKey({ key: "Escape" });
    if (engine.panMode) engine.togglePan();
    pickingCenterRef.current = true;
    engine.setStatus("请点按画布设置自定义盘心。");
    engine.emit();
    setCanvasSettingsOpen(false);
  };

  const workspaceControls = <>
      <div className="sub-panel-banner">
        <h3>风水 · 纳气盘法 / 八卦阳宅法画布 + 理气工作台</h3>
        <p>
          画布两法由本地引擎实算：户型图框选、门向/正北、标记纳气评分（龙虎灶台/破局危害/移动盘）
          与八卦 64 卦象（应期/排位/形神/四类象）。其余十八派由本地理气引擎承载：左栏参数 / 中栏盘 / 右栏断事。
        </p>
      </div>
      <div className="horosa-pd-toolbar fengshui-engine-toolbar" style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center" }}>
        <div className="pd-tool-group fengshui-school-selector">
          <span className="pd-label">流派 / 画布</span>
          <XQSelect
            ariaLabel="风水画布与理气流派"
            value={school}
            groups={SCHOOL_GROUPS.map((g) => ({ header: g.label, options: g.items }))}
            onChange={(next) => onSchoolChange(String(next))}
          />
        </div>
        {isCanvasSchool && (
          <div className="fengshui-canvas-quick-actions">
            <ShadcnButton unstyled type="button" className="pd-btn" onClick={() => fileInputRef.current?.click()}>上传户型图</ShadcnButton>
            <ShadcnButton unstyled type="button" className="pd-btn" disabled={dis} onClick={() => { closeForStage(); engine?.startDrawRect(); }}>框选房屋</ShadcnButton>
            {isNaqi
              ? <ShadcnButton unstyled type="button" className="pd-btn" disabled={dis} onClick={() => { closeForStage(); engine?.startDrawDoor(); }}>在图上画入户门方向</ShadcnButton>
              : <ShadcnButton unstyled type="button" className="pd-btn" disabled={dis} onClick={() => { closeForStage(); engine?.startBaguaNorth(); }}>在图上画正北</ShadcnButton>}
            <ShadcnButton unstyled type="button" className="pd-btn" disabled={dis} onClick={() => { closeForStage(); engine?.startPlaceMarker(); }}>放置标记</ShadcnButton>
            <ShadcnButton unstyled type="button" className="pd-btn" disabled={!vm?.canUndo} onClick={() => engine?.undo()}>撤销</ShadcnButton>
            <ShadcnButton unstyled type="button" className="pd-btn" disabled={!vm?.canRedo} onClick={() => engine?.redo()}>重做</ShadcnButton>
            <ShadcnButton unstyled type="button" className="pd-btn" disabled={dis} onClick={() => engine?.exportPng()}>导出 PNG</ShadcnButton>
          </div>
        )}
        {isCanvasSchool && <span className="pd-label fengshui-canvas-status" role="status" aria-label="画布状态">{vm?.status || "请上传户型图开始。"}</span>}
        {isLiqi && (
          <span className="pd-label">理气起盘 · {SCHOOL_CN[school] || school} — 在{phone ? "参数面板" : "左栏"}设定坐向/元运即时排盘（无需户型图）</span>
        )}
        {workspaceSelector ? <div className="fengshui-secondary-toolbar">{workspaceSelector}</div> : null}
      </div>

  </>;

  return (
    <section className="technique-sub-panel fengshui-engine-workspace" aria-label="风水引擎画布与理气工作台" style={{ marginTop: 12 }}>
      <style>{LIQI_STYLE}</style>
      <ShadcnInput unstyled ref={fileInputRef} type="file" accept="image/*" style={{ display: "none" }} onChange={handleFile} aria-label="上传户型图文件（引擎工作台）" />
      {(!desktopWorkbench || (!isCanvasSchool && !isLiqi)) && workspaceControls}

      {!phone && isCanvasSchool && isNaqi && <NaqiRealtimeSummary vm={vm} />}

      {school === "" && (
        <p role="status" style={{ fontSize: 13, color: "#64748b" }}>
          选择「纳气盘法 / 八卦阳宅法」进入户型图画布；或选择任一理气派进入左参数 · 中盘 · 右断事工作区。
        </p>
      )}

      {canvasEverMounted && (
        <div
          data-testid="fengshui-canvas-body"
          style={isCanvasSchool ? { marginTop: 8 } : { display: "none" }}
        >
          <ResponsiveWorkbench
            desktopColumns="split" title="风水" className="horosa-fengshui-canvas-body-grid" overlayClassName="fengshui-liqi-mobile-overlay"
            preserveStage active={active && isCanvasSchool}
            settingsOpen={canvasSettingsOpen} onSettingsOpenChange={setCanvasSettingsOpen}
            detailsOpen={canvasDetailsOpen} onDetailsOpenChange={setCanvasDetailsOpen}
            settings={<div data-workbench-settings="" className="fengshui-canvas-settings">{desktopWorkbench && isCanvasSchool && workspaceControls}<div className="horosa-fengshui-canvas-left">{isNaqi
              ? <NaqiLeftPanel engine={engine} vm={vm} fileInputRef={fileInputRef} phone={phone} onStageAction={closeForStage} onPickCenter={startCustomCenter} />
              : <BaguaLeftPanel engine={engine} vm={vm} fileInputRef={fileInputRef} onStageAction={closeForStage} />}</div></div>}
            stage={<div className="horosa-fengshui-canvas-right"><CanvasStage engine={engine} vm={vm} canvasRef={canvasRef} isNaqi={isNaqi} phone={phone} pickingCenterRef={pickingCenterRef} /></div>}
            details={null}
            mobileDetails={isNaqi ? <NaqiJudgePanel engine={engine} vm={vm} onStageAction={closeForStage} /> : <BaguaPanel engine={engine} vm={vm} />}
          />
        </div>
      )}
      {phone && isCanvasSchool && isNaqi && <NaqiRealtimeSummary vm={vm} />}

      {lastLiqiSchool !== null && (
        <div style={isLiqi ? { marginTop: 8 } : { display: "none" }} data-testid="fengshui-liqi-workspace-host">
          <LiqiWorkspace school={isLiqi ? school : lastLiqiSchool} active={isLiqi && active} geo={geo}
            renderLayout={({ params, stage, details, available }: { params: ReactNode; stage: ReactNode; details: ReactNode; available: boolean }) => (
              <ResponsiveWorkbench desktopColumns="standard" title="风水" className="horosa-fengshui-liqi" overlayClassName="fengshui-liqi-mobile-overlay"
                preserveStage active={active && isLiqi}
                settings={desktopWorkbench ? <div data-workbench-settings="" className="fengshui-liqi-settings">{isLiqi && workspaceControls}{params}</div> : params}
                details={details} showDetails={available}
                stage={<div className="fengshui-liqi-stage">
                  {phone && <ShadcnButton unstyled type="button" className="pd-btn fengshui-liqi-zoom" aria-pressed={liqiZoomed}
                    onClick={() => setLiqiZoomed((zoomed) => !zoomed)}>{liqiZoomed ? "还原盘面" : "放大盘面"}</ShadcnButton>}
                  <div className="fengshui-liqi-chart-scroll" role="region" aria-label="理气盘面，可横向滚动" tabIndex={0} data-zoom={liqiZoomed}>{stage}</div>
                </div>}
              />
            )} />
        </div>
      )}
    </section>
  );
}

/* ─────────────────────────── 画布区（画布 / 判定 页签）─────────────────────────── */

function CanvasStage({ engine, vm, canvasRef, isNaqi, phone, pickingCenterRef }: {
  engine: EngineLike; vm: any; canvasRef: React.RefObject<HTMLCanvasElement | null>; isNaqi: boolean;
  phone: boolean; pickingCenterRef: React.RefObject<boolean>;
}) {
  const [tab, setTab] = useState<"canvas" | "analysis">("canvas");
  const [markerX, setMarkerX] = useState("");
  const [markerY, setMarkerY] = useState("");
  const dis = !vm?.imgLoaded;
  const imageWidth = Number(engine?.img?.naturalWidth || engine?.img?.width || 0);
  const imageHeight = Number(engine?.img?.naturalHeight || engine?.img?.height || 0);
  const markerPointValid = !dis && imageWidth > 0 && imageHeight > 0 && markerX.trim() !== "" && markerY.trim() !== "" &&
    Number.isFinite(Number(markerX)) && Number.isFinite(Number(markerY)) &&
    Number(markerX) >= 0 && Number(markerX) <= imageWidth && Number(markerY) >= 0 && Number(markerY) <= imageHeight;
  useEffect(() => { setMarkerX(""); setMarkerY(""); }, [engine?.img?.src]);
  return (
    <Tabs unstyled value={phone ? "canvas" : tab} onValueChange={(value) => { if (value === "canvas" || value === "analysis") setTab(value); }}>
      {!phone && <TabsList unstyled activateOnFocus aria-label="风水画布页签" style={{ display: "flex", gap: 6, marginBottom: 6, flexWrap: "wrap" }}>
        {/* 页签名带「原版」限定，避免与下方简化几何画布的「判定」混淆。 */}
        <TabsTrigger unstyled value="canvas">完整画布</TabsTrigger>
        <TabsTrigger unstyled value="analysis">
          {isNaqi ? "完整判定" : "完整卦象"}
        </TabsTrigger>
      </TabsList>}
      {/* 画布常驻挂载（对齐原版 FreezeSubTab 保活）：切到判定/卦象页签时 display:none，
          引擎的 mousedown/mousemove 监听与绘制目标 canvas 节点不因切页签而丢失。 */}
      <TabsContent unstyled keepMounted value="canvas" role={phone ? "region" : undefined} aria-label={phone ? "风水画布" : undefined}>
        <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap", marginBottom: 4 }}>
          <span style={{ fontSize: 12 }}>{isNaqi ? "气位（红） / 水位（蓝）" : "八卦阳宅 · 8 卦方位盘（盘心＝太极点）"}</span>
          <span style={{ flex: 1 }} />
          <ShadcnButton unstyled type="button" className="pd-btn" aria-pressed={!!vm?.panMode} disabled={dis} onClick={() => engine?.togglePan()}>平移</ShadcnButton>
          <ShadcnButton unstyled type="button" className="pd-btn" aria-pressed={!!vm?.snapEnabled} disabled={dis} onClick={() => engine?.toggleSnap()}>吸附</ShadcnButton>
          <ShadcnButton unstyled type="button" className="pd-btn" disabled={dis} onClick={() => engine?.zoomOut()}>−</ShadcnButton>
          <span style={{ fontSize: 12 }}>{vm?.zoomPct ?? 100}%</span>
          <ShadcnButton unstyled type="button" className="pd-btn" disabled={dis} onClick={() => engine?.zoomIn()}>＋</ShadcnButton>
          <ShadcnButton unstyled type="button" className="pd-btn" disabled={dis} onClick={() => engine?.resetView()}>重置视图</ShadcnButton>
        </div>
        <div className="horosa-fengshui-canvas-host">
          <canvas
            ref={canvasRef}
            aria-label="风水户型图画布"
            onPointerDownCapture={(event) => {
              if (!pickingCenterRef.current || !engine) return;
              event.preventDefault();
              event.stopPropagation();
              pickingCenterRef.current = false;
              engine._onMouseDown({ clientX: event.clientX, clientY: event.clientY, button: 0, shiftKey: true });
            }}
            style={{ display: "block", width: "100%", height: "100%", touchAction: "none" }}
          />
          {dis && (
            <div className="horosa-fengshui-canvas-hint">
              上传户型图后开始操作
            </div>
          )}
        </div>
        <form aria-label="完整画布坐标放置标记" style={{ display: "flex", alignItems: "end", flexWrap: "wrap", gap: 6, marginTop: 6 }}
          onSubmit={(event) => {
            event.preventDefault();
            if (!engine || !markerPointValid) return;
            // 与鼠标放置共用引擎的吸附、选中及撤销历史；先退出其他画布模式。
            engine.handleKey({ key: "Escape" });
            engine.addMarkerAt({ x: Number(markerX), y: Number(markerY) });
            if (vm?.techMode === "naqi" && vm?.markerType === "stove") {
              engine.startStoveFacing(engine.selectedMarkerId);
            } else {
              engine.setStatus("标记已按原图坐标放置。");
              engine.emit();
            }
            setMarkerX(""); setMarkerY("");
          }}>
          <span>{dis ? "上传户型图后输入原图坐标" : `原图左上角起（${imageWidth} × ${imageHeight} 像素）`}</span>
          <label>横向 <ShadcnInput type="number" min={0} max={imageWidth} step="any" aria-label="完整画布横向坐标" disabled={dis}
            value={markerX} onChange={(event) => setMarkerX(event.target.value)} style={{ width: 80 }} /></label>
          <label>纵向 <ShadcnInput type="number" min={0} max={imageHeight} step="any" aria-label="完整画布纵向坐标" disabled={dis}
            value={markerY} onChange={(event) => setMarkerY(event.target.value)} style={{ width: 80 }} /></label>
          <ShadcnButton unstyled type="submit" className="pd-btn" disabled={!markerPointValid}>按原图坐标放置</ShadcnButton>
          <span style={{ fontSize: 12 }}>启用吸附时按房屋框线对齐</span>
        </form>
      </TabsContent>
      {!phone && <TabsContent unstyled keepMounted value="analysis">{tab === "analysis" && (isNaqi ? <NaqiJudgePanel engine={engine} vm={vm} onStageAction={() => setTab("canvas")} /> : <BaguaPanel engine={engine} vm={vm} />)}</TabsContent>}
    </Tabs>
  );
}

/* ─────────────────────────── 纳气盘法 · 左栏 ─────────────────────────── */

function NaqiLeftPanel({ engine, vm, fileInputRef, phone, onStageAction, onPickCenter }: { engine: EngineLike; vm: any; fileInputRef: React.RefObject<HTMLInputElement | null>; phone: boolean; onStageAction: () => void; onPickCenter: () => void }) {
  const dis = !vm?.imgLoaded;
  return (
    <div>
      <Card title="图片与房屋">
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          <ShadcnButton unstyled type="button" className="pd-btn" onClick={() => fileInputRef.current?.click()}>上传户型图</ShadcnButton>
          <ShadcnButton unstyled type="button" className="pd-btn" disabled={dis} onClick={() => { engine?.startDrawRect(); onStageAction(); }}>框选房屋</ShadcnButton>
          <ShadcnButton unstyled type="button" className="pd-btn" disabled={dis} onClick={() => engine?.resetRect()}>重置</ShadcnButton>
        </div>
        <Field group label={`矩形旋转角度 ${vm?.rectRotation ?? 0}°`}>
          <Slider thumbLabel="矩形旋转角度" min={-45} max={45} step={0.5} disabled={dis} value={vm?.rectRotation ?? 0}
            onValueChange={value => engine?.setRectRotation(String(value))} />
        </Field>
      </Card>
      <Card title="角度与门向">
        <Field label="单元门真北角度 (0-360°)">
          <ShadcnInput unstyled type="number" min={0} max={360} step={0.1} placeholder="例如 58.5" disabled={dis}
            aria-label="单元门真北角度" value={vm?.unitAzimuth ?? ""} onChange={(e) => engine?.setUnitAngle(e.target.value)} />
        </Field>
        <Field label="入户门方向 (0-360°)">
          <ShadcnInput unstyled type="number" min={0} max={360} step={1} disabled={dis} aria-label="入户门方向"
            value={vm?.doorImageAngle ?? ""} onChange={(e) => engine?.setDoorAngle(e.target.value)} />
          <ShadcnButton unstyled type="button" className="pd-btn" disabled={dis} onClick={() => { engine?.startDrawDoor(); onStageAction(); }} style={{ marginTop: 4 }}>
            在图上画入户门方向
          </ShadcnButton>
        </Field>
        <div style={{ fontSize: 12, display: "flex", gap: 10, flexWrap: "wrap" }}>
          <span>单元门 <strong>{vm?.unitAngleText ?? "--"}</strong></span>
          <span>入户门 <strong>{vm?.doorAngleText ?? "--"}</strong></span>
          <span>盘旋转 <strong>{vm?.diskRotationText ?? "--"}</strong></span>
        </div>
        <DiskSkinField engine={engine} vm={vm} />
      </Card>
      <Card title="家具与设施标注">
        <Field label="选择标记类型">
          <ShadcnNativeSelect unstyled aria-label="标记类型" disabled={dis} value={vm?.markerType ?? MARKER_TYPES[0].id}
            onChange={(e) => engine?.setMarkerType(e.target.value)}>
            {MARKER_TYPES.map((t: any) => (
              <option key={t.id} value={t.id}>{`${t.label}（${t.category === "wind" ? "气" : t.category === "water" ? "水" : "观"}）`}</option>
            ))}
          </ShadcnNativeSelect>
        </Field>
        <div style={{ display: "flex", gap: 6 }}>
          <ShadcnButton unstyled type="button" className="pd-btn" disabled={dis} onClick={() => { engine?.startPlaceMarker(); onStageAction(); }}>放置标记</ShadcnButton>
          <ShadcnButton unstyled type="button" className="pd-btn" disabled={dis} onClick={() => engine?.clearMarkers()}>清空标记</ShadcnButton>
        </div>
        <div style={{ fontSize: 12, color: "#64748b" }}>点击画布放置，拖动可调整位置。</div>
      </Card>
      <DiskCard engine={engine} vm={vm} phone={phone} onPickCenter={onPickCenter} />
      <Card title="导出">
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          <ShadcnButton unstyled type="button" className="pd-btn" disabled={dis} onClick={() => engine?.exportPng()}>视图 PNG</ShadcnButton>
          <ShadcnButton unstyled type="button" className="pd-btn" disabled={dis} onClick={() => engine?.exportReportPng()}>报告 PNG</ShadcnButton>
          <ShadcnButton unstyled type="button" className="pd-btn" disabled={dis} onClick={() => engine?.exportReportPdf()}>报告 PDF</ShadcnButton>
        </div>
      </Card>
    </div>
  );
}

function DiskSkinField({ engine, vm }: { engine: EngineLike; vm: any }) {
  return (
    <Field label="盘面样式">
      <ShadcnNativeSelect unstyled aria-label="盘面样式" value={vm?.diskSkin ?? "draw"}
        onChange={(e) => { saveSettings({ diskSkin: e.target.value }); engine?.setDiskSkin(e.target.value); }}>
        {DISK_SKINS.map((s: any) => <option key={s.key} value={s.key}>{s.label}</option>)}
      </ShadcnNativeSelect>
    </Field>
  );
}

function DiskCard({ engine, vm, phone, onPickCenter }: { engine: EngineLike; vm: any; phone: boolean; onPickCenter: () => void }) {
  return (
    <Card title="纳气盘">
      <Field group label={`透明度 ${Math.round((vm?.globalAlpha ?? 0.3) * 100)}%`}>
        <Slider thumbLabel="盘透明度" min={0.2} max={0.95} step={0.05} value={vm?.globalAlpha ?? 0.3}
          onValueChange={value => engine?.setOpacity(String(value))} />
      </Field>
      <Field group label={`盘大小 ${Math.round((vm?.diskScale ?? 1) * 100)}%`}>
        <Slider thumbLabel="盘大小" min={1} max={1.6} step={0.05} value={vm?.diskScale ?? 1}
          onValueChange={value => engine?.setDiskScale(String(value))} />
      </Field>
      <Field label="盘中心位置" group>
        <Segmented ariaLabel="盘中心位置" value={vm?.diskCenterMode ?? "house"} options={CENTER_OPTIONS}
          onChange={(v) => engine?.setDiskCenterMode(v)} />
        {phone && vm?.diskCenterMode === "custom" && <ShadcnButton unstyled type="button" className="pd-btn" disabled={!vm?.rectActive} onClick={onPickCenter}>在画布设定盘心</ShadcnButton>}
        <div style={{ fontSize: 12, color: "#64748b" }}>{phone ? "选择自定义点后，在画布上点按设定。" : "自定义点：选「自定义」后按住 Shift 在画布点击设定。"}</div>
      </Field>
      <Field label="运期模式" group>
        <Segmented ariaLabel="运期模式" value={vm?.periodMode ?? "current"} options={PERIOD_OPTIONS}
          onChange={(v) => engine?.setPeriodMode(v)} />
        <div style={{ fontSize: 12, color: "#64748b" }}>2044 后风水位置反转：气位与水位互换。</div>
      </Field>
    </Card>
  );
}

/* ─────────────────────────── 八卦阳宅法 · 左栏 ─────────────────────────── */

function BaguaLeftPanel({ engine, vm, fileInputRef, onStageAction }: { engine: EngineLike; vm: any; fileInputRef: React.RefObject<HTMLInputElement | null>; onStageAction: () => void }) {
  const dis = !vm?.imgLoaded;
  const members = BAGUA_MARKER_TYPES.filter((t: any) => t.kind === "member");
  const features = BAGUA_MARKER_TYPES.filter((t: any) => t.kind === "feature");
  const chip = (t: any) => (
    <ShadcnButton unstyled
      key={t.id}
      type="button"
      aria-pressed={vm?.markerType === t.id}
      style={{ borderColor: t.color, fontWeight: vm?.markerType === t.id ? 700 : 400 }}
      className="pd-btn"
      disabled={dis}
      onClick={() => { engine?.setMarkerType(t.id); engine?.startPlaceMarker(); onStageAction(); }}
    >{t.label}</ShadcnButton>
  );
  return (
    <div>
      <Card title="户型图">
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          <ShadcnButton unstyled type="button" className="pd-btn" onClick={() => fileInputRef.current?.click()}>上传户型图</ShadcnButton>
          <ShadcnButton unstyled type="button" className="pd-btn" disabled={dis} onClick={() => { engine?.startDrawRect(); onStageAction(); }}>框选房屋</ShadcnButton>
          <ShadcnButton unstyled type="button" className="pd-btn" disabled={dis} onClick={() => engine?.resetRect()}>重置</ShadcnButton>
        </div>
        <Field label="正北方向 (0-360°)">
          <div style={{ display: "flex", gap: 6 }}>
            <ShadcnInput unstyled type="number" min={0} max={360} step={1} placeholder="例如 0 / 90" disabled={dis}
              aria-label="正北方向" value={vm?.baguaOrient ?? ""} onChange={(e) => engine?.setBaguaOrient(e.target.value)} />
            <ShadcnButton unstyled type="button" className="pd-btn" disabled={dis} onClick={() => { engine?.startBaguaNorth(); onStageAction(); }}>图上画</ShadcnButton>
          </div>
          <div style={{ fontSize: 12, color: "#64748b", marginTop: 4 }}>
            盘旋转 <strong>{vm?.diskRotationText ?? "--"}</strong>，盘心＝房屋正中（太极点）。
          </div>
        </Field>
      </Card>
      <Card title="成員">
        <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>{members.map(chip)}</div>
        <details style={{ marginTop: 6 }}>
          <summary style={{ cursor: "pointer", fontSize: 12 }}>定卦规则（成员以在家中的名分定卦）</summary>
          <p style={{ fontSize: 12, color: "#64748b" }}>{MEMBER_RULE}</p>
        </details>
      </Card>
      <Card title="四类象格局">
        <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>{features.map(chip)}</div>
        <div style={{ fontSize: 12, color: "#64748b", marginTop: 4 }}>点角色/格局，再到户型图上点对应位置即自动判卦。</div>
        <ShadcnButton unstyled type="button" className="pd-btn" style={{ marginTop: 6 }} disabled={dis} onClick={() => engine?.clearMarkers()}>清空本盘标记</ShadcnButton>
      </Card>
      <Card title="罗盘">
        <DiskSkinField engine={engine} vm={vm} />
        <div style={{ fontSize: 12, color: "#64748b", marginBottom: 8 }}>
          绘制盘＝引擎绘制；纳气罗盘 / 二十四山阳宅图＝透明底图叠加，可作底盘对位。
        </div>
        <Field group label={`透明度 ${Math.round((vm?.globalAlpha ?? 0.3) * 100)}%`}>
          <Slider thumbLabel="盘透明度" min={0.2} max={0.95} step={0.05} value={vm?.globalAlpha ?? 0.3}
            onValueChange={value => engine?.setOpacity(String(value))} />
        </Field>
        <Field group label={`盘大小 ${Math.round((vm?.diskScale ?? 1) * 100)}%`}>
          <Slider thumbLabel="盘大小" min={1} max={1.6} step={0.05} value={vm?.diskScale ?? 1}
            onValueChange={value => engine?.setDiskScale(String(value))} />
        </Field>
      </Card>
      <Card title="导出">
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          <ShadcnButton unstyled type="button" className="pd-btn" disabled={dis} onClick={() => engine?.exportPng()}>视图 PNG</ShadcnButton>
          <ShadcnButton unstyled type="button" className="pd-btn" disabled={dis} onClick={() => engine?.exportReportPng()}>报告 PNG</ShadcnButton>
          <ShadcnButton unstyled type="button" className="pd-btn" disabled={dis} onClick={() => engine?.exportReportPdf()}>报告 PDF</ShadcnButton>
        </div>
      </Card>
    </div>
  );
}

/* ─────────────────────────── 纳气盘法 · 真实判定前置 ─────────────────────────── */

/** 角度是否已设置（0° 是合法值，不能按 truthy 判断）。 */
function hasAngleValue(v: unknown): boolean {
  if (v === null || v === undefined || v === "") return false;
  const n = Number(v);
  return Number.isFinite(n);
}

interface NaqiPrerequisite {
  na: any;
  rectDone: boolean;
  markerCount: number;
  unitSet: boolean;
  doorSet: boolean;
  missing: string[];
  /** 真实评分/评级的前置：纳气盘（房屋框）+ 标记 + 门向（单元门/入户门两角）。 */
  ready: boolean;
}

/**
 * 纳气判定输入门槛（严禁以空盘默认 100 分/「吉」冒充真实结果）。
 * 原版 scoreNaqi 在零标记时恒为 100 分，因此必须由 UI 先确认输入齐全。
 */
function naqiPrerequisite(vm: any): NaqiPrerequisite {
  const na = vm?.naqi || null;
  const rectDone = !!vm?.rectActive;
  const markerCount = Array.isArray(na?.markers) ? na.markers.length : 0;
  const unitSet = hasAngleValue(vm?.unitAzimuth);
  const doorSet = hasAngleValue(vm?.doorImageAngle);
  const missing: string[] = [];
  if (!rectDone) missing.push("框选房屋（完成纳气盘）");
  if (markerCount === 0) missing.push("放置至少一个门窗灶水标记");
  if (!unitSet) missing.push("单元门真北角度");
  if (!doorSet) missing.push("入户门方向");
  return {
    na, rectDone, markerCount, unitSet, doorSet, missing,
    ready: rectDone && markerCount > 0 && unitSet && doorSet,
  };
}

function NaqiMissingCard({ prereq }: { prereq: NaqiPrerequisite }) {
  return (
    <div role="status" className="horosa-fs-naqi-missing" aria-label="纳气判定未取数">
      <strong>未取数：需要先完成纳气盘/门向</strong>
      <div>
        尚缺：{prereq.missing.length ? prereq.missing.join("、") : "—"}。
      </div>
      <div className="horosa-fs-naqi-missing-note">
        输入未齐前不显示吉凶评分与通用判词；请上传户型图 → 框选房屋 → 设置单元门真北角度与入户门方向 → 放置标记。
      </div>
    </div>
  );
}

function NaqiScoreRing({ score, grade, size = 84 }: { score: number; grade: string; size?: number }) {
  const deg = Math.max(0, Math.min(360, Math.round(Number(score) * 3.6)));
  const color = grade === "吉" ? "#b88a3e" : grade === "平" ? "#1497a8" : "#cf1322";
  return (
    <div aria-label="吉凶评分环"
      style={{
        width: size, height: size, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center",
        background: `conic-gradient(${color} ${deg}deg, rgba(148,163,184,.25) 0deg)`,
        flex: "0 0 auto",
      }}>
      <div style={{
        width: size - 20, height: size - 20, borderRadius: "50%", background: "var(--surface, #fff)",
        display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
      }}>
        <strong>{score}</strong><span style={{ fontSize: 12 }}>{grade}</span>
      </div>
    </div>
  );
}

/** 首屏实时判定条：有真实输入才显示评分/评级；否则明确「未取数」，绝不显示默认 100 分。 */
function NaqiRealtimeSummary({ vm }: { vm: any }) {
  const prereq = naqiPrerequisite(vm);
  if (!prereq.ready || !prereq.na) {
    return (
      <div className="horosa-fs-naqi-summary is-missing">
        <NaqiMissingCard prereq={prereq} />
      </div>
    );
  }
  const na = prereq.na;
  return (
    <div className="horosa-fs-naqi-summary" role="status" aria-label="纳气盘实时判定">
      <NaqiScoreRing score={na.score} grade={na.grade} />
      <div className="horosa-fs-naqi-summary-text">
        <strong>吉凶评级：{na.grade} · {na.score} 分</strong>
        <span className="horosa-fs-naqi-source">来源：本地 naqiRules.scoreNaqi / gradeOf 实算</span>
        {na.dragonTiger ? (
          <div><b>龙虎灶台 · {na.dragonTiger.pattern}</b>：{na.dragonTiger.text}</div>
        ) : na.dragonTigerHint ? (
          <div><b>龙虎灶台</b>：{na.dragonTigerHint}</div>
        ) : (
          <div>{vm?.summary || "已按当前标记实算；放置门窗灶水标记后自动评分。"}</div>
        )}
        {na.houseHarms && na.houseHarms.length ? (
          <div className="horosa-fs-naqi-harm">破局危害 {na.houseHarms.length} 项：{na.houseHarms.map((h: any) => h.label).join("、")}</div>
        ) : null}
      </div>
    </div>
  );
}

/* ─────────────────────────── 纳气盘法 · 判定（对齐原版 renderJudgePanel）─────────────────────────── */

function NaqiJudgePanel({ engine, vm, onStageAction }: { engine: EngineLike; vm: any; onStageAction?: () => void }) {
  const prereq = naqiPrerequisite(vm);
  const na = prereq.na;
  if (!na) {
    return <div role="status" className="horosa-fs-naqi-missing">未取数：需要先完成纳气盘/门向（当前尚未建立判定模型）。</div>;
  }
  const filter = vm?.currentFilter ?? "all";
  const filtered = (na.markers || []).filter((m: any) => {
    if (filter === "all") return true;
    if (filter === "unknown") return !m.sector;
    if (filter === "ok") return m.ok;
    if (filter === "wind-bad") return m.category === "wind" && m.sector && !m.ok;
    if (filter === "water-bad") return m.category === "water" && m.sector && !m.ok;
    return true;
  });
  return (
    <div aria-label="纳气盘判定">
      {prereq.ready ? (
        <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
          <NaqiScoreRing score={na.score} grade={na.grade} />
          {na.dragonTiger ? (
            <div style={{ flex: 1, minWidth: 200 }}>
              <strong>龙虎灶台 · {na.dragonTiger.pattern}</strong>
              <div style={{ fontSize: 12 }}>{na.dragonTiger.text}</div>
            </div>
          ) : (
            <div style={{ flex: 1, minWidth: 200 }}>
              <strong>{na.dragonTigerHint ? "龙虎灶台" : "综合判定"}</strong>
              <div style={{ fontSize: 12 }}>{na.dragonTigerHint || vm?.summary || "已按当前标记实算。"}</div>
            </div>
          )}
        </div>
      ) : (
        <NaqiMissingCard prereq={prereq} />
      )}
      <div style={{ display: "flex", gap: 4, flexWrap: "wrap", margin: "8px 0" }}>
        {FILTERS.map((f) => (
          <ShadcnButton unstyled type="button" className="pd-btn" key={f.key} aria-pressed={filter === f.key}
            onClick={() => engine?.setFilter(f.key)}>{f.label}</ShadcnButton>
        ))}
      </div>
      <div aria-label="标记判定列表">
        {(na.markers || []).length === 0 ? (
          <div style={{ fontSize: 13, color: "#64748b" }}>暂无标记，请先放置。</div>
        ) : filtered.length === 0 ? (
          <div style={{ fontSize: 13, color: "#64748b" }}>当前筛选无结果</div>
        ) : filtered.map((m: any) => (
          <div key={m.id} style={{ borderTop: "1px solid rgba(148,163,184,.25)", padding: "4px 0" }}>
            <ShadcnButton unstyled type="button" className="fengshui-marker-select" aria-label={`选择标记 ${m.label}（${m.id}）`} aria-pressed={vm?.selectedMarkerId === m.id}
              style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap", cursor: "pointer", border: 0, padding: 0, background: "transparent", color: "inherit", textAlign: "left" }}
              onClick={() => engine?.selectMarker(m.id)}>
              <span style={{ width: 10, height: 10, borderRadius: "50%", background: m.color, display: "inline-block" }} />
              <span>{m.label}{m.kitchen ? "（厨房·龙虎）" : ""}</span>
              <span style={{ fontSize: 12, color: "#64748b" }}>
                {m.sector ? `${m.sector.name} · ${m.actual === "wind" ? "气位" : "水位"}` : (m.center ? "中宫 · 盘心不计" : "未定位")}
              </span>
              <span style={{ fontSize: 12 }}>{m.center ? "不计" : m.category === "neutral" ? "观察" : m.kitchen ? "厨房" : m.ok ? "合适" : "冲突"}</span>
            </ShadcnButton>
            {m.harm ? <div style={{ fontSize: 12, color: "#cf1322" }}>危害：{m.harm.affect}</div> : null}
            <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
              {m.type === "stove" ? (
                <ShadcnButton unstyled type="button" className="pd-btn" onClick={() => { engine?.startStoveFacing(m.id); onStageAction?.(); }}>
                  画灶口朝向{m.facingAngle != null ? " ✓" : ""}
                </ShadcnButton>
              ) : null}
              {["bed", "desk", "sofa"].includes(m.type) ? (
                <ShadcnButton unstyled type="button" className="pd-btn" onClick={() => { engine?.setDiskCenterMode("marker"); engine?.selectMarker(m.id); }}>
                  以此为盘心
                </ShadcnButton>
              ) : null}
              <ShadcnButton unstyled type="button" className="pd-btn" onClick={() => engine?.deleteMarker(m.id)}>删除</ShadcnButton>
            </div>
          </div>
        ))}
      </div>
      {na.houseHarms && na.houseHarms.length ? (
        <div style={{ marginTop: 8 }}>
          <strong>破局危害</strong>
          {na.houseHarms.map((h: any, i: number) => <div key={`hh${i}`} style={{ fontSize: 12, color: "#cf1322" }}>{h.label}：{h.affect}</div>)}
        </div>
      ) : null}
      {na.probe ? (
        <div style={{ marginTop: 8 }} aria-label="移动盘">
          <strong>移动盘 · {na.probe.centerLabel}为太极</strong>
          {na.probe.items.map((it: any, i: number) => (
            <div key={i} style={{ fontSize: 12 }}>{it.label} 在 {it.sectorName}{it.windOrWater ? (it.windOrWater === "wind" ? " · 气位" : " · 水位") : ""}</div>
          ))}
        </div>
      ) : null}
      {na.remedies && na.remedies.length ? (
        <details style={{ marginTop: 8 }}>
          <summary style={{ cursor: "pointer", fontSize: 13 }}>缓解建议</summary>
          <ul style={{ fontSize: 12 }}>
            {na.remedies.flatMap((r: any) => r.items).map((t: string, i: number) => <li key={i}>{t}</li>)}
          </ul>
        </details>
      ) : null}
      <details style={{ marginTop: 8 }}>
        <summary style={{ cursor: "pointer", fontSize: 13 }}>使用要点</summary>
        <ul style={{ fontSize: 12 }}>{TIPS.map((t, i) => <li key={i}>{t}</li>)}</ul>
      </details>
    </div>
  );
}

/* ─────────────────────────── 八卦阳宅法 · 卦象（对齐原版 renderBaguaPanel）─────────────────────────── */

function BaguaPanel({ engine, vm }: { engine: EngineLike; vm: any }) {
  const bg = vm?.bagua || { members: [], features: [] };
  const hasAny = (bg.members && bg.members.length) || (bg.features && bg.features.length);
  const tips = (
    <details style={{ marginBottom: 6 }}>
      <summary style={{ cursor: "pointer", fontSize: 13 }}>怎么用（傻瓜式三步）</summary>
      <ul style={{ fontSize: 12 }}>{BAGUA_TIPS.map((t, i) => <li key={i}>{t}</li>)}</ul>
    </details>
  );
  if (!hasAny) {
    return (
      <div>
        {tips}
        <div style={{ fontSize: 13, color: "#64748b" }}>上传户型图 → 设正北 → 点左栏角色/格局并在图上标注</div>
      </div>
    );
  }
  return (
    <div aria-label="八卦阳宅卦象">
      {tips}
      {bg.members && bg.members.length ? <div style={{ fontWeight: 600 }}>成員卦象</div> : null}
      {(bg.members || []).map((m: any) => {
        if (!m.roomGua || !m.hex) {
          return (
            <div key={m.id} style={{ borderTop: "1px solid rgba(148,163,184,.25)", padding: "4px 0" }}>
              <ShadcnButton unstyled type="button" aria-label={`选择标记 ${m.role}（${m.id}）`} aria-pressed={vm?.selectedMarkerId === m.id}
                onClick={() => engine?.selectMarker(m.id)} style={{ border: 0, padding: 0, background: "transparent", color: "inherit" }}><strong>{m.role}</strong></ShadcnButton>（{m.benmingGua}）<span style={{ fontSize: 12, color: "#64748b" }}> 待定位</span>
              <div style={{ fontSize: 12 }}>该标记未落在盘内，请拖动到房间位置。</div>
              <ShadcnButton unstyled type="button" className="pd-btn" onClick={() => engine?.deleteMarker(m.id)}>删除</ShadcnButton>
            </div>
          );
        }
        const t = m.text || {};
        const tag = (m.meta && m.meta.tag) || "neutral";
        return (
          <div key={m.id} style={{ borderTop: "1px solid rgba(148,163,184,.25)", padding: "4px 0" }}>
            <div>
              <ShadcnButton unstyled type="button" aria-label={`选择标记 ${m.role}（${m.id}）`} aria-pressed={vm?.selectedMarkerId === m.id}
                onClick={() => engine?.selectMarker(m.id)} style={{ border: 0, padding: 0, background: "transparent", color: "inherit" }}><strong>{m.role}</strong></ShadcnButton> · 居{m.roomDir} · {m.hex.name}
              <span style={{ fontSize: 12, marginLeft: 6 }}>{TAG_LABEL[tag] || tag}</span>
            </div>
            <div style={{ fontSize: 12 }}>名（形）{m.benmingGua}（{m.role}） ／ 位（神）{m.roomGua}（{m.roomDir}）</div>
            <div style={{ fontSize: 12, display: "flex", gap: 8, flexWrap: "wrap" }}>
              {m.timing ? <span>应期 {m.timing.window}</span> : null}
              {m.rankShift && m.rankShift.dir !== "平" ? <span>{m.rankShift.dir} {m.rankShift.years} 年</span> : null}
              {m.shenxing && m.shenxing.same ? <span>名位相同·家和</span> : null}
            </div>
            {t.xiang ? <div style={{ fontSize: 12 }}><b>象意</b>{t.xiang}</div> : null}
            {t.marriage ? <div style={{ fontSize: 12 }}><b>婚姻</b>{t.marriage}</div> : null}
            {t.career ? <div style={{ fontSize: 12 }}><b>事业</b>{t.career}</div> : null}
            {t.health ? <div style={{ fontSize: 12 }}><b>健康</b>{t.health}</div> : null}
            {t.advice ? <div style={{ fontSize: 12 }}><b>改运</b>{t.advice}</div> : null}
            <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
              <span style={{ fontSize: 12, color: "#64748b" }}>{t.footer || "需合命盘综合参看。"}</span>
              <ShadcnButton unstyled type="button" className="pd-btn" onClick={() => engine?.deleteMarker(m.id)}>删除</ShadcnButton>
            </div>
          </div>
        );
      })}
      {bg.features && bg.features.length ? <div style={{ fontWeight: 600, marginTop: 6 }}>四类象格局</div> : null}
      {(bg.features || []).map((f: any) => (
        <div key={f.id} style={{ borderTop: "1px solid rgba(148,163,184,.25)", padding: "4px 0" }}>
          <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
            <span style={{ width: 10, height: 10, borderRadius: "50%", background: f.color, display: "inline-block" }} />
            <ShadcnButton unstyled type="button" aria-label={`选择标记 ${f.label}（${f.id}）`} aria-pressed={vm?.selectedMarkerId === f.id}
              onClick={() => engine?.selectMarker(f.id)} style={{ border: 0, padding: 0, background: "transparent", color: "inherit" }}>{f.label}</ShadcnButton>
            <span style={{ fontSize: 12, color: "#64748b" }}>{f.gua ? `${f.roomDir}（${f.gua}）· ${f.family}` : "未定位"}</span>
            <ShadcnButton unstyled type="button" className="pd-btn" onClick={() => engine?.deleteMarker(f.id)}>删除</ShadcnButton>
          </div>
          <div style={{ fontSize: 12 }}>{f.judge ? f.judge.text : "该标记未落在盘内，请拖动到对应位置。"}</div>
        </div>
      ))}
      <details style={{ marginTop: 6 }}>
        <summary style={{ cursor: "pointer", fontSize: 13 }}>判定方法与特例（传统八卦阳宅法）</summary>
        <ul style={{ fontSize: 12 }}>{BAGUA_METHODS.map((t, i) => <li key={i}>{t}</li>)}</ul>
      </details>
    </div>
  );
}

/* ─────────────────────────── 小组件 ─────────────────────────── */

function Card({ title, children }: { title: string; children: ReactNode }) {
  return <SharedCard size="sm" className={`${INFO_CARD} mb-2`}><SectionHeader title={title} />{children}</SharedCard>;
}

function Field({ label, children, group = false }: { label: string; children: ReactNode; group?: boolean }) {
  const id = useId();
  if (group) return <fieldset className="xy-field"><legend className="xy-field-label">{label}</legend>{children}</fieldset>;
  return <FieldRow label={label} htmlFor={id} wrapControl>{children}</FieldRow>;
}

function Segmented({ ariaLabel, value, options, onChange }: {
  ariaLabel: string; value: string; options: Array<{ value: string; label: string }>; onChange: (v: string) => void;
}) {
  return (
    <XQSegmentedControl ariaLabel={ariaLabel} value={value} options={options.map((option) => ({ ...option, ariaLabel: option.label }))} onChange={onChange} />
  );
}

export default FengshuiEngineWorkspacePanel;
