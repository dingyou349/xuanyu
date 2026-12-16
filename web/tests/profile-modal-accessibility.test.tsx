import { useState } from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { chooseSelectValue } from "./helpers/select";
import { ProfileModal } from "../src/profile/ProfileModal";
import { QuickProfileDrawer } from "../src/profile/QuickProfileDrawer";

beforeEach(() => localStorage.clear());

const openNewProfile = () => {
  const onClose = vi.fn();
  render(<ProfileModal isOpen onClose={onClose} />);
  fireEvent.click(screen.getByRole("button", { name: "+ 新增档案" }));
  return onClose;
};

it("names the profile fields and exposes the daylight-saving switch state", () => {
  openNewProfile();
  expect(screen.getByRole("textbox", { name: "姓名 / 标识" })).toHaveValue("新档案");
  expect(screen.getByRole("textbox", { name: "档案备注" })).toHaveValue("");
  const dst = screen.getByRole("switch", { name: "夏令时" });
  expect(dst).toHaveAttribute("aria-checked", "false");
  fireEvent.click(dst);
  expect(dst).toHaveAttribute("aria-checked", "true");
});

it("lets arrow keys change gender and category without submitting the form", async () => {
  openNewProfile();
  const gender = screen.getByRole("radiogroup", { name: "性别选择" });
  const male = within(gender).getByRole("radio", { name: "乾造 / 男 (♂)" });
  male.focus();
  fireEvent.keyDown(male, { key: "ArrowRight" });
  await waitFor(() => expect(within(gender).getByRole("radio", { name: "坤造 / 女 (♀)" })).toHaveAttribute("aria-checked", "true"));
  const category = screen.getByRole("radiogroup", { name: "档案分类" });
  const friend = within(category).getByRole("radio", { name: "朋友" });
  friend.focus();
  fireEvent.keyDown(friend, { key: "ArrowRight" });
  await waitFor(() => expect(within(category).getByRole("radio", { name: "家人" })).toHaveAttribute("aria-checked", "true"));
  expect(screen.getByText("新建档案")).toBeVisible();
});

it("selects a suggested city with the keyboard and keeps the editor open", () => {
  openNewProfile();
  const search = screen.getByRole("combobox", { name: "快速搜索出生城市" });
  expect(search).toHaveAttribute("aria-expanded", "false");
  fireEvent.change(search, { target: { value: "东京" } });
  expect(search).toHaveAttribute("aria-expanded", "true");
  fireEvent.keyDown(search, { key: "ArrowDown" });
  const optionId = search.getAttribute("aria-activedescendant");
  expect(optionId).toBeTruthy();
  expect(document.getElementById(optionId!)).toHaveTextContent("东京");
  fireEvent.keyDown(search, { key: "Enter" });
  expect(screen.queryByRole("option")).not.toBeInTheDocument();
  expect(search).toHaveAttribute("aria-expanded", "false");
  expect(screen.getByText(/经度: 139\.69/)).toBeVisible();
  expect(screen.getByText(/时区: UTC \+09:00/)).toBeVisible();
  expect(screen.getByText("新建档案")).toBeVisible();
});

it("dismisses city suggestions before Escape can dismiss the profile editor", async () => {
  const close = openNewProfile();
  await waitFor(() => expect(screen.getByRole("button", { name: "返回档案列表" })).toHaveFocus());
  const search = screen.getByRole("combobox", { name: "快速搜索出生城市" });
  fireEvent.change(search, { target: { value: "东京" } });
  search.focus();
  fireEvent.keyDown(search, { key: "Escape" });
  await waitFor(() => expect(screen.queryByRole("option")).not.toBeInTheDocument());
  expect(search).toHaveValue("东京");
  expect(search).toHaveFocus();
  expect(screen.getByRole("dialog", { name: "档案管理" })).toBeVisible();
  fireEvent.keyDown(search, { key: "ArrowDown" });
  expect(screen.getByRole("option", { name: /东京/ })).toBeVisible();
  fireEvent.keyDown(search, { key: "Escape" });
  expect(search).toHaveAttribute("aria-expanded", "false");
  expect(close).not.toHaveBeenCalled();
  fireEvent.keyDown(search, { key: "Escape" });
  await waitFor(() => expect(close).toHaveBeenCalledTimes(1));
});

it("connects profile tabs to their panels and moves to the sage section with arrows", async () => {
  render(<ProfileModal isOpen onClose={vi.fn()} />);
  const tabs = screen.getByRole("tablist", { name: "档案管理板块切换" });
  const profiles = within(tabs).getByRole("tab", { name: /我的档案/ });
  const sages = within(tabs).getByRole("tab", { name: /先贤案例/ });
  for (const tab of [profiles, sages]) {
    expect(document.getElementById(tab.getAttribute("aria-controls")!)).toHaveAttribute("role", "tabpanel");
  }
  expect(profiles).toHaveAttribute("aria-selected", "true");
  expect(screen.getByRole("tabpanel")).toHaveAttribute("id", profiles.getAttribute("aria-controls"));
  profiles.focus();
  fireEvent.keyDown(profiles, { key: "ArrowRight" });
  await waitFor(() => expect(sages).toHaveFocus());
  expect(sages).toHaveAttribute("aria-selected", "true");
  expect(screen.getByRole("tabpanel")).toHaveAttribute("aria-labelledby", sages.id);
  const filters = screen.getByRole("radiogroup", { name: "先贤分类筛选" });
  expect(within(filters).getByRole("radio", { name: "全部先贤" })).toHaveAttribute("aria-checked", "true");
});

it("preserves the profile search, category, list position and edit button on return", () => {
  render(<ProfileModal isOpen onClose={vi.fn()} />);
  const search = screen.getByRole("searchbox", { name: "搜索档案" });
  fireEvent.change(search, { target: { value: "上海" } });
  fireEvent.click(screen.getByRole("radio", { name: "朋友" }));
  const list = screen.getByRole("list");
  expect(within(list).getByText("好友-坤造")).toBeVisible();
  expect(within(list).queryByText("我的命盘")).not.toBeInTheDocument();
  list.scrollTop = 36;
  fireEvent.click(within(list).getByRole("button", { name: "编辑档案" }));
  expect(screen.getByRole("button", { name: "返回档案列表" })).toHaveFocus();
  fireEvent.click(screen.getByRole("button", { name: "返回档案列表" }));
  const restored = screen.getByRole("list");
  expect(restored.scrollTop).toBe(36);
  expect(within(restored).getByRole("button", { name: "编辑档案" })).toHaveFocus();
  expect(screen.getByRole("searchbox", { name: "搜索档案" })).toHaveValue("上海");
  expect(screen.getByRole("radio", { name: "朋友" })).toHaveAttribute("aria-checked", "true");
});

it("opens the requested editor directly and returns to its outside trigger", async () => {
  function DirectEditor() {
    const [open, setOpen] = useState(false);
    return <>
      <button type="button" onClick={() => setOpen(true)}>从档案页新建</button>
      <ProfileModal isOpen={open} editorEntry={open ? "new" : undefined} onClose={() => setOpen(false)} />
    </>;
  }
  render(<DirectEditor />);
  const trigger = screen.getByRole("button", { name: "从档案页新建" });
  trigger.focus();
  fireEvent.click(trigger);
  expect(screen.getByRole("textbox", { name: "姓名 / 标识" })).toHaveValue("新档案");
  const back = screen.getByRole("button", { name: "返回档案列表" });
  await waitFor(() => expect(back).toHaveFocus());
  fireEvent.click(back);
  await waitFor(() => expect(trigger).toHaveFocus());
});

it("lets arrow keys change the quick profile drawer category", async () => {
  render(<QuickProfileDrawer isOpen onClose={vi.fn()} onSelectProfile={vi.fn()} />);
  await waitFor(() => expect(screen.getByRole("searchbox", { name: "搜索档案" })).toHaveFocus());
  const categories = screen.getByRole("radiogroup", { name: "档案分类" });
  const all = within(categories).getByRole("radio", { name: "全部" });
  all.focus();
  fireEvent.keyDown(all, { key: "ArrowRight" });
  const self = within(categories).getByRole("radio", { name: "自己" });
  await waitFor(() => expect(self).toHaveAttribute("aria-checked", "true"));
  expect(self).toHaveFocus();
  expect(screen.queryByText(/阿尔伯特·爱因斯坦/)).not.toBeInTheDocument();
});

it("手机档案抽屉可回到触发按钮，并支持转到管理或新建", async () => {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query === "(max-width: 767px)", media: query,
    addEventListener: vi.fn(), removeEventListener: vi.fn(),
  }));
  const onManage = vi.fn(), onCreateNew = vi.fn();
  function Harness() {
    const [open, setOpen] = useState(false);
    const [trigger, setTrigger] = useState<HTMLButtonElement | null>(null);
    return <><button type="button" onClick={event => { setTrigger(event.currentTarget); setOpen(true); }}>手机切换档案</button>
      <QuickProfileDrawer isOpen={open} selectedId={null} onClose={() => setOpen(false)} finalFocus={() => trigger}
        onSelectProfile={vi.fn()} onManage={onManage} onCreateNew={onCreateNew} /></>;
  }
  const view = render(<Harness />);
  try {
    const opener = screen.getByRole("button", { name: "手机切换档案" });
    fireEvent.click(opener);
    const sheet = screen.getByRole("dialog", { name: "切换档案" });
    expect(sheet).toHaveAttribute("data-presentation", "drawer");
    expect(sheet.querySelector('[aria-current="true"]')).toBeNull();
    await waitFor(() => expect(within(sheet).getByRole("searchbox", { name: "搜索档案" })).toHaveFocus());
    fireEvent.keyDown(within(sheet).getByRole("searchbox", { name: "搜索档案" }), { key: "Escape" });
    await waitFor(() => expect(opener).toHaveFocus());
    fireEvent.click(opener);
    fireEvent.click(screen.getByRole("button", { name: "管理档案" }));
    expect(onManage).toHaveBeenCalledOnce();
    fireEvent.click(opener);
    fireEvent.click(screen.getByRole("button", { name: "新建档案" }));
    expect(onCreateNew).toHaveBeenCalledOnce();
  } finally {
    view.unmount();
    vi.unstubAllGlobals();
  }
});


it("does not submit a profile when city search has no highlighted suggestion", () => {
  openNewProfile();
  const search = screen.getByRole("combobox", { name: "快速搜索出生城市" });
  fireEvent.change(search, { target: { value: "东京" } });
  search.focus();
  expect(fireEvent.keyDown(search, { key: "Enter" })).toBe(false);
  expect(screen.getByRole("textbox", { name: "姓名 / 标识" })).toHaveValue("新档案");
  expect(screen.getByText("新建档案")).toBeVisible();
});

it("does not select a highlighted city while the input method is composing", () => {
  openNewProfile();
  const search = screen.getByRole("combobox", { name: "快速搜索出生城市" });
  fireEvent.change(search, { target: { value: "东京" } });
  search.focus();
  fireEvent.keyDown(search, { key: "ArrowDown" });
  expect(search.getAttribute("aria-activedescendant")).toBeTruthy();
  fireEvent.keyDown(search, { key: "Enter", keyCode: 13, which: 13, isComposing: true });
  expect(search).toHaveValue("东京");
  expect(screen.getByText(/经度: 116\.4100/)).toBeVisible();
});

it("supports direct date/time entry, expandable coordinate fine-tuning, multi-line notes, and save-and-chart", async () => {
  const onSaveAndChart = vi.fn();
  render(<ProfileModal isOpen editorEntry="new" onClose={vi.fn()} onSaveAndChart={onSaveAndChart} />);

  // Direct date/time entry + China historical DST auto-detection
  const dateInput = screen.getByLabelText("出生日期（公历）");
  const timeInput = screen.getByLabelText("出生时间");
  fireEvent.change(dateInput, { target: { value: "1988-06-15" } });
  fireEvent.change(timeInput, { target: { value: "09:45" } });
  expect(screen.getByRole("switch", { name: "夏令时" })).toHaveAttribute("aria-checked", "true");

  // Expand coordinates & timezone fine-tuning
  const toggleCoords = screen.getByRole("button", { name: "微调坐标" });
  expect(toggleCoords).toHaveAttribute("aria-expanded", "false");
  fireEvent.click(toggleCoords);
  expect(toggleCoords).toHaveAttribute("aria-expanded", "true");
  fireEvent.change(screen.getByLabelText("自定义经度"), { target: { value: "121.4737" } });
  fireEvent.change(screen.getByLabelText("自定义纬度"), { target: { value: "31.2304" } });
  chooseSelectValue("自定义时区", "+09:00");

  // Multi-line notes textarea
  const notes = screen.getByRole("textbox", { name: "档案备注" });
  expect(notes.tagName).toBe("TEXTAREA");
  fireEvent.change(notes, { target: { value: "第一行背景\n第二行流年观察" } });

  // Save & launch chart directly
  fireEvent.click(screen.getByRole("button", { name: "保存并排盘" }));
  await waitFor(() => expect(onSaveAndChart).toHaveBeenCalledTimes(1));
  const saved = onSaveAndChart.mock.calls[0][0];
  expect(saved.date).toBe("1988-06-15");
  expect(saved.time).toBe("09:45:00");
  expect(saved.longitude).toBe(121.4737);
  expect(saved.latitude).toBe(31.2304);
  expect(saved.zone).toBe("+09:00");
  expect(saved.notes).toBe("第一行背景\n第二行流年观察");
});
