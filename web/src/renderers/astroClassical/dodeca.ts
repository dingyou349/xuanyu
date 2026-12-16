/**
 * 十二分度（Dodecatemoria / 12th-parts）纯函数 —— 逐字移植自星阙原版
 * `astrostudyui/src/components/astro/AstroDodeca.js`（座内度数 ×12 自座首前进）。
 *
 * 原版路径: components/astro/AstroDodeca.js（sha256 见 fixture astro-classical-original-source-oracle.json）
 * 三个函数体与原版逐字一致；金标（dodecaLon / signOf 全周样例）由生成脚本从原版文件逐字提取执行冻结，
 * 见 web/tests/astro-classical-golden.test.tsx。
 * 行构建（DODECA_BODY_IDS / buildDodecaRows）逐字搬自原组件 render 内联逻辑，字段名不变。
 *
 * 口径一致性：与移动端既有「十二分盘」派生图（Rust web/src-tauri/src/western_six_techniques.rs
 * dodecatemoria 支）同式——
 *   sg*30 + (d*12) ≡ ((sg + floor(d/2.5)) % 12)*30 + (d*12) % 30（sg=floor(λ/30), d=λ%30），
 * 即同为「座内度数 ×12 自座首前进」。本模块按原版 JS 逐字实现，不另立第二口径。
 */

// eslint-disable-next-line @typescript-eslint/no-var-requires
import { SIGN_ORDER } from "./signs.js";

function norm360(x: number): number { return ((x % 360) + 360) % 360; }
function dodecaLon(lon: number): number { const L = norm360(lon); return norm360(Math.floor(L / 30) * 30 + (L % 30) * 12); }
function signOf(lon: number): string { return SIGN_ORDER[Math.floor(norm360(lon) / 30)]; }

export {  dodecaLon, signOf };

const DODECA_BODY_IDS = ["Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune", "Pluto", "North Node", "Pars Fortuna", "Asc", "MC"];

export interface DodecaRow {
  id: string;
  natalSign: string;
  natalSignlon: number;
  sign: string;
  signlon: number;
  sign2: string;
  signlon2: number;
}

export interface DodecaChartBody {
  id?: string;
  lon?: number | null;
  sign?: string;
  signlon?: number | null;
}

export interface DodecaChartInput {
  objects?: DodecaChartBody[];
  angles?: DodecaChartBody[];
}

/**
 * 取真实本命盘对象（chart.objects + chart.angles）逐星体算十二分度行。
 * 缺 lon 的星体不产出行（不补造）；无 chart.objects/angles 时返回 []。
 */
export function buildDodecaRows(chart: DodecaChartInput | null | undefined): DodecaRow[] {
  if (!chart) return [];
  const byId: Record<string, DodecaChartBody> = {};
  (chart.objects || []).forEach((o) => { if (o && o.id) byId[o.id] = o; });
  (chart.angles || []).forEach((a) => { if (a && a.id) byId[a.id] = a; });
  const rows: DodecaRow[] = [];
  DODECA_BODY_IDS.forEach((id) => {
    const o = byId[id];
    if (!o || o.lon == null) return;
    const dl = dodecaLon(o.lon);
    const dl2 = dodecaLon(dl);   // 十二分度之十二分度(双重×12);古典用于区分近乎相同的两盘
    rows.push({
      id,
      natalSign: o.sign ? String(o.sign).toLowerCase() : signOf(o.lon),
      natalSignlon: o.signlon != null ? o.signlon : (norm360(o.lon) % 30),
      sign: signOf(dl),
      signlon: dl % 30,
      sign2: signOf(dl2),
      signlon2: dl2 % 30,
    });
  });
  return rows;
}
