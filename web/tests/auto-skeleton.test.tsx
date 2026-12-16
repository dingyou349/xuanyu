import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { lazy, type ReactElement } from "react";
import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  clearRuntimeBlueprints,
  loadAutoSkeletonBlueprint,
  resolveAutoSkeletonKey,
  resolveViewportBucket,
  saveRuntimeBlueprint,
  type AutoSkeletonBlueprint,
} from "../src/components/workbench/autoSkeletonBlueprint";
import { captureElementBlueprint, observeAndCaptureBlueprint } from "../src/components/workbench/autoSkeletonCapture";
import { AutoSkeletonBoundary } from "../src/components/workbench/AutoSkeletonBoundary";
import { TechniqueSkeleton } from "../src/components/workbench/TechniqueSkeleton";
import { WorkspaceChunk } from "../src/components/WorkspaceChunk";

function mockRect(el: Element, left: number, top: number, width: number, height: number) {
  vi.spyOn(el, "getBoundingClientRect").mockReturnValue({
    x: left,
    y: top,
    left,
    top,
    right: left + width,
    bottom: top + height,
    width,
    height,
    toJSON: () => ({}),
  } as DOMRect);
}

describe("全局三层自适应骨架屏 v2", () => {
  beforeEach(() => {
    clearRuntimeBlueprints();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    clearRuntimeBlueprints();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("纯 DOM 几何提取 v2：自动区分卡片、主标题、正文、控件与星盘，且绝不泄露隐私文字或输入值", () => {
    const root = document.createElement("section");
    document.body.appendChild(root);
    mockRect(root, 0, 0, 1000, 600);

    const card = document.createElement("div");
    card.style.border = "1px solid rgb(220, 216, 208)";
    card.style.backgroundColor = "rgb(251, 250, 247)";
    card.style.borderRadius = "14px";
    mockRect(card, 20, 20, 460, 260);
    root.appendChild(card);

    const title = document.createElement("h2");
    title.textContent = "张三 1990-05-18 机密命盘";
    mockRect(title, 40, 40, 260, 28);
    card.appendChild(title);

    const subtitle = document.createElement("p");
    subtitle.textContent = "出生时刻已核验";
    mockRect(subtitle, 40, 72, 220, 18);
    card.appendChild(subtitle);

    const input = document.createElement("input");
    input.value = "杭州市西湖区隐私地址";
    mockRect(input, 40, 104, 300, 38);
    card.appendChild(input);

    const btn = document.createElement("button");
    btn.textContent = "开始排盘";
    btn.style.borderRadius = "999px";
    mockRect(btn, 40, 160, 120, 34);
    card.appendChild(btn);

    const wheelSvg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    mockRect(wheelSvg, 540, 40, 360, 360);
    root.appendChild(wheelSvg);

    const bp = captureElementBlueprint(root);
    expect(bp).not.toBeNull();
    expect(bp!.v).toBe(2);
    expect(bp!.h).toBe(600);

    const kinds = new Set(bp!.nodes.map((n) => n.k));
    expect(kinds.has("surface")).toBe(true);
    expect(kinds.has("heading")).toBe(true);
    expect(kinds.has("line")).toBe(true);
    expect(kinds.has("block")).toBe(true);
    expect(kinds.has("pill")).toBe(true);
    expect(kinds.has("wheel")).toBe(true);

    const serialized = JSON.stringify(bp);
    expect(serialized).not.toContain("张三");
    expect(serialized).not.toContain("1990-05-18");
    expect(serialized).not.toContain("机密命盘");
    expect(serialized).not.toContain("杭州市西湖区");
    expect(serialized).not.toContain("开始排盘");

    root.remove();
  });

  it("异步页面自愈采集：超过 450ms 仍在加载时不漏采，真实内容就绪后自动补采蓝图", async () => {
    vi.useFakeTimers();
    const root = document.createElement("section");
    document.body.appendChild(root);
    mockRect(root, 0, 0, 960, 560);

    // 初始仍处于加载骨架态
    const busyChild = document.createElement("div");
    busyChild.setAttribute("aria-busy", "true");
    root.appendChild(busyChild);

    const stop = observeAndCaptureBlueprint(root, "kind:async-demo", 450);

    // 超过首次 450ms：因仍在加载，不应保存脏蓝图
    vi.advanceTimersByTime(600);
    expect(loadAutoSkeletonBlueprint({ kind: "async-demo" }, resolveViewportBucket())).toBeNull();

    // 模拟 1.2s 后异步数据就绪：移除加载态并挂载真实结构
    busyChild.remove();
    const card = document.createElement("div");
    card.style.border = "1px solid rgb(220, 216, 208)";
    mockRect(card, 16, 16, 420, 240);
    const h2 = document.createElement("h2");
    h2.textContent = "异步排盘标题";
    mockRect(h2, 32, 32, 220, 28);
    const p = document.createElement("p");
    p.textContent = "异步正文";
    mockRect(p, 32, 80, 300, 18);
    const btn = document.createElement("button");
    btn.textContent = "操作";
    mockRect(btn, 32, 120, 120, 34);
    card.append(h2, p, btn);
    root.appendChild(card);

    // 允许 MutationObserver 微任务与 650ms 防抖回调执行
    await Promise.resolve();
    vi.advanceTimersByTime(750);

    const learned = loadAutoSkeletonBlueprint({ kind: "async-demo" }, resolveViewportBucket());
    expect(learned).not.toBeNull();
    expect(learned?.source).toBe("runtime");
    expect(learned?.blueprint.v).toBe(2);
    expect(learned?.blueprint.nodes.length).toBeGreaterThanOrEqual(4);

    stop();
    root.remove();
  });

  it("运行时蓝图自愈与视口桶隔离：布局演进自动覆写，无变化跳过重复写入", () => {
    const base: AutoSkeletonBlueprint = {
      v: 2,
      h: 640,
      sig: "h16-s2w0t1b1p1l2-abc",
      ts: Date.now(),
      nodes: [
        { x: 2, y: 2, w: 46, h: 40, k: "surface", r: "lg" },
        { x: 52, y: 2, w: 46, h: 40, k: "surface", r: "lg" },
        { x: 6, y: 10, w: 30, h: 4, k: "heading" },
      ],
    };

    expect(saveRuntimeBlueprint("kind:custom-demo", "desktop", base)).toBe(true);
    expect(saveRuntimeBlueprint("kind:custom-demo", "desktop", { ...base, ts: Date.now() + 1000 })).toBe(false);

    expect(loadAutoSkeletonBlueprint({ kind: "custom-demo" }, "mobile")).toBeNull();
    expect(loadAutoSkeletonBlueprint({ kind: "custom-demo" }, "tablet")?.source).toBe("runtime");

    const evolved: AutoSkeletonBlueprint = {
      v: 2,
      h: 720,
      sig: "h18-s3w0t1b1p1l3-xyz",
      ts: Date.now() + 2000,
      nodes: [
        { x: 2, y: 2, w: 30, h: 42, k: "surface", r: "lg" },
        { x: 35, y: 2, w: 30, h: 42, k: "surface", r: "lg" },
        { x: 68, y: 2, w: 30, h: 42, k: "surface", r: "lg" },
        { x: 5, y: 12, w: 20, h: 3, k: "line" },
      ],
    };
    expect(saveRuntimeBlueprint("kind:custom-demo", "desktop", evolved)).toBe(true);
    const loaded = loadAutoSkeletonBlueprint({ kind: "custom-demo" }, "desktop");
    expect(loaded?.blueprint.sig).toBe(evolved.sig);
    expect(loaded?.blueprint.nodes).toHaveLength(4);
  });

  it("三层优先级与发版自动失效：同种子指纹时运行时优先，种子更新后自动淘汰过期本地缓存", () => {
    const seeded = loadAutoSkeletonBlueprint({ page: "techniques" }, "desktop");
    expect(seeded).not.toBeNull();
    expect(seeded?.source).toBe("seed");
    expect(seeded!.blueprint.v).toBe(2);
    expect(seeded!.blueprint.nodes.length).toBeGreaterThanOrEqual(4);

    // 1. 模拟旧版发版遗留的过期 seedSig -> 自动淘汰并回退到最新预置种子
    const staleRuntime: AutoSkeletonBlueprint = {
      v: 2,
      h: 500,
      sig: "h13-s1w0t0b0p0l2-stale",
      seedSig: "outdated-release-seed-sig",
      ts: Date.now(),
      nodes: [
        { x: 2, y: 2, w: 96, h: 20, k: "surface", r: "lg" },
        { x: 6, y: 8, w: 40, h: 3, k: "line" },
        { x: 6, y: 14, w: 28, h: 3, k: "line" },
      ],
    };
    saveRuntimeBlueprint("page:techniques", "desktop", staleRuntime);
    const afterEvict = loadAutoSkeletonBlueprint({ page: "techniques" }, "desktop");
    expect(afterEvict?.source).toBe("seed");
    expect(afterEvict?.blueprint.sig).toBe(seeded!.blueprint.sig);

    // 2. 新捕获蓝图自动盖章当前 seedSig -> 运行时学习蓝图正常接管优先权
    const freshRuntime: AutoSkeletonBlueprint = {
      v: 2,
      h: 680,
      sig: "h17-s2w0t1b0p0l2-override",
      ts: Date.now(),
      nodes: [
        { x: 2, y: 2, w: 96, h: 20, k: "surface", r: "lg" },
        { x: 6, y: 8, w: 40, h: 3, k: "heading" },
        { x: 6, y: 14, w: 28, h: 3, k: "line" },
      ],
    };
    saveRuntimeBlueprint("page:techniques", "desktop", freshRuntime);

    render(<TechniqueSkeleton label="万象" page="techniques" />);
    const el = screen.getByTestId("technique-skeleton");
    expect(el).toHaveAttribute("data-skeleton-mode", "blueprint");
    expect(el).toHaveAttribute("data-skeleton-source", "runtime");
    expect(el.querySelectorAll(".xy-auto-skeleton__node")).toHaveLength(3);
    expect(el).toHaveTextContent("正在加载万象");
  });

  it("Engine 2 原位真组件骨架：120ms 防快闪、inert 键盘隔离与预挂载无障碍重复播报", () => {
    vi.useFakeTimers();
    const view = render(
      <AutoSkeletonBoundary loading={false} label="奇门盘面">
        <div className="real-panel">实时盘面内容</div>
      </AutoSkeletonBoundary>,
    );
    const statusRegion = screen.getByRole("status");
    expect(statusRegion).toHaveTextContent("");

    const wrapper = screen.getByText("实时盘面内容").parentElement!;
    expect(wrapper).not.toHaveAttribute("data-xy-skeleton");
    expect(wrapper).not.toHaveAttribute("inert");

    // 120ms 内不闪烁骨架
    view.rerender(
      <AutoSkeletonBoundary loading label="奇门盘面">
        <div className="real-panel">实时盘面内容</div>
      </AutoSkeletonBoundary>,
    );
    act(() => { vi.advanceTimersByTime(100); });
    expect(wrapper).not.toHaveAttribute("data-xy-skeleton");
    expect(statusRegion).toHaveTextContent("");

    // 超过 120ms：激活骨化、施加 inert/aria-hidden，并在常驻 status 区域播报
    act(() => { vi.advanceTimersByTime(30); });
    expect(wrapper).toHaveAttribute("data-xy-skeleton", "true");
    expect(wrapper).toHaveAttribute("aria-busy", "true");
    expect(wrapper).toHaveAttribute("aria-hidden", "true");
    expect(wrapper).toHaveAttribute("inert");
    const firstMsg = statusRegion.textContent;
    expect(firstMsg).toBe("正在更新奇门盘面…");

    // 加载结束：立即解除骨化与 inert，并清空 status 文案
    view.rerender(
      <AutoSkeletonBoundary loading={false} label="奇门盘面">
        <div className="real-panel">实时盘面内容</div>
      </AutoSkeletonBoundary>,
    );
    expect(wrapper).not.toHaveAttribute("data-xy-skeleton");
    expect(wrapper).not.toHaveAttribute("aria-busy");
    expect(wrapper).not.toHaveAttribute("inert");
    expect(statusRegion).toHaveTextContent("");

    // 再次进入加载态：附加 \u00A0 以确保 VoiceOver 重复播报
    view.rerender(
      <AutoSkeletonBoundary loading label="奇门盘面">
        <div className="real-panel">实时盘面内容</div>
      </AutoSkeletonBoundary>,
    );
    act(() => { vi.advanceTimersByTime(130); });
    expect(statusRegion.textContent).toBe("正在更新奇门盘面…\u00A0");
  });

  it("WorkspaceChunk 零额外包裹：保持直接子元素关系，加载期回放蓝图，就绪后触发柔和渐现", async () => {
    const bp: AutoSkeletonBlueprint = {
      v: 2,
      h: 520,
      sig: "h13-s2w0t1b0p0l1-chunk",
      ts: Date.now(),
      nodes: [
        { x: 0, y: 0, w: 100, h: 20, k: "surface", r: "lg" },
        { x: 4, y: 6, w: 32, h: 4, k: "heading" },
        { x: 4, y: 12, w: 50, h: 4, k: "line" },
      ],
    };
    saveRuntimeBlueprint("kind:novel-workbench", resolveViewportBucket(), bp);

    let finish!: (mod: { default: () => ReactElement }) => void;
    const Deferred = lazy(() => new Promise<{ default: () => ReactElement }>((resolve) => { finish = resolve; }));

    const { container } = render(
      <div className="xy-legacy-panel">
        <WorkspaceChunk label="新工作台" skeleton={{ kind: "novel-workbench" }} loadingVariant="technique">
          <Deferred />
        </WorkspaceChunk>
      </div>,
    );

    const skeleton = screen.getByTestId("technique-skeleton");
    expect(skeleton).toHaveAttribute("data-skeleton-mode", "blueprint");
    expect(skeleton).toHaveAttribute("data-skeleton-source", "runtime");
    expect(skeleton.querySelectorAll(".xy-auto-skeleton__node")).toHaveLength(3);

    await act(async () => finish({ default: () => <section className="card result">真盘面</section> }));
    expect(await screen.findByText("真盘面")).toBeVisible();
    const directCard = container.querySelector(".xy-legacy-panel > .card.result");
    expect(directCard).not.toBeNull();
    expect(directCard).toHaveAttribute("data-auto-skeleton-key", "kind:novel-workbench");
    expect(directCard).toHaveAttribute("data-xy-skeleton-reveal", "true");
  });

  it("视口桶与键规范化函数覆盖核心边界", () => {
    expect(resolveViewportBucket(390)).toBe("mobile");
    expect(resolveViewportBucket(767)).toBe("mobile");
    expect(resolveViewportBucket(768)).toBe("tablet");
    expect(resolveViewportBucket(1023)).toBe("tablet");
    expect(resolveViewportBucket(1024)).toBe("desktop");
    expect(resolveViewportBucket(1440)).toBe("desktop");

    expect(resolveAutoSkeletonKey({ page: "techniques" })).toBe("page:techniques");
    expect(resolveAutoSkeletonKey({ page: "lidian" })).toBe("page:lidian");
    expect(resolveAutoSkeletonKey({ kind: "qimen" })).toBe("kind:qimen");
    expect(resolveAutoSkeletonKey({ kind: "zeri", variant: "bazizeri" })).toBe("kind:zeri:bazizeri");
    expect(resolveAutoSkeletonKey({ directionTab: "primarydirect" })).toBe("dir:primarydirect");
    expect(resolveAutoSkeletonKey({ kind: "bazi", scope: "stage" })).toBeNull();
  });

  it("样式契约：全站骨架屏使用 oklab 三阶令牌、SwiftUI 静谧呼吸、@layer skeleton（零 !important）与完整无障碍守卫", () => {
    const stripComments = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, "");
    const skeletonCss = stripComments(readFileSync(resolve(__dirname, "../src/components/ui/skeleton.css"), "utf8"));
    const autoSkelCss = stripComments(readFileSync(resolve(__dirname, "../src/components/workbench/auto-skeleton.css"), "utf8"));
    const techSkelCss = stripComments(readFileSync(resolve(__dirname, "../src/components/workbench/technique-skeleton.css"), "utf8"));

    expect(skeletonCss).toContain("@keyframes xy-skel-breathe");
    expect(skeletonCss).toContain("color-mix(in oklab,");
    expect(skeletonCss).toContain("@media (prefers-reduced-motion: no-preference)");
    expect(skeletonCss).toContain("@media (forced-colors: active)");

    expect(autoSkelCss).toContain("@layer skeleton");
    expect(autoSkelCss).not.toContain("!important");
    expect(autoSkelCss).not.toContain("background-position");
    expect(autoSkelCss).not.toContain("@keyframes xy-skel-shimmer");
    expect(autoSkelCss).toContain("@media (prefers-reduced-motion: no-preference)");
    expect(autoSkelCss).toContain("@media (prefers-reduced-motion: reduce)");
    expect(autoSkelCss).toContain("@media (forced-colors: active)");
    expect(autoSkelCss).toContain("@starting-style");

    expect(techSkelCss).not.toContain("!important");
    expect(techSkelCss).not.toContain("background-position");
    expect(techSkelCss).toContain("@media (prefers-reduced-motion: reduce)");
    expect(techSkelCss).toContain("@media (forced-colors: active)");
  });
});
