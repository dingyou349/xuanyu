// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CloudDriveRagPopover } from "../src/ai/companion/CloudDriveRagPopover";
import { DailyBriefingBar } from "../src/ai/companion/DailyBriefingBar";
import { PersonaSlotSelector } from "../src/ai/companion/PersonaSlotSelector";
import { loadPersonalStyle } from "../src/ai/personalStyle";

describe("Phase 2A Companion: Daily Voice Briefing, Cloud Drive RAG, and Mentor Persona Slots", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("offline test mode"));
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("renders DailyBriefingBar with real almanac sections and voice briefing action", () => {
    const onSelectPrompt = vi.fn();
    render(
      <DailyBriefingBar
        selfProfile={{
          id: "self-1",
          name: "青瓷",
          date: "1995-04-12",
          time: "10:15",
          zone: "+08:00",
          cityName: "杭州",
          latitude: 30.25,
          longitude: 120.16,
          gender: "female",
          isDst: false,
          createdAt: 0,
          updatedAt: 0,
        }}
        onSelectPrompt={onSelectPrompt}
      />,
    );

    expect(screen.getByText(/青瓷/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "听今日语音早报" })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "展开全文" }));
    expect(screen.getByText("岁时干支")).toBeTruthy();
    expect(screen.getByText("今日顺势")).toBeTruthy();
    expect(screen.getByText("留白提醒")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "让灵枢细解今日流日" }));
    expect(onSelectPrompt).toHaveBeenCalledTimes(1);
  });

  it("switches AI mentor persona preset and immediately updates active personalStyle", async () => {
    render(<PersonaSlotSelector />);

    fireEvent.click(screen.getByRole("button", { name: "选择 AI 导师人格" }));
    expect(await screen.findByText("子平经注导师")).toBeTruthy();

    fireEvent.click(screen.getByText("子平经注导师"));
    const style = loadPersonalStyle();
    expect(style.enabled).toBe(true);
    expect(style.text).toContain("古典命理学者");
  });

  it("searches classical/cloud-drive passages and attaches selected excerpt to composer", async () => {
    const onAttachExcerpt = vi.fn();
    render(<CloudDriveRagPopover onAttachExcerpt={onAttachExcerpt} />);

    fireEvent.click(screen.getByRole("button", { name: "检索私藏典籍并引用" }));
    fireEvent.change(screen.getByLabelText("典籍检索关键词"), { target: { value: "月令" } });
    fireEvent.click(screen.getByRole("button", { name: "检索" }));

    const attachButtons = await screen.findAllByRole("button", { name: "附入本次问策" });
    fireEvent.click(attachButtons[0]);

    expect(onAttachExcerpt).toHaveBeenCalledTimes(1);
    expect(onAttachExcerpt.mock.calls[0][1]).toContain("月令");
  });
});
