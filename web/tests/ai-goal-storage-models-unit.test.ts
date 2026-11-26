/** Capability suite; original regression sections are tracked in scripts/test-maintenance/suite-migrations.json. */
import { expect, it, describe } from "vitest";
import { computeNextRun, decideMissed, normalizeSchedule } from "../src/ai/taskSchedule";
import { buildSkyFacts, scheduledQuestion } from "../src/ai/scheduledSky";

describe("ai-task-schedule", () => {
it('每天、每周、每月均按本地钟面算下一次；仅一次必须在未来', () => {
  const now = new Date(2026, 0, 5, 8, 0, 0, 0); // Monday
  expect(computeNextRun({ type: 'daily', time: '08:00' }, now)).toBe(new Date(2026, 0, 6, 8).getTime());
  expect(computeNextRun({ type: 'weekly', time: '09:30', weekday: 1 }, now)).toBe(new Date(2026, 0, 5, 9, 30).getTime());
  expect(computeNextRun({ type: 'weekly', time: '07:30', weekday: 1 }, now)).toBe(new Date(2026, 0, 12, 7, 30).getTime());
  expect(computeNextRun({ type: 'monthly', time: '08:00', day: 28 }, new Date(2026, 1, 28, 8))).toBe(new Date(2026, 2, 28, 8).getTime());
  expect(computeNextRun({ type: 'once', at: now.getTime() }, now)).toBeNull();
  expect(computeNextRun({ type: 'once', at: now.getTime() + 1000 }, now)).toBe(now.getTime() + 1000);
});

it('拒绝无效排期，月日不自动变成另一天', () => {
  expect(normalizeSchedule({ type: 'daily', time: '24:00' })).toBeNull();
  expect(normalizeSchedule({ type: 'weekly', time: '08:00', weekday: 7 })).toBeNull();
  expect(normalizeSchedule({ type: 'monthly', time: '08:00', day: 29 })).toBeNull();
  expect(normalizeSchedule({ type: 'once', at: Number.NaN })).toBeNull();
});

it('短暂延迟或有心跳时正常运行，应用关闭错过时按所选策略处理', () => {
  const due = 1_000_000, interval = 60_000;
  expect(decideMissed(due, due - 1, null, interval, 'skip')).toBe('wait');
  expect(decideMissed(due, due + interval, null, interval, 'skip')).toBe('run');
  expect(decideMissed(due, due + interval * 4, due + interval, interval, 'skip')).toBe('run');
  expect(decideMissed(due, due + interval * 4, due - interval, interval, 'skip')).toBe('skip');
  expect(decideMissed(due, due + interval * 4, null, interval, 'catch-up')).toBe('catch-up');
});
});

describe("ai-scheduled-sky", () => {
it('月运使用实际计算的当月朔望，不把日食月食当成未发生的事件', () => {
  const now = new Date(2024, 3, 1, 12);
  const sky = buildSkyFacts('monthly-fortune', now);
  expect(sky).toContain('2024年4月');
  expect(sky).toContain('新月');
  expect(sky).toContain('满月');
  expect(sky).toContain('日食');
  expect(sky).toContain('地心');
  const prompt = scheduledQuestion('monthly-fortune', 'ignored', now);
  expect(prompt).toContain('没有提供个人命盘');
  expect(prompt).toContain('不得补造');
});

it('每日简报按实际运行日期计算，原有自定义问题保持原样', () => {
  const now = new Date(2026, 10, 8, 9, 5);
  expect(buildSkyFacts('daily-brief', now)).toContain('2026年11月8日');
  expect(scheduledQuestion('custom-prompt', '用户问题', now)).toBe('用户问题');
});
});
