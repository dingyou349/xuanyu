import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { MobileTechniquesPage } from "../src/MobileTechniquesPage";
import type { ModuleDefinition } from "../src/types";

function moduleCard(label: string): HTMLElement {
  const list = screen.getByRole("group", { name: "术数技法列表" });
  const tile = within(list).getAllByRole("button", { name: label })
    .find(button => button.classList.contains("mobile-vertical-technique-tile"));
  if (!tile) throw new Error("找不到模块卡: " + label);
  return tile.closest(".mobile-technique-card") as HTMLElement;
}

const modules: ModuleDefinition[] = [
  { kind: "astrology", label: "占星", group: "命", description: "西方本命", coverage: "complete-core", optionFields: [] },
  { kind: "bazi", label: "八字", group: "命", description: "东方命理", coverage: "complete-core", optionFields: [] },
  { kind: "qimen", label: "奇门", group: "卜", description: "九宫", coverage: "complete-core", optionFields: [] },
  { kind: "germany", label: "德国占星", group: "命", description: "量化与分盘", coverage: "complete-core", optionFields: [] },
  { kind: "composite", label: "组合盘", group: "命", description: "双人组合星盘", coverage: "complete-core", optionFields: [] },
  { kind: "tieban", label: "铁板神数", group: "命", description: "亲属年份", coverage: "complete-core", optionFields: [] },
];

function mount(onSelectTarget = vi.fn()) {
  const onSelectTechnique = vi.fn();
  render(<MobileTechniquesPage modules={modules} kind="astrology" onSelectTechnique={onSelectTechnique}
    onSelectTarget={onSelectTarget} />);
  return { onSelectTechnique, onSelectTarget };
}

it.each([
  ["占星", "西方本命"],
  ["辅盘", "14 个子技法"],
  ["合盘", "7 个子技法"],
])("技法卡片主按钮只显示名称：%s", (name, description) => {
  mount();
  const tile = within(moduleCard(name)).getByRole("button", { name });
  expect(tile.textContent?.trim()).toBe(name);
  expect(tile).toHaveAccessibleDescription(description);
});

describe("万象：子技法只由卡片承载", () => {
  it("使用参考端分组名称，并把德国占星作为量化盘的搜索别称", () => {
    const { onSelectTarget } = mount();
    expect(screen.queryByRole("button", { name: "德国占星" })).toBeNull();
    fireEvent.change(screen.getByRole("searchbox", { name: "搜索排盘技法" }), { target: { value: "德国占星" } });
    const tabs = within(moduleCard("辅盘")).getByRole("group", { name: "辅盘子技法" });
    expect(within(tabs).getAllByRole("button")).toHaveLength(1);
    fireEvent.click(within(tabs).getByRole("button", { name: /^量化盘/ }));
    expect(onSelectTarget).toHaveBeenCalledExactlyOnceWith("auxchart", "germanytech");
  });
  it("不再渲染独立的「按工作台查看子技法」折叠目录", () => {
    mount();
    expect(screen.queryByRole("button", { name: /按工作台查看子技法/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /匹配的子技法/ })).toBeNull();
    expect(document.querySelector(".mobile-subtechnique-catalog")).toBeNull();
  });

  it("辅盘卡默认预览 4 项子技法，展开后显示全部 14 项，点击带上模块与子页", () => {
    const { onSelectTarget } = mount();
    const card = moduleCard("辅盘");
    const group = within(card).getByRole("group", { name: "辅盘子技法" });
    const previewPills = group.querySelectorAll(".xy-ts-subtab-pill");
    expect(previewPills).toHaveLength(4);
    const expandBtn = within(group).getByRole("button", { name: "其余 10 项" });
    expect(expandBtn).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(expandBtn);
    expect(group.querySelectorAll(".xy-ts-subtab-pill")).toHaveLength(14);
    expect(within(group).getByRole("button", { name: "收起" })).toHaveAttribute("aria-expanded", "true");
    fireEvent.click(within(group).getByRole("button", { name: "变换盘" }));
    expect(onSelectTarget).toHaveBeenCalledExactlyOnceWith("auxchart", "transformchart");
  });

  it("卡片主按钮使用所属工作台的默认入口", () => {
    const { onSelectTarget, onSelectTechnique } = mount();
    const card = moduleCard("辅盘");
    const tile = within(card).getAllByRole("button")[0];
    fireEvent.click(tile);
    expect(onSelectTarget).toHaveBeenCalledExactlyOnceWith("auxchart");
    expect(onSelectTechnique).not.toHaveBeenCalled();
  });

  it("没有子技法的模块（八字）不出子技法行，点击仍走模块本身", () => {
    const { onSelectTechnique, onSelectTarget } = mount();
    const card = moduleCard("八字");
    expect(within(card).queryByLabelText("八字子技法")).toBeNull();
    fireEvent.click(within(card).getAllByRole("button")[0]);
    expect(onSelectTarget).toHaveBeenCalledExactlyOnceWith("bazi");
    expect(onSelectTechnique).not.toHaveBeenCalled();
  });

  it("搜索子技法名时只保留命中的子技法，并保留所属模块卡", () => {
    mount();
    fireEvent.change(screen.getByRole("searchbox", { name: "搜索排盘技法" }), { target: { value: "十三分盘" } });
    const cards = Array.from(document.querySelectorAll(".mobile-technique-card")) as HTMLElement[];
    expect(cards.length).toBeGreaterThan(0);
    const group = within(cards[0]).getByRole("group", { name: "辅盘子技法" });
    expect(within(group).getByRole("button", { name: /十三分盘/ })).toBeInTheDocument();
    expect(within(group).queryByRole("button", { name: /占星地图/ })).toBeNull();
  });

  it("原模块说明仍可搜到对应子技法", () => {
    mount();
    fireEvent.change(screen.getByRole("searchbox", { name: "搜索排盘技法" }), { target: { value: "亲属年份" } });
    const tabs = within(moduleCard("数算")).getByRole("group", { name: "数算子技法" });
    expect(within(tabs).getAllByRole("button")).toEqual([within(tabs).getByRole("button", { name: "铁板神数" })]);
  });
});

describe("模块与菜单的归属歧义", () => {
  it.each([["合盘", "比较盘", "relativechart", "Comp"], ["辅助", "十二串宫", "cntradition", "cuangong12"],
    ["数算", "铁板神数", "shusuan", "tieban"]])("%s 在同一卡内承载 %s", (label, child, menu, tab) => {
    const { onSelectTarget } = mount();
    const tabs = within(moduleCard(label)).getByRole("group", { name: `${label}子技法` });
    const more = within(tabs).queryByRole("button", { name: /其余 \d+ 项/ });
    if (more) fireEvent.click(more);
    const entry = screen.getByRole("button", { name: child });
    expect(tabs).toContainElement(entry);
    fireEvent.click(entry);
    expect(onSelectTarget).toHaveBeenCalledExactlyOnceWith(menu, tab);
  });

  it("七政使用工作台名称，且不再额外拆出独立计算组合盘", () => {
    const { onSelectTarget } = mount();
    const card = moduleCard("七政");
    expect(within(card).queryByRole("group", { name: /子技法/ })).toBeNull();
    fireEvent.click(within(card).getByRole("button", { name: "七政" }));
    expect(onSelectTarget).toHaveBeenCalledExactlyOnceWith("guolao");
    expect(screen.queryByRole("button", { name: "组合盘（独立计算）" })).toBeNull();
    const composite = within(within(moduleCard("合盘")).getByRole("group", { name: "合盘子技法" }))
      .getByRole("button", { name: "组合盘" });
    fireEvent.click(composite);
    expect(onSelectTarget).toHaveBeenCalledWith("relativechart", "Composite");
  });

  it("辅盘只标记当前子页，即使多个子页使用同一个计算 kind", () => {
    render(<MobileTechniquesPage modules={modules} kind="germany" menuId="auxchart" subtabId="transformchart"
      onSelectTechnique={vi.fn()} onSelectTarget={vi.fn()} />);
    const card = moduleCard("辅盘");
    const tabs = within(card).getByRole("group", { name: "辅盘子技法" });
    expect(within(card).getByRole("button", { name: "辅盘", current: true })).toBeVisible();
    expect(within(tabs).getAllByRole("button", { current: true })).toEqual([
      within(tabs).getByRole("button", { name: "变换盘" }),
    ]);
  });
});

describe("自身即子技法的模块", () => {
  it("小六壬可直达自己的子页，搜索时不会带出兄弟技法卡", () => {
    const withXiao: ModuleDefinition[] = [
      ...modules,
      { kind: "xiaoliuren", label: "小六壬", group: "卜", description: "小六壬", coverage: "complete-core", optionFields: [] },
      { kind: "tongshefa", label: "统摄法", group: "卜", description: "统摄法", coverage: "complete-core", optionFields: [] },
    ];
    const onSelectTarget = vi.fn();
    render(<MobileTechniquesPage modules={withXiao} kind="xiaoliuren" onSelectTechnique={vi.fn()}
      onSelectTarget={onSelectTarget} />);
    const list = screen.getByRole("group", { name: "术数技法列表" });
    const otherGroup = within(moduleCard("其他易卜")).getByRole("group", { name: "其他易卜子技法" });
    const more = within(otherGroup).queryByRole("button", { name: /其余 \d+ 项/ });
    if (more) fireEvent.click(more);
    const tile = within(list).getByRole("button", { name: "小六壬" });
    expect(within(moduleCard("其他易卜")).getByRole("group", { name: "其他易卜子技法" })).toContainElement(tile);
    fireEvent.click(tile);
    expect(onSelectTarget).toHaveBeenCalledWith("cnyibu", "xiaoliuren");

    fireEvent.change(screen.getByRole("searchbox", { name: "搜索排盘技法" }), { target: { value: "小六壬" } });
    expect(screen.getByRole("button", { name: "命盘与推运 0" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: /易与三式/ }));
    const oracle = within(screen.getByRole("region", { name: "易与三式" }));
    expect(oracle.getByRole("button", { name: "小六壬" })).toBeVisible();
    expect(oracle.queryByRole("button", { name: "统摄法" })).toBeNull();
  });
});
