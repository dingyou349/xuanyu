import { readFile } from "node:fs/promises";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { DivinationGlossary } from "../src/renderers/horary/DivinationGlossary";
import { LiuYaoShenShaOptions } from "../src/renderers/liuyao/LiuYaoShenShaOptions";
import { QiZhengReference } from "../src/renderers/qizheng/QiZhengReference";
import { HelpSheet } from "../src/renderers/help/HelpSheet";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("iOS 27 Batch 2 各技法点击弹窗与浮层交互契约", () => {
  it("DivinationGlossary 提供关键词即时检索、词条计数胶囊与空状态反馈", () => {
    const onClose = vi.fn();
    render(<DivinationGlossary onClose={onClose} />);

    const dialog = screen.getByRole("dialog", { name: "术语速查（西洋卜卦/择日）" });
    expect(within(dialog).getByText("空亡(VOC)")).toBeInTheDocument();

    const search = within(dialog).getByRole("searchbox", { name: "搜索卜卦择日术语" });
    fireEvent.change(search, { target: { value: "空亡" } });
    expect(within(dialog).getByText("空亡(VOC)")).toBeInTheDocument();
    expect(within(dialog).getByText("1 项")).toBeInTheDocument();

    fireEvent.change(search, { target: { value: "不存在的术语XYZ" } });
    expect(within(dialog).getByText(/没有匹配当前关键词的词条/)).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole("button", { name: "关闭术语速查" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("LiuYaoShenShaOptions 实时展示分组已选计数胶囊与未启用状态", () => {
    const setOption = vi.fn();
    const setMember = vi.fn();
    render(
      <LiuYaoShenShaOptions
        open
        onClose={vi.fn()}
        finalFocus={() => null}
        setOption={setOption}
        setMember={setMember}
        settings={{
          school: "default",
          shensha: { on: true, set: ["天乙贵人", "驿马"], base: "day" },
          shenshaEx: { on: false, set: [] },
        } as any}
      />,
    );

    const dialog = screen.getByRole("dialog", { name: "神煞选项" });
    const baseGroup = within(dialog).getByRole("group", { name: "基础神煞" });
    const extGroup = within(dialog).getByRole("group", { name: "扩展神煞" });

    expect(baseGroup.textContent).toMatch(/已选 2 \//);
    expect(within(extGroup).getByText("未启用")).toBeInTheDocument();

    fireEvent.click(within(baseGroup).getByRole("button", { name: "清空" }));
    expect(setOption).toHaveBeenCalledWith("shensha", { set: [] });
  });

  it("QiZhengReference 以分段圆角标签与分组卡片包裹七类古法立成表", async () => {
    render(<QiZhengReference />);
    fireEvent.click(screen.getByRole("button", { name: "七政四余 · 资料速查" }));

    const dialog = await screen.findByRole("dialog", { name: /七政四余 · 资料速查/ });
    expect(dialog.querySelector(".qizheng-ref-note.xy-ios-group")).not.toBeNull();
    expect(dialog.querySelector(".qizheng-ref-table-wrap.xy-ios-group")).not.toBeNull();

    fireEvent.click(within(dialog).getByRole("tab", { name: "流派对照" }));
    expect(within(dialog).getByText("琴堂五星")).toBeInTheDocument();
  });

  it("HelpSheet 采用圆形玻璃关闭按钮与分组手册卡片", async () => {
    const onClose = vi.fn();
    render(<HelpSheet open kind="bazi" onClose={onClose} />);

    const dialog = await screen.findByRole("dialog", { name: "四柱八字 · 操作手册" });
    const closeBtn = within(dialog).getByRole("button", { name: "关闭" });
    expect(closeBtn.className).toContain("xy-ios-close-orb");

    fireEvent.click(closeBtn);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("Batch 2 弹层样式表满足单文件行数、@layer components、零 hex 与无障碍降级契约", async () => {
    const files = [
      "src/styles/v2/ios27-technique-modals.css",
      "src/renderers/help/help-sheet.css",
    ];
    for (const rel of files) {
      const content = await readFile(path.resolve(process.cwd(), rel), "utf8");
      const lines = content.split(/\r?\n/);
      expect(lines.length, `${rel} 行数不得超过 500`).toBeLessThanOrEqual(500);
      expect(content, `${rel} 必须处于 @layer components`).toContain("@layer components");
      expect(content, `${rel} 不允许 !important`).not.toContain("!important");
      expect(content, `${rel} 不允许硬编码十六进制色值`).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(content, `${rel} 必须支持 prefers-reduced-transparency: reduce`).toContain("prefers-reduced-transparency: reduce");
    }
  });
});
