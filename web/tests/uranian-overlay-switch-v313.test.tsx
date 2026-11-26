import React from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const { listLocal, getLocal } = vi.hoisted(() => ({ listLocal: vi.fn(), getLocal: vi.fn() }));
vi.mock("../src/archive/repository", () => ({ archiveRepository: { listLocal, getLocal } }));

import { UranianDialPanel } from "../src/renderers/germany/UranianDialPanel";
import fixture from "./uranian-overlay-reference-v313.json";

type Person = keyof typeof fixture.people;
type Partner = "newYork" | "apia";
const labels: Record<Partner, string> = { newYork: "纽约样本", apia: "阿皮亚样本" };
const dateToPerson = Object.fromEntries(Object.entries(fixture.people).map(([key, value]) => [value.params.date, key])) as Record<string, Person>;
const point = (rows: Array<{ id: string; lon: number }>, id: string) => {
  const value = rows.find(row => row.id === id);
  if (!value) throw new Error(`Reference fixture is missing ${id}`);
  return value.lon;
};
const midpoint = (a: number, b: number) => (a + (((b - a + 540) % 360) - 180) / 2 + 360) % 360;
const envelope = (result: unknown) => ({ ok: true, json: async () => ({ response: { ResultCode: 0, Result: result } }) });

// Read the actual plotted dot, not the label moved by collision avoidance.
// A 90-degree dial makes each longitude quadrant one full revolution.
function expectDot(ring: string, label: string, lon: number) {
  const dial = screen.getByRole("img", { name: "量化折叠盘" });
  const title = [...dial.querySelectorAll("title")].find(node => node.textContent?.startsWith(`${ring} · ${label}`));
  expect(title, `Missing ${ring} · ${label}`).toBeDefined();
  const dot = title?.parentElement?.previousElementSibling;
  expect(dot?.tagName.toLowerCase()).toBe("circle");
  const cx = Number(dot?.getAttribute("cx")), cy = Number(dot?.getAttribute("cy"));
  const plotted = (Math.atan2(300 - cx, 300 - cy) * 180 / Math.PI + 360) % 360;
  const expected = (((lon % 90) + 90) % 90) * 4;
  const distance = Math.abs(((plotted - expected + 540) % 360) - 180);
  expect(distance, `${ring} · ${label} plot angle`).toBeLessThan(1e-7);
}
const hasRing = (ring: string) => [...screen.getByRole("img", { name: "量化折叠盘" }).querySelectorAll("title")]
  .some(node => node.textContent?.startsWith(`${ring} · `));
const add = async (name: string) => {
  const trigger = screen.getByRole("button", { name: "合盘叠加" });
  if (trigger.getAttribute("aria-expanded") !== "true") fireEvent.click(trigger);
  fireEvent.click(await screen.findByRole("checkbox", { name }));
};
const assertRing = (partner: Partner) => {
  const a = fixture.people.beijing.chart, b = fixture.people[partner].chart;
  for (const [id, label] of [["Sun", "太阳"], ["Moon", "月亮"], ["Asc", "上升"], ["MC", "天顶"]]) {
    expectDot("本命", label, point(a, id));
    expectDot(labels[partner], label, point(b, id));
    expectDot("组合盘", label, midpoint(point(a, id), point(b, id)));
    const davison = fixture.davison[partner];
    expectDot("戴维森", label, id === "Asc" || id === "MC" ? davison.angles[id] : point(davison.points, id));
  }
  for (const [id, label] of [["Cupido", "丘比特"], ["Hades", "哈迪斯"]]) {
    const left = point(fixture.people.beijing.tnp, id), right = point(fixture.people[partner].tnp, id);
    expectDot("本命", label, left);
    expectDot(labels[partner], label, right);
    expectDot("组合盘", label, midpoint(left, right));
    expectDot("戴维森", label, point(fixture.davison[partner].points, id));
  }
};

let requests: Array<{ operation: string; params: any }>;
let held: Array<() => void>;
let holdNewYork: boolean;
beforeEach(() => {
  requests = []; held = []; holdNewYork = false;
  localStorage.setItem("horosa.uranian.dial.v1", JSON.stringify({
    school: "classic", dialStyle: "folded", dialBase: 90, showPicture: false, synastryPeople: [],
    showComposite: false, showDavison: false,
  }));
  listLocal.mockResolvedValue((Object.keys(labels) as Partner[]).map(id => ({ id, name: labels[id], recordType: "chart", chart: {} })));
  getLocal.mockImplementation(async (id: Partner) => ({ recordType: "chart", chart: { kind: "astrology", params: fixture.people[id].params, result: {} } }));
  vi.stubGlobal("fetch", vi.fn(async (_url: string, init: RequestInit) => {
    const request = JSON.parse(String(init.body));
    requests.push(request);
    const person = dateToPerson[request.params.date];
    if (!person) throw new Error(`Unexpected date ${request.params.date}`);
    if (request.operation === "astro.chart") return envelope({ chart: { zodiacal: 0, objects: fixture.people[person].chart } });
    if (request.operation !== "astro.germany") throw new Error(`Unexpected operation ${request.operation}`);
    const davisonPerson = request.params.davison ? dateToPerson[String(request.params.davison.date)] : undefined;
    if (request.params.davison && davisonPerson !== "newYork" && davisonPerson !== "apia")
      throw new Error(`Unexpected Davison partner ${request.params.davison.date}`);
    const result = { midpoints: [], tnp: fixture.people[person].tnp,
      declination: { decls: {}, parallel: [], contraParallel: [] },
      ...(davisonPerson === "newYork" || davisonPerson === "apia" ? { davison: fixture.davison[davisonPerson] } : {}) };
    if (davisonPerson === "newYork" && holdNewYork) return await new Promise(resolve => held.push(() => resolve(envelope(result))));
    return envelope(result);
  }));
});
afterEach(() => { cleanup(); localStorage.clear(); vi.unstubAllGlobals(); vi.resetAllMocks(); });

function mountPanel() {
  const params = fixture.people.beijing.params;
  const natal = { params, result: { chart: { objects: fixture.people.beijing.chart } } };
  return render(<UranianDialPanel natal={natal} quant={null} params={params} loading={false} error="" />);
}

it("按选择顺序切换叠盘人时，真实盘面、组合盘及戴维森盘使用第一人的星位", async () => {
  const view = mountPanel();
  await add(labels.newYork);
  await waitFor(() => expect(hasRing(labels.newYork)).toBe(true));
  fireEvent.click(screen.getByRole("switch", { name: "组合盘" }));
  fireEvent.click(screen.getByRole("switch", { name: "戴维森" }));
  await waitFor(() => assertRing("newYork"));
  await add(labels.apia);
  await waitFor(() => { expect(hasRing(labels.apia)).toBe(true); assertRing("newYork"); });
  fireEvent.click(screen.getByRole("button", { name: "移除叠盘人纽约样本" }));
  await waitFor(() => { expect(hasRing(labels.newYork)).toBe(false); assertRing("apia"); });
  for (const name of ["组合盘", "戴维森"]) expect(screen.getByRole("switch", { name })).toHaveAttribute("aria-checked", "true");
  fireEvent.click(screen.getByRole("switch", { name: "TNP 虚星" }));
  expect([...screen.getByRole("img", { name: "量化折叠盘" }).querySelectorAll("title")]
    .some(node => node.textContent?.includes("哈迪斯"))).toBe(false);
  fireEvent.click(screen.getByRole("switch", { name: "TNP 虚星" }));
  assertRing("apia");
  fireEvent.click(screen.getByRole("switch", { name: "组合盘" }));
  expect(hasRing("组合盘")).toBe(false);
  expect(hasRing("戴维森")).toBe(true);
  fireEvent.click(screen.getByRole("switch", { name: "组合盘" }));
  assertRing("apia");
  for (const id of ["newYork", "apia"] as Partner[]) {
    const request = requests.find(entry => entry.operation === "astro.germany" && entry.params.davison?.date === fixture.people[id].params.date);
    expect(request?.params.davison).toMatchObject(fixture.people[id].params);
  }
  view.unmount();
  mountPanel();
  await waitFor(() => assertRing("apia"));
  for (const name of ["组合盘", "戴维森"]) expect(screen.getByRole("switch", { name })).toHaveAttribute("aria-checked", "true");
  fireEvent.click(screen.getByRole("button", { name: "清空叠盘人" }));
  for (const label of [labels.newYork, labels.apia, "组合盘", "戴维森"]) expect(hasRing(label)).toBe(false);
  expect(screen.getByRole("switch", { name: "组合盘" })).toHaveAttribute("aria-disabled", "true");
});

it("切换第一人后迟到的戴维森请求不能覆盖新人物的盘面", async () => {
  holdNewYork = true;
  mountPanel();
  await add(labels.newYork);
  await waitFor(() => expect(hasRing(labels.newYork)).toBe(true));
  fireEvent.click(screen.getByRole("switch", { name: "组合盘" }));
  fireEvent.click(screen.getByRole("switch", { name: "戴维森" }));
  await waitFor(() => expect(held.length).toBeGreaterThan(0));
  expect(screen.getByText("正在计算戴维森盘…")).toHaveAttribute("role", "status");
  expect(hasRing("戴维森")).toBe(false);
  await add(labels.apia);
  fireEvent.click(screen.getByRole("button", { name: "移除叠盘人纽约样本" }));
  await waitFor(() => assertRing("apia"));
  await act(async () => { held.forEach(finish => finish()); });
  assertRing("apia");
  expect(hasRing(labels.newYork)).toBe(false);
  expect(screen.queryByText(/戴维森计算失败/)).not.toBeInTheDocument();
});
