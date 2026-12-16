import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { SavePanel } from "../src/archive/SavePanel";
import { AppToastProvider } from "../src/components/shared/ToastHost";
import { RegistrationEmailGuide } from "../src/auth/EmailCodeField";
import { patchUnifiedAiState, readUnifiedAiState } from "../src/ai/unifiedSessionStore";
import { Membership } from "../src/Membership";

const SAMPLE_CHART = {
  kind: "astrology" as const,
  name: "测试本命盘",
  params: { date: "1994-03-21", time: "08:30:00", zone: "+08:00", latitude: 31.23, longitude: 121.47, gender: "male" as const },
  result: { planets: [{ name: "Sun", lon: 0 }] },
  coreVersion: "test",
  calculatedAt: "2026-01-01T00:00:00Z",
};

describe("Wave 3 core pages, AI, SavePanel & Membership contracts", () => {
  it("simplifies SavePanel to a single primary Save CTA + optional cloud backup toggle", () => {
    render(
      <AppToastProvider>
        <SavePanel
          chart={SAMPLE_CHART}
          generation={1}
          operations={[]}
          provenance={{ origin: "anonymous" }}
          onLogin={vi.fn()}
          onClose={vi.fn()}
        />
      </AppToastProvider>,
    );
    expect(screen.getByRole("button", { name: "保存到本地" })).toHaveTextContent("保存到本地");
    expect(screen.getByRole("button", { name: "保存到云端" })).toBeVisible();
    expect(screen.getByRole("button", { name: "同时保存" })).toBeVisible();
  });

  it("uses updated 档案 label instead of stale 我的 in RegistrationEmailGuide", () => {
    render(<RegistrationEmailGuide onLogin={vi.fn()} disabled={false} providerName="GitHub" />);
    expect(screen.getByText(/档案/)).toBeVisible();
    expect(screen.queryByText(/我的/)).toBeNull();
  });

  it("persists cross-surface AI drafts and active chat IDs in unifiedSessionStore", () => {
    patchUnifiedAiState({ draft: "今年事业趋势如何？", activeChatId: "chat-42" });
    expect(readUnifiedAiState()).toMatchObject({ draft: "今年事业趋势如何？", activeChatId: "chat-42" });
  });

  it("renders Membership as a clean 3-tab store without legacy contradictory quota banner", () => {
    render(<Membership session={null} onLogin={vi.fn()} notice={vi.fn()} />);
    expect(screen.getByRole("button", { name: "订阅方案" })).toBeVisible();
    expect(screen.getByRole("button", { name: "订单记录" })).toBeVisible();
    expect(screen.getByRole("button", { name: "积分与用量" })).toBeVisible();
    expect(screen.queryByText(/额度余额和重置时间暂不可用/)).toBeNull();
  });
});
