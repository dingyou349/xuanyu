import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import XuanShiView, { SUBPAGES } from "../src/xuanshi/XuanShiView";
import {
  getBackendDriver,
  setBackendDriver,
  getBackendEngineStatus,
  postXuanShi,
  postXuanShiCached,
  clearXuanShiCache,
  fetchSummary,
  fetchFacets,
  fetchDaily,
} from "../src/xuanshi/xuanshiBackendEngine";
import {
  getAllowedChartKinds,
  inspectUniversalHub,
} from "../src/platform/pythonBackendHub";
import * as tauriBridge from "../src/platform/tauriBridge";

describe("中国玄学史 (XuanShi) Rust 后端重构替代、多套主题风格与移动端尺寸适配", () => {
  beforeEach(() => {
    setBackendDriver("local-fast");
    clearXuanShiCache();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    delete window.HOROSA_API_BASE_URL;
  });

  describe("1. Rust 后端引擎替代与 Tauri 2 RPC 兼容性", () => {
    describe("rust-service HTTP 驱动", () => {
      it("即使在 Tauri 环境也向配置的本机服务发送原始 payload 并返回原始 JSON", async () => {
        window.HOROSA_API_BASE_URL = "http://127.0.0.1:8092/";
        vi.spyOn(tauriBridge, "isTauri").mockReturnValue(true);
        const ipc = vi.spyOn(tauriBridge, "invokeXuanShiRpc");
        const fetchSpy = vi.spyOn(window, "fetch").mockResolvedValue(
          new Response(JSON.stringify({ items: [{ slug: "taiyi" }], total: 1 }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          }),
        );
        setBackendDriver("rust-service");

        await expect(postXuanShi("celestial-terms", { limit: 3, offset: 1 }))
          .resolves.toEqual({ items: [{ slug: "taiyi" }], total: 1 });
        expect(fetchSpy).toHaveBeenCalledTimes(1);
        expect(fetchSpy).toHaveBeenCalledWith("http://127.0.0.1:8092/api/v1/xuanshi/celestial-terms", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ limit: 3, offset: 1 }),
        });
        expect(ipc).not.toHaveBeenCalled();
        fetchSpy.mockRestore();
        expect((await getBackendEngineStatus()).driver).toBe("rust-service");
      });

      it("将服务返回的 JSON null 原样交给调用方", async () => {
        vi.spyOn(window, "fetch").mockResolvedValue(new Response("null", { status: 200 }));
        setBackendDriver("rust-service");

        await expect(postXuanShi("event", { event_id: "missing" })).resolves.toBeNull();
      });

      it("上抛 HTTP 错误的状态、code 和 message，不回退到本地数据", async () => {
        const fetchSpy = vi.spyOn(window, "fetch").mockResolvedValue(new Response(
          JSON.stringify({ code: "XUANSHI_DATA_UNAVAILABLE", message: "database unavailable" }),
          { status: 503, headers: { "Content-Type": "application/json" } },
        ));
        setBackendDriver("rust-service");

        await expect(postXuanShi("summary", {})).rejects.toMatchObject({
          status: 503,
          code: "XUANSHI_DATA_UNAVAILABLE",
          message: expect.stringContaining("database unavailable"),
        });
        expect(fetchSpy).toHaveBeenCalledTimes(1);
      });

      it.each([null, 42, [], "invalid"])("无效 payload %j 原样交服务拒绝，不能变成空对象成功", async (payload) => {
        const fetchSpy = vi.spyOn(window, "fetch").mockImplementation(async (_input, init) => {
          const body = JSON.parse(String(init?.body));
          if (body && typeof body === "object" && !Array.isArray(body)) {
            return new Response(JSON.stringify({ counts: {} }), { status: 200 });
          }
          return new Response(JSON.stringify({ code: "invalid_payload", message: "payload must be an object" }), { status: 400 });
        });
        setBackendDriver("rust-service");

        await expect(postXuanShi("summary", payload)).rejects.toMatchObject({ status: 400, code: "invalid_payload" });
        await postXuanShiCached("summary", {});
        await expect(postXuanShiCached("summary", payload)).rejects.toMatchObject({ status: 400, code: "invalid_payload" });
        expect(fetchSpy.mock.calls.at(-1)?.[1]?.body).toBe(JSON.stringify(payload));
      });

      it("网络不可达或成功响应不是 JSON 时拒绝请求，不回退到本地数据", async () => {
        const fetchSpy = vi.spyOn(window, "fetch")
          .mockRejectedValueOnce(new Error("connection refused"))
          .mockResolvedValueOnce(new Response("not json", { status: 200 }));
        setBackendDriver("rust-service");

        await expect(postXuanShi("summary", {})).rejects.toThrow(/connection refused/i);
        await expect(postXuanShi("summary", {})).rejects.toThrow(/JSON/i);
        expect(fetchSpy).toHaveBeenCalledTimes(2);
      });

      it("请求开始后立即切换驱动仍使用发起时的 Rust 服务", async () => {
        const fetchSpy = vi.spyOn(window, "fetch").mockResolvedValue(new Response(
          JSON.stringify({ source: "rust-service" }), { status: 200 },
        ));
        window.HOROSA_API_BASE_URL = "http://127.0.0.1:8092";
        setBackendDriver("rust-service");
        const pending = postXuanShi("summary", {});
        window.HOROSA_API_BASE_URL = "http://127.0.0.1:8093";
        setBackendDriver("local-fast");

        await expect(pending).resolves.toEqual({ source: "rust-service" });
        expect(fetchSpy).toHaveBeenCalledTimes(1);
        expect(fetchSpy.mock.calls[0][0]).toBe("http://127.0.0.1:8092/api/v1/xuanshi/summary");
      });

      it("Tauri 通道消失时不从原生缓存返回成功结果", async () => {
        const isNative = vi.spyOn(tauriBridge, "isTauri").mockReturnValue(true);
        vi.spyOn(tauriBridge, "invokeXuanShiRpc").mockResolvedValue({ source: "native" });
        setBackendDriver("tauri-rust");
        await expect(fetchSummary()).resolves.toEqual({ source: "native" });

        isNative.mockReturnValue(false);
        await expect(fetchSummary()).rejects.toThrow(/tauri|不可用/i);
      });

      it("切换驱动后不复用别的驱动的缓存，包括 tauri-rust 的不可用错误", async () => {
        const local = await fetchSummary();
        const fetchSpy = vi.spyOn(window, "fetch").mockResolvedValue(new Response(
          JSON.stringify({ source: "rust-service", counts: { xuanxue_events: 17 } }),
          { status: 200 },
        ));
        setBackendDriver("rust-service");
        await expect(fetchSummary()).resolves.toEqual({
          source: "rust-service", counts: { xuanxue_events: 17 },
        });
        expect(fetchSpy).toHaveBeenCalledTimes(1);

        setBackendDriver("tauri-rust");
        await expect(fetchSummary()).rejects.toThrow(/tauri|不可用/i);
        setBackendDriver("local-fast");
        await expect(fetchSummary()).resolves.toEqual(local);
      });

      it("Rust 请求尚未完成时切换驱动，不把其结果写入新驱动的缓存", async () => {
        let release!: (response: Response) => void;
        let markStarted!: () => void;
        const started = new Promise<void>((resolve) => { markStarted = resolve; });
        vi.spyOn(window, "fetch").mockImplementation(() => {
          markStarted();
          return new Promise<Response>((resolve) => { release = resolve; });
        });
        setBackendDriver("rust-service");
        const pending = postXuanShiCached("summary", {});
        await started;
        setBackendDriver("local-fast");
        release(new Response(JSON.stringify({ source: "rust-service" }), { status: 200 }));
        await expect(pending).resolves.toEqual({ source: "rust-service" });

        vi.restoreAllMocks();
        const local = await fetchSummary();
        expect(local.source).not.toBe("rust-service");
        expect(local.counts.xuanxue_events).toBeGreaterThan(7000);
      });

      it("服务基址改变时不复用旧服务的缓存", async () => {
        const fetchSpy = vi.spyOn(window, "fetch")
          .mockResolvedValueOnce(new Response(JSON.stringify({ source: "first" }), { status: 200 }))
          .mockResolvedValueOnce(new Response(JSON.stringify({ source: "second" }), { status: 200 }));
        setBackendDriver("rust-service");
        window.HOROSA_API_BASE_URL = "http://127.0.0.1:8092";
        await expect(fetchSummary()).resolves.toEqual({ source: "first" });
        window.HOROSA_API_BASE_URL = "http://127.0.0.1:8093";
        await expect(fetchSummary()).resolves.toEqual({ source: "second" });
        expect(fetchSpy).toHaveBeenCalledTimes(2);
      });

      it("服务健康探测允许耗时数秒的真实查询成功", async () => {
        vi.useFakeTimers();
        try {
          vi.spyOn(window, "fetch").mockImplementation((_input, init) => new Promise<Response>((resolve, reject) => {
            const timer = setTimeout(() => resolve(new Response(JSON.stringify({ counts: {} }), { status: 200 })), 5000);
            init?.signal?.addEventListener("abort", () => {
              clearTimeout(timer);
              reject(new DOMException("The operation was aborted", "AbortError"));
            }, { once: true });
          }));
          setBackendDriver("rust-service");
          const pending = inspectUniversalHub();
          await Promise.resolve();
          await vi.advanceTimersByTimeAsync(5000);

          const status = await pending;
          expect(status.services[0]).toMatchObject({ driverMode: "rust-service", isAvailable: true });
        } finally {
          vi.useRealTimers();
        }
      });

      it("服务健康探测在截止时间内无响应时中止请求并报告不可用", async () => {
        vi.useFakeTimers();
        try {
          let aborted = false;
          vi.spyOn(window, "fetch").mockImplementation((_input, init) => new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener("abort", () => {
              aborted = true;
              reject(new DOMException("The operation was aborted", "AbortError"));
            }, { once: true });
          }));
          setBackendDriver("rust-service");
          let completed = false;
          const pending = inspectUniversalHub().then((status) => {
            completed = true;
            return status;
          });
          await Promise.resolve();
          await vi.advanceTimersByTimeAsync(14999);
          expect(completed).toBe(false);
          expect(aborted).toBe(false);

          await vi.advanceTimersByTimeAsync(1);
          const status = await pending;
          expect(aborted).toBe(true);
          expect(status.services[0]).toMatchObject({ driverMode: "rust-service", isAvailable: false });
        } finally {
          vi.useRealTimers();
        }
      });

      it("原生健康探测实际查询摘要，并在数据库错误或原生错误信封时标记不可用", async () => {
        vi.spyOn(tauriBridge, "isTauri").mockReturnValue(true);
        const invoke = vi.spyOn(tauriBridge, "invokeXuanShiRpc")
          .mockResolvedValueOnce({ counts: { xuanxue_events: 7 } })
          .mockRejectedValueOnce(new Error("database unavailable"))
          .mockResolvedValueOnce({ err: "database unavailable" });
        setBackendDriver("tauri-rust");

        const available = await inspectUniversalHub();
        expect(available.services[0]).toMatchObject({ driverMode: "tauri-rust", isAvailable: true });
        expect(invoke).toHaveBeenLastCalledWith("summary", {});
        const missing = await inspectUniversalHub();
        expect(missing.services[0]).toMatchObject({ driverMode: "tauri-rust", isAvailable: false });
        const rejected = await inspectUniversalHub();
        expect(rejected.services[0]).toMatchObject({ driverMode: "tauri-rust", isAvailable: false });
        expect(invoke).toHaveBeenCalledTimes(3);
      });

      it("原生健康探测允许数秒内完成的真实查询", async () => {
        vi.useFakeTimers();
        try {
          vi.spyOn(tauriBridge, "isTauri").mockReturnValue(true);
          vi.spyOn(tauriBridge, "invokeXuanShiRpc").mockImplementation(() => new Promise((resolve) => {
            setTimeout(() => resolve({ counts: {} }), 5000);
          }));
          setBackendDriver("tauri-rust");
          let completed = false;
          const pending = inspectUniversalHub().then((status) => { completed = true; return status; });
          await Promise.resolve();
          await vi.advanceTimersByTimeAsync(4999);
          expect(completed).toBe(false);
          await vi.advanceTimersByTimeAsync(1);
          expect((await pending).services[0]).toMatchObject({ driverMode: "tauri-rust", isAvailable: true });
        } finally {
          vi.useRealTimers();
        }
      });

      it("原生健康探测在截止时间仍未响应时返回不可用，迟到结果不改变本次状态", async () => {
        vi.useFakeTimers();
        try {
          vi.spyOn(tauriBridge, "isTauri").mockReturnValue(true);
          let finish!: (result: unknown) => void;
          vi.spyOn(tauriBridge, "invokeXuanShiRpc").mockImplementation(() => new Promise((resolve) => { finish = resolve; }));
          setBackendDriver("tauri-rust");
          let completed = false;
          const pending = inspectUniversalHub().then((status) => { completed = true; return status; });
          await Promise.resolve();
          await vi.advanceTimersByTimeAsync(14999);
          expect(completed).toBe(false);
          await vi.advanceTimersByTimeAsync(1);
          const result = await pending;
          expect(result.services[0]).toMatchObject({ driverMode: "tauri-rust", isAvailable: false });
          finish({ counts: {} });
          await Promise.resolve();
          expect(result.services[0].isAvailable).toBe(false);
        } finally {
          vi.useRealTimers();
        }
      });

      it("能力登记在非 Tauri 环境不把 Tauri 驱动标为可用", async () => {
        vi.spyOn(tauriBridge, "isTauri").mockReturnValue(false);
        setBackendDriver("tauri-rust");
        const status = await inspectUniversalHub();
        expect(status.services[0]).toMatchObject({ driverMode: "tauri-rust", isAvailable: false });
      });

      it("能力登记通过真实请求报告 Rust 服务是否可用", async () => {
        vi.spyOn(window, "fetch")
          .mockResolvedValueOnce(new Response(JSON.stringify({ counts: {} }), { status: 200 }))
          .mockResolvedValueOnce(new Response(JSON.stringify({ code: "unavailable", message: "missing database" }), { status: 503 }));
        setBackendDriver("rust-service");

        const available = await inspectUniversalHub();
        expect(available.driver).toBe("rust-service");
        expect(available.services[0]).toMatchObject({ driverMode: "rust-service", isAvailable: true });
        const unavailable = await inspectUniversalHub();
        expect(unavailable.services[0]).toMatchObject({ driverMode: "rust-service", isAvailable: false });
      });
    });

    it("支持将驱动切换为 'tauri-rust' 原生模式，并能获取运行状态", async () => {
      setBackendDriver("tauri-rust");
      expect(getBackendDriver()).toBe("tauri-rust");

      const status = await getBackendEngineStatus();
      expect(status.driver).toBe("tauri-rust");
      expect(typeof status.wasmAvailable).toBe("boolean");
      expect(typeof status.rustNativeAvailable).toBe("boolean");
      expect(status.totalRecordsLoaded.events).toBeGreaterThan(7000);
    });

    it("在非 Tauri 环境下配置 tauri-rust 时 fail-closed：明确报不可用，绝不以本地降级结果冒充原生成功", async () => {
      setBackendDriver("tauri-rust");
      // 浏览器/测试环境没有 Tauri IPC 通道：既然显式选择了 tauri-rust 后端，
      // 就必须明确报告不可用，而不是静默回退本地引擎给出"成功"。
      await expect(fetchSummary()).rejects.toThrowError(/tauri|不可用|not available/i);
      await expect(fetchFacets({ dynasty: "东汉" })).rejects.toThrowError(/tauri|不可用|not available/i);
      await expect(fetchDaily("2026-10-10")).rejects.toThrowError(/tauri|不可用|not available/i);
    });

    it("在 Tauri 环境模拟下，能直接路由并调用 invokeXuanShiRpc 原生 Rust 命令", async () => {
      const mockInvoke = vi.spyOn(tauriBridge, "invokeXuanShiRpc").mockResolvedValue({
        counts: { xuanxue_events: 7 },
        source: "native-mock",
      });
      vi.spyOn(tauriBridge, "isTauri").mockReturnValue(true);

      setBackendDriver("tauri-rust");
      const res = await postXuanShi("summary", {});
      expect(mockInvoke).toHaveBeenCalledWith("summary", {});
      expect(res.source).toBe("native-mock");
      expect(res.counts.xuanxue_events).toBe(7);
    });

    it.each([null, 42, [], "invalid"])("原生 Rust 无效 payload %j 原样送入原生命令并拒绝，不能命中空对象缓存", async (payload) => {
      vi.spyOn(tauriBridge, "isTauri").mockReturnValue(true);
      const invoke = vi.spyOn(tauriBridge, "invokeXuanShiRpc").mockImplementation(async (_action, input) => {
        if (input && typeof input === "object" && !Array.isArray(input)) return { counts: {} };
        throw new Error("payload must be an object");
      });
      setBackendDriver("tauri-rust");

      await expect(postXuanShi("summary", payload)).rejects.toThrow("payload must be an object");
      expect(invoke).toHaveBeenLastCalledWith("summary", payload);
      await expect(postXuanShiCached("summary", {})).resolves.toEqual({ counts: {} });
      await expect(postXuanShiCached("summary", payload)).rejects.toThrow("payload must be an object");
      expect(invoke).toHaveBeenLastCalledWith("summary", payload);
      expect(invoke).toHaveBeenCalledTimes(3);
    });

    it("原生 Rust 省略 payload 时传入空对象", async () => {
      vi.spyOn(tauriBridge, "isTauri").mockReturnValue(true);
      const invoke = vi.spyOn(tauriBridge, "invokeXuanShiRpc").mockResolvedValue({ counts: {} });
      setBackendDriver("tauri-rust");

      await expect(postXuanShi("summary")).resolves.toEqual({ counts: {} });
      expect(invoke).toHaveBeenCalledWith("summary", {});
      await expect(postXuanShiCached("summary")).resolves.toEqual({ counts: {} });
      expect(invoke).toHaveBeenCalledTimes(2);
      expect(invoke).toHaveBeenLastCalledWith("summary", {});
    });

    it("原生 Rust 明确报不可用时向上抛出，不静默回退本地引擎冒充成功", async () => {
      vi.spyOn(tauriBridge, "invokeXuanShiRpc").mockRejectedValue(
        new Error("玄学史 Rust 原生后端暂不可用：未接入真实数据源（not available）")
      );
      vi.spyOn(tauriBridge, "isTauri").mockReturnValue(true);
      setBackendDriver("tauri-rust");

      await expect(postXuanShi("summary", {})).rejects.toThrowError(/不可用/);
    });

    it("原生 Rust 返回 {err} 拒绝信封时同样抛出，不把它当成成功数据", async () => {
      vi.spyOn(tauriBridge, "invokeXuanShiRpc").mockResolvedValue({
        err: "summary 未接入真实数据源（not available）",
      } as any);
      vi.spyOn(tauriBridge, "isTauri").mockReturnValue(true);
      setBackendDriver("tauri-rust");

      await expect(postXuanShi("daily", {})).rejects.toThrowError(/未接入|not available/i);
    });

    it("后端能力登记中心与 XuanShi 驱动同源，allowedcharts 只能显式取且不虚报原生能力", async () => {
      // 2026-10-18 T12：原 universalPost / setGlobalBackendMode / serviceHandlers 为全仓零调用的
      // 死扇出，已删除（它制造了第二套「看起来能用」的入口，也是能力表漂移的根因）。
      // 驱动切换的唯一真值仍是 xuanshiBackendEngine.setBackendDriver。
      setBackendDriver("tauri-rust");
      expect(getBackendDriver()).toBe("tauri-rust");

      const hubStatus = await inspectUniversalHub();
      // 状态里的 driver 就是真实驱动，不再有独立的「全局模式」幻影变量。
      expect(hubStatus.driver).toBe("tauri-rust");
      expect(hubStatus.services[0].driverMode).toBe("tauri-rust");
      expect(hubStatus.registeredEndpoints).toContain("allowedcharts");

      // allowedcharts 的唯一活路径：非 Tauri 环境返回离线真值表，绝不虚报原生建盘能力。
      // （原生「能建盘」的 kind 由 Rust KIND_CAPABILITIES 决定，不能在这里被离线表冒名。）
      const allowed = await getAllowedChartKinds();
      expect(allowed.bazi).toBe(true);
      expect(allowed.natal).not.toBe(true);
      expect(allowed.chart3d).not.toBe(true);
    });
  });

  describe("2. 玄学史多套主题风格 (Multi-Theme) 深度适配", () => {
    it("正确为 'obsidian' (深曜黑金) 主题注入对应属性与样式类", () => {
      const { container } = render(<XuanShiView theme="obsidian" />);
      const root = container.querySelector(".xuanshi-root");
      const app = container.querySelector(".xuanshi-app");

      expect(root).toBeTruthy();
      expect(root?.getAttribute("data-theme")).toBe("obsidian");
      expect(root?.classList.contains("theme-obsidian")).toBe(true);
      expect(app?.getAttribute("data-theme")).toBe("obsidian");
    });

    it("正确为 'moonlit' (月光冷白) 主题注入对应属性与样式类", () => {
      const { container } = render(<XuanShiView theme="moonlit" />);
      const root = container.querySelector(".xuanshi-root");
      const app = container.querySelector(".xuanshi-app");

      expect(root?.getAttribute("data-theme")).toBe("moonlit");
      expect(root?.classList.contains("theme-moonlit")).toBe(true);
      expect(app?.getAttribute("data-theme")).toBe("moonlit");
    });

    it("正确为 'celadon' (秘色青瓷) 主题注入对应属性与样式类", () => {
      const { container } = render(<XuanShiView theme="celadon" />);
      const root = container.querySelector(".xuanshi-root");
      const app = container.querySelector(".xuanshi-app");

      expect(root?.getAttribute("data-theme")).toBe("celadon");
      expect(root?.classList.contains("theme-celadon")).toBe(true);
      expect(app?.getAttribute("data-theme")).toBe("celadon");
    });

    it("正确为 'ios26' (液态毛玻璃) 主题注入对应属性与样式类", () => {
      const { container } = render(<XuanShiView theme="ios26" />);
      const root = container.querySelector(".xuanshi-root");
      const app = container.querySelector(".xuanshi-app");

      expect(root?.getAttribute("data-theme")).toBe("ios26");
      expect(root?.classList.contains("theme-ios26")).toBe(true);
      expect(app?.getAttribute("data-theme")).toBe("ios26");
    });

    it("正确为 'amethyst' (紫微帝曜) 主题注入对应属性与样式类", () => {
      const { container } = render(<XuanShiView theme="amethyst" />);
      const root = container.querySelector(".xuanshi-root");
      const app = container.querySelector(".xuanshi-app");

      expect(root?.getAttribute("data-theme")).toBe("amethyst");
      expect(root?.classList.contains("theme-amethyst")).toBe(true);
      expect(app?.getAttribute("data-theme")).toBe("amethyst");
    });
  });

  describe("3. 手机端尺寸响应式与移动端导航适配", () => {
    it("移动端搜索框包裹层具备 .xuanshi-topbar-search-wrap 类名以保证自适应拉伸", () => {
      const { container } = render(<XuanShiView theme="obsidian" />);
      const searchWrap = container.querySelector(".xuanshi-topbar-search-wrap");
      expect(searchWrap).toBeTruthy();
      const input = searchWrap?.querySelector("input");
      expect(input).toBeTruthy();
      expect(input?.getAttribute("placeholder")).toContain("考索史实");
    });

    it("渲染全部 12 个子馆导航项，且在移动端可作为横向滚动/底部栏完整点击交互", () => {
      const { container } = render(<XuanShiView theme="obsidian" />);
      const navItems = container.querySelectorAll(".xuanshi-side .xuanshi-nav-item");
      expect(navItems).toHaveLength(12);

      // 点击子馆导航
      fireEvent.click(navItems[1]); // 玄学万象
      expect(navItems[1].classList.contains("is-active")).toBe(true);

      fireEvent.click(navItems[11]); // 案头
      expect(navItems[11].classList.contains("is-active")).toBe(true);
    });

    it("主舞台 (.xuanshi-stage) 具备正确的舞台内衬结构，确保小屏幕下 100% 宽度自适应", () => {
      const { container } = render(<XuanShiView theme="obsidian" />);
      const stage = container.querySelector(".xuanshi-stage");
      const stageInner = container.querySelector(".xuanshi-stage-inner");
      expect(stage).toBeTruthy();
      expect(stageInner).toBeTruthy();
    });
  });
});
