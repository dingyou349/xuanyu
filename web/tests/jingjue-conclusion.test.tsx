import { renderWorkspace } from "./helpers/render-workspace";
import { describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { ModuleResults } from "../src/ModuleResults";

/** 荆诀结论字段（金标 jingjue b01：method=三十算分三 / key=424 / divider=14 / 上分 label / 得卦 丁 吉）。 */
const PAN = {
  method: "三十算分三",
  key: "424",
  divider: 14,
  groups: [{ key: "上分", count: 4, remainder: 4, label: "上分：4算，余四" }],
  gua: {
    name: "丁",
    text: "善哉善哉，百事順成。",
    verdict: "吉",
    keyword: "百事顺成，美人相知",
  },
};
const chart = (result: unknown) => ({ kind: "jingjue", name: "荆诀", params: {}, result } as any);

describe("荆诀 · 结论字段", () => {
  it("起算方式/算钥/除数/分组标签/得卦直接渲染后端 result.jingjue 原值", async () => {
    await renderWorkspace(<ModuleResults chart={chart({ jingjue: PAN })} />);
    const block = screen.getByTestId("jingjue-conclusion");
    expect(block.textContent).toContain("三十算分三");
    expect(block.textContent).toContain("424");
    expect(block.textContent).toContain("14");
    expect(block.textContent).toContain("上分：4算，余四");
    expect(block.textContent).toContain("丁");
    expect(block.textContent).toContain("百事顺成，美人相知");
    cleanup();
  });

  it("无 result.jingjue 段时显式未取数", async () => {
    await renderWorkspace(<ModuleResults chart={chart({})} />);
    expect(screen.getByRole("status")).toHaveTextContent("暂无荆诀数据，请起课。");
    expect(screen.queryByTestId("jingjue-conclusion")).toBeNull();
    cleanup();
  });
});
