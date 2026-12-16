import { describe, expect, it } from "vitest";
import { computeProfileAstroPreview } from "../src/profile/profileAstroPreview";
import { archiveKindLabel, formatArchiveTime } from "../src/archive/archiveWorkspacePrefs";

describe("computeProfileAstroPreview & archiveWorkspacePrefs", () => {
  it("computes lunar date, four pillars, zodiac, and true solar offset locally", () => {
    const preview = computeProfileAstroPreview({
      date: "1990-05-18",
      time: "10:00:00",
      longitude: 120.15,
      zone: "+08:00",
      isDst: false,
    });
    expect(preview).not.toBeNull();
    expect(preview?.zodiac).toBe("金牛座");
    expect(preview?.shengxiao).toBe("马");
    expect(preview?.baziPillars).toHaveLength(4);
    expect(preview?.baziPillars[0]).toBe("庚午");
    expect(preview?.lunarText).toContain("庚午年");
    expect(preview?.trueSolarTime).toMatch(/^\d{2}:\d{2}$/);
  });

  it("maps internal archive kind slugs to readable Chinese labels and formats timestamps", () => {
    expect(archiveKindLabel("zhengchuan")).toBe("正传大定");
    expect(archiveKindLabel("heluo")).toBe("河洛理数");
    expect(archiveKindLabel("bazi")).toBe("四柱八字");
    const now = Date.UTC(2026, 10, 30, 12, 0, 0);
    expect(formatArchiveTime(now - 30_000, now).relative).toBe("刚刚");
    expect(formatArchiveTime(now - 2 * 3_600_000, now).relative).toBe("2 小时前");
    expect(formatArchiveTime(now - 5 * 86_400_000, now).relative).toBe("5 天前");
  });
});
