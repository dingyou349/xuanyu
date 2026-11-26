import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import samples from "../../rust/horosa-contract/test-data/geomancy-ifa-v3132.json";
import { GeoMancyBoard } from "../src/renderers/mantic/GeoMancyBoard";
import { geomancyHistoryReplay, makeGeomancyHistoryEntry } from "../src/platform/geomancy/history";
import { buildGeomancySnapshotText } from "../src/ai/original/mantic/geomancySnapshot";
import { buildManticVerbatimSnapshot } from "../src/ai/original/mantic";
import { ifaResultMatches, readIfa } from "../src/platform/geomancy/ifa";
import { __resetTechniqueSnapshots, resolveTechniqueSnapshot } from "../src/ai/techniqueSnapshots";

vi.mock("../src/components/xq-ui", async (original) => {
  const actual = await original<typeof import("../src/components/xq-ui")>();
  return { ...actual, XQSelect: ({ label, value, options, onChange, disabled }: any) => (
    <label>{label}<select aria-label={label} value={value} disabled={disabled}
      onChange={(event) => onChange(event.target.value)}>
      {options.map((option: any) => <option key={option.value} value={option.value} disabled={option.disabled}>{option.label}</option>)}
    </select></label>
  ) };
});

const sample = samples.cases.find((item) => item.id === "seed-100200")!;
const expected = sample.expected;
const figures = expected.figures16.map((figure) => ({...figure, nameZh:figure.nameEn}));
const base = { seed:100200, question:"测试", questionType:"custom", primaryHouse:1,
  profileId:"ifa", readingScope:"L1", zodiacSystem:"classical", figures16:figures,
  judge:figures[14], settings:{...expected.settings,cast_method:"manual",house_projection:"sequential"},
  ifa:expected.ifa, culturalNotice:expected.culturalNotice, structuralOnly:true,
  technique:{...expected.technique, perfection:"不应显示的判读"} };
const chart = (reading: Record<string, any> = base, options: Record<string, unknown> = {seed:100200,tradition:"ifa",castMethod:"manual"}) => ({
  kind:"geomancy", params:{date:"1990-01-01",time:"12:00:00",zone:"+08:00",latitude:30,longitude:120,options},
  result:{reading,aiPrompt:"不应送入 AI 的旧占断",figures:[{nameZh:"不应显示的图义",tone:"bad"}]},
});

afterEach(() => { cleanup(); __resetTechniqueSnapshots(); localStorage.removeItem("horosaGeomancyHistory"); });

describe("西非结构对照与边界", () => {
  it("接受全部参考样例并拒绝损坏、缺少声明或不一致的数据", () => {
    for (const item of samples.cases) {
      const reading = {profileId:"ifa", seed:item.options.seed, settings:item.expected.settings,
        ifa:item.expected.ifa, culturalNotice:item.expected.culturalNotice,
        structuralOnly:item.expected.structuralOnly, technique:item.expected.technique};
      expect(readIfa(reading), item.id).not.toBeNull();
      expect(ifaResultMatches(reading, item.options), item.id).toBe(true);
    }
    const wrongTable = structuredClone(base); wrongTable.ifa.meji_reference[0].name = "错误";
    expect(readIfa(wrongTable)).toBeNull();
    expect(readIfa({...base,culturalNotice:""})).toBeNull();
    expect(ifaResultMatches(base, {tradition:"ifa",seed:1})).toBe(false);
    expect(ifaResultMatches(base, {tradition:"hakata",seed:100200})).toBe(false);
    const noFlag = chart({...base,structuralOnly:false});
    expect(buildManticVerbatimSnapshot("geomancy", noFlag.result)).toBeNull();
    expect(buildGeomancySnapshotText(chart(wrongTable).result)).toBe("结构对照数据不完整");
  });

  it("默认展示两列和十六主形，始终呈现边界说明，判读区不产生地占断语", () => {
    const current = chart();
    render(<GeoMancyBoard chart={current} result={current.result} onRecalculate={vi.fn()} />);
    const board = screen.getByRole("region", {name:"结构对照盘"});
    expect(within(board).getByText(expected.culturalNotice)).toBeVisible();
    expect(within(board).getByText(/结构对照盘.*主形/)).toBeTruthy();
    expect(within(board).getByLabelText(/右列.*资深/)).toHaveTextContent(expected.ifa.right.odu_name);
    expect(within(board).getByLabelText(/^左列/)).toHaveTextContent(expected.ifa.left.odu_name);
    expect(within(board).getByRole("list", {name:"十六主形比特对照"}).children).toHaveLength(16);
    const info = screen.getByRole("complementary", {name:"地占信息"});
    expect(within(info).getByText(expected.culturalNotice)).toBeVisible();
    for (const label of ["判断", "十二宫"]) {
      fireEvent.click(within(info).getByRole("tab", {name:label}));
      expect(within(info).getByText(expected.culturalNotice)).toBeVisible();
      expect(within(info).queryByText("不应显示的判读")).toBeNull();
      expect(within(info).queryByText("不应显示的图义")).toBeNull();
    }
    fireEvent.click(within(info).getByRole("tab", {name:"十六图形"}));
    expect(within(info).getByText(expected.culturalNotice)).toBeVisible();
    expect(within(info).getByText(/不应显示的图义/)).toBeVisible();
    expect(within(info).getByText(/以下为独立地占图形目录/)).toBeVisible();
    expect(screen.queryByText("占读原始数据")).toBeNull();
  });

  it("可切换参考盘并返回结构盘，跨传本切换或失效时不会显示旧结构盘", () => {
    const current = chart();
    const view = render(<GeoMancyBoard chart={current} result={current.result} />);
    const switches = screen.getByRole("group", {name:"地占盘式"});
    fireEvent.click(within(switches).getByRole("button", {name:"护盾方盘"}));
    expect(screen.getByText(/以下为独立地占参考盘/)).toBeVisible();
    expect(screen.getAllByText(expected.culturalNotice)[0]).toBeVisible();
    expect(screen.getByRole("group", {name:"四母"})).toBeVisible();
    expect(resolveTechniqueSnapshot("geomancy")?.content).not.toContain("不应显示的图义");
    fireEvent.click(within(switches).getByRole("button", {name:"结构对照盘"}));
    expect(screen.getByRole("region", {name:"结构对照盘"})).toBeVisible();

    const otherReading = {...base,profileId:"european_classical",ifa:undefined,structuralOnly:false,
      figures16:[...figures,figures[0]],settings:{...base.settings,chart_mode:"shield+house",reconciler:true}};
    const other = chart(otherReading, {seed:100200,tradition:"european_classical",castMethod:"manual"});
    view.rerender(<GeoMancyBoard chart={other} result={other.result} />);
    expect(screen.queryByRole("region", {name:"结构对照盘"})).toBeNull();
    expect(screen.getByRole("group", {name:"四母"})).toBeVisible();
    view.rerender(<GeoMancyBoard chart={current} result={current.result} />);
    fireEvent.click(screen.getByRole("button", {name:"护盾方盘"}));
    const broken = structuredClone(base); broken.ifa.right.marks[0] = "损坏";
    const invalid = chart(broken);
    view.rerender(<GeoMancyBoard chart={invalid} result={invalid.result} />);
    expect(screen.getByRole("alert")).toHaveTextContent("结构对照数据缺失或不完整");
    expect(screen.queryByRole("group", {name:"四母"})).toBeNull();
    expect(screen.queryByRole("group", {name:"地占盘式"})).toBeNull();
  });

  it("AI 仅接收边界和结构，即便输入带有旧占断；历史可忠实回放", () => {
    const current = chart();
    render(<GeoMancyBoard chart={current} result={current.result} />);
    const snapshot = resolveTechniqueSnapshot("geomancy")?.content || "";
    expect(snapshot).toContain("[边界声明]");
    expect(snapshot).toContain(expected.ifa.label);
    expect(snapshot).not.toContain("不应送入 AI 的旧占断");
    expect(snapshot).not.toContain("不应显示的判读");
    expect(buildGeomancySnapshotText(current.result)).not.toContain("不应送入 AI 的旧占断");
    const entry = makeGeomancyHistoryEntry(current, base)!;
    expect(geomancyHistoryReplay(entry).replay?.options).toMatchObject({seed:100200,tradition:"ifa",castMethod:"manual"});
    expect(entry.structuralLabel).toBe(expected.ifa.label);
  });

  it("同一随机种子切换传本后分别保存并能回放结构结果", () => {
    const previousReading = {...base,profileId:"european_classical",ifa:undefined,structuralOnly:false,
      figures16:[...figures,figures[0]],settings:{...base.settings,chart_mode:"shield+house",reconciler:true}};
    const previous = chart(previousReading, {seed:100200,tradition:"european_classical",castMethod:"manual"});
    const recalculate = vi.fn();
    const view = render(<GeoMancyBoard chart={previous} result={previous.result} onRecalculate={recalculate} />);
    const current = chart();
    view.rerender(<GeoMancyBoard chart={current} result={current.result} onRecalculate={recalculate} />);
    const entries = JSON.parse(localStorage.getItem("horosaGeomancyHistory") || "[]");
    expect(entries).toHaveLength(2);
    expect(entries.map((entry: any) => entry.tradition)).toEqual(["ifa","european_classical"]);
    fireEvent.click(screen.getByRole("tab", {name:"历史"}));
    const row = screen.getAllByRole("button", {name:/测试/})[0];
    expect(row).toHaveTextContent(`结构 ${expected.ifa.label}`);
    fireEvent.click(row);
    expect(recalculate).toHaveBeenLastCalledWith(expect.objectContaining({options:expect.objectContaining({
      seed:100200,tradition:"ifa",castMethod:"manual"})}));
  });

  it("切换传本保留种子，等待、损坏或旧响应不得显示判读、记录历史或发给 AI", () => {
    const previousReading = {...base,profileId:"european_classical",ifa:undefined,structuralOnly:false,
      figures16:[...figures,figures[0]],settings:{...base.settings,chart_mode:"shield+house",reconciler:true}};
    const previous = chart(previousReading, {seed:100200,tradition:"european_classical",castMethod:"manual"});
    const recalculate = vi.fn();
    const view = render(<GeoMancyBoard chart={previous} result={previous.result} onRecalculate={recalculate} />);
    fireEvent.change(screen.getByLabelText("流派预设"), {target:{value:"ifa"}});
    expect(recalculate).toHaveBeenLastCalledWith(expect.objectContaining({options:expect.objectContaining({seed:100200,tradition:"ifa"})}));
    expect(resolveTechniqueSnapshot("geomancy")).toBeNull();
    const broken = structuredClone(base); broken.ifa.right.marks[0] = broken.ifa.right.marks[0] === "I" ? "II" : "I";
    const invalid = chart(broken);
    view.rerender(<GeoMancyBoard chart={invalid} result={invalid.result} onRecalculate={recalculate} />);
    expect(screen.getByRole("alert")).toHaveTextContent("结构对照数据缺失或不完整");
    expect(screen.queryByRole("region", {name:"结构对照盘"})).toBeNull();
    expect(resolveTechniqueSnapshot("geomancy")).toBeNull();
    expect(makeGeomancyHistoryEntry(invalid, invalid.result.reading)).toBeNull();
    const noBoundary = chart({...base,structuralOnly:false});
    view.rerender(<GeoMancyBoard chart={noBoundary} result={noBoundary.result} onRecalculate={recalculate} />);
    expect(screen.getByRole("alert")).toHaveTextContent("结构对照数据缺失或不完整");
    expect(screen.queryByText("不应显示的判读")).toBeNull();
    expect(screen.queryByText("不应显示的图义")).toBeNull();
    const stale = chart(base, {seed:1,tradition:"ifa",castMethod:"manual"});
    view.rerender(<GeoMancyBoard chart={stale} result={stale.result} onRecalculate={recalculate} />);
    expect(screen.getByRole("alert")).toHaveTextContent("与当前请求不符");
    expect(makeGeomancyHistoryEntry(stale, stale.result.reading)).toBeNull();
    const valid = chart();
    view.rerender(<GeoMancyBoard chart={valid} result={valid.result} onRecalculate={recalculate} />);
    expect(resolveTechniqueSnapshot("geomancy")?.content).toContain(expected.ifa.label);
  });
});
