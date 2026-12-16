import { afterEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { MobileTechniquesPage } from "../src/MobileTechniquesPage";
import { TechniquePicker } from "../src/pages/technique/TechniquePicker";
import { TECHNIQUE_MENU } from "../src/design/techniqueMenu";

/** Controllable matchMedia stub matching the useCompactViewport contract. */
function stubViewport(matches: boolean, media = "(max-width: 767px)") {
  let value = matches;
  const listeners = new Set<() => void>();
  const query = {
    get matches() {
      return value;
    },
    media,
    onchange: null,
    addEventListener: (_type: string, listener: () => void) => listeners.add(listener),
    removeEventListener: (_type: string, listener: () => void) => listeners.delete(listener),
    addListener: (listener: () => void) => listeners.add(listener),
    removeListener: (listener: () => void) => listeners.delete(listener),
    dispatchEvent: () => true,
  };
  vi.stubGlobal("matchMedia", () => query);
  return {
    set(next: boolean) {
      value = next;
      listeners.forEach((listener) => listener());
    },
  };
}

function mountLibrary() {
  const onSelectTarget = vi.fn();
  const view = render(<MobileTechniquesPage modules={[]} kind="astrology" onSelectTechnique={vi.fn()}
    onSelectTarget={onSelectTarget} />);
  return { ...view, onSelectTarget };
}

afterEach(() => {
  window.localStorage.removeItem("xuanyu.technique.recent.v1");
  vi.unstubAllGlobals();
});

it("工作台技法切换也能按雷诺曼找到塔罗", () => {
  const onSelect = vi.fn();
  const onClose = vi.fn();
  render(<TechniquePicker open currentMenuId="astrochart" onClose={onClose} onSelect={onSelect} />);
  fireEvent.change(screen.getByRole("searchbox", { name: "搜索技法" }), { target: { value: "雷诺曼" } });
  const tarot = screen.getByRole("button", { name: /^塔罗/ });
  expect(tarot).not.toHaveTextContent("参数可选雷诺曼");
  fireEvent.click(tarot);
  expect(onSelect).toHaveBeenCalledWith("tarot", "tarot", undefined);
  expect(onClose).toHaveBeenCalledOnce();
});

it.each([
  ["泛音盘", /调波盘.*泛音.*谐波/, "harmonic"],
  ["harmonic", /调波盘.*泛音.*谐波/, "harmonic"],
  ["德国占星", /量化盘.*90°中点盘/, "germanytech"],
])("搜索别称 %s 能直接找到对应子技法", (query, label, subtab) => {
  stubViewport(true);
  const { onSelectTarget } = mountLibrary();
  const catalogue = screen.getByRole("region", { name: "技法库" });
  fireEvent.change(within(catalogue).getByRole("searchbox", { name: "搜索排盘技法" }), { target: { value: query } });
  const children = within(catalogue).getByRole("group", { name: "辅盘子技法" });
  expect(within(children).getAllByRole("button")).toHaveLength(1);
  fireEvent.click(within(children).getByRole("button", { name: label }));
  expect(onSelectTarget).toHaveBeenCalledExactlyOnceWith("auxchart", subtab);
});

it("工作台搜索泛音盘自动展开调波盘入口", () => {
  const onSelect = vi.fn();
  const onClose = vi.fn();
  render(<TechniquePicker open currentMenuId="astrochart" onClose={onClose} onSelect={onSelect} />);
  fireEvent.change(screen.getByRole("searchbox", { name: "搜索技法" }), { target: { value: "泛音盘" } });
  fireEvent.click(screen.getByRole("button", { name: /调波盘.*泛音.*谐波/ }));
  expect(onSelect).toHaveBeenCalledWith("germany", "auxchart", "harmonic");
  expect(onClose).toHaveBeenCalledOnce();
});

describe("工作台技法选择器", () => {
  it("手机可切换常用与最近技法，并直接打开准确的子技法", () => {
    stubViewport(true);
    window.localStorage.setItem("xuanyu.technique.recent.v1", JSON.stringify([
      { menuId: "auxchart", subtabId: "harmonic" },
      { menuId: "auxchart", subtabId: "relocation" },
      { menuId: "removed-menu" },
      { menuId: "auxchart", subtabId: "removed-tab" },
      { menuId: "auxchart", subtabId: "harmonic" },
      { menuId: "bazi" },
    ]));
    const onSelect = vi.fn();
    render(<TechniquePicker open shortcuts={["bazi"]} currentMenuId="auxchart" currentSubtabId="harmonic"
      onClose={vi.fn()} onSelect={onSelect} />);

    expect(screen.getByRole("region", { name: "我的常用" })).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "最近打开" }));
    const recent = screen.getByRole("region", { name: "最近打开" });
    expect(within(recent).getAllByRole("button").map(button => button.textContent)).toEqual(["调波盘", "重置盘", "八字"]);
    expect(within(recent).getByRole("button", { name: "调波盘" })).toHaveAttribute("aria-current", "page");
    fireEvent.click(within(recent).getByRole("button", { name: "重置盘" }));
    expect(onSelect).toHaveBeenCalledExactlyOnceWith("germany", "auxchart", "relocation");
    fireEvent.change(screen.getByRole("searchbox", { name: "搜索技法" }), { target: { value: "泛音盘" } });
    expect(screen.queryByRole("region", { name: "最近打开" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "清空搜索" }));
    expect(screen.getByRole("region", { name: "最近打开" })).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "命" }));
    expect(screen.queryByRole("region", { name: "最近打开" })).toBeNull();
  });

  it("手机常用技法沿用已选顺序并直达相应工作台，搜索时收起", () => {
    stubViewport(true);
    const onSelect = vi.fn();
    render(<TechniquePicker open currentMenuId="astrochart" onClose={vi.fn()} onSelect={onSelect}
      shortcuts={["astrology", "direction", "bazi", "bazi", "removed-kind"]} />);
    const shortcuts = screen.getByRole("region", { name: "我的常用" });
    expect(within(shortcuts).getAllByRole("button").map(button => button.textContent)).toEqual(["占星", "星运", "八字"]);
    expect(within(shortcuts).getByRole("button", { name: "占星" })).toHaveAttribute("aria-current", "page");
    fireEvent.click(within(shortcuts).getByRole("button", { name: "星运" }));
    expect(onSelect).toHaveBeenCalledExactlyOnceWith("astrology", "direction", undefined);
    fireEvent.change(screen.getByRole("searchbox", { name: "搜索技法" }), { target: { value: "八字" } });
    expect(screen.queryByRole("region", { name: "我的常用" })).toBeNull();
  });

  it("按实际工作台标出当前技法，在桌面并排展示子技法和经过筛选的目录", () => {
    stubViewport(false);
    const onSelect = vi.fn();
    render(<TechniquePicker open currentMenuId="direction" onClose={vi.fn()} onSelect={onSelect} />);

    expect(screen.getByRole("button", { name: "星运" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("button", { name: "塔罗" })).toBeVisible();
    expect(screen.getByRole("button", { name: /^占星/ })).not.toHaveAttribute("aria-current");
    const categories = screen.getByRole("navigation", { name: "技法分类" });
    fireEvent.click(within(categories).getByRole("button", { name: "命" }));
    expect(screen.queryByRole("button", { name: /^塔罗/ })).not.toBeInTheDocument();

    const expand = screen.getByRole("button", { name: "展开「辅盘」的子技法" });
    fireEvent.click(expand);
    const children = screen.getByRole("region", { name: "辅盘的子技法" });
    expect(expand).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("button", { name: /^八字/ })).toBeVisible();
    fireEvent.click(within(children).getByRole("button", { name: "调波盘" }));
    expect(onSelect).toHaveBeenCalledWith("germany", "auxchart", "harmonic");
  });

  it("手机上点整行进入子技法，返回后恢复分类和原行焦点", () => {
    stubViewport(true);
    const onSelect = vi.fn();
    render(<TechniquePicker open currentMenuId="cntradition" currentSubtabId="cuangong12" onClose={vi.fn()} onSelect={onSelect} />);

    const categories = screen.getByRole("navigation", { name: "技法分类" });
    fireEvent.click(within(categories).getByRole("button", { name: "工具" }));
    const entry = screen.getByRole("button", { name: /^辅助/ });
    fireEvent.click(entry);
    expect(onSelect).not.toHaveBeenCalled();
    const children = screen.getByRole("region", { name: "辅助的子技法" });
    expect(within(children).getByRole("button", { name: "十二串宫" })).toHaveAttribute("aria-current", "page");
    expect(screen.queryByRole("navigation", { name: "技法分类" })).not.toBeInTheDocument();

    fireEvent.click(within(children).getByRole("button", { name: "返回技法列表" }));
    expect(screen.getByRole("button", { name: "工具" })).toHaveAttribute("aria-pressed", "true");
    expect(entry).toHaveFocus();
    fireEvent.click(entry);
    fireEvent.click(screen.getByRole("button", { name: "进入辅助" }));
    expect(onSelect).toHaveBeenCalledWith("auxiliary-gong12", "cntradition", undefined);
  });

  it("手机的软键盘改变可视区域时，抽屉随之调整并保留查询", () => {
    stubViewport(true);
    const viewport = Object.assign(new EventTarget(), { height: window.innerHeight, offsetTop: 0, scale: 1 });
    vi.stubGlobal("visualViewport", viewport);
    render(<TechniquePicker open onClose={vi.fn()} onSelect={vi.fn()} />);

    const overlay = screen.getByRole("dialog", { name: "切换技法" }).closest<HTMLElement>(".xy-technique-picker-overlay")!;
    const search = screen.getByRole("searchbox", { name: "搜索技法" });
    fireEvent.change(search, { target: { value: "十二串宫" } });
    act(() => {
      viewport.height -= 250;
      viewport.dispatchEvent(new Event("resize"));
    });
    expect(overlay.style.getPropertyValue("--xy-overlay-inset-bottom")).toBe("250px");
    expect(search).toHaveValue("十二串宫");
    expect(screen.getByRole("button", { name: /十二串宫.*辅助/ })).toBeVisible();

    act(() => {
      viewport.height = window.innerHeight;
      viewport.dispatchEvent(new Event("resize"));
    });
    expect(overlay.style.getPropertyValue("--xy-overlay-inset-bottom")).toBe("");
  });

  it("跨分类搜索已有别称，提供空结果与清除，并用 Enter 打开子技法", () => {
    stubViewport(false);
    const onSelect = vi.fn();
    render(<TechniquePicker open currentMenuId="astrochart" onClose={vi.fn()} onSelect={onSelect} />);
    fireEvent.click(screen.getByRole("button", { name: "卜" }));
    const search = screen.getByRole("searchbox", { name: "搜索技法" });
    fireEvent.change(search, { target: { value: "zyxw没有结果" } });
    expect(screen.getByText("未找到匹配的技法")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "清空搜索" }));
    expect(search).toHaveValue("");
    expect(screen.getByRole("button", { name: "卜" })).toHaveAttribute("aria-pressed", "true");

    fireEvent.change(search, { target: { value: "泛音盘" } });
    const result = screen.getByRole("button", { name: /调波盘.*泛音.*谐波.*辅盘/ });
    fireEvent.keyDown(search, { key: "ArrowDown" });
    expect(result).toHaveFocus();
    fireEvent.keyDown(search, { key: "Enter", isComposing: true });
    expect(onSelect).not.toHaveBeenCalled();
    fireEvent.keyDown(search, { key: "Enter" });
    expect(onSelect).toHaveBeenCalledWith("germany", "auxchart", "harmonic");
  });
});

describe("万象技法库", () => {
  it("与星阙的三个导航分类对齐，数算、分至和工具页各在所属分类", () => {
    mountLibrary();
    const categories = within(screen.getByRole("navigation", { name: "术数境界分类" }));
    expect(categories.getAllByRole("button").map(button => button.querySelector(".realm-tab-count")?.textContent))
      .toEqual(["29", "10", "9", "10"]);
    for (const [category, entries] of [
      ["命盘与推运", ["辅盘", "合盘", "数算"]],
      ["易与三式", ["分至", "塔罗"]],
      ["工具工作台", ["AI分析", "玄学史", "数据库", "典籍", "验证"]],
    ] as const) {
      const list = within(screen.getByRole("region", { name: category }));
      for (const label of entries) expect(list.getByRole("button", { name: label })).toBeVisible();
    }
  });

  it("数算使用参考端全称，邵子参评数不会打开邵子神数", () => {
    const { onSelectTarget } = mountLibrary();
    const digits = within(screen.getByRole("group", { name: "数算子技法" }));
    expect(digits.getAllByRole("button").map(button => button.textContent)).toEqual([
      "邵子神数", "铁板神数", "鬼谷分定经", "北极神数", "南极神数", "蠢子数", "邵子参评数", "河洛理数", "神数正传",
    ]);
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "参评数" } });
    expect(digits.getAllByRole("button")).toHaveLength(1);
    fireEvent.click(digits.getByRole("button", { name: "邵子参评数" }));
    expect(onSelectTarget).toHaveBeenCalledExactlyOnceWith("shusuan", "canping");
  });

  it.each([
    ["ACG", "辅盘", "占星地图", "auxchart", "locastro"],
    ["微黄道", "辅盘", "巴比伦", "auxchart", "babylon"],
    ["davison", "合盘", "时空中点盘", "relativechart", "TimeSpace"],
    ["marks", "合盘", "马克斯盘", "relativechart", "Marks"],
    ["中点合成", "合盘", "组合盘", "relativechart", "Composite"],
    ["大定神数", "数算", "神数正传", "shusuan", "zhengchuan"],
    ["日子馆", "黄历", "日子馆", "calendar", "rizi"],
  ])("把搜索别称 %s 解析为准确的子技法目标", (query, group, label, menu, subtab) => {
    const { onSelectTarget } = mountLibrary();
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: query } });
    const children = within(screen.getByRole("group", { name: `${group}子技法` }));
    expect(children.getAllByRole("button")).toHaveLength(1);
    fireEvent.click(children.getByRole("button", { name: label }));
    expect(onSelectTarget).toHaveBeenCalledExactlyOnceWith(menu, subtab);
  });

  it.each([
    ["行星中点", "行星中点", "midpoints"], ["90°中点盘", "90°中点盘", "dial90"],
    ["９０度盘", "90°中点盘", "dial90"], ["图形星历", "图形星历", "ephemeris"], ["六宫框", "六宫框", "sixhouses"],
  ])("量化盘搜索 %s 直达 %s 视图", (query, label, view) => {
    const { onSelectTarget } = mountLibrary();
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: query } });
    const children = within(screen.getByRole("group", { name: "辅盘子技法" }));
    expect(children.getAllByRole("button")).toHaveLength(1);
    fireEvent.click(children.getByRole("button", { name: `量化盘 · ${label}` }));
    expect(onSelectTarget).toHaveBeenCalledExactlyOnceWith("auxchart", "germanytech", view);
  });

  it.each([false, true])("所有工作台各有一个入口，窄屏 = %s", (compact) => {
    stubViewport(compact);
    const { container } = mountLibrary();
    const names = [...container.querySelectorAll(".mobile-vertical-technique-tile .tile-name-label")]
      .map(label => label.textContent);
    const workbenches = TECHNIQUE_MENU.map(item => {
      if (item.id === "mingother") return "其他命理";
      if (item.id === "cnyibu") return "其他易卜";
      return item.label;
    });
    expect(names.sort()).toEqual(workbenches.sort());
    const categories = within(screen.getByRole("navigation", { name: "术数境界分类" })).getAllByRole("button");
    const counts = categories.map(button => Number(button.querySelector(".realm-tab-count")?.textContent));
    expect(counts[0]).toBe(names.length);
    expect(counts.slice(1).reduce((sum, count) => sum + count, 0)).toBe(names.length);
  });

  it.each(["雷诺曼", "lenormand"])("搜索 %s 能找到塔罗中的牌组入口", (query) => {
    const { onSelectTarget } = mountLibrary();
    fireEvent.change(screen.getByRole("searchbox", { name: "搜索排盘技法" }), { target: { value: query } });
    const tarot = screen.getByRole("button", { name: "塔罗" });
    expect(tarot).toHaveAccessibleDescription("参数可选雷诺曼");
    fireEvent.click(tarot);
    expect(onSelectTarget).toHaveBeenCalledExactlyOnceWith("tarot");
  });

  it("辅盘保留参考端子页顺序，变换盘可直达", () => {
    const { onSelectTarget } = mountLibrary();
    const aux = within(screen.getByRole("group", { name: "辅盘子技法" }));
    expect(aux.getAllByRole("button").map(button => button.textContent)).toEqual([
      "量化盘", "十三分盘", "十二分盘", "占星地图", "重置盘", "调波盘", "龙盘",
      "骰子", "卜卦盘", "择日盘", "世俗盘", "巴比伦", "变换盘", "黄道制",
    ]);
    fireEvent.click(aux.getByRole("button", { name: "变换盘" }));
    expect(onSelectTarget).toHaveBeenCalledExactlyOnceWith("auxchart", "transformchart");
  });
});
