import { Button as Button2 } from "@/components/ui/button";
import { Icon } from "@/design/icons";
import { render, screen, fireEvent } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";


describe("Button", () => {
  it("renders primary and handles click", () => {
    const onClick = vi.fn();
    render(<Button2 onClick={onClick} variant="outline" type="button">开始排盘</Button2>);
    fireEvent.click(screen.getByRole("button", { name: "开始排盘" }));
    expect(onClick).toHaveBeenCalledOnce();
  });

  it("disables while loading", () => {
    render(<Button2 loading variant="outline" type="button">计算中</Button2>);
    expect(screen.getByRole("button")).toBeDisabled();
  });

  it("IconButton has an accessible label", () => {
    render(<Button2 variant="ghost" size="icon" aria-label={"关闭"} title={"关闭"} type="button"><Icon name={"close"} size={20} /></Button2>);
    expect(screen.getByRole("button", { name: "关闭" })).toBeTruthy();
  });
});
