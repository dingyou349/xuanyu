import { buildAiExportDocument } from "../src/platform/aiExport";
import { sourceSignature } from "../src/ai/sourceIdentity";
import { __resetTechniqueSnapshots, loadTechniqueSnapshot, resolveTechniqueSnapshot } from "../src/ai/techniqueSnapshots";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import golden from "./fixtures/heluo-native-auto-birth-original-ui.json";
import snapshot from "./fixtures/heluo-full-snapshot-original-ui.json";
import { chooseSelectOption } from "./helpers/select";

const bridge = vi.hoisted(() => ({ invokeChartRpc: vi.fn(), copyToClipboard: vi.fn(async () => true) }));
vi.mock("../src/platform/tauriBridge", () => bridge);
import { HeluoNativePeriodPanel } from "../src/renderers/shusuan/HeluoNativePeriodPanel";
import { ShuSuanBoard } from "../src/renderers/ShuSuanBoard";
import { prepareSingleTechniqueResults } from "../src/ai/pairComputation";
import { heluoSnapshotFromNative } from "../src/ai/original/shusuan/adapters-b";

const birth = golden.request;
const { fourPillars, ...rest } = golden.expected;
const response = { ResultCode: 0, Result: {
  ...rest,
  birth: { fourPillars, ganzhiYearBase: golden.sourceGanzhiYearBase, yearNaYin: golden.sourceYearNaYin,
    yearNaYinElement: golden.sourceYearNaYin.slice(-1), rawParts: { year: 1990 }, apparentParts: { year: 1990 } },
  lunarInspection: { gregorianDate: birth.date, lunarDay: 1, monthLength: 30, heLuoIndexMapped: false },
  originalFullSnapshot: snapshot.expected.base, completeShusuanReportAvailable: false,
} };
const chart = { params: { date: birth.date, time: birth.time, zone: birth.zone, timeAlg: 1, lateZiHourUseNextDay: 0 }, result: {} };

beforeEach(() => bridge.invokeChartRpc.mockResolvedValue(response));
afterEach(() => { cleanup(); vi.clearAllMocks(); __resetTechniqueSnapshots(); localStorage.removeItem("horosa.shusuan.settings.v1"); });

describe("河洛参考工作台", () => {
  it("自动读取本盘，展示两张本命卦、十二大限及四柱信息", async () => {
    render(<HeluoNativePeriodPanel chart={chart} dateStr={birth.date} timeStr={birth.time}
      gender="male" ziShuMode="pair" referenceLayout />);
    await screen.findByRole("table", { name: "河洛大限表" });
    expect(bridge.invokeChartRpc).toHaveBeenCalledWith("shusuan/heluo-from-birth", expect.objectContaining({
      params: expect.objectContaining({ date: birth.date, opts: expect.objectContaining({ ziShuMode: "pair" }) }),
    }));
    expect(screen.getByRole("region", { name: "先天卦（本命）" })).toHaveTextContent(golden.expected.reading.xian.name);
    expect(screen.getByRole("region", { name: "后天卦" })).toHaveTextContent(golden.expected.reading.hou.name);
    expect(within(screen.getByRole("table", { name: "河洛大限表" })).getAllByRole("row")).toHaveLength(13);
    expect(screen.getByLabelText("河洛命盘信息")).toHaveTextContent(fourPillars.year);
    expect(screen.getByLabelText("河洛命盘信息")).toHaveTextContent(fourPillars.hour);
  });

  it("展开大限并选择流年时请求对应的真实选运", async () => {
    render(<HeluoNativePeriodPanel chart={chart} dateStr={birth.date} timeStr={birth.time}
      gender="male" ziShuMode="pair" referenceLayout />);
    await screen.findByRole("table", { name: "河洛大限表" });
    fireEvent.click(screen.getByRole("button", { name: /展开第1大限/ }));
    const years = await screen.findByRole("table", { name: "第1大限流年" });
    expect(within(years).getAllByRole("row")).toHaveLength(10);
    fireEvent.click(within(years).getByRole("button", { name: /1991/ }));
    await waitFor(() => expect(bridge.invokeChartRpc).toHaveBeenLastCalledWith("shusuan/heluo-from-birth", expect.objectContaining({
      params: expect.objectContaining({ period: { segmentIndex: 0, yearIndex: 1, month: 1, day: 1 } }),
    })));
    const months = await screen.findByRole("table", { name: "河洛流月表" });
    fireEvent.click(within(months).getByRole("button", { name: "二月 卯" }));
    await waitFor(() => expect(bridge.invokeChartRpc).toHaveBeenLastCalledWith("shusuan/heluo-from-birth", expect.objectContaining({
      params: expect.objectContaining({ period: { segmentIndex: 0, yearIndex: 1, month: 2, day: 1 } }),
    })));
    const days = await screen.findByRole("table", { name: "河洛流日表" });
    expect(within(days).getAllByRole("row")).toHaveLength(31);
    fireEvent.click(within(days).getByRole("button", { name: "第7日" }));
    await waitFor(() => expect(bridge.invokeChartRpc).toHaveBeenLastCalledWith("shusuan/heluo-from-birth", expect.objectContaining({
      params: expect.objectContaining({ period: { segmentIndex: 0, yearIndex: 1, month: 2, day: 7 } }),
    })));
  });

  it("侧栏寄宫设置变化后重新计算，流日开关只影响显示", async () => {
    render(<ShuSuanBoard chart={{ ...chart, kind: "heluo" }} />);
    await screen.findByRole("table", { name: "河洛大限表" });
    chooseSelectOption("五寄中宫", "旧法·性别");
    await waitFor(() => expect(bridge.invokeChartRpc).toHaveBeenLastCalledWith("shusuan/heluo-from-birth", expect.objectContaining({
      params: expect.objectContaining({ opts: expect.objectContaining({ jiGongMode: "legacy" }) }),
    })));
    const calls = bridge.invokeChartRpc.mock.calls.length;
    fireEvent.click(screen.getByRole("switch", { name: "流月列流日" }));
    expect(bridge.invokeChartRpc).toHaveBeenCalledTimes(calls);
  });

  it("工作台选项回传给命盘并在恢复时复原，新盘显式设置覆盖白名单偏好", async () => {
    const onWorkspaceOptionsChange = vi.fn();
    const first = { ...chart, kind: 'heluo', params: { ...chart.params,
      latitude: 31.6333, longitude: 118.45, gender: 'male', after23NewDay: 0 } };
    const view = render(<ShuSuanBoard chart={first} onWorkspaceOptionsChange={onWorkspaceOptionsChange} />);
    await screen.findByRole('table', { name: '河洛大限表' });
    chooseSelectOption('取数法', '每支取一');
    chooseSelectOption('五寄中宫', '旧法·性别');
    chooseSelectOption('流年次步', '逐爻法');
    fireEvent.change(screen.getByLabelText('纪年基准'), { target: { value: '0' } });
    await waitFor(() => expect(onWorkspaceOptionsChange).toHaveBeenLastCalledWith(expect.objectContaining({
      ziShuMode: 'single', jiGongMode: 'legacy', liuNianStep2: 'sequential', huangdiOffset: '0',
      heluoTimeAlg: 1, heluoAfter23NewDay: 0, heluoLateZiHourUseNextDay: 0,
    })));
    const saved = { ...first, params: { ...first.params, options: onWorkspaceOptionsChange.mock.lastCall![0] } };
    view.unmount();
    const restored = render(<ShuSuanBoard chart={saved} />);
    expect(screen.getByRole('combobox', { name: '取数法' })).toHaveTextContent('每支取一');
    expect(screen.getByRole('combobox', { name: '五寄中宫' })).toHaveTextContent('旧法·性别');
    expect(screen.getByRole('combobox', { name: '流年次步' })).toHaveTextContent('逐爻法');
    expect(screen.getByLabelText('纪年基准')).toHaveValue(0);
    restored.rerender(<ShuSuanBoard chart={{ ...first, params: { ...first.params, date: '1991-06-10', options:{ziShuMode:'pair',jiGongMode:'manualSanYuan',huangdiOffset:'2697'} } }} />);
    await waitFor(() => expect(screen.getByRole('combobox', { name: '取数法' })).toHaveTextContent('成对全取'));
    expect(screen.getByRole('combobox', { name: '五寄中宫' })).toHaveTextContent('三元表');
    expect(screen.getByLabelText('纪年基准')).toHaveValue(2697);
  });

  it('缺省日界继承全局设置，载入另一盘同步时间口径', async () => {
    localStorage.setItem('globalSetup', JSON.stringify({ dayBoundary: 'after23', lateZiHourMode: 'nextDay' }));
    const first = { kind: 'heluo', params: { date: birth.date, time: birth.time, zone: birth.zone,
      latitude: 31.6333, longitude: 118.45, gender: 'male' }, result: {} };
    const view = render(<ShuSuanBoard chart={first} />);
    await waitFor(() => expect(bridge.invokeChartRpc).toHaveBeenLastCalledWith('shusuan/heluo-from-birth', expect.objectContaining({
      params: expect.objectContaining({ timeAlg: 1, after23NewDay: 1, lateZiHourUseNextDay: 1 }),
    })));
    const second = { ...first, params: { ...first.params, date: '1991-06-10', timeAlg: 0,
      after23NewDay: 0, lateZiHourUseNextDay: 0, longitude: 100 } };
    view.rerender(<ShuSuanBoard chart={second} />);
    await waitFor(() => expect(bridge.invokeChartRpc).toHaveBeenLastCalledWith('shusuan/heluo-from-birth', expect.objectContaining({
      params: expect.objectContaining({ date: '1991-06-10', timeAlg: 0, lon: 100, after23NewDay: 0, lateZiHourUseNextDay: 0 }),
    })));
    localStorage.removeItem('globalSetup');
  });

  it('高级设置与手工四柱进入当前盘，后续侧栏编辑不覆盖它们', async () => {
    const onWorkspaceOptionsChange = vi.fn();
    const source = { ...chart, kind: 'heluo', params: { ...chart.params,
      latitude: 31.6333, longitude: 118.45, gender: 'male', after23NewDay: 0 } };
    const view = render(<ShuSuanBoard chart={source} onWorkspaceOptionsChange={onWorkspaceOptionsChange} />);
    await screen.findByRole('table', { name: '河洛大限表' });
    fireEvent.click(screen.getByText('高级选运与手工四柱'));
    chooseSelectOption('出生时间取法', '真太阳时');
    chooseSelectOption('子时换日', '23点子初换日');
    chooseSelectOption('节气阴阳令', '强制阴令');
    await screen.findByLabelText('原生自动四柱');
    chooseSelectOption('四柱来源', '手工指定真实四柱');
    fireEvent.change(screen.getByLabelText('日柱'), { target: { value: '辛丑' } });
    chooseSelectOption('五寄中宫', '旧法·性别');
    const selected = onWorkspaceOptionsChange.mock.lastCall?.[0];
    expect(selected).toEqual(expect.objectContaining({
      heluoAdvanced: true, heluoSourceMode: 'manual', heluoTimeAlg: '0',
      heluoAfter23NewDay: '1', heluoYangLing: 'yin', heluoDayPillar: '辛丑', jiGongMode: 'legacy',
    }));
    await waitFor(() => expect(bridge.invokeChartRpc).toHaveBeenLastCalledWith('shusuan/heluo-select-period',
      expect.objectContaining({ params: expect.objectContaining({ fourPillars: expect.objectContaining({ day: '辛丑' }), monthYangLing: false }) })));
    const pageInput = bridge.invokeChartRpc.mock.lastCall![1].params;
    const mount = await prepareSingleTechniqueResults({ ...source, params: { ...source.params, options: selected } }, ['heluo']);
    expect(bridge.invokeChartRpc).toHaveBeenLastCalledWith('shusuan/heluo-select-period', { params: pageInput });
    expect(mount.self.heluo?.status).toBe('ready');
    expect(mount.self.heluo?.content).toContain('四柱来源：手工指定');
    expect(mount.self.heluo?.content).toContain(heluoSnapshotFromNative(response.Result, pageInput));
    view.unmount();
    render(<ShuSuanBoard chart={{ ...source, params: { ...source.params, options: selected } }} />);
    fireEvent.click(screen.getByText('高级选运与手工四柱'));
    expect(screen.getByRole('combobox', { name: '四柱来源' })).toHaveTextContent('手工指定真实四柱');
    expect(screen.getByRole('combobox', { name: '节气阴阳令' })).toHaveTextContent('强制阴令');
    expect(screen.getByLabelText('日柱')).toHaveValue('辛丑');
  });

  it('修改未确定的出生草稿不会将其设置挂到原命盘', async () => {
    const onWorkspaceOptionsChange = vi.fn();
    const source = { ...chart, kind: 'heluo', params: { ...chart.params,
      latitude: 31.6333, longitude: 118.45, gender: 'male' } };
    render(<ShuSuanBoard chart={source} onWorkspaceOptionsChange={onWorkspaceOptionsChange} />);
    await screen.findByRole('table', { name: '河洛大限表' });
    fireEvent.click(screen.getByRole('button', { name: '数算时间' }));
    chooseSelectOption('小时', '22点');
    chooseSelectOption('分钟', '30分');
    fireEvent.keyDown(screen.getByRole('combobox', { name: '分钟' }), { key: 'Escape' });
    chooseSelectOption('五寄中宫', '旧法·性别');
    expect(onWorkspaceOptionsChange).not.toHaveBeenCalled();
  });

  it("拒绝缺失命卦的结果，给用户重试入口", async () => {
    bridge.invokeChartRpc.mockResolvedValueOnce({ ...response, Result: { ...response.Result, reading: {} } });
    render(<HeluoNativePeriodPanel chart={chart} dateStr={birth.date} timeStr={birth.time}
      gender="male" ziShuMode="pair" referenceLayout />);
    expect(await screen.findByRole("alert")).toHaveTextContent("返回结构不完整");
    expect(screen.queryByRole("table", { name: "河洛大限表" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "重试" }));
    expect(await screen.findByRole("table", { name: "河洛大限表" })).toBeDefined();
  });
});

it("同值参数和结果对象重建不会废弃河洛成功响应或卡住加载", async () => {
 let complete!: (value:any)=>void;
 bridge.invokeChartRpc.mockImplementationOnce(()=>new Promise(resolve=>{complete=resolve;}));
 const view=render(<HeluoNativePeriodPanel chart={chart} dateStr={birth.date} timeStr={birth.time} gender="male" ziShuMode="pair" referenceLayout />);
 await waitFor(()=>expect(bridge.invokeChartRpc).toHaveBeenCalledTimes(1));
 view.rerender(<HeluoNativePeriodPanel chart={{params:{...chart.params},result:{...chart.result}}} dateStr={birth.date} timeStr={birth.time} gender="male" ziShuMode="pair" referenceLayout />);
 await act(async()=>complete(response));
 expect(await screen.findByRole("table",{name:"河洛大限表"})).toBeVisible();
 expect(screen.queryByText("正在计算河洛命盘…")).toBeNull();
 expect(bridge.invokeChartRpc).toHaveBeenCalledTimes(1);
 view.rerender(<HeluoNativePeriodPanel chart={{params:{...chart.params},result:{...chart.result}}} dateStr={birth.date} timeStr={birth.time} gender="male" ziShuMode="pair" referenceLayout />);
 expect(screen.getByRole("table",{name:"河洛大限表"})).toBeVisible();
 expect(bridge.invokeChartRpc).toHaveBeenCalledTimes(1);
});

it("来源身份改变时重算且不保留上一来源快照", async () => {
 const view=render(<HeluoNativePeriodPanel chart={{...chart,id:"course-a"}} dateStr={birth.date} timeStr={birth.time} gender="male" ziShuMode="pair" referenceLayout />);
 await screen.findByRole("table",{name:"河洛大限表"});
 expect(loadTechniqueSnapshot("heluo")).toBeTruthy();
 let complete!: (value:any)=>void;
 bridge.invokeChartRpc.mockImplementationOnce(()=>new Promise(resolve=>{complete=resolve;}));
 view.rerender(<HeluoNativePeriodPanel chart={{...chart,id:"course-b"}} dateStr={birth.date} timeStr={birth.time} gender="male" ziShuMode="pair" referenceLayout />);
 await waitFor(()=>expect(bridge.invokeChartRpc).toHaveBeenCalledTimes(2));
 expect(loadTechniqueSnapshot("heluo")?.invalidated).toBe(true);
 expect(resolveTechniqueSnapshot("heluo")).toBeNull();
 await act(async()=>complete(response));
 expect(await screen.findByRole("table",{name:"河洛大限表"})).toBeVisible();
});

it("页面导出使用本次原生完整正文，命运篇和起卦详情不丢失",async()=>{
 render(<HeluoNativePeriodPanel chart={chart} dateStr={birth.date} timeStr={birth.time} gender="male" ziShuMode="pair" referenceLayout />);
 await screen.findByRole("table",{name:"河洛大限表"});
 await waitFor(()=>expect(loadTechniqueSnapshot("heluo")?.content).toBe(snapshot.expected.base));
 expect(loadTechniqueSnapshot("heluo")!.content).toContain("[命运篇]");
 expect(loadTechniqueSnapshot("heluo")!.content).toContain("[起卦详情]");
});

it("四级点行展开爻辞与箭头下钻独立，并显示真实交节和完整判断",async()=>{
 render(<HeluoNativePeriodPanel chart={chart} dateStr={birth.date} timeStr={birth.time} gender="male" ziShuMode="pair" referenceLayout />);
 const limits=await screen.findByRole("table",{name:"河洛大限表"});
 const calls=bridge.invokeChartRpc.mock.calls.length;
 const limitRows=within(limits).getAllByRole("row");
 fireEvent.click(limitRows[1]!);
 expect(within(limits).getAllByRole("row")).toHaveLength(14);
 expect(within(limits).getByRole("region",{name:"大限爻辞"})).toHaveTextContent("摘要");
 expect(within(limits).getByRole("region",{name:"大限爻辞"})).toHaveTextContent("內憂外阻，父有凶");
 expect(bridge.invokeChartRpc).toHaveBeenCalledTimes(calls);
 expect(screen.queryByRole("table",{name:"第1大限流年"})).toBeNull();
 fireEvent.click(within(limits).getByRole("button",{name:"展开第1大限"}));
 const years=await screen.findByRole("table",{name:"第1大限流年"});
 expect(within(years).getByText(/1990年 · 立春 02-04 10:14/)).toBeVisible();
 const yr=within(years).getAllByRole("row");fireEvent.click(yr[1]!);
 expect(within(years).getAllByRole("row")).toHaveLength(11);
 expect(within(years).getByRole("region",{name:"流年爻辞"})).toBeVisible();
 expect(within(years).getByRole("region",{name:"流年爻辞"})).toHaveTextContent("冬有喪服，為陰人");
 expect(screen.queryByRole("table",{name:"河洛流月表"})).toBeNull();
 fireEvent.click(within(years).getByRole("button",{name:/1990/}));
 const months=await screen.findByRole("table",{name:"河洛流月表"});
 expect(within(months).getByText(/立春 02-04 10:14/)).toBeVisible();
 fireEvent.click(within(months).getAllByRole("row")[1]!);
 expect(within(months).getByRole("region",{name:"流月爻辞"})).toBeVisible();
 expect(within(months).getByRole("region",{name:"流月爻辞"})).toHaveTextContent("是非之年，兔人一刀走他鄉");
 expect(screen.queryByRole("table",{name:"河洛流日表"})).toBeNull();
 fireEvent.click(within(months).getByRole("button",{name:"正月 寅"}));
 const days=await screen.findByRole("table",{name:"河洛流日表"});
 fireEvent.keyDown(within(days).getAllByRole("row")[1]!,{key:"Enter"});
 expect(within(days).getByRole("region",{name:"流日爻辞"})).toBeVisible();
 expect(within(days).getByRole("region",{name:"流日爻辞"})).toHaveTextContent("婚事成，科甲無");
 const info=screen.getByLabelText("河洛命盘信息");
 expect(info).toHaveTextContent("众宗");expect(info).toHaveTextContent("二数");expect(info).toHaveTextContent("有应");
 expect(screen.getByRole("heading",{name:"起卦详情"}).closest("section")).toHaveTextContent("中平（三四）");
 expect(screen.getByRole("heading",{name:"起卦详情"}).closest("section")).toHaveTextContent("卦气旺衰");
 expect(screen.getByRole("heading",{name:"起卦详情"}).closest("section")).toHaveTextContent("命局对体");
});

it("流年和流月箭头可重复收起，下钻另一年会清除已展开流日",async()=>{
 render(<HeluoNativePeriodPanel chart={chart} dateStr={birth.date} timeStr={birth.time} gender="male" ziShuMode="pair" referenceLayout />);
 const limits=await screen.findByRole("table",{name:"河洛大限表"});
 fireEvent.click(within(limits).getByRole("button",{name:"展开第1大限"}));
 const years=await screen.findByRole("table",{name:"第1大限流年"});
 fireEvent.click(within(years).getByRole("button",{name:/1990年流月/}));
 const months=await screen.findByRole("table",{name:"河洛流月表"});
 fireEvent.click(within(months).getByRole("button",{name:"正月 寅"}));
 const days=await screen.findByRole("table",{name:"河洛流日表"});
 fireEvent.click(within(days).getByRole("button",{name:"第1日"}));
 expect(screen.getByRole("heading",{name:"雷風恆 · 第1爻",level:4})).toBeVisible();
 fireEvent.click(within(months).getByRole("button",{name:"正月 寅"}));
 expect(screen.queryByRole("table",{name:"河洛流日表"})).toBeNull();
 expect(screen.queryByRole("heading",{name:"雷風恆 · 第1爻",level:4})).toBeNull();
 expect(screen.getByRole("heading",{name:"雷水解 · 第2爻",level:4})).toBeVisible();
 fireEvent.click(within(months).getByRole("button",{name:"正月 寅"}));
 expect(await screen.findByRole("table",{name:"河洛流日表"})).toBeVisible();
 fireEvent.click(within(years).getByRole("button",{name:/1990年流月/}));
 expect(screen.queryByRole("table",{name:"河洛流月表"})).toBeNull();
 expect(screen.queryByRole("table",{name:"河洛流日表"})).toBeNull();
 expect(screen.getByRole("heading",{name:"雷地豫 · 第4爻",level:4})).toBeVisible();
 fireEvent.click(within(years).getByRole("button",{name:/1990年流月/}));
 const monthsAgain=await screen.findByRole("table",{name:"河洛流月表"});
 fireEvent.click(within(monthsAgain).getByRole("button",{name:"正月 寅"}));
 expect(await screen.findByRole("table",{name:"河洛流日表"})).toBeVisible();
 fireEvent.click(within(years).getByRole("button",{name:/1991年流月/}));
 expect(screen.queryByRole("table",{name:"河洛流日表"})).toBeNull();
});

it("大限后天、流月爻辞使用对应推命正文和命卦关系",async()=>{
 render(<HeluoNativePeriodPanel chart={chart} dateStr={birth.date} timeStr={birth.time} gender="male" ziShuMode="pair" referenceLayout />);
 const limits=await screen.findByRole("table",{name:"河洛大限表"});
 fireEvent.click(within(limits).getAllByRole("row")[7]!);
 expect(within(limits).getByRole("region",{name:"大限爻辞"})).toHaveTextContent("陳官人貪祿成災");
 fireEvent.click(within(limits).getAllByRole("row")[7]!);
 fireEvent.click(within(limits).getByRole("button",{name:"展开第1大限"}));
 const years=await screen.findByRole("table",{name:"第1大限流年"});
 fireEvent.click(within(years).getByRole("button",{name:/1990年流月/}));
 const months=await screen.findByRole("table",{name:"河洛流月表"});
 fireEvent.click(within(months).getAllByRole("row")[11]!);
 const detail=within(months).getByRole("region",{name:"流月爻辞"});
 expect(detail).toHaveTextContent("本卦正對先天卦");
 expect(detail).toHaveTextContent("孤立無援，前險後阻");
});

it("参考条文不存在时显示真实空爻状态",async()=>{
 const segments=[...response.Result.daYun.all];
 segments[0]={...segments[0],gua:"未收录的卦"};
 bridge.invokeChartRpc.mockResolvedValueOnce({...response,Result:{...response.Result,
   daYun:{...response.Result.daYun,all:segments}}});
 render(<HeluoNativePeriodPanel chart={chart} dateStr={birth.date} timeStr={birth.time} gender="male" ziShuMode="pair" referenceLayout />);
 const limits=await screen.findByRole("table",{name:"河洛大限表"});
 fireEvent.click(within(limits).getAllByRole("row")[1]!);
 expect(within(limits).getByRole("region",{name:"大限爻辞"})).toHaveTextContent("（空爻·无条文）");
});

it("黄帝纪元差超出参考输入范围时提示并停止请求，零与上限仍可用",async()=>{
 render(<ShuSuanBoard chart={{...chart,kind:"heluo"}} />);
 await screen.findByRole("table",{name:"河洛大限表"});
 const input=screen.getByLabelText("纪年基准");
 const calls=bridge.invokeChartRpc.mock.calls.length;
 fireEvent.change(input,{target:{value:"-1"}});
 expect(await screen.findByRole("alert")).toHaveTextContent("黄帝纪元差须为0–16799的整数");
 expect(bridge.invokeChartRpc).toHaveBeenCalledTimes(calls);
 fireEvent.change(input,{target:{value:"16800"}});
 expect(await screen.findByRole("alert")).toHaveTextContent("黄帝纪元差须为0–16799的整数");
 expect(bridge.invokeChartRpc).toHaveBeenCalledTimes(calls);
 fireEvent.change(input,{target:{value:"0"}});
 await waitFor(()=>expect(bridge.invokeChartRpc).toHaveBeenLastCalledWith("shusuan/heluo-from-birth",
   expect.objectContaining({params:expect.objectContaining({opts:expect.objectContaining({huangdiOffset:0})})})));
 fireEvent.change(input,{target:{value:"16799"}});
 await waitFor(()=>expect(bridge.invokeChartRpc).toHaveBeenLastCalledWith("shusuan/heluo-from-birth",
   expect.objectContaining({params:expect.objectContaining({opts:expect.objectContaining({huangdiOffset:16799})})})));
});

it("载入旧盘的越界纪年基准时保留原值并提示修正",async()=>{
 render(<ShuSuanBoard chart={{...chart,kind:"heluo",params:{...chart.params,options:{huangdiOffset:"16800"}}}} />);
 expect(screen.getByLabelText("纪年基准")).toHaveValue(16800);
 expect(await screen.findByRole("alert")).toHaveTextContent("黄帝纪元差须为0–16799的整数");
 expect(bridge.invokeChartRpc).not.toHaveBeenCalled();
});


it("已核实命盘补齐旺衰与时令说明，未核实判断仍不展示",async()=>{
 const view=render(<HeluoNativePeriodPanel chart={chart} dateStr={birth.date} timeStr={birth.time} gender="male" ziShuMode="pair" referenceLayout />);
 await screen.findByRole("table",{name:"河洛大限表"});
 expect(screen.getByText("卦气旺衰").closest("div")).toHaveTextContent("先天 内土相/外木休 · 后天 内土相/外土相");
 expect(screen.getByText("时令顺逆").closest("div")).toHaveTextContent("夏宜 · 天偏低 地偏高");
 view.unmount();
 bridge.invokeChartRpc.mockResolvedValueOnce({...response,Result:{...response.Result,analysisStatus:"outside_verified_solar_term_range_1801_2398"}});
 render(<HeluoNativePeriodPanel chart={chart} dateStr={birth.date} timeStr={birth.time} gender="male" ziShuMode="pair" referenceLayout />);
 await screen.findByRole("table",{name:"河洛大限表"});
 expect(screen.getByText("卦气旺衰").closest("div")).toHaveTextContent("—");
 expect(screen.getByText("时令顺逆").closest("div")).toHaveTextContent("—");
});

it("河洛生辰草稿不覆盖原盘导出，确定后保存重开使用同一来源",async()=>{
 const draftMinute=birth.time.slice(3,5)==="30"?"31":"30",draftTime=birth.time.slice(0,3)+draftMinute+birth.time.slice(5);
 const source={...chart,kind:"heluo",params:{...chart.params,gender:"male"}};
 const onRecalculate=vi.fn(),onWorkspaceOptionsChange=vi.fn();
 const view=render(<ShuSuanBoard chart={source} onRecalculate={onRecalculate} onWorkspaceOptionsChange={onWorkspaceOptionsChange} />);
 await screen.findByRole("table",{name:"河洛大限表"});
 expect(buildAiExportDocument({kind:"heluo",chart:source as any}).hasSnapshot).toBe(true);
 bridge.invokeChartRpc.mockResolvedValueOnce({...response,Result:{...response.Result,originalFullSnapshot:snapshot.expected.base+"\n[草稿独有正文]"}});
 fireEvent.click(screen.getByRole("button",{name:"数算时间"}));
 chooseSelectOption("分钟",Number(draftMinute)+"分");
 fireEvent.keyDown(screen.getByRole("combobox",{name:"分钟"}),{key:"Escape"});
 await waitFor(()=>expect(bridge.invokeChartRpc).toHaveBeenLastCalledWith("shusuan/heluo-from-birth",expect.objectContaining({params:expect.objectContaining({time:draftTime})})));
 await screen.findByRole("table",{name:"河洛大限表"});
 expect(buildAiExportDocument({kind:"heluo",chart:source as any}).hasSnapshot).toBe(false);
 expect(resolveTechniqueSnapshot("heluo")).toBeNull();
 expect(source.params.time).toBe(birth.time);
 fireEvent.click(screen.getByRole("button",{name:"确定"}));
 expect(onRecalculate).toHaveBeenCalledWith(expect.objectContaining({time:draftTime}));
 const patch=onRecalculate.mock.lastCall![0];
 const accepted={...source,params:{...source.params,date:patch.date,time:patch.time,gender:patch.gender,options:patch.options}};
 const reopened=JSON.parse(JSON.stringify(accepted));
 view.unmount();
 render(<ShuSuanBoard chart={reopened} onWorkspaceOptionsChange={onWorkspaceOptionsChange} />);
 await screen.findByRole("table",{name:"河洛大限表"});
 await waitFor(()=>expect(buildAiExportDocument({kind:"heluo",chart:reopened}).hasSnapshot).toBe(true));
 expect(loadTechniqueSnapshot("heluo")?.meta?.sourceSignature).toBe(sourceSignature(reopened));
 expect(buildAiExportDocument({kind:"heluo",chart:source as any}).hasSnapshot).toBe(false);
});
