/** Capability suite; original regression sections are tracked in scripts/test-maintenance/suite-migrations.json. */
import { beforeEach, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { clearXuanShiCache, setBackendDriver, fetchChannels, fetchSummary } from "../src/xuanshi/xuanshiBackendEngine";
import { formatCount } from "../src/xuanshi/dataService";

describe("xuanshi-editorial-truthful", () => {
/**
 * 玄学史「编辑层」必须来自原版 editorial.sqlite 的真实抽取，不得手写：
 * 此前 handleChannels 返回 3 个手写频道（春秋战国谶纬/汉唐异象传奇/宋明道法真经），
 * 而原库 channel 表（is_published=1）实为 6 个；编辑统计 9 项则是无出处的内联常量。
 *
 * 现由 scripts/extract-xuanshi-editorial.cjs 用原版 editorial.py 的同一条 SQL 抽取，
 * 资产内含出处（源库 sha256 + SQL），本测试断言引擎输出 = 资产 = 原版数值。
 */
const dataRoot = path.resolve(process.cwd(), "public/data/xuanshi");
const readAsset = (name: string) => JSON.parse(readFileSync(path.join(dataRoot, name), "utf8"));

// 原版 editorial.py editorial_stats() 九项（对 editorial.sqlite 实测；注意与「公开层」counts 不同库：
// 编辑层 figure(status in published,auto)=3450 / story(published)=30，公开层 figures_total=3469 / stories=50）
const EXPECTED_STATS = {
  channels: 6,
  stories_published: 30,
  figures_published: 156,
  figures_total: 3450,
  techniques_published: 12,
  celestial_terms: 14,
  dynasty_terms: 22,
  translations_published: 26697,
  daily_picks: 6,
};

beforeEach(() => {
  clearXuanShiCache();
  setBackendDriver("local-fast");
});

describe("玄学史编辑层 = 原版 editorial.sqlite 真实抽取", () => {
  it("频道为原库 6 个（非手写 3 个），逐字段与抽取资产一致", async () => {
    const asset = readAsset("editorial_channels.json");
    expect(Array.isArray(asset.channels)).toBe(true);
    expect(asset.channels.length).toBe(EXPECTED_STATS.channels);

    const channels = await fetchChannels();
    expect(channels).toEqual(asset.channels);
    // 真实库 6 频道 slug（原版 list_channels 顺序＝sort_order,id）
    expect(channels.map((c: any) => c.slug)).toEqual([
      "today", "figures", "techniques", "celestial", "stories", "dynasties",
    ]);
    expect(channels.find((c: any) => c.slug === "stories").story_count).toBe(30);
    // 每个频道带原版子查询的已发布故事数（真实计数，不是 0 占位）
    for (const c of channels as any[]) {
      expect(typeof c.story_count).toBe("number");
      expect(c.name || c.title).toBeTruthy();
    }
    // 手写三频道的伪 slug 不得再出现
    for (const fake of ["cq-stories", "han-tang-stories", "song-ming-stories"]) {
      expect(channels.map((c: any) => c.slug)).not.toContain(fake);
    }
  });

  it("编辑统计九项等于原版 SQL 实测值，且资产带出处", async () => {
    const asset = readAsset("editorial_stats.json");
    expect(asset.stats).toEqual(EXPECTED_STATS);
    expect(asset.provenance.source).toContain("editorial.sqlite");
    expect(asset.provenance.sourceSha256).toMatch(/^[0-9a-f]{64}$/);
    expect(asset.provenance.queries.channels).toContain("is_published=1");
  });

  it("虚拟 SQLite 不再是伪成功：不支持的查询显式报错，诊断字段如实标注", async () => {
    const { initSqliteWasm, executeSql, getWasmSqliteState } = await import("../src/xuanshi/xuanshiSqliteWasm");
    await initSqliteWasm();
    // 支持的查询仍从真实资产切片回答
    const ok = await executeSql("SELECT * FROM xuanxue_event LIMIT 5", [], "public");
    expect(Array.isArray(ok.rows)).toBe(true);
    // 不支持的查询必须抛错，而不是返回 {status:"ok"}
    await expect(executeSql("SELECT COUNT(*) FROM translation", [], "editorial")).rejects.toThrow(/未随包数据库|虚拟 SQLite|SQLite 引擎不可用/);
    const state = getWasmSqliteState();
    expect(state.activeDatabases.join(",")).toContain("virtual:");
    expect(state.activeDatabases.join(",")).not.toContain("public_data.sqlite");
  });

  it("summary.editorial 用抽取资产（channels/translations 等不再是内联常量）", async () => {
    const summary = await fetchSummary();
    const asset = readAsset("editorial_stats.json");
    expect(summary.editorial.channels).toBe(asset.stats.channels);
    expect(summary.editorial.translations_published).toBe(asset.stats.translations_published);
    expect(summary.editorial.figures_published).toBe(asset.stats.figures_published);
    // counts 仍是随包真实库的值
    expect(summary.counts.figures_total).toBe(3469);
    expect(summary.counts.histories_count).toBe(177);
  });
});
});

describe("xuanshi-no-silent-counts", () => {
/**
 * 玄学史视图层不得在元数据缺失时静默显示固定计数：
 * 取不到就显示「—」，由离线兜底提示条说明数据不完整。
 */
describe("玄学史计数：缺失即未取数，不静默回退固定值", () => {
  it("formatCount：有限数字格式化，缺失/非法返回 —", () => {
    expect(formatCount(27196)).toBe("27,196");
    expect(formatCount(0)).toBe("0");
    expect(formatCount(undefined)).toBe("—");
    expect(formatCount(null)).toBe("—");
    expect(formatCount(Number.NaN)).toBe("—");
  });

  it("三个子页源码中不再出现固定计数兜底（|| 27196 / 1666 / 6255 / 9350 / 24414）", () => {
    const root = path.resolve(process.cwd(), "src/xuanshi");
    for (const file of ["XuanShiCelestial.tsx", "XuanShiEvents.tsx", "XuanShiFacetSearch.tsx"]) {
      const src = readFileSync(path.join(root, file), "utf8");
      for (const pattern of ["|| 27196", "|| 1666", "|| 6255", "|| 9350", "|| 24414", "24414"]) {
        expect(src.includes(pattern), `${file} 仍含固定计数兜底 ${pattern}`).toBe(false);
      }
    }
  });
});
});
