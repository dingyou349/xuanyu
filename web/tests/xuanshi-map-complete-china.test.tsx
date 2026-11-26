import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import fs from "fs/promises";
import path from "path";
import XuanShiMap, { MAP_MACROS, ensureChinaRegistered } from "../src/xuanshi/XuanShiMap";
import { setBackendDriver } from "../src/xuanshi/xuanshiBackendEngine";
import chinaGeo from "../src/assets/china.geo.json";

describe("中国玄学史 - 玄学地图 (XuanShiMap) 完整中国地图与功能测试", () => {
  beforeEach(() => {
    // 为默认离线驱动提供随包的完整地图快照。
    vi.stubGlobal("fetch", async (url: string) => {
      const cleanUrl = new URL(url, "http://localhost").pathname.replace(/^\/+/, "");
      const filePath = path.resolve(process.cwd(), "public", cleanUrl);
      try {
        const text = await fs.readFile(filePath, "utf-8");
        return { ok: true, status: 200, json: async () => JSON.parse(text) } as unknown as Response;
      } catch {
        return { ok: false, status: 404, json: async () => ({}) } as unknown as Response;
      }
    });
  });
  afterEach(() => {
    setBackendDriver("local-fast");
    vi.unstubAllGlobals();
  });

  it("应包含完整权威的中国地理 GeoJSON 数据（包含全境省级行政区与岛屿）", () => {
    expect(chinaGeo).toBeDefined();
    expect(chinaGeo.features).toBeDefined();
    expect(chinaGeo.features.length).toBeGreaterThanOrEqual(34);

    const names = chinaGeo.features.map((f: any) => f.properties?.name);
    // 验证包含北京、陕西、河南、江苏、浙江、广东、台湾、海南等关键省份
    expect(names).toContain("北京");
    expect(names).toContain("陕西");
    expect(names).toContain("河南");
    expect(names).toContain("江苏");
    expect(names).toContain("浙江");
    expect(names).toContain("台湾");
    expect(names).toContain("海南");

    // 验证能够成功向 ECharts 注册 china 地图
    const ok = ensureChinaRegistered();
    expect(ok).toBe(true);
  });

  it("应正确渲染玄学地图标题、完整全境地图与古都地脉针脚", async () => {
    const handleHome = vi.fn();
    const handleSelect = vi.fn();

    render(
      <XuanShiMap
        onHome={handleHome}
        onSelectPoint={handleSelect}
      />
    );

    // 验证面包屑与标题
    expect(screen.getAllByText("玄学地图").length).toBeGreaterThan(0);
    // 完整快照的城市总数取自数据。
    await waitFor(() => {
      expect(screen.getByText("按朝代查看史料地点 · 48 座城市")).toBeInTheDocument();
    });

    // 朝代筛选收进一个原生选择器，桌面和手机共用。
    const filter = screen.getByRole("combobox", { name: "按朝代筛选" });
    expect(filter).toHaveDisplayValue("全部朝代");
    expect(screen.getByRole("option", { name: "唐" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "北宋" })).toBeInTheDocument();

    // 验证城市活跃榜
    await waitFor(() => {
      expect(screen.getByText("城市活跃榜")).toBeInTheDocument();
      expect(screen.getAllByText("西安").length).toBeGreaterThan(0);
      expect(screen.getAllByText("洛阳").length).toBeGreaterThan(0);
    });

    // 验证包含完整中国全境矢量地图的 svg 容器
    const mapSvg = screen.getByRole("img", { name: "中国历史地理全境地图" });
    expect(mapSvg).toBeInTheDocument();

    // 验证地图内渲染的省份轮廓与古都地脉散点
    const provincesGroup = mapSvg.querySelector(".xuanshi-china-provinces");
    expect(provincesGroup).not.toBeNull();
    expect(provincesGroup?.querySelectorAll("path").length).toBeGreaterThanOrEqual(30);
  });

  it("点击城市榜中的古都应高亮并展示其古名、经纬度与详细事件", async () => {
    render(<XuanShiMap />);

    await waitFor(() => {
      expect(screen.getAllByText("洛阳").length).toBeGreaterThan(0);
    });

    const luoyangRow = screen.getAllByText("洛阳")[0];
    fireEvent.click(luoyangRow);

    await waitFor(() => {
      // 验证选中地点浮层卡片展开
      const details = within(screen.getByRole("region", { name: "洛阳" }));
      expect(details.getByText(/经纬坐标：/)).toBeInTheDocument();
      expect(details.getByText(/起事件/)).toBeInTheDocument();
    });
  });

  it("切换朝代筛选应动态过滤针脚与城市榜", async () => {
    render(<XuanShiMap />);

    fireEvent.change(screen.getByRole("combobox", { name: "按朝代筛选" }), { target: { value: "唐" } });

    await waitFor(() => {
      // 标题副文本应显示（唐）
      expect(screen.getByText(/（唐）/)).toBeInTheDocument();
    });
  });

  it("按古称查找城市，保持朝代统计并区分当期和全时期资料", async () => {
    render(<XuanShiMap />);
    const search = await screen.findByRole("searchbox", { name: "查找城市" });
    fireEvent.change(search, { target: { value: "京兆华原古观井中" } });
    expect(await screen.findByRole("button", { name: /西安/ })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /洛阳/ })).not.toBeInTheDocument();
    expect(screen.getByText("48", { selector: "strong" })).toBeInTheDocument();
    fireEvent.change(screen.getByRole("combobox", { name: "按朝代筛选" }), { target: { value: "唐" } });
    fireEvent.click(await screen.findByRole("button", { name: /西安/ }));
    const detail = within(screen.getByRole("region", { name: "西安" }));
    expect(detail.getByText("唐 19 起事件")).toBeInTheDocument();
    expect(detail.getByText("全时期 610 起")).toBeInTheDocument();
    expect(detail.getByRole("button", { name: /典籍出处（全时期）/ })).toBeInTheDocument();
  });

  it("页面从已配置的 Rust 服务请求地图，失败后可重试同一筛选", async () => {
    setBackendDriver("rust-service");
    const fetchMapResponse = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: "资料不可用" }), { status: 503 }))
      .mockImplementation(async () => new Response(JSON.stringify({ points: [], total: 0 }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMapResponse);
    render(<XuanShiMap ui={{ map: { period: "唐" } }} />);
    fireEvent.click(await screen.findByRole("button", { name: "重试" }));
    await screen.findByText("「唐」无定位城市");
    expect(fetchMapResponse.mock.calls).toHaveLength(2);
    for (const [url, init] of fetchMapResponse.mock.calls) {
      expect(String(url)).toMatch(/\/api\/v1\/xuanshi\/map$/);
      expect(JSON.parse(init.body)).toEqual({ period: "唐" });
    }
  });
  it("朝代与城市榜可聚焦，选择状态随筛选变化", async () => {
    render(<XuanShiMap />);
    const filter = screen.getByRole("combobox", { name: "按朝代筛选" });
    filter.focus();
    expect(filter).toHaveFocus();
    fireEvent.change(filter, { target: { value: "唐" } });
    expect(filter).toHaveValue("唐");
    const city = await screen.findByRole("button", { name: /洛阳/ });
    city.focus();
    expect(city).toHaveFocus();
    fireEvent.click(city);
    expect(screen.getByText(/经纬坐标：/)).toBeInTheDocument();
    const close = screen.getByRole("button", { name: "关闭城市详情" });
    expect(close).toHaveFocus();
    fireEvent.click(close);
    expect(city).toHaveFocus();
    fireEvent.click(city);
    fireEvent.change(filter, { target: { value: "北宋" } });
    expect(screen.queryByText(/经纬坐标：/)).not.toBeInTheDocument();
    await waitFor(() => expect(screen.getByText(/（北宋）/)).toBeInTheDocument());
  });
});
