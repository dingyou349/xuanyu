import { Button as Button2 } from "@/components/ui/button";
import { Icon } from "@/design/icons";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  AppModal as Dialog,
  AppToastProvider as ToastProvider,
  BottomSheet as Sheet,
  ContentSection as Section,
  FormField as Field,
  ListRow,
  PageHeader,
  RadioSegmentedControl as SegmentedControl,
  SkeletonLines as Skeleton,
  SlideDrawer,
  StatCard as Stat,
  SurfaceCard as Card,
  ToggleChip as Chip,
  EmptyState,
  useAppToast as useToast,
} from "../src/components/shared";
import { FieldRow } from "../src/components/shared/FieldLayout";
import { Input } from "../src/components/ui/input";
import { TabNavigation as Tabs } from "../src/components/ui/tab-navigation";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

function ToastTrigger() {
  const toast = useToast();
  return <button onClick={() => toast("已保存")}>触发</button>;
}

describe("design Button primitives", () => {
  describe("Button", () => {
    it("renders primary and handles click", () => {
      const onClick = vi.fn();
      render(<Button2 onClick={onClick} variant="outline" type="button">开始排盘</Button2>);
      fireEvent.click(screen.getByRole("button", { name: "开始排盘" }));
      expect(onClick).toHaveBeenCalledOnce();
    });

    it("disables while loading", () => {
      render(<Button2 loading variant="outline" type="button">计算中</Button2>);
      expect(screen.getByRole("button")).toBeDisabled();
    });

    it("IconButton has an accessible label", () => {
      render(<Button2 variant="ghost" size="icon" aria-label={"关闭"} title={"关闭"} type="button"><Icon name={"close"} size={20} /></Button2>);
      expect(screen.getByRole("button", { name: "关闭" })).toBeTruthy();
    });
  });
});

describe("design feedback primitives", () => {
  describe("feedback", () => {
    it("shows and hides a toast", async () => {
      vi.useFakeTimers();
      render(<ToastProvider><ToastTrigger /></ToastProvider>);
      act(() => screen.getByRole("button", { name: "触发" }).click());
      expect(screen.getByRole("status")).toHaveTextContent("已保存");
      act(() => vi.advanceTimersByTime(3000));
      expect(screen.queryByRole("status")).toBeNull();
      vi.useRealTimers();
    });

    it("EmptyState renders action", () => {
      render(<EmptyState title="暂无档案" description="先录入生辰" action={<button>新建</button>} />);
      expect(screen.getByRole("heading", { name: "暂无档案" })).toBeTruthy();
      expect(screen.getByRole("button", { name: "新建" })).toBeTruthy();
    });

    it("Skeleton exposes busy state", () => {
      render(<Skeleton lines={3} />);
      expect(screen.getByTestId("xy-skeleton")).toHaveAttribute("aria-busy", "true");
    });
  });
});

describe("design Field primitives", () => {
  describe("Field", () => {
    it("links label and input", () => {
      render(<Field label="姓名" name="name" defaultValue="张三" />);
      expect(screen.getByLabelText("姓名")).toHaveValue("张三");
    });

    it("shows an error", () => {
      render(<Field label="日期" name="date" error="日期无效" />);
      expect(screen.getByText("日期无效")).toBeTruthy();
    });
  });

  it("implicit shared labels preserve native forms and distinct hint IDs across repeated fields", () => {
    const view = render(<form><FieldRow label="第一份预算" hint="可以留空" wrapControl><Input name="first" defaultValue="12" /></FieldRow>
      <FieldRow label="第二份预算" hint="允许小数" wrapControl><Input name="second" defaultValue="0.5" /></FieldRow></form>);
    expect(screen.getByLabelText("第一份预算")).toHaveValue("12");
    expect(screen.getByLabelText("第一份预算")).toHaveAccessibleDescription("可以留空");
    expect(screen.getByLabelText("第二份预算")).toHaveValue("0.5");
    expect(screen.getByLabelText("第二份预算")).toHaveAccessibleDescription("允许小数");
    const hintIds = [screen.getByText("可以留空").id, screen.getByText("允许小数").id];
    expect(new Set(hintIds).size).toBe(2);
    expect(hintIds.every((id) => id && !id.includes("undefined"))).toBe(true);
    expect([...new FormData(view.container.querySelector("form")!).entries()]).toEqual([["first", "12"], ["second", "0.5"]]);
  });

  it("shared field descriptions merge existing ids and prefer the active error", () => {
    const view = render(<><p id="domain-detail">领域说明</p><FieldRow label="角度" htmlFor="angle" hint="可以输入负数"><Input id="angle" aria-describedby="domain-detail" /></FieldRow></>);
    expect(screen.getByLabelText("角度")).toHaveAccessibleDescription("领域说明 可以输入负数");
    view.rerender(<><p id="domain-detail">领域说明</p><FieldRow label="角度" htmlFor="angle" hint="可以输入负数" error="超出范围"><Input id="angle" aria-describedby="domain-detail" /></FieldRow></>);
    expect(screen.getByLabelText("角度")).toHaveAccessibleDescription("领域说明 超出范围");
    expect(screen.getByLabelText("角度")).toHaveAttribute("aria-invalid", "true");
  });
});

describe("design Icon primitives", () => {
  describe("Icon", () => {
    it("renders an accessible svg for a known name", () => {
      const { container } = render(<Icon name="home" />);
      const svg = container.querySelector("svg");
      expect(svg).toBeTruthy();
      expect(svg?.getAttribute("viewBox")).toBe("0 0 24 24");
      expect(svg?.getAttribute("stroke-width")).toBe("1.5");
    });

    it("supports a label", () => {
      const { getByRole } = render(<Icon name="search" label="搜索" />);
      expect(getByRole("img", { name: "搜索" })).toBeTruthy();
    });
  });
});

describe("design overlay primitives", () => {
  describe("overlays", () => {
    it("打开中的抽屉跨越桌面断点不丢失未提交字段", () => {
      let desktop = false;
      vi.stubGlobal("matchMedia", (query: string) => ({
        get matches() { return query.includes("1024") && desktop; }, media: query,
        addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn(),
      }));
      render(<SlideDrawer open title="参数"><input aria-label="未提交参数" defaultValue="初始值" /></SlideDrawer>);
      fireEvent.change(screen.getByRole("textbox", { name: "未提交参数" }), { target: { value: "保留的草稿" } });
      desktop = true;
      fireEvent(window, new Event("resize"));
      expect(screen.getByRole("textbox", { name: "未提交参数" })).toHaveValue("保留的草稿");
    });

    it("Sheet closes on backdrop and Escape", () => {
      const onClose = vi.fn();
      render(<Sheet open title="更多" onClose={onClose}>内容</Sheet>);
      fireEvent.click(screen.getByTestId("xy-sheet-backdrop"));
      expect(onClose).toHaveBeenCalledOnce();
      fireEvent.keyDown(document, { key: "Escape" });
      expect(onClose).toHaveBeenCalledTimes(2);
    });

    it("Dialog renders a dialog role", () => {
      render(<Dialog open title="保存命盘" onClose={() => {}}>内容</Dialog>);
      expect(screen.getByRole("dialog", { name: "保存命盘" })).toBeTruthy();
    });

    it("桌面保留挂载的普通对话框关闭时仍立即隐藏并保留草稿", () => {
      vi.stubGlobal("matchMedia", (query: string) => ({
        media: query, matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn(),
      }));
      const modal = (open: boolean) => <Dialog open={open} keepMounted title="桌面设置" onClose={() => {}}>
        <input aria-label="桌面草稿" defaultValue="初始" />
      </Dialog>;
      const view = render(modal(true));
      const popup = screen.getByRole("dialog", { name: "桌面设置" });
      const overlay = popup.closest<HTMLElement>(".xy-overlay")!;
      const draft = screen.getByRole("textbox", { name: "桌面草稿" });
      fireEvent.change(draft, { target: { value: "未提交" } });
      view.rerender(modal(false));
      expect(overlay).not.toBeVisible();
      expect(draft).toBeInTheDocument();
      view.rerender(modal(true));
      expect(screen.getByRole("textbox", { name: "桌面草稿" })).toBe(draft);
      expect(draft).toHaveValue("未提交");
    });
  });
});

describe("design PageHeader primitives", () => {
  describe("PageHeader", () => {
    it("renders eyebrow, title and actions", () => {
      render(<PageHeader eyebrow="XUANYU" title="我的" description="档案与设置" actions={<button>编辑</button>} />);
      expect(screen.getByText("XUANYU")).toBeTruthy();
      expect(screen.getByRole("heading", { name: "我的" })).toBeTruthy();
      expect(screen.getByRole("button", { name: "编辑" })).toBeTruthy();
    });

    it("renders an accessible back control", () => {
      const onBack = vi.fn();
      render(<PageHeader title="技法" onBack={onBack} />);
      fireEvent.click(screen.getByRole("button", { name: "返回" }));
      expect(onBack).toHaveBeenCalledOnce();
    });
  });
});

describe("design selection primitives", () => {
  describe("selection components", () => {
    it("Chip toggles", () => {
      const onChange = vi.fn();
      render(<Chip active onClick={onChange}>吉神</Chip>);
      fireEvent.click(screen.getByRole("button", { name: "吉神" }));
      expect(onChange).toHaveBeenCalledOnce();
    });

    it("SegmentedControl switches", () => {
      const onChange = vi.fn();
      render(<SegmentedControl value="input" onChange={onChange} options={[{ value: "input", label: "输入" }, { value: "result", label: "结果" }]} />);
      fireEvent.click(screen.getByRole("radio", { name: "结果" }));
      expect(onChange).toHaveBeenCalledWith("result");
    });

    it("Tabs changes active tab", () => {
      const onChange = vi.fn();
      render(<Tabs value="a" onValueChange={onChange} items={[{ value: "a", label: "档案" }, { value: "b", label: "设置" }]} />);
      fireEvent.click(screen.getByRole("tab", { name: "设置" }));
      expect(onChange).toHaveBeenCalledWith("b");
    });
  });
});

describe("design surface primitives", () => {
  describe("surface components", () => {
    it("Card renders children and tone class", () => {
      const { container } = render(<Card tone="accent">内容</Card>);
      expect(screen.getByText("内容")).toBeTruthy();
      expect(container.firstChild).toHaveClass("xy-card", "xy-tone-accent");
    });

    it("Section renders title and action", () => {
      render(<Section title="常用技法" action={<button>编辑</button>}>列表</Section>);
      expect(screen.getByRole("heading", { name: "常用技法" })).toBeTruthy();
      expect(screen.getByRole("button", { name: "编辑" })).toBeTruthy();
    });

    it("ListRow is clickable", () => {
      const onClick = vi.fn();
      render(<ListRow title="占星星盘" subtitle="本命·推运" onClick={onClick} />);
      fireEvent.click(screen.getByRole("button", { name: /占星星盘/ }));
      expect(onClick).toHaveBeenCalledOnce();
    });

    it("Stat renders value and label", () => {
      render(<Stat value="39" label="技法" />);
      expect(screen.getByText("39")).toBeTruthy();
      expect(screen.getByText("技法")).toBeTruthy();
    });
  });
});
