import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within, fireEvent } from "@testing-library/react";
import * as riziEngine from '../src/platform/calendar/riziEngine.js';
import * as huangliDay from '../src/platform/calendar/huangliDay.js';
import { writeTechniqueProvider } from '../src/techniques/settings';
import { PILOT_ENGINE_PIN } from '../src/techniques/protocol';
import { chooseSelectElementValue } from "./helpers/select";
import { RiziDayPanel } from "../src/renderers/calendar/RiziDayPanel";
import { collectAiSnapshots, __resetAiSnapshots } from "../src/ai/snapshotRegistry";
import { __resetTechniqueSnapshots, loadTechniqueSnapshot } from "../src/ai/techniqueSnapshots";
import { techniqueContentStore } from "../src/ai/techniqueContentSettings";
import { saveProfile } from "../src/profile/profileManager";
import oracle from "./fixtures/rizi-original-source-oracle.json";

/**
 * 日子馆面板接线：榜单/详情/快照必须与「原版源码独立执行」的金标一致，
 * 且不伪造：八字取不到的命主明确标注不参与评分。
 */
const births: Array<{ date: string; time: string; gender: 0 | 1; name: string; role: "self" | "spouse" }> = [
  { date: "1990-05-18", time: "23:30:00", gender: 1, name: "甲", role: "self" },
  { date: "1988-11-28", time: "16:30:25", gender: 0, name: "乙", role: "spouse" },
];

function oracleRow(caseArgs: { event: string; set: number; year: number }, index = 0) {
  const item: any = (oracle.cases as any[]).find(
    (c) => c.fn === "buildPersonalizedDates" && c.args[0].event === caseArgs.event
      && c.args[0].set === caseArgs.set && c.args[0].year === caseArgs.year,
  );
  if (!item) throw Error("oracle 缺少该金标用例");
  return item.expected.list[index];
}

beforeEach(() => {
  __resetAiSnapshots();
  __resetTechniqueSnapshots();
  localStorage.clear();
  vi.restoreAllMocks();
});

describe("日子馆 · 个性化择日面板", () => {
  it('Skill试点用同一份远端榜单与所选日课，不运行本地算法', async () => {
    const localScan = vi.spyOn(riziEngine, 'buildPersonalizedDates');
    const localBazi = vi.spyOn(riziEngine, 'personBazi');
    const localDay = vi.spyOn(huangliDay, 'buildHuangliDay');
    const first = oracleRow({ event: 'marriage', set: 0, year: 2026 }, 0);
    const second = oracleRow({ event: 'marriage', set: 0, year: 2026 }, 1);
    let failSelection = true;
    const fetcher = vi.spyOn(window, 'fetch').mockImplementation(async (_url, init) => {
      const req = JSON.parse(String(init?.body));
      if (req.input.selectedYmd && failSelection) {
        failSelection = false;
        return new Response(JSON.stringify({ message: '所选日课暂不可用' }), { status: 503 });
      }
      const selected = req.input.selectedYmd || first.ymd;
      const sections = [
        { id: 'rizi', title: '日子馆·个性化择日', body: '事项：婚嫁' },
        { id: 'ranking', title: '个性化吉日榜 Top 2／全年候选 2', body: `1. ${first.ymd}\n2. ${second.ymd}` },
        { id: 'day', title: '所选吉日·完整日课', body: `日期：${selected}` },
      ];
      return new Response(JSON.stringify({ ...req, inputNormalized: req.input, complete: true,
        engine: { provider: 'horosa-skill', ...PILOT_ENGINE_PIN },
        calculatedAt: '2026-11-18T00:00:00Z', warnings: [], data: {
          result: { label: '婚嫁', count: 2, list: [first, second] }, selectedYmd: selected, day: { solar: { ymd: selected }, times: [] },
          persons: req.input.persons.map((person: any) => ({ ...person, bazi: { yearGZ: '庚午', shengxiao: '马' } })),
        }, export: { text: sections.map(({ title, body }) => `[${title}]\n${body}`).join('\n\n'),
          sections, missingSections: [] } }));
    });
    writeTechniqueProvider({ provider: 'horosa-skill', serviceOrigin: '' });
    const view = render(<RiziDayPanel defaultEvent="marriage" defaultYear={2026} defaultPersons={[{ ...births[0], id: 'self' }]} />);
    await waitFor(() => expect(within(screen.getByTestId('rizi-ranking')).getAllByRole('row')[1]).toHaveTextContent(first.ymd));
    fireEvent.click(screen.getByRole('button', { name: `选择吉日 ${second.ymd}` }));
    expect(await screen.findByRole('alert')).toHaveTextContent('所选日课暂不可用');
    expect(collectAiSnapshots().find(item => item.id === 'calendar.rizi')).toBeUndefined();
    fireEvent.click(screen.getByRole('button', { name: '重试' }));
    const selectedReport = `日期：${second.ymd}`;
    await waitFor(() => {
      expect(loadTechniqueSnapshot('rizi')?.content).toContain(selectedReport);
      expect(collectAiSnapshots().find(item => item.id === 'calendar.rizi')?.text).toContain('事项：婚嫁');
    });
    expect(collectAiSnapshots().map(item => item.text).join('\n')).not.toContain(selectedReport);
    expect(JSON.parse(String(fetcher.mock.calls.at(-1)?.[1]?.body)).input.selectedYmd).toBe(second.ymd);
    const requests = fetcher.mock.calls.length;
    techniqueContentStore.save({ 'calendar:所选吉日·完整日课': true });
    expect(collectAiSnapshots().find(item => item.id === 'calendar.rizi')?.text).toContain(selectedReport);
    view.unmount();
    expect(collectAiSnapshots().map(item => item.text).join('\n')).toContain(selectedReport);
    techniqueContentStore.save({ 'calendar:所选吉日·完整日课': false });
    const savedText = collectAiSnapshots().map(item => item.text).join('\n');
    expect(savedText).toContain('事项：婚嫁');
    expect(savedText).not.toContain(selectedReport);
    expect(fetcher).toHaveBeenCalledTimes(requests);
    expect(localScan).not.toHaveBeenCalled();
    expect(localBazi).not.toHaveBeenCalled();
    expect(localDay).not.toHaveBeenCalled();
  });
  it("单命主：榜单首位与分数等于原版金标（2026 婚嫁）", async () => {
    const expected = oracleRow({ event: "marriage", set: 0, year: 2026 });
    render(
      <RiziDayPanel
        defaultEvent="marriage"
        defaultYear={2026}
        defaultPersons={[{ ...births[0], id: "self" }]}
      />,
    );
    const list = screen.getByTestId("rizi-ranking");
    await waitFor(() =>
      expect(within(list).getAllByRole("row")[1]).toHaveTextContent(expected.ymd));
    const first = within(list).getAllByRole("row")[1];
    expect(first).toHaveTextContent(expected.ymd);
    expect(first).toHaveTextContent(`${expected.score}分`);
    expect(first).toHaveTextContent(expected.ganzhi);
  });

  it("多命主取交集：本人+配偶的榜首/分数与原版金标一致，详情逐命主列出得分", async () => {
    const expected = oracleRow({ event: "marriage", set: 1, year: 2026 });
    render(
      <RiziDayPanel
        defaultEvent="marriage"
        defaultYear={2026}
        defaultPersons={[
          { ...births[0], id: "self" },
          { ...births[1], id: "spouse" },
        ]}
      />,
    );
    const list = await waitFor(() => {
      const table = screen.getByTestId("rizi-ranking");
      expect(within(table).getAllByRole("row").length).toBeGreaterThan(1);
      return table;
    });
    await waitFor(() => expect(within(list).getAllByRole("row")[1]).toHaveTextContent(expected.ymd));

    const detail = screen.getByTestId("rizi-detail");
    const person = expected.perPerson[0];
    expect(detail).toHaveTextContent(`本人（甲） · 属${person.shengxiao}`);
    expect(detail).toHaveTextContent(`得分 ${person.score}`);
    expect(detail).toHaveTextContent("配偶（乙）");
    // 通书理由原样来自引擎（不是固定文案）
    expect(detail).toHaveTextContent(expected.tongshuReasons[0].text);
  });

  it("八字取不到的命主显式标注未取数、且不参与评分（不伪造八字）", async () => {
    render(
      <RiziDayPanel
        defaultEvent="travel"
        defaultYear={2026}
        defaultPersons={[{ id: "self", role: "self", name: "甲", date: "not-a-date", time: "", gender: 1 }] as any}
      />,
    );
    expect(await screen.findByTestId("rizi-bazi-missing-self")).toHaveTextContent("八字暂无数据");
    // 命主全部失效 → 榜单退化为通书基线（与原版 validPersons 为空的行为一致）
    const fallback = oracleRow({ event: "travel", set: 3, year: 2026 }, 0);
    await waitFor(() =>
      expect(within(screen.getByTestId("rizi-ranking")).getAllByRole("row")[1])
        .toHaveTextContent(fallback.ymd));
  });

  it("注册 AI 快照：文本为引擎真值（含当事人八字与榜首日期）", async () => {
    const expected = oracleRow({ event: "marriage", set: 1, year: 2026 });
    render(
      <RiziDayPanel
        defaultEvent="marriage"
        defaultYear={2026}
        defaultPersons={[
          { ...births[0], id: "self" },
          { ...births[1], id: "spouse" },
        ]}
      />,
    );
    const snap = await waitFor(() => {
      const found = collectAiSnapshots().find((s) => s.id === "calendar.rizi");
      expect(found).toBeTruthy();
      return found!;
    });
    expect(snap!.text).toContain("日子馆·个性化择日");
    expect(snap!.text).toContain(expected.ymd);
    expect(snap!.text).toContain("庚午年 属马");
  });

  it("支持从已保存档案库一键导入命主（设为本人 / 添为配偶）", async () => {
    saveProfile({
      id: "profile-partner-1",
      name: "苏清晏",
      gender: "female",
      date: "1992-08-16",
      time: "09:30:00",
      zone: "+08:00",
      cityName: "杭州",
      longitude: 120.17,
      latitude: 30.25,
      createdAt: 1700000000000,
      updatedAt: 1700000000000,
    });
    render(
      <RiziDayPanel
        defaultEvent="marriage"
        defaultYear={2026}
        defaultPersons={[{ ...births[0], id: "self" }]}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: /当事人/ }));
    const importBar = screen.getByRole("group", { name: "从档案库导入命主" });
    chooseSelectElementValue(within(importBar).getByRole("combobox", { name: "选择已保存档案" }), "profile-partner-1");
    fireEvent.click(within(importBar).getByRole("button", { name: "添为配偶" }));
    expect(screen.getByRole("textbox", { name: "配偶姓名" })).toHaveValue("苏清晏");
    fireEvent.click(within(importBar).getByRole("button", { name: "设为本人" }));
    expect(screen.getByRole("textbox", { name: "本人姓名" })).toHaveValue("苏清晏");
  });
});
