import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ContentSection } from "../src/components/shared";

/**
 * XQSection 是 xq-ui 里补上的区块容器，输出规范类 `.xy-section`（样式在
 * styles/v2/components.css），用于替代已退役的 design/components/Section。
 * 这里钉死「输出规范类 + 四个插槽都渲染」两点，防止迁移中悄悄改回 Tailwind。
 */
describe("XQSection（规范类 .xy-section）", () => {
  it("输出 .xy-section 容器与 .xy-section-head，并渲染标题/描述/操作/子节点", () => {
    const { container } = render(
      <ContentSection title="常用技法" description="描述文本" action={<button type="button">操作</button>}>
        <div data-testid="child" />
      </ContentSection>,
    );

    expect(container.querySelector("section.xy-section")).not.toBeNull();
    expect(container.querySelector(".xy-section-head")).not.toBeNull();
    expect(screen.getByText("常用技法")).not.toBeNull();
    expect(screen.getByText("描述文本")).not.toBeNull();
    expect(screen.getByText("操作")).not.toBeNull();
    expect(screen.getByTestId("child")).not.toBeNull();
  });

  it("description 缺省时不渲染空段落", () => {
    const { container } = render(<ContentSection title="只有标题">x</ContentSection>);
    expect(container.querySelector(".xy-section-head p")).toBeNull();
  });
});
