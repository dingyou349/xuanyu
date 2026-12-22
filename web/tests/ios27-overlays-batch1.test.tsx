import { readFile } from "node:fs/promises";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { AcgPointSheet } from "../src/renderers/acg/AcgPointSheet";
import { AcgReferenceSheet } from "../src/renderers/acg/AcgReferenceSheet";
import { AstroOrbSettings } from "../src/renderers/astroSettings/AstroOrbSettings";
import { consumePendingRelocationPlace } from "../src/renderers/acg/acgRelocationBridge";

afterEach(() => {
  cleanup();
  consumePendingRelocationPlace();
  vi.restoreAllMocks();
});

const sampleReport = {
  lat: 57.22,
  lon: 121.37,
  orb: 2,
  hsys: "P",
  hits: [
    { planet: "Dark Moon", angle: "Desc", orb: 0.001 },
    { planet: "Sun", angle: "MC", orb: 0.488 },
    { planet: "Neptune", angle: "MC", orb: 1.063 },
  ],
  relocAngles: { Asc: 36.4, MC: 281.0, Desc: 216.4, IC: 101.0 },
  sensitive: {
    vertex: 190.1,
    eastpoint: 13.0,
    coasc_koch: 7.8,
    coasc_munkasey: 17.9,
    polarasc: 187.9,
  },
  cusps: [36.4, 65.2, 92.1, 101.0, 142.3, 181.5, 216.4, 245.2, 272.1, 281.0, 322.3, 1.5],
};

describe("iOS 27 Batch 1 弹窗与抽屉交互契约", () => {
  it("AcgPointSheet 以分组卡片呈现命中走线、2x2 四轴、渐进敏感点与底部快捷操作", () => {
    const onClose = vi.fn();
    render(
      <AcgPointSheet
        open
        report={sampleReport}
        placeName="雅库茨克"
        placeRegion="俄罗斯"
        onClose={onClose}
      />,
    );

    const dialog = screen.getByRole("dialog", { name: "落点分析" });
    expect(dialog.textContent).toContain("57.22°N 121.37°E");
    expect(dialog.textContent).toContain("容许度 2°");
    expect(dialog.textContent).not.toContain("orb 2°");
    expect(within(dialog).getByText("3 条命中")).toBeInTheDocument();
    expect(within(dialog).getByText(/莉莉丝 下降线/)).toBeInTheDocument();
    expect(within(dialog).getByText("金牛 6.4°")).toBeInTheDocument();
    expect(within(dialog).getByText("摩羯 11.0°")).toBeInTheDocument();

    // 默认仅展示主敏感点（宿命点、东点），进阶敏感点折叠收纳
    expect(within(dialog).getByText("宿命点")).toBeInTheDocument();
    expect(within(dialog).getByText("东点")).toBeInTheDocument();
    expect(within(dialog).queryByText("极地上升")).not.toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole("button", { name: /展开其余 3 项进阶敏感点/ }));
    expect(within(dialog).getByText("极地上升")).toBeInTheDocument();

    // 重置盘十二宫尖折叠展开
    expect(within(dialog).queryByText("1宫")).not.toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: /重置盘十二宫尖/ }));
    expect(within(dialog).getByText("1宫")).toBeInTheDocument();

    // 去重置盘跳转桥接
    fireEvent.click(within(dialog).getByRole("button", { name: /去重置盘看十二宫/ }));
    expect(consumePendingRelocationPlace()).toEqual({ lat: 57.22, lon: 121.37, name: "雅库茨克" });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("AcgReferenceSheet 支持分页切换与关键词即时筛选", () => {
    const onClose = vi.fn();
    render(
      <AcgReferenceSheet
        open
        activeLines={["Sun:MC", "Venus:Asc"]}
        planets={{ Sun: { zenith: { lat: -23.0, lon: 118.4 }, oob: false } }}
        onClose={onClose}
      />,
    );

    const dialog = screen.getByRole("dialog", { name: "含义速查" });
    expect(within(dialog).getByText(/太阳 中天线/)).toBeInTheDocument();

    fireEvent.change(within(dialog).getByRole("searchbox", { name: "搜索含义速查" }), {
      target: { value: "金星" },
    });
    expect(within(dialog).queryByText(/太阳 中天线/)).not.toBeInTheDocument();
    expect(within(dialog).getByText(/金星 上升线/)).toBeInTheDocument();

    fireEvent.change(within(dialog).getByRole("searchbox", { name: "搜索含义速查" }), {
      target: { value: "" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "天顶天底" }));
    expect(within(dialog).getByText(/天顶 23\.0°S 118\.4°E/)).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole("button", { name: "空间与进阶" }));
    expect(within(dialog).getByText("影响带强度速查")).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole("button", { name: "关闭" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("AstroOrbSettings 保留完整容许度编辑、古典半径预设与校验契约", () => {
    const onApply = vi.fn();
    render(<AstroOrbSettings onApply={onApply} onClose={vi.fn()} />);

    const dialog = screen.getByRole("dialog", { name: "相位容许度" });
    fireEvent.click(within(dialog).getByRole("button", { name: "套用古典半径表" }));
    expect(within(dialog).getByLabelText("金星容许度")).toHaveValue(7);

    fireEvent.click(within(dialog).getByRole("button", { name: "应用并排盘" }));
    expect(onApply).toHaveBeenLastCalledWith({ orbs: { Venus: 7 }, orbScale: null });

    fireEvent.change(within(dialog).getByLabelText("整体缩放"), { target: { value: "5" } });
    expect(within(dialog).getByRole("alert")).toHaveTextContent("0.5–2.5");
    expect(within(dialog).getByRole("button", { name: "应用并排盘" })).toBeDisabled();
  });

  it("所有新增 iOS 27 弹层样式表满足单文件行数、@layer components、零 hex 与无障碍降级契约", async () => {
    const files = [
      "src/styles/v2/ios27-overlays.css",
      "src/renderers/acg/acg-sheets-ios27.css",
      "src/renderers/acg/acg-drawers-ios27.css",
      "src/styles/modules/astro/astro-overlays-ios27.css",
    ];
    for (const rel of files) {
      const content = await readFile(path.resolve(process.cwd(), rel), "utf8");
      const lines = content.split(/\r?\n/);
      expect(lines.length, `${rel} 行数不得超过 500`).toBeLessThanOrEqual(500);
      expect(content, `${rel} 必须处于 @layer components`).toContain("@layer components");
      expect(content, `${rel} 不允许 !important`).not.toContain("!important");
      expect(content, `${rel} 不允许硬编码十六进制色值`).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(content, `${rel} 必须支持 prefers-reduced-motion: reduce`).toContain("prefers-reduced-motion: reduce");
    }
  });
});
