import { render, screen, fireEvent, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { HomePage } from "../src/pages/home/HomePage";
import { WanxiangPage } from "../src/pages/technique/WanxiangPage";
import { COMPLETE_MODULE_DIRECTORY } from "../src/components/moduleForm/completeModuleDirectory";
import { DEFAULT_PROFILES } from "../src/profile/profileManager";
import { motionEnvironment } from "./helpers/holographicMotion";

const props = {
  activeProfile: { ...DEFAULT_PROFILES[0], name: "张三" },
  onSelectTechnique: vi.fn(),
  onOpenProfile: vi.fn(),
  onNavigatePage: vi.fn(),
  modules: COMPLETE_MODULE_DIRECTORY,
  customShortcuts: ["astrology", "direction"],
  onSaveCustomShortcuts: vi.fn(),
};

describe("HomePage", () => {
  it("观象显示当前档案摘要、最近研习与个人快捷", () => {
    const onOpenProfile = vi.fn();
    render(<HomePage {...props} onOpenProfile={onOpenProfile} />);
    expect(screen.getByRole("heading", { name: "观象", level: 1 })).toBeVisible();
    const profile = screen.getByRole("region", { name: "个人档案" });
    expect(within(profile).getByText("张三")).toBeVisible();
    expect(within(profile).getByText("1990-01-01 12:00:00")).toBeVisible();
    expect(within(profile).getByText("杭州")).toBeVisible();
    fireEvent.click(within(profile).getByRole("button", { name: "切换档案，当前 张三" }));
    expect(onOpenProfile).toHaveBeenCalledOnce();
    expect(screen.getByRole("heading", { name: "我的常用" })).toBeVisible();
    expect(screen.getByRole("heading", { name: "最近研习" })).toBeVisible();
    expect(screen.queryByRole("searchbox")).toBeNull();
    expect(screen.queryByRole("region", { name: "今日历象" })).toBeNull();
    expect(screen.queryByRole("button", { name: "打开万象" })).toBeNull();
  });

  it("selects a technique from the menu", () => {
    const onSelectTechnique = vi.fn();
    render(<HomePage {...props} onSelectTechnique={onSelectTechnique} />);
    fireEvent.click(screen.getAllByRole("button", { name: /占星/ })[0]);
    // 快捷卡必须带菜单 id：占星与星运共用引擎 kind `astrology`，只传 kind 会一律落到占星。
    expect(onSelectTechnique).toHaveBeenCalledWith("astrology", "astrochart");
  });

  it("opens the workbench from the personal profile", () => {
    const onNavigatePage = vi.fn();
    render(<HomePage {...props} onNavigatePage={onNavigatePage} />);

    fireEvent.click(within(screen.getByRole("region", { name: "个人档案" })).getByRole("button", { name: "新排盘" }));
    expect(onNavigatePage).toHaveBeenCalledWith("chart");
  });

  it("keeps a new chart and the most recent chart as distinct desktop actions", () => {
    const onNewChart = vi.fn();
    const onContinueRecent = vi.fn();
    render(<HomePage {...props} onNewChart={onNewChart} onContinueRecent={onContinueRecent}
      recent={{ name: "张三的本命盘", label: "占星星盘", date: "2026-11-18" }} />);

    fireEvent.click(screen.getByRole("button", { name: "继续上次排盘：张三的本命盘" }));
    expect(onContinueRecent).toHaveBeenCalledOnce();
    expect(onNewChart).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "新排盘" }));
    expect(onNewChart).toHaveBeenCalledOnce();
  });

  it("星运快捷卡带 direction 菜单，落到星运模块而不是占星", () => {
    const onSelectTechnique = vi.fn();
    render(<HomePage {...props} onSelectTechnique={onSelectTechnique} />);
    const quick = screen.getByRole("region", { name: "我的常用" });
    fireEvent.click(within(quick).getByRole("button", { name: "星运" }));
    expect(onSelectTechnique).toHaveBeenCalledWith("astrology", "direction");
  });

  it("使用工作台名称显示先前保存的辅盘快捷，保留原有 kind", () => {
    const onSelectTechnique = vi.fn();
    render(<HomePage {...props} customShortcuts={["germany"]} onSelectTechnique={onSelectTechnique} />);
    const quick = screen.getByRole("region", { name: "我的常用" });
    expect(within(quick).queryByRole("button", { name: "德国占星" })).toBeNull();
    fireEvent.click(within(quick).getByRole("button", { name: "辅盘" }));
    expect(onSelectTechnique).toHaveBeenCalledWith("germany", "auxchart");
  });
});

describe("Holographic card motion", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("follows the pointer and settles Wanxiang cards using a lighter spring response", () => {
    const motion = motionEnvironment();
    const onSelectTarget = vi.fn();
    const { container, unmount } = render(<WanxiangPage mobile={false}
      directory={{modules: props.modules, kind: "astrology", onSelectTarget, onSelectTechnique: vi.fn()}}
      onNavigatePage={vi.fn()} onQuickCast={vi.fn()} onOpenAi={vi.fn()} onOpenAbout={vi.fn()} onOpenLegal={vi.fn()} />);
    const featured = within(screen.getByRole("region", { name: "常用技法" })).getByRole("button", { name: "八字" });
    const library = container.querySelector(".mobile-technique-card") as HTMLElement;
    // The directory measures the current chapter once before the cards are used.
    motion.step(1);
    expect(motion.frames.size).toBe(0);

    for (const card of [featured, library]) {
      const host = card.parentElement!;
      vi.spyOn(host, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 240, 70));
      const move = (clientX: number, clientY: number) => fireEvent(card, Object.assign(
        new MouseEvent("pointermove", { bubbles: true, clientX, clientY }), { pointerType: "mouse" },
      ));
      const foil = card.querySelector<HTMLElement>(".xy-holographic-foil");
      const yaw = () => Number(card.style.transform.match(/rotateY\((-?[\d.]+)deg\)/)?.[1]);

      move(230, 7);
      motion.step(45);
      expect(yaw()).toBeGreaterThan(2);
      expect(yaw()).toBeLessThanOrEqual(4);
      expect(foil?.style.transform).toContain("translate3d");
      const rightLight = foil?.style.transform;

      move(10, 63);
      motion.step(45);
      expect(yaw()).toBeLessThan(-2);
      expect(foil?.style.transform).not.toBe(rightLight);
      expect((card === featured ? library : featured).style.transform).toBe("");

      fireEvent(card, new MouseEvent("pointerout", { bubbles: true }));
      expect(card.style.transform).not.toBe("");
      motion.step(120);
      expect(card.style.transform).toBe("");
      expect(foil?.style.transform).toBe("");
      expect(motion.frames.size).toBe(0);
    }

    fireEvent.click(featured);
    expect(onSelectTarget).toHaveBeenCalledExactlyOnceWith("bazi");
    unmount();
  });

  it("gives the observation profile a light hover and stops when resting, hidden or reduced", () => {
    const motion = motionEnvironment();
    const { container, unmount } = render(<HomePage {...props} />);
    const card = container.querySelector<HTMLElement>(".xy-observation-profile")!;
    const host = card.parentElement!;
    const foil = card.querySelector<HTMLElement>(".xy-holographic-foil")!;
    const angles = () => Array.from(card.style.transform.matchAll(/rotate[XY]\((-?[\d.]+)deg\)/g), (match) => Number(match[1]));
    const move = (pointerType = "mouse") => fireEvent(card, Object.assign(
      new MouseEvent("pointermove", { bubbles: true, clientX: 390, clientY: 10 }), { pointerType },
    ));
    vi.spyOn(host, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 400, 140));

    expect(motion.frames.size).toBe(0);
    move("touch");
    expect(motion.frames.size).toBe(0);

    move();
    motion.step(45);
    expect(angles()).toHaveLength(2);
    expect(angles().every((angle) => angle > 2 && angle <= 4)).toBe(true);
    expect(foil.style.transform).toContain("translate3d");

    fireEvent(host, new Event("pointerleave"));
    expect(card.style.transform).not.toBe("");
    motion.step(120);
    expect(card.style.transform).toBe("");
    expect(foil.style.transform).toBe("");
    expect(motion.frames.size).toBe(0);

    move();
    motion.step(8);
    const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
    fireEvent(document, new Event("visibilitychange"));
    expect(motion.frames.size).toBe(0);
    expect(card.style.transform).toBe("");
    hidden.mockRestore();

    move();
    motion.step(10);
    motion.preferReducedMotion(true);
    expect(card.style.transform).toBe("");
    expect(foil.style.transform).toBe("");
    expect(motion.frames.size).toBe(0);

    move();
    expect(motion.frames.size).toBe(0);
    motion.preferReducedMotion(false);
    expect(motion.frames.size).toBe(0);
    move();
    motion.step(6);
    expect(angles()).toHaveLength(2);
    unmount();
    expect(motion.frames.size).toBe(0);
  });

  it("tracks a finger in the compact layout, then settles after release, cancellation or scrolling", () => {
    const motion = motionEnvironment();
    const onOpenProfile = vi.fn();
    const onNewChart = vi.fn();
    const { container, unmount } = render(<HomePage {...props} onOpenProfile={onOpenProfile} onNewChart={onNewChart} />);
    motion.step(20);
    const region = screen.getByRole("region", { name: "个人档案" });
    const card = container.querySelector<HTMLElement>(".xy-observation-profile")!;
    const foil = card.querySelector<HTMLElement>(".xy-holographic-foil")!;
    const yaw = () => Number(card.style.transform.match(/rotateY\((-?[\d.]+)deg\)/)?.[1]);
    const touch = (type: string, clientX = 340, pointerId = 7) => fireEvent(card, Object.assign(
      new MouseEvent(type, { bubbles: true, cancelable: true, clientX, clientY: 15 }),
      { pointerType: "touch", pointerId, isPrimary: pointerId === 7 },
    ));
    vi.spyOn(card.parentElement!, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 360, 140));
    expect(foil).toBeInTheDocument();
    expect(card.style.transform).toBe("");
    expect(motion.frames.size).toBe(0);

    expect(touch("pointerdown")).toBe(true);
    motion.step(45);
    expect(yaw()).toBeGreaterThan(2);
    expect(yaw()).toBeLessThanOrEqual(4);
    const rightLight = foil.style.transform;

    touch("pointerdown", 20, 8);
    touch("pointermove", 20, 8);
    touch("pointerup", 20, 8);
    motion.step(12);
    expect(yaw()).toBeGreaterThan(2);

    expect(touch("pointermove", 20)).toBe(true);
    motion.step(45);
    expect(yaw()).toBeLessThan(-2);
    expect(foil.style.transform).not.toBe(rightLight);
    expect(touch("pointerup", 20)).toBe(true);
    expect(card.style.transform).not.toBe("");
    motion.step(120);
    expect(card.style.transform).toBe("");
    expect(foil.style.transform).toBe("");
    expect(motion.frames.size).toBe(0);

    for (const interrupt of [() => touch("pointercancel"), () => fireEvent.scroll(window)]) {
      touch("pointerdown");
      motion.step(12);
      expect(card.style.transform).not.toBe("");
      interrupt();
      touch("pointermove", 20);
      motion.step(120);
      expect(card.style.transform).toBe("");
      expect(motion.frames.size).toBe(0);
    }

    touch("pointerdown");
    motion.step(12);
    motion.preferReducedMotion(true);
    expect(card.style.transform).toBe("");
    touch("pointerdown");
    expect(motion.frames.size).toBe(0);
    fireEvent.click(within(region).getByRole("button", { name: /切换档案/ }));
    fireEvent.click(within(region).getByRole("button", { name: "新排盘" }));
    expect(onOpenProfile).toHaveBeenCalledOnce();
    expect(onNewChart).toHaveBeenCalledOnce();
    unmount();
  });
});
