import { render, screen, fireEvent } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import {
  XQCard as Card,
  XQSection as Section,
  XQListRow as ListRow,
  XQStat as Stat,
} from "../src/components/xq-ui";

describe("surface components", () => {
  it("Card renders children and tone class", () => {
    const { container } = render(<Card tone="accent">内容</Card>);
    expect(screen.getByText("内容")).toBeTruthy();
    expect(container.firstChild).toHaveClass("xy-card", "xy-tone-accent");
  });
  it("Section renders title and action", () => {
    render(<Section title="常用技法" action={<button>编辑</button>}>列表</Section>);
    expect(screen.getByRole("heading", { name: "常用技法" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "编辑" })).toBeTruthy();
  });
  it("ListRow is clickable", () => {
    const onClick = vi.fn();
    render(<ListRow title="占星星盘" subtitle="本命·推运" onClick={onClick} />);
    fireEvent.click(screen.getByRole("button", { name: /占星星盘/ }));
    expect(onClick).toHaveBeenCalledOnce();
  });
  it("Stat renders value and label", () => {
    render(<Stat value="39" label="技法" />);
    expect(screen.getByText("39")).toBeTruthy();
    expect(screen.getByText("技法")).toBeTruthy();
  });
});
