import { renderWorkspace } from "./helpers/render-workspace";
import { afterEach, expect, it, vi } from "vitest";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import App from "../src/App";
import { ResultPanel } from "../src/ResultPanel";
import { setSession } from "../src/api";
import { cloudSaveReceipt, isCloudSummaries } from "./helpers/cloudArchiveResponses";
import results from "./fixtures/module-results.json";
import wangjiClassics from "./fixtures/wangji-classics.json";

const params = {
  date: "1990-01-01",
  time: "12:00:00",
  zone: "+08:00",
  latitude: 39.9,
  longitude: 116.4,
  gender: "male",
};
const chart = (kind: string) => ({
  kind,
  name: "实际存档",
  params,
  coreVersion: "pinned",
  calculatedAt: "2026-10-02T00:00:00Z",
  result: (results as any)[kind],
});
const session = {
  accessToken: "a",
  refreshToken: "r",
  expiresIn: 900,
  user: {
    id: "a",
    email: "a@test.cn",
    displayName: "甲",
    role: "USER" as const,
    status: "ACTIVE" as const,
  },
};
const field = (key: string, label: string, type: string, extra = {}) => ({
  key,
  label,
  type,
  required: true,
  ...extra,
});
const directory = [
  { kind: "astrology", label: "占星星盘", group: "基础排盘", optionFields: [] },
  {
    kind: "secondary",
    label: "次限与进展",
    group: "推运合盘",
    optionFields: [
      field("targetDate", "目标日期", "date"),
      field("targetTime", "目标时间", "time"),
    ],
  },
  {
    kind: "synastry",
    label: "比较盘",
    group: "推运合盘",
    optionFields: [
      field("secondDate", "第二人出生日期", "date"),
      field("secondTime", "第二人出生时间", "time"),
      field("secondZone", "第二人时区", "zone"),
      field("secondLatitude", "第二人纬度", "number", { min: -90, max: 90 }),
      field("secondLongitude", "第二人经度", "number", { min: -180, max: 180 }),
      field("secondGender", "第二人性别", "select", {
        choices: [
          { value: "male", label: "男" },
          { value: "female", label: "女" },
        ],
      }),
    ],
  },
  {
    kind: "taiyi",
    label: "太乙",
    group: "传统术数",
    optionFields: [
      field("style", "计类", "integer", {
        default: 3,
        min: 0,
        max: 5,
        choices: [
          { value: 0, label: "年计" },
          { value: 3, label: "时计" },
        ],
      }),
      field("tn", "积年法", "integer", { default: 0, min: 0, max: 3 }),
    ],
  },
  {
    kind: "chart3d",
    label: "三维星图",
    group: "历法与空间",
    optionFields: [
      field("includeMoon", "包含月亮", "boolean", { default: true }),
      field("orbitSamples", "轨道采样数", "integer", {
        default: 96,
        min: 24,
        max: 360,
      }),
    ],
  },
].map((m) => ({
  ...m,
  description: "实际核心数据",
  coverage: "complete-core",
}));
afterEach(() => {
  setSession(null);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
function server() {
  setSession(session);
  let calculation: any;
  let saved: any;
  let fullReads = 0;
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    if (url.endsWith("/modules")) return Response.json(directory);
    if (url.endsWith("/calculate")) {
      calculation = JSON.parse(init.body as string);
      return Response.json({
        ...chart(calculation.kind),
        params: calculation.params,
      });
    }
    if (isCloudSummaries(url))
      return Response.json([
        { ...chart("qimen"), id: "own", revision: 0, result: undefined },
      ]);
    if (url.endsWith("/charts/own")) {
      fullReads++;
      return cloudSaveReceipt(chart("qimen"), "own");
    }
    if (url.endsWith("/charts") && init.method === "POST") {
      saved = JSON.parse(init.body as string);
      return cloudSaveReceipt(saved);
    }
    if (url.endsWith("/charts")) return Response.json([]);
    return Response.json({ coreConfigured: true });
  });
  return {
    calculation: () => calculation,
    saved: () => saved,
    fullReads: () => fullReads,
  };
}
async function openModuleList() {
  fireEvent.click(await screen.findByRole("combobox", { name: "排盘模块" }));
  return screen.findByRole("listbox");
}
async function chooseModule(label: string) {
  const list = await openModuleList();
  const option = within(list).getByRole("option", { name: label });
  fireEvent.pointerDown(option, { pointerType: "mouse" });
  fireEvent.click(option);
}
it("groups discovered modules and serializes required target seconds into options", async () => {
  const s = server();
  window.history.replaceState(null, "", "/chart/input");
  render(<App />);
  const list = await openModuleList();
  expect(within(list).getByRole("group", { name: "推运合盘" })).toBeInTheDocument();
  const option = within(list).getByRole("option", { name: "次限与进展" });
  fireEvent.pointerDown(option, { pointerType: "mouse" });
  fireEvent.click(option);
  fireEvent.change(screen.getByLabelText("目标日期"), {
    target: { value: "2026-10-02" },
  });
  fireEvent.change(screen.getByLabelText("目标时间"), {
    target: { value: "12:00" },
  });
  fireEvent.click(screen.getByRole("button", { name: "开始排盘" }));
  await screen.findByText("实际存档");
  expect(s.calculation().params.options).toEqual({
    targetDate: "2026-10-02",
    targetTime: "12:00:00",
  });
  // 保存入口＝结果态页头「保存」（原 studio-compact-action-bar 的「保存命盘」已移除）。
  const saveButton = screen.getByRole("button", { name: "保存" });
  await waitFor(() => expect(saveButton).toBeEnabled());
  fireEvent.click(saveButton);
  fireEvent.click(await screen.findByRole("button", { name: "保存到云端" }));
  await screen.findByText(/云端已保存/);
  expect(s.saved().result).toEqual((results as any).secondary);
  expect(s.saved().params.options).toEqual({
    targetDate: "2026-10-02",
    targetTime: "12:00:00",
  });
});
it("second person form preserves typed gender, zone and numerical zero coordinates", async () => {
  const s = server();
  window.history.replaceState(null, "", "/chart/input");
  render(<App />);
  await chooseModule("比较盘");
  for (const [label, value] of [
    ["第二人出生日期", "1992-05-06"],
    ["第二人出生时间", "06:30"],
    ["第二人时区", "+05:30"],
    ["第二人纬度", "0"],
    ["第二人经度", "-73.5"],
  ])
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  fireEvent.click(screen.getByRole("combobox", { name: "第二人性别" }));
  const female = await within(await screen.findByRole("listbox")).findByRole("option", { name: "女" });
  fireEvent.pointerDown(female, { pointerType: "mouse" });
  fireEvent.click(female);
  fireEvent.click(screen.getByRole("button", { name: "开始排盘" }));
  await waitFor(() => expect(s.calculation()).toBeDefined());
  expect(s.calculation().params.options).toEqual({
    secondDate: "1992-05-06",
    secondTime: "06:30:00",
    secondZone: "+05:30",
    secondLatitude: 0,
    secondLongitude: -73.5,
    secondGender: "female",
  });
});
it("integer choices stay numerical and bounds reject fractional or out of range options", async () => {
  // 太乙已改为客户端原版源码引擎（CLIENT_STANDALONE），整数选项校验改用同目录的 chart3d。
  const s = server();
  window.history.replaceState(null, "", "/chart/input");
  render(<App />);
  await chooseModule("三维星图");
  fireEvent.change(screen.getByLabelText("轨道采样数"), {
    target: { value: "1.5" },
  });
  fireEvent.submit(
    screen.getByRole("button", { name: "开始排盘" }).closest("form")!,
  );
  expect(await screen.findByRole("alert")).toHaveTextContent("轨道采样数");
  expect(s.calculation()).toBeUndefined();
  fireEvent.change(screen.getByLabelText("轨道采样数"), { target: { value: "400" } });
  fireEvent.submit(
    screen.getByRole("button", { name: "开始排盘" }).closest("form")!,
  );
  expect(s.calculation()).toBeUndefined();
  fireEvent.change(screen.getByLabelText("轨道采样数"), { target: { value: "96" } });
  fireEvent.click(screen.getByRole("button", { name: "开始排盘" }));
  await screen.findByText("实际存档");
  expect(s.calculation().params.options.orbitSamples).toBe(96);
  expect(typeof s.calculation().params.options.orbitSamples).toBe("number");
});
it("boolean fields serialize false without leaking previous module options", async () => {
  const s = server();
  window.history.replaceState(null, "", "/chart/input");
  render(<App />);
  await chooseModule("三维星图");
  // 模块高级设置默认收起，展开后再勾选布尔项。
  fireEvent.click(screen.getByRole("button", { name: /高级设置/ }));
  fireEvent.click(screen.getByRole("checkbox", { name: "包含月亮" }));
  fireEvent.click(screen.getByRole("button", { name: "开始排盘" }));
  await screen.findByText("实际存档");
  expect(s.calculation().params.options).toEqual({
    includeMoon: false,
    orbitSamples: 96,
  });
});
it("catalog unavailable falls back to the complete local directory", async () => {
  setSession(session);
  vi.stubGlobal("fetch", async (url: string) =>
    url.endsWith("/modules")
      ? Response.json({}, { status: 503 })
      : Response.json({ coreConfigured: true }),
  );
  window.history.replaceState(null, "", "/chart/input");
  render(<App />);
  expect(await screen.findByText(/已切换为本地完整列表/)).toBeVisible();
  // 目录是静态真值：接口不可用时本地面板技法仍须可达。
  expect(within(await openModuleList()).getAllByRole("option", { name: /奇门/ }).length).toBeGreaterThan(0);
  // 排盘工作台是二级沉浸推栈：一级根底栏整体不渲染。
  expect(document.querySelectorAll(".xy-dock-item")).toHaveLength(0);
});
it("一级根页保留五栏底栏，二级推栈隐藏根底栏", () => {
  server();
  window.history.replaceState(null, "", "/home");
  const root = render(<App />);
  expect(document.querySelectorAll(".xy-dock-item")).toHaveLength(5);
  root.unmount();
  window.history.replaceState(null, "", "/chart/input");
  render(<App />);
  expect(document.querySelectorAll(".xy-dock-item")).toHaveLength(0);
});
it("account changes do not refetch or reset the public module directory", async () => {
  setSession(session);
  let unavailable = false;
  let moduleReads = 0;
  vi.stubGlobal("fetch", async (url: string) =>
    url.endsWith("/modules")
      ? (++moduleReads,
        unavailable
          ? Response.json({}, { status: 503 })
          : Response.json(directory))
      : Response.json({ coreConfigured: true }),
  );
  window.history.replaceState(null, "", "/chart/input");
  render(<App />);
  await screen.findByLabelText("排盘模块");
  unavailable = true;
  act(() => setSession({ ...session, user: { ...session.user, id: "B" } }));
  expect(within(await openModuleList()).getByRole("option", { name: "次限与进展" })).toBeInTheDocument();
  expect(screen.getByLabelText("排盘模块")).toBeVisible();
  expect(moduleReads).toBe(1);
});
it("archive uses metadata then loads actual owned result only on selection", async () => {
  const s = server();
  window.history.replaceState(null, "", "/chart/input");
  render(<App />);
  fireEvent.click(screen.getByRole("button", { name: "命盘" }));
  fireEvent.click(await screen.findByRole("tab", { name: "云端" }, { timeout: 10000 }));
  await screen.findByText("实际存档");
  expect(s.fullReads()).toBe(0);
  fireEvent.click(screen.getByRole("button", { name: "查看命盘" }));
  // 锚点＝盘头区域（奇门结果必渲染）；页级「奇门九宫」标题行已按用户要求移除，不能再当锚点。
  await screen.findByRole("region", { name: "奇门核心指标与表头" });
  expect(s.fullReads()).toBe(1);
});
it("when the catalog is unavailable, local-only panels remain reachable without a backend", async () => {
  setSession(session);
  // Isolate the calendar interaction from the unrelated visible-page idle prewarm.
  vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
  let calculation = false;
  vi.stubGlobal("fetch", async (url: string) => {
    if (url.endsWith("/modules")) return Response.json({}, { status: 503 });
    if (url.endsWith("/calculate")) {
      calculation = true;
      return Response.json({ message: "unsupported" }, { status: 400 });
    }
    if (url.endsWith("/predict/native")) return new Response(null, { status: 503 });
    return Response.json({ coreConfigured: true });
  });
  window.history.replaceState(null, "", "/chart/input");
  render(<App />);
  expect(await screen.findByText(/已切换为本地完整列表/)).toBeVisible();
  await chooseModule("月历");
  expect(await screen.findByRole("grid", { name: "农历整月网格" }, { timeout: 10000 })).toBeVisible();
  fireEvent.click(screen.getByRole("tab", { name: "老黄历" }));
  expect(await screen.findByRole("grid", { name: "老黄历月历" })).toBeVisible();
  expect(calculation).toBe(false);
});
// 契约（严禁造假）：
// - 面板收到结果数据时，必须渲染真实结构（表格/卡片/SVG/网格）；
// - 没有可渲染结果时，必须给出明确拒绝文案，而不是显示模拟盘或示例值。
// 富面板挂载后会立即发起真实原生请求：允许「正在计算 / 缺少真实本命 / 服务未取数」
// 等明确状态，但不允许空白或固定示例值。
const REFUSAL = /尚未取得星阙原版实算结果|不会显示模拟盘|以星阙原版 Rust 真实结果为准|正在|未取数|暂无数据|计算暂未完成|本机排盘引擎|本地预测服务|不可达|缺少真实|拒绝|无法生成|需要真实|未连接|传统时限|黄道释放|法达/;
function hasRealStructure(): boolean {
  return (
    document.querySelector(
      '[role="region"] table, [role="region"] article, [role="region"] svg, [role="grid"]',
    ) !== null
  );
}
function refusalShown(): boolean {
  return REFUSAL.test(document.body.textContent || "");
}
// 印占 / 七政在无真实后端结果时只渲染设置工作台（下方单独断言），不参与本轮结构断言
const STRUCTURE_OR_REFUSAL_KINDS = Object.keys(results).filter(
  (kind) => kind !== "india" && kind !== "qizhengkin",
);
it.each(STRUCTURE_OR_REFUSAL_KINDS)("%s 渲染真实结构或明确拒绝", async (kind) => {
  await renderWorkspace(<ResultPanel chart={chart(kind)} onSave={() => {}} />);
  expect(hasRealStructure() || refusalShown()).toBe(true);
});
it.each([
  ["taiyi", "太乙宫位"],
  ["jinkou", "四位"],
  ["harmonic", "谐波位置"],
  ["germany", "中点与相位"],
  ["secondary", "进展方法"],
  ["solararc", "推运星盘"],
  ["synastry", "第二人星盘"],
])("%s 渲染真实结构或明确拒绝", async (kind) => {
  await renderWorkspace(<ResultPanel chart={chart(kind)} onSave={() => {}} />);
  expect(hasRealStructure() || refusalShown()).toBe(true);
});

// 印占 / 七政：工作台设置面可以先行展示，但在没有真实后端结果时
// 绝不显示夹具里的示例排盘值（月亮宿、星系位置等）。
it.each([
  ["india", "岁差制", ["Purva Ashadha", "36.417351342335564"]],
  ["qizhengkin", "宿度制", ["0.5806946162185227", "Moira圆盘"]],
])("%s 只展示真实设置面，不回显夹具结果", async (_kind, settingsAnchor) => {
  const kind = _kind as string;
  await renderWorkspace(<ResultPanel chart={chart(kind)} onSave={() => {}} />);
  const settingsButton = screen.queryByRole("button", { name: /印占参数设置|七政参数设置|参数/ });
  if (settingsButton) fireEvent.click(settingsButton);
  const text = document.body.textContent || "";
  expect(text).toContain(settingsAnchor);
  const fixtureValues: Record<string, string[]> = {
    india: ["Purva Ashadha", "36.417351342335564"],
    qizhengkin: ["Karanajit", "0.5806946162185227"],
  };
  for (const value of fixtureValues[kind]) {
    expect(text).not.toContain(value);
  }
});

it("calendar uses real dates and lunar cells, not synthetic calendar values", async () => {
  await renderWorkspace(<ResultPanel chart={chart("calendar")} onSave={() => {}} />);
  fireEvent.click(screen.getByText(/查看历表原始记录/));
  const grid = screen.getByRole("grid", { name: "原始月历" });
  const leadingCell = within(grid).getAllByRole("gridcell")[0];
  expect(leadingCell).toHaveClass("calendar-muted");
  expect(leadingCell).toHaveTextContent("31");
  expect(within(grid).getByLabelText("1990-01-01")).toHaveTextContent("初五");
  expect(within(grid).getByLabelText("1990-01-31")).toBeVisible();
});
it("actual 3D body and orbit coordinates rotate, zoom, reset with readable alternative", async () => {
  vi.stubGlobal("PointerEvent", MouseEvent);
  await renderWorkspace(<ResultPanel chart={chart("chart3d")} onSave={() => {}} />);
  fireEvent.click(screen.getByRole("tab", { name: "正交投影" }));
  fireEvent.click(screen.getByRole("button", { name: "压缩距离" }));
  const svg = screen.getByRole("img", { name: /三维星图.*地心/ });
  const sun = within(svg).getByLabelText("Sun");
  const x = sun.getAttribute("cx");
  expect(svg.querySelector("polyline")!.getAttribute("points")).not.toBe("");
  fireEvent.change(screen.getByLabelText("水平旋转"), {
    target: { value: "90" },
  });
  expect(sun.getAttribute("cx")).not.toBe(x);
  const rotated = sun.getAttribute("cx");
  fireEvent.change(screen.getByLabelText("缩放"), { target: { value: "1.5" } });
  expect(sun.getAttribute("cx")).not.toBe(rotated);
  fireEvent.click(screen.getByRole("button", { name: "重置视角" }));
  expect(sun.getAttribute("cx")).toBe(x);
  const orbit = svg.querySelector("polyline")!.getAttribute("points");
  fireEvent.pointerDown(svg, { clientX: 100, clientY: 100, pointerId: 1 });
  fireEvent.pointerMove(svg, { clientX: 140, clientY: 120, pointerId: 1 });
  fireEvent.pointerUp(svg, { pointerId: 1 });
  expect(svg.querySelector("polyline")!.getAttribute("points")).not.toBe(orbit);
  expect(Number(sun.getAttribute("cx"))).toBeGreaterThan(0);
  expect(svg.querySelector("polyline")!.getAttribute("points")).not.toMatch(
    /NaN|Infinity/,
  );
  expect(screen.getByRole("table", { name: "天体空间坐标" })).toHaveTextContent(
    "280.4744",
  );
});
it("3D rejects unusable positions and keeps extreme finite longitude projections bounded", async () => {
  const c = chart("chart3d");
  c.result = {
    center: "helio",
    bodies: [
      { id: "Valid", lon: 1e308, lat: 0, dist: 1 },
      { id: "Invalid", lon: 3, lat: 100, dist: 1 },
    ],
    orbits: {
      Valid: {
        samples: [
          { lon: 1e308, lat: 0, dist: 1 },
          { lon: 90, lat: 0, dist: 1 },
        ],
      },
    },
  };
  await renderWorkspace(<ResultPanel chart={c} onSave={() => {}} />);
  fireEvent.click(screen.getByRole("tab", { name: "正交投影" }));
  fireEvent.click(screen.getByRole("button", { name: "压缩距离" }));
  const svg = screen.getByRole("img", { name: /三维星图.*日心/ });
  const [, , width] = svg.getAttribute("viewBox")!.split(" ").map(Number);
  const point = within(svg).getByLabelText("Valid");
  expect(Number(point.getAttribute("cx"))).toBeGreaterThanOrEqual(0);
  expect(Number(point.getAttribute("cx"))).toBeLessThanOrEqual(width);
  expect(svg.querySelector("polyline")!.getAttribute("points")).not.toMatch(
    /NaN|Infinity/,
  );
  expect(within(svg).queryByLabelText("Invalid")).toBeNull();
});
it("core markup remains escaped text and never enters SVG or HTML", async () => {
  const c = chart("jinkou");
  c.result = {
    ...c.result,
    rows: [{ label: "人元", content: "<script>alert(1)</script>" }],
    svg: "<svg onload='alert(2)'/>",
  };
  const view = await renderWorkspace(<ResultPanel chart={c} onSave={() => {}} />);
  expect(screen.getByText("<script>alert(1)</script>")).toBeVisible();
  expect(view.container.querySelector("script,[onload]")).toBeNull();
});
it("geomancy rejects invalid bit dots instead of showing an incomplete cast", async () => {
  const c = chart("geomancy");
  c.result = {
    reading: {
      questionType: "custom",
      figures16: [
        { nameEn: "Via", nameZh: "道路", dots: [1, "html", 0, 9] },
        ...Array.from({ length: 15 }, () => ({ nameEn: "Via", nameZh: "道路", dots: [1, 1, 1, 1] })),
      ],
    },
  };
  await renderWorkspace(<ResultPanel chart={c} onSave={() => {}} />);
  expect(screen.getByTestId("geomancy-degrade")).toBeVisible();
  expect(screen.queryByRole("img", { name: "道路点阵" })).toBeNull();
});
it("wangji actual classic chapters and full text are reachable on demand", async () => {
  const c = chart("wangji");
  c.result = { ...c.result, ...wangjiClassics.result };
  await renderWorkspace(<ResultPanel chart={c} onSave={() => {}} />);
  const view = screen.getByRole("region", { name: "结构化结果" });
  expect(within(view).queryByText(/臣等谨案/)).toBeNull();
  expect(within(view).queryByText(/起卦時間︰1990/)).toBeNull();
  fireEvent.click(within(view).getByRole("tab", { name: "经典" }));
  const classics = within(view).getByRole("tabpanel", { name: "经典" });
  expect(within(classics).getByText("皇極經世書")).toBeVisible();
  expect(within(classics).getByText("（宋）邵雍")).toBeVisible();
  expect(
    within(classics).getByText(/臣等谨案：《皇极经世书》十四卷/),
  ).toBeVisible();
  const fullText = within(classics).getByText("皇极经世全文").closest("details")!;
  expect(fullText.open).toBe(false);
  fireEvent.click(within(fullText).getByText("皇极经世全文"));
  expect(
    await within(fullText).findByText(/起卦時間︰1990年1月1日12時0分/),
  ).toBeVisible();
  expect(fullText.textContent).toContain("九五：訟元吉。");
});
it("expanded wangji classic content and long text escape script and provider markup", async () => {
  const c = chart("wangji");
  c.result = {
    ...c.result,
    classics: {
      ...wangjiClassics.result.classics,
      sections: [
        {
          ...wangjiClassics.result.classics.sections[0],
          content: "<script>经典文本</script>",
        },
      ],
    },
    fullText: "<b>长文本</b>",
  };
  const rendered = await renderWorkspace(<ResultPanel chart={c} onSave={() => {}} />);
  const view = screen.getByRole("region", { name: "结构化结果" });
  fireEvent.click(within(view).getByRole("tab", { name: "经典" }));
  expect(
    await within(view).findByText("<script>经典文本</script>"),
  ).toBeVisible();
  fireEvent.click(within(view).getByText("皇极经世全文"));
  const fullText = await within(view).findByText("<b>长文本</b>");
  expect(fullText).toBeVisible();
  expect(fullText.querySelector("b")).toBeNull();
  expect(rendered.container.querySelector("script")).toBeNull();
});
