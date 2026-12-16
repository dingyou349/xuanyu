// @ts-nocheck
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { TarotCardDetailDrawer } from "../src/renderers/tarot/TarotCardDetailDrawer";
import { TarotSpreadBoard } from "../src/renderers/tarot/TarotSpread";
import { sourceDeck } from "../src/renderers/tarot/starqueNativeContract";
import { PERSONAL_KEY } from "../src/renderers/tarot/decks/personalMeanings";

const bridge = vi.hoisted(() => ({ isTauri: vi.fn(() => true), invoke: vi.fn() }));
vi.mock("../src/platform/tauriBridge", () => ({
  isTauri: bridge.isTauri,
  invokeUniversalBackendRpc: bridge.invoke,
}));

function mockNativeReturn(endpoint: string, request: any) {
  const count = 3;
  const reading = {
    deckId: request.deckId,
    spreadType: request.spreadType,
    seed: request.seed,
    draws: Array.from({ length: count }, (_, i) => ({
      cardId: i,
      isReversed: false,
      position: { i: i + 1, label: "牌位" + (i + 1) },
      card: i === 0
        ? {
            id: 0,
            sid: "p06",
            name_cn: "钱币六",
            name_en: "Six of Pentacles",
            arcana: "minor",
            suit: "pentacles",
            number: 6,
            element: "earth",
            symbol: "●",
            astro: "taurus",
            path: 26,
            sephira: 6,
            decanTitle: "Success",
            decanPlanet: "moon",
            decanSign: "taurus",
            keywords_upright: ["慷慨", "施舍", "分享", "平衡"],
            keywords_reversed: ["自私", "吝啬", "债务", "不公"],
          }
        : {
            id: i,
            sid: "card" + i,
            name_cn: "其他牌" + i,
            name_en: "Other Card " + i,
            arcana: "major",
            number: i,
            keywords: ["测试"],
          },
    })),
    summary: { majors: 0, courts: 0, reversed: 0 },
  };
  return {
    ResultCode: 0,
    Result: {
      reading,
      reportPreview: "[牌阵综览]\n测试报告文本",
      completeCoreReportAvailable: true,
    },
  };
}

describe("TarotCardDetailDrawer 单卡全景详情抽屉", () => {
  beforeEach(() => {
    localStorage.clear();
    bridge.isTauri.mockReturnValue(true);
    bridge.invoke.mockReset().mockImplementation(mockNativeReturn);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("1:1 对齐星阙端：左画右典 4 章页签与全文展开完整呈现对应复合、四轨牌义、双轨读法、主题占断、自问与个人牌义", () => {
    const card = {
      id: 68,
      sid: "p06",
      name_cn: "钱币六",
      name_en: "Six of Pentacles",
      arcana: "minor",
      suit: "pentacles",
      number: 6,
      element: "earth",
      symbol: "●",
      astro: "taurus",
      path: 26,
      sephira: 6,
      decanTitle: "Success",
      decanPlanet: "moon",
      decanSign: "taurus",
      meaningsManual: { up: "公平分享与施舍", rev: "不公与借贷纠纷" },
      meanings: { up: ["慷慨的主人与乞讨者"], rev: ["欲望与妒忌"] },
    };
    const deck = sourceDeck("rws");
    const onClose = vi.fn();
    const onAskAi = vi.fn();

    render(
      <TarotCardDetailDrawer
        card={card}
        deck={deck}
        visible={true}
        onClose={onClose}
        onAskAi={onAskAi}
        view={{ variant: "rws", astroModern: false }}
      />
    );

    // 1. 标题与直显卡画 + 问 AI 按钮
    expect(screen.getByText(/Six of Pentacles/)).toBeDefined();
    expect(screen.getByRole("tab", { name: "本阵与牌义" })).toHaveAttribute("aria-selected", "true");

    // 默认首章：牌义四轨与逆位多视角
    expect(screen.getByText("牌义四轨")).toBeDefined();
    expect(screen.getAllByText(/逐牌义/).length).toBeGreaterThan(0);
    expect(screen.getByText(/公平分享与施舍/)).toBeDefined();
    expect(screen.getAllByText(/Waite 1911/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/数字度/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/传统义/).length).toBeGreaterThan(0);
    expect(screen.getByText("逆位多视角")).toBeDefined();
    expect(screen.getAllByText(/通则速查/).length).toBeGreaterThan(0);

    // 2. 切「对应与符号」：对应复合
    fireEvent.click(screen.getByRole("tab", { name: "对应与符号" }));
    expect(screen.getByText("对应复合")).toBeDefined();
    expect(screen.getAllByText(/秘传称号/).length).toBeGreaterThan(0);
    expect(screen.getByText(/Lord of Success/)).toBeDefined();
    expect(screen.getAllByText(/计时对应/).length).toBeGreaterThan(0);

    // 3. 切「主题与自问」：主题占断
    fireEvent.click(screen.getByRole("tab", { name: "主题与自问" }));
    expect(screen.getByText("主题占断")).toBeDefined();
    expect(screen.getAllByText(/感情/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/财务/).length).toBeGreaterThan(0);

    // 4. 切「全部」：全文展开可同时操作个人牌义
    fireEvent.click(screen.getByRole("tab", { name: "全部" }));
    expect(screen.getByText("对应复合")).toBeDefined();
    expect(screen.getByText("牌义四轨")).toBeDefined();
    expect(screen.getByText("主题占断")).toBeDefined();
    expect(screen.getByText("个人牌义(仅存本机)")).toBeDefined();
    const textarea = screen.getByPlaceholderText(/写下只属于你的这张牌/) as HTMLTextAreaElement;
    fireEvent.change(textarea, { target: { value: "我的专属钱币六感悟：流动的善意" } });
    fireEvent.click(screen.getByRole("button", { name: "保存" }));

    // 验证保存进 localStorage
    const stored = JSON.parse(localStorage.getItem(PERSONAL_KEY) || "{}");
    expect(stored["p06"]).toBe("我的专属钱币六感悟：流动的善意");

    // 点击清除按钮
    const clearBtn = screen.getByRole("button", { name: "清除" });
    fireEvent.click(clearBtn);
    const storedAfter = JSON.parse(localStorage.getItem(PERSONAL_KEY) || "{}");
    expect(storedAfter["p06"]).toBeFalsy();

    // 点击「问 AI 此牌」关闭浮窗并触发 AI 问策回调
    fireEvent.click(screen.getByRole("button", { name: /问 AI 此牌/ }));
    expect(onAskAi).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalled();

    // 点击关闭按钮触发 onClose
    const closeBtn = screen.getByLabelText("关闭详情面板");
    fireEvent.click(closeBtn);
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it("大阿卡纳卡牌：完整呈现双轨读法、希伯来字母门户、自问与牌面笔记", () => {
    const majorCard = {
      id: 1,
      sid: "the_magician",
      name_cn: "魔术师",
      name_en: "The Magician",
      arcana: "major",
      number: 1,
      element: "air",
      symbol: "Ⅰ",
      hebrew: "Beth",
      astro: "Mercury",
      meaningsManual: { up: "创造力与显化", rev: "欺瞒与能量阻滞" },
    };
    const deck = sourceDeck("rws");
    const onClose = vi.fn();

    render(
      <TarotCardDetailDrawer
        card={majorCard}
        deck={deck}
        visible={true}
        onClose={onClose}
        view={{ variant: "rws" }}
      />
    );

    // 切至「全部」一次核对全部 8 维大牌专属字段
    fireEvent.click(screen.getByRole("tab", { name: "全部" }));

    // 1. 标题与字母
    expect(screen.getByText(/The Magician/)).toBeDefined();
    expect(screen.getAllByText(/字母/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Beth/).length).toBeGreaterThan(0);

    // 2. 双轨读法
    expect(screen.getByText("双轨读法(大体 / 两性)")).toBeDefined();
    expect(screen.getAllByText(/大体上/).length).toBeGreaterThan(0);

    // 3. 可就此牌自问
    expect(screen.getByText("可就此牌自问")).toBeDefined();

    // 4. 牌面笔记
    expect(screen.getByText("牌面笔记")).toBeDefined();
    expect(screen.getAllByText(/图景/).length).toBeGreaterThan(0);
  });

  it("在牌阵中点击卡牌时，右侧抽屉面板能够顺利打开", async () => {
    const { container } = render(<TarotSpreadBoard />);

    // 等待 Rust 排盘就绪
    await waitFor(() => expect(screen.getAllByText("钱币六").length).toBeGreaterThan(0));

    // 抽屉初始不可见
    expect(screen.queryByRole("dialog", { name: "单卡全景详情" })).toBeNull();

    // 点击牌阵中的卡牌槽
    const cardSlot = container.querySelector(".tarot-card-slot");
    expect(cardSlot).not.toBeNull();
    fireEvent.click(within(cardSlot!).getByRole("button", { name: /^查看.*牌位/ }));

    // 抽屉应滑出并展示卡牌详情
    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: "单卡全景详情" })).not.toBeNull();
      expect(screen.getByText(/Six of Pentacles 钱币六/)).toBeDefined();
    });

    // 点击遮罩应关闭抽屉
    const overlay = screen.getByTestId("technique-glass-backdrop");
    expect(overlay).not.toBeNull();
    fireEvent.click(overlay!);

    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: "单卡全景详情" })).toBeNull();
    });
  });

  it("直接选中指定牌位更新盘内精判卡，再打开详情并在同阵中连续翻阅", async () => {
    render(<TarotSpreadBoard />);
    const second = await screen.findByRole("button", { name: /查看牌位2牌位：其他牌1/ });
    // 第一次点击未选中卡牌：先更新盘内轻量化单牌精判卡，不直接弹窗打断浏览
    fireEvent.click(second);
    expect(screen.getByTestId("tarot-card-inspector")).toHaveTextContent("其他牌1");
    expect(screen.queryByRole("dialog", { name: "单卡全景详情" })).toBeNull();
    // 再次点击当前已选卡牌（或点击「单卡全典」）打开 8 维全景详情
    fireEvent.click(second);
    await waitFor(() => {
      const dialog = screen.getByRole("dialog", { name: "单卡全景详情" });
      expect(within(dialog).getAllByText(/第 2\/3 牌 · 牌位2/).length).toBeGreaterThan(0);
    });

    // 支持键盘 → 键与按钮切牌
    fireEvent.keyDown(window, { key: "ArrowRight" });
    await waitFor(() => {
      const dialog = screen.getByRole("dialog", { name: "单卡全景详情" });
      expect(within(dialog).getAllByText(/第 3\/3 牌 · 牌位3/).length).toBeGreaterThan(0);
    });
    fireEvent.click(screen.getAllByRole("button", { name: /上一牌位/ })[0]);
    await waitFor(() => {
      const dialog = screen.getByRole("dialog", { name: "单卡全景详情" });
      expect(within(dialog).getAllByText(/第 2\/3 牌 · 牌位2/).length).toBeGreaterThan(0);
    });
  });

  it("放大当前牌位的本地牌图，关闭大图后回到同一张牌的详情", async () => {
    render(<TarotSpreadBoard />);
    fireEvent.click(await screen.findByRole("button", { name: /查看牌位1牌位：钱币六/ }));
    const details = screen.getByRole("dialog", { name: "单卡全景详情" });
    const readingBody = details.querySelector(".tarot-card-detail-body");
    readingBody.scrollTop = 180;
    const trigger = within(details).getByRole("button", { name: "放大牌面" });
    trigger.focus();
    fireEvent.click(trigger);

    const preview = await screen.findByRole("dialog", { name: "钱币六" });
    expect(within(preview).getByRole("img", { name: "钱币六" })).toHaveAttribute("src", "tarot-art/rws/pe06.webp");
    fireEvent.keyDown(within(preview).getByRole("button", { name: "关闭牌面预览" }), { key: "Escape" });
    await waitFor(() => expect(preview).not.toBeInTheDocument());
    expect(details.querySelector(".tarot-card-detail-body")).toBe(readingBody);
    expect(readingBody.scrollTop).toBe(180);
    expect(within(details).getAllByText(/第 1\/3 牌 · 牌位1/)[0]).toBeVisible();
    await waitFor(() => expect(trigger).toHaveFocus());
  });

  it("没有对应牌图时，放大查看显示本牌符号", async () => {
    const card = { sid: "wands_01", name_cn: "权杖一", arcana: "minor", suit: "wands", number: 1, symbol: "◆" };
    render(<TarotCardDetailDrawer card={card} deck={sourceDeck("thoth")} visible onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "放大牌面" }));
    const preview = await screen.findByRole("dialog", { name: "权杖一" });
    expect(within(preview).getByText("◆", { exact: true })).toBeVisible();
    expect(within(preview).getByText("此牌以符号呈现")).toBeVisible();
  });

  it("单张逆位的大图保留实际牌面朝向，图片加载失败时显示符号", async () => {
    const card = { sid: "the_magician", name_cn: "魔术师", arcana: "major", number: 1, symbol: "Ⅰ" };
    render(<TarotCardDetailDrawer card={card} deck={sourceDeck("rws")} visible onClose={vi.fn()}
      draws={[{ card, isReversed: true }]} />);
    fireEvent.click(screen.getByRole("button", { name: "放大牌面" }));
    const preview = await screen.findByRole("dialog", { name: "魔术师" });
    const artwork = within(preview).getByRole("img", { name: "魔术师" });
    expect(artwork).toHaveClass("rotate-180");
    expect(within(preview).getByText("逆位", { exact: true })).toBeVisible();

    fireEvent.error(artwork);
    expect(within(preview).getByText("Ⅰ", { exact: true })).toBeVisible();
    expect(within(preview).getByText("牌图加载失败，显示牌面符号")).toBeVisible();
  });

  it("PC 端点击牌面微操作「详情」直达单卡全典；移动端单击任意未选中牌即刻滑出单卡全典", async () => {
    // 1. PC 端：点击未选中牌位的悬浮「详情」按钮直接打开详情
    const { unmount } = render(<TarotSpreadBoard />);
    await screen.findByRole("button", { name: /查看牌位2牌位：其他牌1/ });
    const quickDetailBtn = screen.getByRole("button", { name: "打开其他牌1单卡详情" });
    fireEvent.click(quickDetailBtn);
    await waitFor(() => {
      const dialog = screen.getByRole("dialog", { name: "单卡全景详情" });
      expect(within(dialog).getAllByText(/第 2\/3 牌 · 牌位2/).length).toBeGreaterThan(0);
    });
    unmount();

    // 2. 移动端（<=767px）：单击未选中牌位即刻选中并弹出底部详情抽屉，无需二次点击
    const origMatchMedia = window.matchMedia;
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: query.includes("767") || query.includes("639") || query.includes("768"),
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));
    try {
      render(<TarotSpreadBoard />);
      const secondMobile = await screen.findByRole("button", { name: /查看牌位2牌位：其他牌1/ });
      fireEvent.click(secondMobile);
      await waitFor(() => {
        const dialog = screen.getByRole("dialog", { name: "单卡全景详情" });
        expect(within(dialog).getAllByText(/第 2\/3 牌 · 牌位2/).length).toBeGreaterThan(0);
      });
    } finally {
      window.matchMedia = origMatchMedia;
    }
  });
});
