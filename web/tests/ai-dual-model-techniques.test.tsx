import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import App from "../src/App";
import { AIPanel } from "../src/AIPanel";
import { setSession } from "../src/api";
import {
  extractChartTechniqueContext,
  buildExpertSystemPrompt,
  SUPPORTED_TECHNIQUES,
} from "../src/aiTechniqueContext";
import {
  getStoredAiMode,
  setStoredAiMode,
  getStoredCustomConfig,
  saveStoredCustomConfig,
  testCustomApiConnection,
  streamChatCompletion,
  API_PRESETS,
} from "../src/aiModelService";

describe("AI 模块免登录、双模型机制与技法载入综合套件", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    setSession(null);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("1. 免登录状态下用户可无阻碍进入 AI 解读页面，不被 LoginRequired 拦截", async () => {
    // 确保未登录
    expect(sessionStorage.getItem("horosa.session")).toBeNull();

    // 模拟公开 modules 与配置接口
    vi.stubGlobal("fetch", async (url: string) => {
      if (url.endsWith("/modules")) return Response.json([]);
      return Response.json({ coreConfigured: true });
    });

    render(<App />);

    // 点击侧边栏或主入口的 AI 解读
    const aiNavButtons = screen.getAllByRole("button", { name: "AI 解读" });
    fireEvent.click(aiNavButtons[0]);

    // 验证 AI 解读页面已成功渲染，而不是显示“需要登录”
    expect(await screen.findByRole("region", { name: "对话分析工作台" })).toBeVisible();
    expect(screen.getByRole("textbox", { name: "输入研判问题" })).toBeVisible();
    expect(screen.queryByText(/请先登录账户/)).toBeNull();
    expect(screen.queryByText(/登录后即可保存排盘/)).toBeNull();

    // 当前模型通过输入区菜单选择；本机规则引擎仍如实命名。
    const modelTrigger = screen.getByRole("button", { name: "选择模型和推理程度" });
    expect(modelTrigger).toHaveTextContent("本机规则引擎");
    expect(screen.queryByText(/DeepSeek-V3/)).toBeNull();
    fireEvent.click(modelTrigger);
    fireEvent.click(await screen.findByRole("combobox", { name: "对话模型" }));
    const modelOptions = within(await screen.findByRole("listbox"));
    expect(modelOptions.getByRole("option", { name: "本机规则引擎" })).toBeVisible();
    expect(modelOptions.getByRole("option", { name: "deepseek-chat" })).toBeVisible();
  });

  it("2. 双模型机制：模式切换、预设提供商及本地存储持久化", () => {
    // 初始默认为平台内置模型
    expect(getStoredAiMode()).toBe("platform");

    // 切换至自定义 API 模式
    setStoredAiMode("custom");
    expect(getStoredAiMode()).toBe("custom");

    // 验证服务商预设
    expect(API_PRESETS.deepseek.endpoint).toBe("https://api.deepseek.com/v1");
    expect(API_PRESETS.deepseek.defaultModel).toBe("deepseek-chat");
    expect(API_PRESETS.siliconflow.endpoint).toBe("https://api.siliconflow.cn/v1");
    expect(API_PRESETS.openai.endpoint).toBe("https://api.openai.com/v1");

    // 保存自定义 API 参数
    saveStoredCustomConfig({
      providerPreset: "deepseek",
      endpoint: "https://api.deepseek.com/v1",
      apiKey: "sk-test-secret-123456",
      model: "deepseek-reasoner",
      temperature: 0.6,
      maxTokens: 8192,
    });

    const retrieved = getStoredCustomConfig();
    expect(retrieved.apiKey).toBe("sk-test-secret-123456");
    expect(retrieved.model).toBe("deepseek-reasoner");
    expect(retrieved.temperature).toBe(0.6);
    expect(retrieved.maxTokens).toBe(8192);
  });

  it("3. 自定义 API 连接测试有效性判定 (网络成功与失败反馈)", async () => {
    // 模拟成功响应
    vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
      if (url.includes("/chat/completions")) {
        return Response.json({
          choices: [{ message: { role: "assistant", content: "pong" } }],
        });
      }
      return Response.error();
    });

    const successRes = await testCustomApiConnection({
      providerPreset: "deepseek",
      endpoint: "https://api.deepseek.com/v1",
      apiKey: "sk-valid-key",
      model: "deepseek-chat",
      temperature: 0.7,
      maxTokens: 100,
    });

    expect(successRes.ok).toBe(true);
    expect(successRes.message).toContain("连接成功");

    // 模拟失败情况 (401 密钥失效)
    vi.stubGlobal("fetch", async () => {
      return new Response(JSON.stringify({ error: { message: "Invalid API Key" } }), {
        status: 401,
        statusText: "Unauthorized",
      });
    });

    const failRes = await testCustomApiConnection({
      providerPreset: "deepseek",
      endpoint: "https://api.deepseek.com/v1",
      apiKey: "sk-invalid-key",
      model: "deepseek-chat",
      temperature: 0.7,
      maxTokens: 100,
    });

    expect(failRes.ok).toBe(false);
    expect(failRes.message).toContain("Invalid API Key");
  });

  it("4. 技法载入引擎：西方古典占星各技法提取格式化", () => {
    const mockAstroChart = {
      name: "星盘测试例",
      kind: "astrology",
      params: {
        date: "1995-10-24",
        time: "14:30:00",
        zone: "+08:00",
        latitude: 31.23,
        longitude: 121.47,
        gender: "male",
        hsys: 0,
      },
      result: {
        objects: {
          Sun: { sign: "Scorpio", signLon: 0.5, house: 9, speed: 0.98 },
          Moon: { sign: "Scorpio", signLon: 15.2, house: 9, speed: 12.5 },
          Mars: { sign: "Sagittarius", signLon: 12.0, house: 10, speed: 0.7 },
          Asc: { sign: "Aquarius", signLon: 8.5 },
          MC: { sign: "Scorpio", signLon: 25.0 },
        },
        houses: [
          { sign: "Aquarius", cusp: 8.5 },
          { sign: "Pisces", cusp: 8.5 },
        ],
        aspects: [
          { name1: "Sun", name2: "Moon", aspect: "Conjunction", orb: 14.7, applying: false },
        ],
      },
    };

    const ctx = extractChartTechniqueContext(mockAstroChart, ["natal", "aspects", "firdaria"]);
    expect(ctx.title).toBe("星盘测试例");
    expect(ctx.techniquesUsed).toContain("本命星曜与宫位");
    expect(ctx.techniquesUsed).toContain("相位格局与出入相");
    expect(ctx.techniquesUsed).not.toContain("法达星限推运 (Firdaria)");
    expect(ctx.missingTechniques).toContain("法达星限推运 (Firdaria)");

    // 检查结构化文本内容
    expect(ctx.fullText).toContain("太阳 ☉: 天蝎座");
    expect(ctx.fullText).toContain("上升命度 ASC: 水瓶座");
    expect(ctx.fullText).toContain("整宫制 (Whole Sign)");
    expect(ctx.fullText).toContain("合相 0°");

    // 检查生成的专家系统提示词
    const systemPrompt = buildExpertSystemPrompt(ctx.fullText);
    expect(systemPrompt).toContain("玄语权威跨流派学术命理与占星总顾问");
    expect(systemPrompt).toContain("严谨考证");
    expect(systemPrompt).toContain("反对宿命论");
  });

  it("5. 技法载入引擎：四柱八字与紫微斗数多技法格式化", () => {
    const mockBaziChart = {
      name: "八字乾造例",
      kind: "bazi",
      params: {
        date: "1990-05-15",
        gender: "male",
      },
      result: {
        fourColumns: {
          year: { ganzi: "庚午", stem: "庚", branch: "午", relative: "正官", naying: "路旁土" },
          month: { ganzi: "辛巳", stem: "辛", branch: "巳", relative: "七杀", naying: "白蜡金" },
          day: { ganzi: "乙亥", stem: "乙", branch: "亥", relative: "日元", naying: "山头火" },
          time: { ganzi: "壬午", stem: "壬", branch: "午", relative: "正印", naying: "杨柳木" },
        },
        direction: [
          { age: 3, ganzi: "壬午", relative: "正印" },
          { age: 13, ganzi: "癸未", relative: "偏印" },
        ],
        houses: [
          { name: "命宫", ganzi: "丙寅", majorStars: [{ name: "紫微", brightness: "庙" }] },
          { name: "身宫", ganzi: "戊辰", majorStars: [{ name: "天府", brightness: "旺" }] },
        ],
      },
    };

    const ctx = extractChartTechniqueContext(mockBaziChart, ["bazi", "dayun", "ziwei"]);
    expect(ctx.techniquesUsed).toContain("八字四柱与十神");
    expect(ctx.techniquesUsed).toContain("大运交运与流年");
    expect(ctx.techniquesUsed).toContain("紫微斗数全景与四化");

    expect(ctx.fullText).toContain("年柱: 庚午 (正官) [纳音: 路旁土]");
    expect(ctx.fullText).toContain("日柱(日元): 乙亥");
    expect(ctx.fullText).toContain("3岁: 壬午 (正印)");
    expect(ctx.fullText).toContain("命宫 [丙寅]: 紫微(庙)");
  });

  it("6. AIPanel 内免登录下进行技法勾选、快捷灵感提问与流式对话触发", async () => {
    render(
      <AIPanel
        session={null}
        currentChart={{
          name: "实时命盘",
          kind: "astrology",
          params: { date: "2000-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120, gender: "female" },
          coreVersion: "v1",
          result: {},
          calculatedAt: "2026-10-01",
        }}
      />
    );

    // 技法使用可搜索多选菜单，首项之外的选择收在计数中。
    const techniques = screen.getByRole("combobox", { name: "选择命盘技法" });
    fireEvent.mouseDown(techniques);
    fireEvent.click(techniques);
    expect(await screen.findByRole("option", { name: "星盘" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("option", { name: "八字" })).toHaveAttribute("aria-selected", "true");
    fireEvent.click(screen.getByRole("option", { name: "八字" }));
    expect(screen.getByRole("option", { name: "八字" })).toHaveAttribute("aria-selected", "false");
    fireEvent.click(screen.getByRole("option", { name: "八字" }));
    expect(screen.getByRole("option", { name: "八字" })).toHaveAttribute("aria-selected", "true");
    fireEvent.keyDown(techniques, { key: "Escape" });
    await waitFor(() => expect(techniques).toHaveAttribute("aria-expanded", "false"));
    expect(screen.getAllByText(/已选择命盘：实时命盘/)[0]).toBeVisible();

    // 验证灵感预设按钮
    fireEvent.click(screen.getByText("更多提问灵感", { selector: "summary" }));
    const inspirationBtn = screen.getByRole("button", { name: "一生格局核心与大运起伏走势" });
    fireEvent.click(inspirationBtn);

    const questionInput = screen.getByRole("textbox", { name: "输入研判问题" }) as HTMLTextAreaElement;
    expect(questionInput.value).toBe("一生格局核心与大运起伏走势");

    // 触发发送按钮 (圆形发送按钮)
    const sendBtn = screen.getByRole("button", { name: "发送消息" });
    await waitFor(() => expect(sendBtn).toBeEnabled());

    // 模拟流式生成
    await act(async () => {
      fireEvent.click(sendBtn);
    });

    // 本机模式如实说明结果范围，不把规则提示冒充模型解读。
    await waitFor(
      () => expect(document.body.textContent).toMatch(/本机资料提示/),
      { timeout: 20000 },
    );
    expect(document.body.textContent).toContain("不根据关键词生成具体盘面断语");
    const stopBtn = screen.queryByTitle("停止生成");
    if (stopBtn) {
      fireEvent.click(stopBtn);
    }
  });
});
