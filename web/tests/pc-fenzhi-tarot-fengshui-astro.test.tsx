import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import App from "../src/App";
import { generate24SolarTerms } from "../src/renderers/fenzhi/fenZhiEngine";
import { FenZhiJieQiBoard } from "../src/renderers/fenzhi/FenZhiJieQiBoard";
import { TarotSpreadBoard } from "../src/renderers/tarot/TarotSpread";
import { LuoPanDial } from "../src/renderers/luopan/LuoPanDial";
import { AstroInfoDeck } from "../src/renderers/astro/AstroInfoDeck";

describe("FenZhi / 24 Solar Terms Engine & Board", () => {
  it("旧近似节气引擎已停用：不再生成任何节气时刻（真值必须来自瑞士星历）", () => {
    expect(() => generate24SolarTerms(2026)).toThrowError(/暂不支持|尚未移植|not yet ported/i);
  });

  it("renders FenZhiJieQiBoard; web path calls the proxy whitelist and surfaces failure honestly", async () => {
    render(<FenZhiJieQiBoard />);

    // Check title/header elements
    expect(screen.getByRole("tab", { name: "总览" })).toBeVisible();
    expect(screen.getByText(/119°19′E · 26°04′N/)).toBeDefined();

    // 旧近似节气仍被禁用；网页不再硬拒绝，而是请求白名单代理，失败原因如实上屏。
    expect(screen.queryByText("2026-01-05 16:23:09")).toBeNull();
    expect(screen.queryByText(/需要原生Swiss星历/)).toBeNull();
    await waitFor(() =>
      expect(screen.getByRole("alert").textContent).toMatch(/本机排盘引擎暂未响应|Not running under Tauri/),
    );

    // Switch to ChunFen celestial chart: 网页也走 /predict/native 四季盘端点；
    // 测试环境无服务，失败原因如实上屏，不渲染近似盘。
    const chunFenBtn = screen.getByRole("tab", { name: "星盘" });
    fireEvent.click(chunFenBtn);
    expect(chunFenBtn.getAttribute("aria-selected")).toBe("true");
    await waitFor(() =>
      expect(screen.getByRole("alert").textContent).toMatch(/暂未响应|不可达|Not running under Tauri|季节盘/),
    );

    // Switch to ChunFen SuZhan (宿盘)
    const suZhanBtn = screen.getByRole("tab", { name: "宿盘" });
    fireEvent.click(suZhanBtn);
    expect(suZhanBtn.getAttribute("aria-selected")).toBe("true");
    expect(screen.getByRole("alert").textContent).toMatch(/暂未响应|不可达|Not running under Tauri|季节盘/);
  });
});

describe("Tarot Spread Board (Source-functional Alignment)", () => {
  it("renders unified studio workbench with all 14 source decks, no static three-card fake",()=>{
    render(<TarotSpreadBoard/>);
    const stage = screen.getByRole("main",{name:"牌阵视窗"});
    expect(within(stage).getByRole("heading",{name:/三张/})).toBeVisible();
    expect(screen.getByRole("complementary",{name:"牌阵研算透镜"})).toBeDefined();
    // Open parameter drawer to verify all 14 decks in source selector
    fireEvent.click(screen.getByRole("button",{name:"打开塔罗抽牌与牌阵设置"}));
    expect(screen.getByRole("complementary",{name:"塔罗抽牌与牌阵设置"})).toBeDefined();
    expect(screen.getByRole("combobox",{name:"流派 / 牌组"})).toHaveTextContent(/Rider/);
    fireEvent.click(screen.getByRole("combobox",{name:"流派 / 牌组"}));
    expect(screen.getAllByRole("option")).toHaveLength(14);
    expect(screen.queryByText("宝剑王后")).toBeNull();
    expect(screen.queryByRole("button",{name:/全系塔罗/})).toBeNull();
  });

  it("keeps existing source Tarot tabs and controls in pro mode without fabricated settings",()=>{
    render(<TarotSpreadBoard/>);
    fireEvent.click(screen.getByRole("radio",{name:"专业研阵"}));
    fireEvent.click(screen.getByRole("tab",{name:"综合"}));
    expect(screen.getByRole("tab",{name:"综合"}).getAttribute("aria-selected")).toBe("true");
    fireEvent.click(screen.getByRole("tab",{name:"牌位"}));
    expect(screen.getByRole("tab",{name:"牌位"}).getAttribute("aria-selected")).toBe("true");
    // 网页预览没有任何原生牌阵数据：不得出现定局/计时等伪造设置
    expect(screen.queryByRole("combobox",{name:"计时法"})).toBeNull();
    expect(screen.queryByRole("combobox",{name:"定局法"})).toBeNull();
  });
});
describe("LuoPan & FengShui Board (PC Benchmark Alignment)", () => {
  it("renders floorplan naqi stage, toolbar, and markers", () => {
    render(<LuoPanDial />);

    // Verify top action buttons
    expect(screen.getAllByText("上传户型图").length).toBeGreaterThan(0);
    expect(screen.getAllByText("框选房屋").length).toBeGreaterThan(0);
    expect(screen.getByText("画入户门")).toBeDefined();
    expect(screen.getAllByText("放置标记").length).toBeGreaterThan(0);

    // Verify default method is 纳气盘法
    expect(screen.getAllByText("纳气盘法").length).toBeGreaterThan(0);

    // 未上传户型图：不得预置任何标记，必须显示明确空状态（严禁用模拟平面图/标记冒充）
    expect(document.querySelectorAll(".floorplan-marker-badge")).toHaveLength(0);
    expect(screen.getByText("未上传户型图")).toBeDefined();

    // 默认模式是户型纳气画布，不再以简化几何报告作首屏
    expect(screen.getByRole("radio", { name: "户型纳气画布" })).toHaveAttribute("aria-checked", "true");

    // 切到轻量方位标注，再查看判定页：只呈现真实几何，不得伪造吉凶判词与评级
    fireEvent.click(screen.getByRole("button", { name: "轻量方位标注" }));
    fireEvent.click(screen.getByText("判定"));
    expect(screen.getByText("简化几何画布 · 标记方位与输入状态")).toBeDefined();
    expect(screen.getByText(/简化判定 · 不提供吉凶评级/)).toBeDefined();
    expect(screen.getAllByText(/暂无数据：需要先完成纳气盘或门向/).length).toBeGreaterThan(0);
    expect(screen.queryByText(/综合评级: A\+ 旺财旺丁/)).toBeNull();
    // 未放置任何标记前，报告不得给出任何方位/宫位结论（方位只在真实放置后按坐标计算）
    expect(screen.getByText("当前还没有放置任何标记。")).toBeDefined();
    expect(screen.queryByText(/坎宫/)).toBeNull();
  });
});

describe("Astrology Info Deck (PC 格局速览 Alignment)", () => {
  it("renders authentic 格局速览 including 命主星 1R, 三围, 互容, 接纳, 先验权力", () => {
    const mockChart = {
      name: "本命盘",
      params: {
        date: "2026-10-04",
        time: "18:36:53",
        zone: "+08:00",
        hsys: "Alcabitus",
        zodiacal: "回归黄道",
      },
      result: {
        chart: {
          isDiurnal: false,
          objects: [
            { id: "Sun", name: "Sun", lon: 191.2, house: 6, sign: "Libra" },
            { id: "Mars", name: "Mars", lon: 123.5, house: 4, sign: "Leo" },
            { id: "Jupiter", name: "Jupiter", lon: 140.1, house: 5, sign: "Leo" },
            { id: "Saturn", name: "Saturn", lon: 11.3, house: 12, sign: "Aries" },
          ],
          houses: [
            { id: "House1", sign: "Aries", lon: 29.0 },
            { id: "House4", sign: "Cancer", lon: 110.0 },
          ],
        },
        ascLord: "Mars",
      },
    };

    render(<AstroInfoDeck chartData={mockChart} />);

    // Basic Info check
    expect(screen.getByText("基本信息")).toBeDefined();
    expect(screen.getByText("Alcabitus")).toBeDefined();
    expect(screen.getByText("回归黄道")).toBeDefined();

    // Pattern Snapshot (格局速览) check
    expect(screen.getByText("格局速览")).toBeDefined();
    expect(screen.getByText("命主星 1R")).toBeDefined();
    expect(screen.getByText("三围")).toBeDefined();
    // 该 mock 未提供已核验的围攻数据：不得显示写死的围攻判词
    expect(screen.queryByText(/围攻☉·凶剧/)).toBeNull();
    expect(screen.getByText("互容")).toBeDefined();
    expect(screen.getByText("接纳")).toBeDefined();
    expect(screen.getByText("先验权力")).toBeDefined();
    // 无 8·12 / 8·1 联结时不臆断大贵；速览行如实留空（不再是无条件占位说明）。
    expect(screen.queryByText(/八杀朝天大贵/)).toBeNull();
    expect(screen.queryByText(/需格局识别的独立原生结果/)).toBeNull();
  });
});

describe("Standalone Client Modules Integration (Tarot, FengShui, GuaZhan, FenZhi)", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("catalog merge exposes tarot in the technique picker and opens its workbench", async () => {
    vi.stubGlobal("fetch", async (url: string) => {
      if (url.endsWith("/modules")) {
        return Response.json([
          { kind: "astrology", label: "占星星盘", group: "基础排盘", optionFields: [] },
          { kind: "bazi", label: "四柱八字", group: "基础排盘", optionFields: [] },
          { kind: "ziwei", label: "紫微斗数", group: "基础排盘", optionFields: [] },
          { kind: "tarot", label: "神秘学塔罗", group: "传统术数", optionFields: [] },
        ]);
      }
      return Response.json({ coreConfigured: true });
    });

    window.history.replaceState(null, "", "/chart/input");
    render(<App />);

    fireEvent.click(screen.getByRole("button", { name: "导航：切换技法与页面" }));
    const dialog = await screen.findByRole("dialog", { name: "切换技法" });
    const search = within(dialog).getByPlaceholderText(/搜索技法/);
    fireEvent.change(search, { target: { value: "塔罗" } });
    fireEvent.click(within(dialog).getByRole("button", { name: /塔罗/ }));

    await waitFor(() =>
      expect(screen.getAllByRole("heading", { name: "神秘学塔罗" }).length).toBeGreaterThan(0),
    );
  });

  it("catalog merge exposes fengshui in the technique picker and opens its workbench", async () => {
    vi.stubGlobal("fetch", async (url: string) => {
      if (url.endsWith("/modules")) {
        return Response.json([
          { kind: "astrology", label: "占星星盘", group: "基础排盘", optionFields: [] },
          { kind: "bazi", label: "四柱八字", group: "基础排盘", optionFields: [] },
          { kind: "ziwei", label: "紫微斗数", group: "基础排盘", optionFields: [] },
          { kind: "fengshui", label: "二十四山风水", group: "传统术数", optionFields: [] },
        ]);
      }
      return Response.json({ coreConfigured: true });
    });

    window.history.replaceState(null, "", "/chart/input");
    render(<App />);

    fireEvent.click(screen.getByRole("button", { name: "导航：切换技法与页面" }));
    const dialog = await screen.findByRole("dialog", { name: "切换技法" });
    const search = within(dialog).getByPlaceholderText(/搜索技法/);
    fireEvent.change(search, { target: { value: "风水" } });
    fireEvent.click(within(dialog).getByRole("button", { name: /风水/ }));

    await waitFor(() =>
      expect(screen.getAllByRole("heading", { name: "二十四山风水" }).length).toBeGreaterThan(0),
    );
  });
});
