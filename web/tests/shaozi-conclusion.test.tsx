import { describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { ShaoziNativePanel } from "../src/renderers/shusuan/ShaoziNativePanel";

/**
 * 邵子神数「契约盘」结论字段：/shaozi/pan 的 result.basic 与 result.shaozi
 * （金标 shaozi b01：year_gz=己巳 / day_gz=丙寅 / gua_name=大畜 / tiaowen_text / tiaowenId=2771）。
 * 此前面板只消费 shusuan/shaozi-* RPC，契约盘字段 0 消费；本测锁定直出后端原值。
 */
const RESULT = {
  basic: {
    year_gz: "己巳",
    month_gz: "丙子",
    day_gz: "丙寅",
    hour_gz: "甲午",
    gua_name: "大畜",
    collection: "丑集",
    tiaowen_text: "命宮代破在其身 夫主屬牛難久存 今世因緣前世定 無破必是兩姓人",
  },
  shaozi: { tiaowenId: "2771", guaName: "大畜" },
};
const draw = (result: unknown) =>
  render(<ShaoziNativePanel chart={{ params: {}, result } as any} />);

describe("邵子神数 · 契约盘结论字段", () => {
  it("年柱/日柱/卦名/条文/条文号直接渲染 result.basic 与 result.shaozi 原值", () => {
    draw(RESULT);
    const block = screen.getByTestId("shaozi-pan-conclusion");
    expect(block.textContent).toContain("己巳");
    expect(block.textContent).toContain("丙寅");
    expect(block.textContent).toContain("大畜");
    expect(block.textContent).toContain("2771");
    expect(block.textContent).toContain("命宮代破在其身");
    cleanup();
  });

  it("无契约盘段时显式未取数，不补造条文", () => {
    draw({});
    expect(screen.getByTestId("shaozi-pan-degrade").textContent).toContain("请完善下方生辰与父母年龄后起盘");
    expect(screen.queryByTestId("shaozi-pan-conclusion")).toBeNull();
    cleanup();
  });
});
