import {existsSync, readFileSync, readdirSync} from "node:fs";
import {join, resolve} from "node:path";
import {describe, expect, it} from "vitest";
import {contractMansionSystemLabel} from "../src/renderers/qizheng/qizhengConstants";
import {computeSanshiUnited} from "../src/platform/sanshi/compute";

/**
 * E4a 渲染层降级文案防回潮（docs/parity/2026-10-23-renderer-degrade-cleanup.md）。
 * 只读源码巡检，锁定三件事：
 *  1. 死路径 calcBridge / CalculationGateway 已删除，真实计算仍走 api.ts 的 /charts/calculate；
 *  2. ModuleResults 不再保留被 ResultPanel 提前排除的 india 死分支；
 *  3. 七政 / india 的「原生调用失败」一律报「取数失败」并带端点，缺输入前提才报「未取数」。
 */
const src = resolve(process.cwd(), "src");
const source = (relative: string): string => readFileSync(join(src, relative), "utf8");
function sourcesUnder(relativeDir: string): string[] {
  const root = join(src, relativeDir);
  const out: string[] = [];
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir, {withFileTypes: true})) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (/\.(ts|tsx)$/.test(entry.name)) out.push(readFileSync(full, "utf8"));
    }
  };
  walk(root);
  return out;
}

describe("渲染层降级文案（E4a 防回潮）", () => {
  it("calcBridge / CalculationGateway 死路径已移除，真实链路仍是 /charts/calculate", () => {
    expect(existsSync(join(src, "platform/calcBridge.ts"))).toBe(false);
    expect(existsSync(join(src, "runtime/CalculationGateway.ts"))).toBe(false);
    expect(source("hooks/useTechniqueCalculation.ts")).toContain('publicApi<Chart>("/charts/calculate"');
    expect(source("api.ts")).toMatch(/const base = configured\.replace\(\/\\\/\$\/, ""\) \+ "\/api\/v1"/);
  });

  it("ModuleResults 不再保留被 ResultPanel 提前排除的 india 死分支", () => {
    const text = source("ModuleResults.tsx");
    expect(text).not.toContain('chart.kind === "india"');
    expect(text).not.toContain("renderers/vedic/VedicStudio");
    expect(source("ResultPanel.tsx")).toContain('chart.kind !== "india"');
    expect(source("renderers/vedic/VedicStudio.tsx")).toContain("export const VedicStudio");
  });

  it("七政原生接口失败一律报「取数失败」并保留端点，不再冒充「未取数」", () => {
    const rpc = source("renderers/qizheng/qizhengElectionRpc.ts");
    expect(rpc).not.toContain("未取数：七政原生接口");
    expect(rpc).toContain("取数失败：七政原生接口 ${endpoint}");
    const panels = ["QiZhengElectionDynamicPanel.tsx", "QiZhengElectionSnapshotPanel.tsx"]
      .map((file) => source(`renderers/qizheng/${file}`))
      .join("\n");
    expect(panels).not.toMatch(/未取数：原生(扫描|逐叶|判据)/);
    expect(panels).toContain("取数失败：");
  });

  it("七政含糊措辞「未接线（未取数）」与裸「未取数。」清零，诚实缺省仍保留", () => {
    const joined = sourcesUnder("renderers/qizheng").join("\n");
    expect(joined).not.toContain("未接线（未取数）");
    expect(joined).not.toContain(">未取数。<");
    // 拣星盘后端未返回动星时仍如实标注未取数（不绘夹具六星）
    expect(joined).toContain("择日动星：未取数");
    // 旧契约只有今制/古制；恒星制不能回退到任一契约系统。
    // 面板的未取数与完整盘宿表行为由 qizheng-mansion-transit-pan 等测试覆盖。
    expect(contractMansionSystemLabel(2)).toBe("今制");
    expect(contractMansionSystemLabel(3)).toBe("古制");
    expect(contractMansionSystemLabel(4)).toBeNull();
  });

  it("india/* 原生调用失败用「取数失败」，缺输入前提仍用「未取数：缺 …」", () => {
    const joined = sourcesUnder("renderers/vedic").join("\n");
    expect(joined).not.toContain("未取数：原生端点 india/");
    expect(joined).toMatch(/取数失败：原生端点 india\/(tajaka|prashna)/);
    expect(joined).toMatch(/未取数：(缺|应期打分需)/);
  });
});
describe("E4a 第二批：三分法唯一出口 + 死文案防回潮", () => {
  it("degradeCopy 是唯一文案出口，三个标签口径固定", () => {
    expect(existsSync(join(src, "renderers/degradeCopy.ts"))).toBe(true);
    const dc = source("renderers/degradeCopy.ts");
    for (const label of ["未取数", "取数失败", "该功能本版未提供"]) expect(dc).toContain(label);
    for (const fn of ["export function notFetched", "export function notProvided", "export function fetchFailed"]) {
      expect(dc).toContain(fn);
    }
    // 取数失败一律带真实原因，不再有「未取数：<error>」的错配
    const joined = sourcesUnder("renderers").join("\n");
    for (const stale of ["未取数：${liveNotice}", "未取数：${notice}", "未取数：${serverNotice}",
      "未取数：${probe.error}", "未取数：${state.error}", "未取数：${row.error}",
      "经文未取数：${slot.error}", "未取数：天象盘取数失败"]) {
      expect(joined).not.toContain(stale);
    }
  });

  it("QizhengZeriPanel 不再用 nativeOk 常量伪造「需后端」门槛", () => {
    const zeri = source("renderers/zeri/QizhengZeriPanel.tsx");
    expect(zeri).not.toContain("const nativeOk");
    expect(zeri).not.toContain("需后端：qizheng/election/explain-at");
    expect(zeri).toContain("qizheng/election/");
  });

  it("ModuleResults 对被专用面板接管的 kind 不再静默 return null，而是可见降级", () => {
    const text2 = source("ModuleResults.tsx");
    expect(text2).not.toContain("includes(chart.kind)) return null;");
    expect(text2).toContain("ModuleResults 只承接其余 kind");
  });

  it("宿盘不再将网页端一律判为不可用", () => {
    const adapters = source("platform/suzhan/adapters.ts");
    expect(adapters).not.toContain("网页预览不补造宿盘");
    // 宿盘真实请求与浏览器服务的行为由 suzhan-natal-v3132 和
    // calculate-contract-params 测试覆盖，避免锁定已经替换的 RPC 名称。
  });

  it("骰子说明与辅助盘说明不再宣称 /predict/dice 未接入（已直连真值）", () => {
    expect(source("renderers/AuxiliaryChartBoard.tsx")).not.toContain("需后端 /predict/dice");
    const aux = source("renderers/AuxiliaryChartBoard.tsx");
    expect(aux).not.toContain("/api/v1/predict/dice");
    expect(aux).toContain("骰子盘请在「骰子」面板查看");
  });

  it("DeckPatternsTab 同一 error 态分流：缺盘参数报「未取数」、RPC 失败报「取数失败」", () => {
    const deck = source("renderers/deck/DeckPatternsTab.tsx");
    expect(deck).toContain('setDegrade("missing")');
    expect(deck).toContain('setDegrade("failed")');
    expect(deck).toContain("fetchFailed(error)");
  });
});

describe("「未接线」逐处收口（E4a 第三批防回潮，docs/parity/2026-10-23-renderer-unconnected-cleanup.md）", () => {
  it("renderers/ 全目录不再把「未接线」当文案（(a) 真接 / (b) 未取数 / (c) 本版不提供 三选一）", () => {
    const joined = sourcesUnder("renderers").join("\n");
    expect(joined).not.toContain("未接线");
  });

  it("三式合一紫微四化段真接线：compute 不再硬编码 ziweiSihua=null，缺性别只出生年四化并写明原因", () => {
    const result = computeSanshiUnited({ date: "1990-06-15", time: "10:30:00" });
    expect(result.snapshot).toContain("◆ 生年四化");
    expect(result.snapshot).not.toContain("◆ 大运四化");
    expect(result.ziweiSihua?.chart.houses).toHaveLength(12);
    expect(result.ziweiSihua?.chart.houses.every((house: any) => house.direction === null)).toBe(true);
    expect(result.unavailable).toContain("紫微大运/流年四化（缺性别：大运顺逆需性别，已仅出生年四化）");
    // 面板透传缺项的可见行为由 sanshi-ziwei-sihua-wiring 测试覆盖。
  });

  it("简化几何画布：不提供的盘法/样式/吸附均禁用并指向真实工作台，不再写「未接线」", () => {
    const dial = source("renderers/LuoPanDial.tsx");
    expect(dial).toContain("八宅盘法（用完整技法页签）");
    expect(dial).toContain("玄空飞星盘法（用引擎工作台）");
    expect(dial).toContain("综合廿四山罗盘（用源码工作台）");
    const sidebar = source("renderers/luopan/LuoPanSidebar.tsx");
    expect(sidebar).toContain("请在引擎画布使用");
    expect(sidebar).toContain("盘面样式（用引擎画布）");
    expect(sidebar).toContain("吸附 / 拖拽标记（用引擎画布）");
  });

  it("铁板刻制与本门大运：无算法/无端点时如实写缺什么，不写「未接线」也不静默映射", () => {
    expect(source("renderers/shusuan/TiebanFrameworkPanel.tsx")).toContain("本版不提供（无真实算法）");
    expect(source("renderers/shusuan/ShuSuanOptionsPanel.tsx")).toContain("明初刻（本版不提供）");
    expect(source("renderers/shusuan/ShuSuanOptionsPanel.tsx")).toContain("宋九刻（本版不提供）");
    const center = source("renderers/shusuan/ShuSuanCenterBoard.tsx");
    expect(center).toContain("该门派没有 Rust 实算输出（本仓引擎只提供邵子参评数）");
    expect(source("renderers/shusuan/ShuSuanInfoDeck.tsx")).toContain("后端未提供该门大运端点");
  });

  it("紫微、印度和择日显示当前功能状态与缺少的输入", () => {
    expect(source("renderers/ziwei/ZiWeiSettingsSidebar.tsx")).toContain("本版不提供 · {text}");
    expect(source("renderers/zeri/ZeriBoard.tsx")).toContain("{tab.label}：尚未支持");
    expect(source("renderers/zeri/TianxingZeriPanel.tsx")).toContain("未取数：请先填写搜索的起止时间和地点");
    expect(source("renderers/vedic/VedicExtraPanels.tsx")).toContain("data.d150Note");
  });
});

