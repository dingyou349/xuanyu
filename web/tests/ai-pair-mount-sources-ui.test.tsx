import { useState } from "react";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AiPairMountPanel } from "../src/ai/AiPairMountPanel";
import { buildQuickMountSource, newQuickMountDraft } from "../src/ai/quickMount";
import { pairSourceOptions } from "../src/ai/pairSources";
import { createArchiveRecord } from "../src/archive/types";

const { calculate, getLocal, saveLocal } = vi.hoisted(() => ({ calculate: vi.fn(), getLocal: vi.fn(), saveLocal: vi.fn() }));
vi.mock("../src/platform/tauriBridge", async original => ({
  ...(await original<typeof import("../src/platform/tauriBridge")>()),
  calculateChartNative: calculate,
}));
vi.mock("../src/archive/repository", () => ({ archiveRepository: { getLocal, saveLocal } }));

beforeEach(() => vi.resetAllMocks());
afterEach(() => cleanup());

describe("AI 案例切换", () => {
  const self = { id: "self", kind: "astrology", name: "甲", params: { date: "2000-01-01" }, result: {} } as any;
  const partner = { id: "other", kind: "astrology", name: "乙", params: { date: "2001-01-01" }, result: {} } as any;
  const choices = [
    { key: "current", id: "self", name: "甲", label: "当前", birth: "", recordType: "chart" },
    { key: "local:other", id: "other", name: "乙", label: "本机", birth: "", recordType: "chart" },
    { key: "local:case", id: "case", name: "测试事盘", label: "本机", birth: "", recordType: "case" },
  ] as any;

  it("挂载设置中可选择另一张命盘，并排除主体和事盘", async () => {
    const onPartner = vi.fn();
    getLocal.mockResolvedValue({ id: "other", name: "乙", recordType: "chart", chart: partner, settings: {} });
    render(<AiPairMountPanel currentChart={self} activeChart={self} partnerChart={null} choices={choices} disabled={false}
      onSelf={vi.fn()} onPartner={onPartner} selectedTechniques={[]} onToggleTechnique={vi.fn()} onOpenSettings={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: /关联设置/ }));
    const sheet = await screen.findByRole("dialog", { name: "关联设置" });
    const select = within(sheet).getByLabelText("关联设置：合盘对方");
    expect(within(select).queryByRole("option", { name: /测试事盘|甲/ })).toBeNull();
    fireEvent.change(select, { target: { value: "local:other" } });
    await waitFor(() => expect(onPartner).toHaveBeenCalledWith(expect.objectContaining({ id: "other", name: "乙" })));
  });

  it("事盘可选作主体，切换后卸载对方；事盘不会出现在对方候选", async () => {
    const onSelf = vi.fn(), onPartner = vi.fn();
    getLocal.mockResolvedValue({ id: "case", name: "测试事盘", recordType: "case", chart: { ...self, kind: "guazhan" }, settings: {} });
    render(<AiPairMountPanel currentChart={self} activeChart={self} partnerChart={partner} choices={choices} disabled={false} onSelf={onSelf} onPartner={onPartner} />);
    expect(within(screen.getByLabelText("合盘对方")).queryByRole("option", { name: /测试事盘/ })).toBeNull();
    onPartner.mockClear();
    fireEvent.change(screen.getByLabelText("本人命盘"), { target: { value: "local:case" } });
    await waitFor(() => expect(onSelf).toHaveBeenCalledWith(expect.objectContaining({ name: "测试事盘", recordType: "case" })));
    expect(onPartner).toHaveBeenCalledWith(null);
  });

  it("主体选择原来的对方时自动卸载对方", async () => {
    const onSelf = vi.fn(), onPartner = vi.fn();
    getLocal.mockResolvedValue({ id: "other", name: "乙", recordType: "chart", chart: partner, settings: {} });
    render(<AiPairMountPanel currentChart={self} activeChart={self} partnerChart={partner} choices={choices} disabled={false} onSelf={onSelf} onPartner={onPartner} />);
    onPartner.mockClear();
    fireEvent.change(screen.getByLabelText("本人命盘"), { target: { value: "local:other" } });
    await waitFor(() => expect(onSelf).toHaveBeenCalledWith(expect.objectContaining({ id: "other" })));
    expect(onPartner).toHaveBeenCalledWith(null);
  });

  it("会话在读取途中变化时，不应用迟到的盘面", async () => {
    let resolve!: (value: unknown) => void, current = true;
    getLocal.mockReturnValue(new Promise(done => { resolve = done; }));
    const onSelf = vi.fn(), onLoadingChange = vi.fn();
    render(<AiPairMountPanel currentChart={self} activeChart={self} partnerChart={null} choices={choices} disabled={false}
      onSelf={onSelf} onPartner={vi.fn()} isCurrent={() => current} onLoadingChange={onLoadingChange} />);
    fireEvent.change(screen.getByLabelText("本人命盘"), { target: { value: "local:other" } });
    expect(onLoadingChange).toHaveBeenLastCalledWith(true);
    current = false;
    resolve({ id: "other", name: "乙", recordType: "chart", chart: partner, settings: {} });
    await waitFor(() => expect(onLoadingChange).toHaveBeenLastCalledWith(false));
    expect(onSelf).not.toHaveBeenCalled();
  });

  it("刷新时重新读取已挂载的两份档案，再应用最新内容", async () => {
    const savedSelf = { ...self, aiSource: { namespace: "local", id: "self" } };
    const savedPartner = { ...partner, aiSource: { namespace: "local", id: "other" } };
    const onSelf = vi.fn(), onPartner = vi.fn(), onRefresh = vi.fn(), onLoadingChange = vi.fn();
    getLocal.mockImplementation(async (id: string) => ({ id, name: id === "self" ? "甲更新" : "乙更新", recordType: "chart", chart: id === "self" ? self : partner, settings: {} }));
    render(<AiPairMountPanel currentChart={null} activeChart={savedSelf} partnerChart={savedPartner} choices={choices} disabled={false}
      onSelf={onSelf} onPartner={onPartner} onRefresh={onRefresh} onLoadingChange={onLoadingChange} />);
    fireEvent.click(screen.getByRole("button", { name: "刷新档案" }));
    await waitFor(() => expect(onLoadingChange).toHaveBeenLastCalledWith(false));
    expect(onRefresh).toHaveBeenCalledOnce();
    expect(onSelf).toHaveBeenCalledWith(expect.objectContaining({ name: "甲更新" }));
    expect(onPartner).toHaveBeenCalledWith(expect.objectContaining({ name: "乙更新" }));
  });

  it("刷新时已挂载档案不存在，清除旧档案并提示", async () => {
    const savedSelf = { ...self, aiSource: { namespace: "local", id: "self" } };
    const onSelf = vi.fn(), onPartner = vi.fn();
    getLocal.mockResolvedValue(null);
    render(<AiPairMountPanel currentChart={null} activeChart={savedSelf} partnerChart={partner} choices={choices} disabled={false}
      onSelf={onSelf} onPartner={onPartner} onRefresh={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "刷新档案" }));
    await screen.findByRole("alert");
    expect(onSelf).toHaveBeenCalledWith(null); expect(onPartner).toHaveBeenCalledWith(null);
  });
});

describe("AI 即时命盘与起课时间", () => {
  const current: any = { id: "existing", name: "原命盘", kind: "astrology", params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 39.9, longitude: 116.4, gender: "male", cityName: "北京" }, result: {} };
  const partner: any = { id: "other", name: "对方", kind: "astrology", params: current.params, result: {} };
  function Harness() {
    const [self, setSelf] = useState<any>(current), [other, setOther] = useState<any>(partner);
    return <><AiPairMountPanel currentChart={current} activeChart={self} partnerChart={other} choices={pairSourceOptions(current, [], [])} disabled={false} onSelf={setSelf} onPartner={setOther} onRefresh={() => {}} /><output data-testid="mounted">{JSON.stringify({ self, other })}</output></>;
  }

  it("此刻按所选时区计算，构造临时来源并拒绝无效日期或地点", () => {
    const draft = newQuickMountDraft(current, new Date("2026-10-17T01:02:03Z"));
    expect(draft).toMatchObject({ date: "2026-10-17", time: "09:02:03", zone: "+08:00", latitude: 39.9, longitude: 116.4 });
    const source = buildQuickMountSource("natal", { ...draft, name: "即时甲", date: "2001-02-03", time: "04:05:06", gender: "female" }, "fresh-id");
    expect(source).toMatchObject({ id: "fresh-id", name: "即时甲", recordType: "chart", kind: "astrology", aiSource: { namespace: "quick", id: "fresh-id" }, params: { date: "2001-02-03", time: "04:05:06", gender: "female" } });
    expect(buildQuickMountSource("natal", { ...draft, zone: "+0800" }, "id").params.zone).toBe("+08:00");
    expect(() => buildQuickMountSource("natal", { ...draft, date: "2026-02-30" }, "id")).toThrow();
    expect(() => buildQuickMountSource("event", { ...draft, latitude: "" }, "id")).toThrow();
  });

  it("自定义命盘仅在确认后挂载，刷新不把临时来源当作档案读取", async () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole("button", { name: "命盘时间" }));
    expect(screen.getByTestId("mounted")).toHaveTextContent("原命盘");
    const form = screen.getByRole("region", { name: "命盘时间" });
    fireEvent.change(within(form).getByLabelText("日期"), { target: { value: "2001-02-03" } });
    fireEvent.change(within(form).getByLabelText("时间"), { target: { value: "04:05:06" } });
    fireEvent.change(within(form).getByLabelText("姓名"), { target: { value: "即时甲" } });
    fireEvent.change(within(form).getByLabelText("性别"), { target: { value: "female" } });
    fireEvent.click(within(form).getByRole("button", { name: "挂载此时间" }));
    await waitFor(() => expect(screen.getByLabelText("本人命盘")).toHaveDisplayValue(/即时甲/));
    expect(screen.getByTestId("mounted")).toHaveTextContent("2001-02-03");
    expect(screen.getByTestId("mounted")).toHaveTextContent('"gender":"female"');
    fireEvent.click(screen.getByRole("button", { name: "刷新档案" }));
    await waitFor(() => expect(screen.getByLabelText("本人命盘")).toHaveDisplayValue(/即时甲/));
    expect(getLocal).not.toHaveBeenCalled();
  });

  it("起课时间会卸载合盘对方；资料不完整时不会改变主体", async () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole("button", { name: "起课时间" }));
    const form = screen.getByRole("region", { name: "起课时间" });
    fireEvent.change(within(form).getByLabelText("纬度"), { target: { value: "" } });
    fireEvent.click(within(form).getByRole("button", { name: "挂载此时间" }));
    expect(within(form).getByRole("alert")).toHaveTextContent("完整、有效");
    expect(screen.getByTestId("mounted")).toHaveTextContent("原命盘");
    fireEvent.change(within(form).getByLabelText("纬度"), { target: { value: "39n54" } });
    fireEvent.click(within(form).getByRole("button", { name: "挂载此时间" }));
    await waitFor(() => expect(screen.getByLabelText("本人命盘")).toHaveDisplayValue(/即时起课/));
    expect(screen.getByTestId("mounted")).toHaveTextContent('"recordType":"case"');
    expect(screen.getByTestId("mounted")).toHaveTextContent('"other":null');
    expect(screen.getByLabelText("合盘对方")).toBeDisabled();
  });
});

describe("保存 AI 即时来源", () => {
  const draft = { date: "2001-02-03", time: "04:05:06", zone: "+08:00", latitude: 39.9, longitude: 116.4, cityName: "合成地点", name: "合成即时盘", gender: "female" as const };
  const natal = buildQuickMountSource("natal", draft, "quick-a"), event = buildQuickMountSource("event", draft, "quick-event");
  const existing: any = { ...natal, id: "existing", name: "已有命盘", aiSource: undefined };
  const liureng = {
    nongli: { year: "己巳", monthGanZi: "丙子", dayGanZi: "丙寅", time: "甲午" },
    fourColumns: { year: { ganzi: "己巳" }, month: { ganzi: "丙子" }, day: { ganzi: "丙寅" }, time: { ganzi: "甲午" } },
    xun: { 旬首: "甲子", 旬空: "戌亥" }, gods: {}, godsYear: { taisui1: {} }, godsMonth: {}, godsGan: {}, godsZi: {},
  };
  const stars = { isDiurnal: true, objects: [{ id: "Sun", sign: "Sagittarius", lon: 267 }] }, timestamp = "2026-11-09T08:00:00.000Z";
  function Harness({ source = natal, scope = "chat-a", current = () => true }: { source?: any; scope?: string; current?: () => boolean }) {
    const [self, setSelf] = useState<any>(source);
    return <><AiPairMountPanel currentChart={existing} activeChart={self} partnerChart={null} choices={pairSourceOptions(existing, [], [])} disabled={false} saveScope={scope} isCurrent={current} onSelf={setSelf} onPartner={() => {}} onRefresh={() => {}} /><output data-testid="selected">{JSON.stringify(self)}</output></>;
  }
  beforeEach(() => {
    calculate.mockImplementation(async (request: any) => request.kind === "astrology"
      ? { kind: "astrology", name: request.name, params: request.params, result: { chart: stars }, coreVersion: "astro-engine", calculatedAt: timestamp }
      : { kind: "liureng-gods", params: request.params, result: { liureng }, engineVersion: "liureng-engine", calculatedAt: timestamp });
    saveLocal.mockImplementation(async (chart, metadata) => createArchiveRecord(chart, metadata));
  });

  it("先计算真实星盘，再保存为本机命盘并选中存档", async () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole("button", { name: "保存为命盘" }));
    await waitFor(() => expect(saveLocal).toHaveBeenCalledTimes(1));
    const [chart, metadata] = saveLocal.mock.calls[0];
    expect(calculate).toHaveBeenCalledWith(expect.objectContaining({ kind: "astrology", fullAstrology: true, params: natal.params }));
    expect(chart).toMatchObject({ name: draft.name, kind: "astrology", result: { chart: stars }, coreVersion: "astro-engine", calculatedAt: timestamp });
    expect(chart).not.toHaveProperty("aiSource");
    expect(metadata).toMatchObject({ name: draft.name, recordType: "chart" });
    await waitFor(() => expect((screen.getByLabelText("本人命盘") as HTMLSelectElement).value).toMatch(/^local:/));
    expect(screen.getByText(/已保存.*本机/)).toBeInTheDocument();
  });

  it("起课先取得同课四柱、星历并生成三传，保存真实结果而不是占位", async () => {
    render(<Harness source={event} />);
    fireEvent.click(screen.getByRole("button", { name: "保存为事盘" }));
    await waitFor(() => expect(saveLocal).toHaveBeenCalledTimes(1));
    const [chart, metadata] = saveLocal.mock.calls[0];
    expect(calculate).toHaveBeenCalledWith(expect.objectContaining({ kind: "liureng-gods" }));
    expect(calculate).toHaveBeenCalledWith(expect.objectContaining({ kind: "astrology", fullAstrology: true }));
    expect(chart).toMatchObject({ kind: "liureng-gods", result: { liureng }, coreVersion: "liureng-engine", params: event.params });
    expect(chart.result).not.toHaveProperty("aiQuickTimepoint");
    expect(metadata.recordType).toBe("case");
  });

  it("空结果和计算失败不写入，错误可见", async () => {
    calculate.mockResolvedValue({ kind: "astrology", params: natal.params, result: {}, coreVersion: "engine", calculatedAt: timestamp });
    render(<Harness />);
    fireEvent.click(screen.getByRole("button", { name: "保存为命盘" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/计算|星体/);
    expect(saveLocal).not.toHaveBeenCalled();
    calculate.mockRejectedValue(Error("后端不可用"));
    fireEvent.click(screen.getByRole("button", { name: "保存为命盘" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("后端不可用");
    expect(saveLocal).not.toHaveBeenCalled();
  });

  it("六壬缺少同课结果时不会保存事盘", async () => {
    calculate.mockImplementation(async ({ kind }: any) => kind === "astrology" ? { result: { chart: stars } } : { result: {}, engineVersion: "engine", calculatedAt: timestamp });
    render(<Harness source={event} />);
    fireEvent.click(screen.getByRole("button", { name: "保存为事盘" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/同课|星历/);
    expect(saveLocal).not.toHaveBeenCalled();
  });

  it("防止重复点击，取消后迟到的计算不会写入", async () => {
    let release!: (value: any) => void;
    calculate.mockReturnValue(new Promise(resolve => { release = resolve; }));
    render(<Harness />);
    const save = screen.getByRole("button", { name: "保存为命盘" });
    fireEvent.click(save); fireEvent.click(save);
    expect(calculate).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "取消保存" }));
    await act(async () => release({ params: natal.params, result: { chart: stars }, coreVersion: "engine", calculatedAt: timestamp }));
    expect(saveLocal).not.toHaveBeenCalled();
    expect(screen.getByText(/已取消保存/)).toBeInTheDocument();
  });

  it("计算时切换来源或会话后，旧结果不得开始写入", async () => {
    let release!: (value: any) => void;
    calculate.mockReturnValue(new Promise(resolve => { release = resolve; }));
    const view = render(<Harness />);
    fireEvent.click(screen.getByRole("button", { name: "保存为命盘" }));
    fireEvent.change(screen.getByLabelText("本人命盘"), { target: { value: "current" } });
    await act(async () => release({ params: natal.params, result: { chart: stars }, coreVersion: "engine", calculatedAt: timestamp }));
    expect(saveLocal).not.toHaveBeenCalled();
    expect(screen.getByTestId("selected")).toHaveTextContent("已有命盘");

    view.unmount();
    calculate.mockReturnValue(new Promise(resolve => { release = resolve; }));
    const next = render(<Harness scope="chat-a" />);
    fireEvent.click(screen.getByRole("button", { name: "保存为命盘" }));
    next.rerender(<Harness scope="chat-b" />);
    await act(async () => release({ params: natal.params, result: { chart: stars }, coreVersion: "engine", calculatedAt: timestamp }));
    expect(saveLocal).not.toHaveBeenCalled();

    next.unmount();
    let accountCurrent = true;
    calculate.mockReturnValue(new Promise(resolve => { release = resolve; }));
    render(<Harness current={() => accountCurrent} />);
    fireEvent.click(screen.getByRole("button", { name: "保存为命盘" }));
    accountCurrent = false;
    await act(async () => release({ params: natal.params, result: { chart: stars }, coreVersion: "engine", calculatedAt: timestamp }));
    expect(saveLocal).not.toHaveBeenCalled();
  });

  it("写入已开始时切换来源，完成后不覆盖新选择；写入失败则明确提示", async () => {
    let release!: (value: any) => void;
    saveLocal.mockImplementation((chart, metadata) => new Promise(resolve => { release = () => resolve(createArchiveRecord(chart, metadata)); }));
    const view = render(<Harness />);
    fireEvent.click(screen.getByRole("button", { name: "保存为命盘" }));
    await waitFor(() => expect(saveLocal).toHaveBeenCalledTimes(1));
    fireEvent.change(screen.getByLabelText("本人命盘"), { target: { value: "current" } });
    await act(async () => release(undefined));
    expect(screen.getByTestId("selected")).toHaveTextContent("已有命盘");
    expect(screen.getByText(/已保存.*当前选择/)).toBeInTheDocument();

    view.unmount(); saveLocal.mockRejectedValue(Error("存储空间不足"));
    render(<Harness />);
    fireEvent.click(screen.getByRole("button", { name: "保存为命盘" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("存储空间不足");
    expect(screen.getByLabelText("本人命盘")).toHaveValue("quick:quick-a");
  });
});
