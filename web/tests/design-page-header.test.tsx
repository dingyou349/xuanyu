import { render, screen, fireEvent } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { XQPageHeader as PageHeader } from "../src/components/xq-ui";

describe("PageHeader", () => {
  it("renders eyebrow, title and actions", () => {
    render(
      <PageHeader
        eyebrow="HOROSA"
        title="我的"
        description="档案与设置"
        actions={<button>编辑</button>}
      />,
    );
    expect(screen.getByText("HOROSA")).toBeTruthy();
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
