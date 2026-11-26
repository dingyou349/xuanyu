import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Icon } from "../src/design/icons";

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
