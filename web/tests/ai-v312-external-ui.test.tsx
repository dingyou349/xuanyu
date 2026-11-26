import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AiExternalConnectionPanel } from "../src/ai/AiExternalConnectionPanel";

afterEach(() => vi.unstubAllGlobals());
describe("external connection UI", () => {
  it("tests the real REST catalog with Bearer and keeps credentials out of persisted storage", async () => {
    const fetcher = vi.fn(async (_url: string, _init?: RequestInit) => Response.json({ tools: [{ name: "list_records", title: "列出服务端命盘存档", inputSchema: { type: "object" } }] }));
    vi.stubGlobal("fetch", fetcher);
    localStorage.clear();
    render(<AiExternalConnectionPanel />);
    fireEvent.change(screen.getByLabelText("服务端账号访问令牌"), { target: { value: "only-in-memory-token" } });
    fireEvent.click(screen.getByRole("button", { name: "测试外部连接" }));
    await screen.findByText(/已连接.*1 项工具/);
    expect(fetcher.mock.calls[0]?.[0]).toBe("http://127.0.0.1:39981/api/v1/tools");
    expect((fetcher.mock.calls[0]?.[1] as RequestInit).headers).toEqual({ authorization: "Bearer only-in-memory-token" });
    expect(screen.getByText("列出服务端命盘存档")).toBeVisible();
    expect(JSON.stringify(localStorage)).not.toContain("only-in-memory-token");
  });
  it("refuses off-device endpoint before sending credentials and clears stale successes", async () => {
    const fetcher = vi.fn(async () => Response.json({ tools: [] }));
    vi.stubGlobal("fetch", fetcher);
    render(<AiExternalConnectionPanel initialToken="test" />);
    fireEvent.change(screen.getByLabelText("外部 REST 地址"), { target: { value: "https://example.com" } });
    fireEvent.click(screen.getByRole("button", { name: "测试外部连接" }));
    await screen.findByText(/必须为本机回环/);
    expect(fetcher).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("外部 REST 地址"), { target: { value: "http://127.0.0.1:39981" } });
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "测试外部连接" })));
    await screen.findByText(/已连接.*0 项工具/);
    fireEvent.change(screen.getByLabelText("服务端账号访问令牌"), { target: { value: "changed" } });
    await waitFor(() => expect(screen.queryByText(/已连接/)).toBeNull());
  });
});
