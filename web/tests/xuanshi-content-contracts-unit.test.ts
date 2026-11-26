/** Capability suite; original regression sections are tracked in scripts/test-maintenance/suite-migrations.json. */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { deriveCoreFallback, deriveMapPoints, XUANSHI_FALLBACK_SLICES } from "../src/xuanshi/fallbackDerive.js";
import fallbackCore from "../src/assets/xuanshi/fallback_core.json";
import fallbackMapPoints from "../src/assets/xuanshi/fallback_map_points.json";
import fallbackTimeline from "../src/assets/xuanshi/fallback_timeline.json";
import fallbackFacets from "../src/assets/xuanshi/fallback_facets.json";
import { normalizeMarkdown, renderMarkdown } from "../src/xuanshi/xuanshiMarkdown";

describe("xuanshi-fallback-honest", () => {
/**
 * 玄学史离线兜底数据必须**逐字来自随包真实数据**（严禁造假）。
 *
 * 此前 FALLBACK_CORE/FALLBACK_MAP_POINTS 是手写子集：histories_count 写 36 而真实库为 177、
 * 城市计数与经纬度全部对不上（西安 580/108.93/34.27 vs 真实 610/108.95/34.34）——
 * 断网/后端不可用时用户看到的是**编造数字**。
 *
 * 现改为：由 scripts/generate-xuanshi-fallback-assets.cjs 从 public/data/xuanshi/*.json
 * 按登记规则派生（切片规则见 XUANSHI_FALLBACK_SLICES），本测试用同一派生函数重新推导并逐字段比对，
 * 保证兜底与真实库永不漂移。
 */
const dataRoot = path.resolve(process.cwd(), "public/data/xuanshi");
const read = (name: string) => JSON.parse(readFileSync(path.join(dataRoot, name), "utf8"));

describe("玄学史兜底数据 = 随包真实库（严禁编造）", () => {
  it("总览摘要逐字段等于真实库（含 histories_count=177 与全部史书名单）", () => {
    const source = read("xuanshi_core.json");
    expect(fallbackCore.summary).toEqual(source.summary);
    expect(fallbackCore.summary.counts.histories_count).toBe(source.summary.counts.histories_count);
    expect(fallbackCore.summary.counts.histories_count).not.toBe(36);
    expect(fallbackCore.summary.histories.length).toBe(source.summary.histories.length);
  });

  it("核心兜底各列表为真实库的登记子集（逐条逐字相同）", () => {
    const source = read("xuanshi_core.json");
    const derived = deriveCoreFallback(source);
    expect(fallbackCore).toEqual(derived);
    // 逐条在真实库中可寻（按各自主键）
    const find = (list: any[], pred: (x: any) => boolean) => list.filter(pred);
    for (const t of fallbackCore.techniques) {
      expect(find(source.techniques, (x) => x.slug === t.slug).length, t.slug).toBeGreaterThan(0);
    }
    for (const f of fallbackCore.top_figures) {
      expect(find(source.top_figures, (x) => x.slug === f.slug).length, f.slug).toBeGreaterThan(0);
    }
    for (const e of fallbackCore.featured_events) {
      expect(find(source.featured_events, (x) => x.event_id === e.event_id).length, e.event_id).toBeGreaterThan(0);
    }
    for (const c of fallbackCore.featured_celestial) {
      const key = (x: any) => x.celestial_id || x.event_id || x.id;
      expect(find(source.featured_celestial, (x) => key(x) === key(c)).length, JSON.stringify(key(c))).toBeGreaterThan(0);
    }
    for (const s of fallbackCore.stories) {
      const key = (x: any) => x.story_id || x.slug || x.id;
      expect(find(source.stories, (x) => key(x) === key(s)).length, JSON.stringify(key(s))).toBeGreaterThan(0);
    }
  });

  it("地图兜底点坐标与计数来自真实 map_points（不再是手写值）", () => {
    const source = read("map_points.json");
    expect(fallbackMapPoints).toEqual(deriveMapPoints(source));
    const byModern = new Map(source.points.map((p: any) => [p.modern, p]));
    for (const p of fallbackMapPoints) {
      const real: any = byModern.get(p.modern);
      expect(real, p.modern).toBeTruthy();
      expect(p.count).toBe(real.count);
      expect(p.lng).toBe(real.lng);
      expect(p.lat).toBe(real.lat);
      expect(p.ancient_names).toEqual(JSON.parse(real.ancient_names_json));
      expect(p.by_period).toEqual(JSON.parse(real.by_period_json));
      expect(p.by_history).toEqual(JSON.parse(real.by_history_json));
    }
    // 真实库登记的地点数（48）不得在兜底里被写成别的数
    expect((fallbackCore.summary as any).counts.map_points).toBe(source.total);
  });

  it("时间轴与分面兜底逐字段等于真实文件", () => {
    expect(fallbackTimeline).toEqual(read("timeline_data.json"));
    expect(fallbackFacets).toEqual(read("facets_data.json"));
    expect(fallbackTimeline.series.length).toBe(XUANSHI_FALLBACK_SLICES.timelineSeries);
  });
});
});

describe("xuanshi-markdown", () => {
describe("XuanShi Markdown 渲染与格式清洗测试集", () => {
  it("1. 能正确规整并解析多级标题、加粗元信息与段落", () => {
    const raw = `**朝代**：西汉\n**籍贯**：平原厌次\n\n## 生平\n\n东方朔（字曼倩）汉武帝朝著名滑稽人物。`;
    const html = renderMarkdown(raw);

    expect(html).toContain("<strong>朝代</strong>：西汉");
    expect(html).toContain("<strong>籍贯</strong>：平原厌次");
    expect(html).toContain("<h2>生平</h2>");
    expect(html).toContain("<p>东方朔（字曼倩）汉武帝朝著名滑稽人物。</p>");
    expect(html).not.toContain("##");
    expect(html).not.toContain("**");
  });

  it("2. 自动剔除无内容的空悬标题 (如 ## 主要事迹 紧接 ## 著作)", () => {
    const raw = `
## 生平

生平正文。

## 主要事迹


## 著作

- 《东方朔集》（多托名）

## 史家评价

史评正文。

## 后世影响
    `.trim();

    const normalized = normalizeMarkdown(raw);
    const html = renderMarkdown(raw);

    // 含有内容的标题被保留
    expect(html).toContain("<h2>生平</h2>");
    expect(html).toContain("<h2>著作</h2>");
    expect(html).toContain("<h2>史家评价</h2>");

    // 无内容的空悬标题被干净剔除
    expect(html).not.toContain("主要事迹");
    expect(html).not.toContain("后世影响");
  });

  it("3. 自动将生卒纪年中的负公元年前缀转换为优雅的「前X」", () => {
    const raw = `**朝代**：西汉\n**生卒**：-154—-93\n\n## 生平\n\n西汉名士。`;
    const html = renderMarkdown(raw);

    expect(html).toContain("前154—前93");
    expect(html).not.toContain("-154—-93");
  });

  it("4. 支持标准无序列表、引用块与代码标签渲染", () => {
    const raw = `
## 著作

- 《道德经》（上下篇）
- 《文子》

## 典籍引用

> 关尹喜见紫气东来，知圣人将度关。
    `.trim();

    const html = renderMarkdown(raw);

    expect(html).toContain("<ul>");
    expect(html).toContain("<li>《道德经》（上下篇）</li>");
    expect(html).toContain("<li>《文子》</li>");
    expect(html).toContain("<blockquote>");
    expect(html).toContain("关尹喜见紫气东来");
  });

  it("5. 空字符串与 null 安全防御", () => {
    expect(renderMarkdown("")).toBe("");
    expect(renderMarkdown(null)).toBe("");
    expect(renderMarkdown("   ")).toBe("");
  });
});
});
