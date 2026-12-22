// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { readAiAdmissionMode } from "../src/ai/admissionMode";
import { buildServerModelItems } from "../src/ai/composerModelCatalog";
import { OracleQuotaSection } from "../src/ai/stream/OracleCommandQuota";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("Xuanyu built-in AI unlimited mode", () => {
  it("parses unlimited=true from GET /api/v2/ai/mode", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json({
          mode: "commerce",
          paused: false,
          unlimited: true,
          guestTrial: { enabled: true, dailyLimit: 1_000_000, requireTurnstile: false },
        }),
      ),
    );

    const mode = await readAiAdmissionMode();
    expect(mode.unlimited).toBe(true);
    expect(mode.guestTrial?.enabled).toBe(true);
    expect(mode.guestTrial?.requireTurnstile).toBe(false);
  });

  it("omits credit cost labels in server model catalog when unlimited=true", () => {
    const signedOutItems = buildServerModelItems({
      serverModels: [],
      serverCatalogState: "signed-out",
      trialAvailable: true,
      trialDailyLimit: 1_000_000,
      unlimited: true,
    });
    expect(signedOutItems[0]?.title).toBe("玄语云端模型");
    expect(signedOutItems[0]?.subtitle).toBe("免登录不限次数直接使用");

    const signedInItems = buildServerModelItems({
      serverModels: ["deepseek-chat"],
      serverModelWeights: { "deepseek-chat": 2 },
      serverProviderLabel: "玄语云端模型",
      serverCatalogState: "ready",
      trialDailyLimit: 1_000_000,
      unlimited: true,
    });
    const deepseek = signedInItems.find((item) => item.modelId === "deepseek-chat");
    expect(deepseek?.subtitle).toBe("玄语云端模型 · 不限次数");
  });

  it("renders unlimited badge without subscription CTA in OracleQuotaSection", () => {
    const onOpenSubscription = vi.fn();
    render(
      <OracleQuotaSection
        hasContext={false}
        onClosePopover={vi.fn()}
        quotaMeter={{
          mode: "server",
          onOpenSubscription,
          serverQuota: {
            mode: "commerce",
            unlimited: true,
            freeDailyLimit: 0,
            freeUsed: 0,
            freeRemaining: 0,
            benefitRemaining: 0,
            modelUnitsRequired: 0,
            canAfford: true,
            totalRemaining: 0,
          },
        }}
      />,
    );

    expect(screen.getByText("不限次数")).toBeVisible();
    expect(screen.getByText(/已开放全部可用云端模型/)).toBeVisible();
    expect(screen.queryByRole("button", { name: /订阅与额度/ })).toBeNull();
  });
});
