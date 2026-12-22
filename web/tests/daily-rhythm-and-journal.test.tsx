import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import {
  buildNatalEssenceTags,
  computePersonalDailyRhythm,
  drawDailyGuidanceCard,
} from "../src/companion/dailyRhythmEngine";
import {
  getJournalStats,
  getJournalStreak,
  readObservationJournal,
  recordDailyCheckIn,
  saveJournalEntry,
  updateJournalVerdict,
} from "../src/companion/observationJournalStore";
import { DailyRhythmCard } from "../src/ai/companion/DailyRhythmCard";
import type { UserProfile } from "../src/profile/profileManager";

const REAL_PROFILE: UserProfile = {
  id: "profile-real-1",
  name: "林清",
  gender: "female",
  date: "1996-05-12",
  time: "08:00:00",
  zone: "+08:00",
  cityName: "杭州",
  longitude: 120.1551,
  latitude: 30.2741,
  isSample: false,
  createdAt: 1700000000000,
  updatedAt: 1700000000000,
};

const SAMPLE_PROFILE: UserProfile = {
  ...REAL_PROFILE,
  id: "profile-self",
  name: "我的命盘",
  date: "1990-01-01",
  time: "12:00:00",
  isSample: true,
};

describe("dailyRhythmEngine & observationJournalStore", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("computes personalized Ten-God daily rhythm for real profile and graceful general rhythm for sample profile", () => {
    const fixedDate = new Date(2026, 11, 16, 10, 30, 0);
    const personal = computePersonalDailyRhythm(REAL_PROFILE, fixedDate);
    expect(personal.isPersonalized).toBe(true);
    expect(personal.dayMasterStem).toHaveLength(1);
    expect(personal.tenGodLabel.length).toBeGreaterThanOrEqual(2);
    expect(personal.oneLineSummary).toContain(personal.dayMasterStem);
    expect(personal.currentShichenLabel).toContain("巳时");
    expect(personal.dailyCard.title.length).toBeGreaterThan(0);

    const sample = computePersonalDailyRhythm(SAMPLE_PROFILE, fixedDate);
    expect(sample.isPersonalized).toBe(false);
    expect(sample.themeTag).toContain("岁时");

    const tags = buildNatalEssenceTags(REAL_PROFILE);
    expect(tags).toHaveLength(3);
    expect(tags[0].label).toContain("底色");
  });

  it("produces deterministic daily draw for the same day and profile", () => {
    const a = drawDailyGuidanceCard(REAL_PROFILE, "2026-12-16");
    const b = drawDailyGuidanceCard(REAL_PROFILE, "2026-12-16");
    expect(a.id).toBe(b.id);
    expect(a.title).toBe(b.title);
  });

  it("tracks consecutive streak, dedupes saved entries, and calculates accuracy ratio", () => {
    recordDailyCheckIn({ date: "2026-12-14", mood: "smooth", rhythmTitle: "日A" });
    recordDailyCheckIn({ date: "2026-12-15", mood: "steady", rhythmTitle: "日B" });
    recordDailyCheckIn({ date: "2026-12-16", mood: "smooth", rhythmTitle: "日C", note: "推进顺利" });

    expect(getJournalStreak(readObservationJournal(), "2026-12-16")).toBe(3);

    const first = saveJournalEntry({
      sourceKey: "ai-turn:t1",
      date: "2026-12-15",
      source: "ai_turn",
      title: "事业方向问策",
      summary: "建议先稳后进",
    });
    const dup = saveJournalEntry({
      sourceKey: "ai-turn:t1",
      date: "2026-12-15",
      source: "ai_turn",
      title: "事业方向问策",
      summary: "建议先稳后进",
    });
    expect(dup.id).toBe(first.id);

    const second = saveJournalEntry({
      sourceKey: "daily-draw:2026-12-16",
      date: "2026-12-16",
      source: "daily_draw",
      title: "天地交泰",
      summary: "沟通顺畅",
    });

    updateJournalVerdict(first.id, "accurate");
    updateJournalVerdict(second.id, "partial");

    const stats = getJournalStats(readObservationJournal(), "2026-12-16");
    expect(stats.streakDays).toBe(3);
    expect(stats.totalCheckIns).toBe(3);
    expect(stats.totalEntries).toBe(2);
    expect(stats.reviewedEntries).toBe(2);
    expect(stats.accuratePercent).toBe(75);
  });

  it("supports 15s daily micro-ritual in DailyRhythmCard: flip draw, save to journal, and mood check-in", () => {
    const onSelectPrompt = vi.fn();
    render(<DailyRhythmCard selfProfile={REAL_PROFILE} onSelectPrompt={onSelectPrompt} />);

    expect(screen.getByText(/你的今日节律/)).toBeVisible();

    fireEvent.click(screen.getByRole("button", { name: "今日一签" }));
    expect(screen.getByRole("region", { name: "今日一签指引" })).toBeVisible();

    fireEvent.click(screen.getByRole("button", { name: "存入观象手账" }));
    expect(screen.getByRole("button", { name: "已存入观象手账" })).toBeDisabled();
    expect(readObservationJournal().entries).toHaveLength(1);

    fireEvent.click(screen.getByRole("button", { name: "顺" }));
    expect(screen.getByText("今日已记「顺遂」")).toBeVisible();
    expect(screen.getByText("观象 1 天")).toBeVisible();

    const noteInput = screen.getByRole("textbox", { name: "今日体感一句话备注" });
    fireEvent.change(noteInput, { target: { value: "方案顺利通过" } });
    fireEvent.click(screen.getByRole("button", { name: "保存" }));
    expect(readObservationJournal().checkIns[0]?.note).toBe("方案顺利通过");
  });
});
