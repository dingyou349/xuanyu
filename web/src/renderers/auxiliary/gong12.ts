/**
 * 辅助菜单 · 十二串宫：调用本机 Rust 原版移植实现。
 *
 * 原版是服务端 Java（`CommController./common/gong12` 与 `/common/gong12gods` →
 * `Gong12Helper`，读 gong12.json / gong12Su.json 两张原版表）。移动端把这两个端点
 * 原样搬到 Rust（`src-tauri/src/auxiliary_gong12.rs`），金标由真实 JDK 执行**未改动**的
 * 原版 Java 代码导出（`test-data/gong12-oracle.json`）；本文件只做传输与类型，不含算法。
 *
 * 网页端经 /predict/native 调用同一 Rust 实现；服务不可达时如实报错，不做近似或示意表。
 */
import { invokeUniversalBackendRpc } from "../../platform/tauriBridge";

export interface Gong12God {
  /** 宫位地支 */
  zhi: string;
  /** 该宫神煞（原版三枚） */
  gods: string[];
  /** 该宫星曜 */
  star: string;
  /** 该宫卦位（卦-五行-方位） */
  gua: string;
}

/** 金镖门十二串宫星 */
export interface Gong12Star {
  name: string;
  event: string;
}

/** 苏国圣十二串宫星 */
export interface Gong12StarSu extends Gong12Star {
  mind: string;
}

export interface Gong12QueryResult {
  /** 干支归一后的基点地支 */
  basis: string;
  /** 十干串宫（甲..癸） */
  干: Gong12Star[];
  /** 十二支串宫（子..亥） */
  支: Gong12Star[];
  /** 十干苏国圣串宫 */
  干苏: Gong12StarSu[];
  /** 十二支苏国圣串宫 */
  支苏: Gong12StarSu[];
}

export interface Gong12Catalog {
  stars: Gong12Star[];
  starSu: Gong12StarSu[];
  starTypeSu: Record<string, string>;
  gods: Gong12God[];
  ganTongZi: Record<string, string>;
}

/** 原版 CuanGong12Query 的「太岁基点」候选：十二支 + 十干。 */
export const GONG12_INPUTS: string[] = [
  ...Array.from("子丑寅卯辰巳午未申酉戌亥"),
  ...Array.from("甲乙丙丁戊己庚辛壬癸"),
];

interface Gong12CatalogRpcResponse {
  ResultCode?: number;
  Result?: Partial<Gong12Catalog> | null;
}

interface Gong12QueryRpcResponse {
  ResultCode?: number;
  Result?: { gong12?: Gong12QueryResult | null } | null;
}

/** 原版 `/common/gong12gods`：说明页所需的星表、星类与宫位表。 */
export async function fetchGong12Catalog(): Promise<Gong12Catalog> {
  const res = await invokeUniversalBackendRpc<Gong12CatalogRpcResponse>("common/gong12gods", {});
  if (!res || res.ResultCode !== 0 || !res.Result) {
    throw new Error("十二串宫表读取暂未完成，请稍后重试");
  }
  const r = res.Result;
  return {
    stars: r.stars || [],
    starSu: r.starSu || [],
    starTypeSu: r.starTypeSu || {},
    gods: r.gods || [],
    ganTongZi: r.ganTongZi || {},
  };
}

/** 原版 `/common/gong12`：以干或支为基点查四列串宫。 */
export async function fetchGong12Query(gz: string): Promise<Gong12QueryResult> {
  const res = await invokeUniversalBackendRpc<Gong12QueryRpcResponse>("common/gong12", { 干支: gz });
  if (!res || res.ResultCode !== 0 || !res.Result?.gong12) {
    throw new Error(`十二串宫查询暂未完成（基点 ${gz}）`);
  }
  return res.Result.gong12;
}
