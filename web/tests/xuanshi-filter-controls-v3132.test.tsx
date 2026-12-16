import React from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import * as dataService from "../src/xuanshi/dataService";
import { XuanShiCelestial } from "../src/xuanshi/XuanShiCelestial";
import { XuanShiMicro } from "../src/xuanshi/XuanShiMicro";
import XuanShiStories from "../src/xuanshi/XuanShiStories";
import { chooseSelectOption } from "./helpers/select";

vi.mock("../src/xuanshi/dataService", async (original) => ({
  ...await original<typeof import("../src/xuanshi/dataService")>(),
  fetchCelestial: vi.fn(), fetchMicrochronology: vi.fn(),
  fetchDecadeOmens: vi.fn(), fetchStories: vi.fn(),
}));

const summary = {
  total: 4, with_year: 4, has_crosswalk: 1, in_chapter: 0,
  by_dynasty: [["唐", 3]], by_omen: [["流星", 2]],
  by_history: [["宋史", 2]], by_source: [["微年表", 2]],
};

beforeEach(() => {
  localStorage.clear();
  vi.mocked(dataService.fetchCelestial).mockResolvedValue({ events: [], total: 0, pages: 0, global_summary: summary } as any);
  vi.mocked(dataService.fetchDecadeOmens).mockResolvedValue({ decades: [] } as any);
  vi.mocked(dataService.fetchMicrochronology).mockResolvedValue({ events: [], summary: { ...summary, by_decade: [] } } as any);
  vi.mocked(dataService.fetchStories).mockResolvedValue({ items: [{ dynasty: "唐", slug: "a", title: "样本" }] } as any);
});
afterEach(() => { cleanup(); vi.clearAllMocks(); });

it("星象筛选控件保留真实值，并将组合筛选和清空传给查询", async () => {
  const persist = vi.fn();
  render(<XuanShiCelestial onPersist={persist} />);
  await waitFor(() => expect(screen.getByRole("combobox", { name: "星象朝代" })).toHaveTextContent("全部朝代"));
  chooseSelectOption("星象朝代", "唐 (3)");
  chooseSelectOption("星象天象类", "流星 (2)");
  fireEvent.click(screen.getByRole("button", { name: /更多筛选/ }));
  chooseSelectOption("星象同日近日", "仅 ✓ 有交叉");
  await waitFor(() => expect(dataService.fetchCelestial).toHaveBeenLastCalledWith(expect.objectContaining({
    dynasty: "唐", omen: "流星", has_crosswalk: "1", page: 1,
  })));
  expect(persist).toHaveBeenLastCalledWith("celestial", expect.objectContaining({ dynasty: "唐", omen: "流星", crosswalk: "1" }));
  fireEvent.click(screen.getByRole("button", { name: "清空筛选" }));
  await waitFor(() => expect(dataService.fetchCelestial).toHaveBeenLastCalledWith(expect.objectContaining({
    dynasty: undefined, omen: undefined, has_crosswalk: undefined,
  })));
});

it("星象年份输入防抖后查询最新起止年，清空仅年份筛选也会重新查询", async () => {
  render(<XuanShiCelestial />);
  await waitFor(() => expect(dataService.fetchCelestial).toHaveBeenCalled());
  fireEvent.click(screen.getByRole("button", { name: /更多筛选/ }));
  fireEvent.change(screen.getByPlaceholderText("起年"), { target: { value: "1050" } });
  fireEvent.change(screen.getByPlaceholderText("终年"), { target: { value: "1060" } });
  await waitFor(() => expect(dataService.fetchCelestial).toHaveBeenLastCalledWith(expect.objectContaining({ year_from: 1050, year_to: 1060 })), { timeout: 2500 });
  fireEvent.click(screen.getByRole("button", { name: "清空筛选" }));
  await waitFor(() => expect(dataService.fetchCelestial).toHaveBeenLastCalledWith(expect.objectContaining({ year_from: undefined, year_to: undefined })), { timeout: 2500 });
});

it("微年表和故事专题选择后查询对应史书和朝代", async () => {
  const persistMicro = vi.fn();
  const view = render(<XuanShiMicro onPersist={persistMicro} />);
  await waitFor(() => expect(dataService.fetchMicrochronology).toHaveBeenCalled());
  chooseSelectOption("微年表史书", "《宋史》（2）");
  await waitFor(() => expect(dataService.fetchMicrochronology).toHaveBeenLastCalledWith(expect.objectContaining({ history: "宋史" })));
  expect(persistMicro).toHaveBeenLastCalledWith("micro", expect.objectContaining({ history: "宋史" }));
  view.unmount();
  const persistStories = vi.fn();
  render(<XuanShiStories onPersist={persistStories} />);
  await waitFor(() => expect(dataService.fetchStories).toHaveBeenCalled());
  fireEvent.click(within(screen.getByRole("group", { name: "故事朝代" })).getByRole("button", { name: "唐" }));
  await waitFor(() => expect(dataService.fetchStories).toHaveBeenLastCalledWith(expect.objectContaining({ dynasty: "唐", status: "published" })));
  expect(persistStories).toHaveBeenLastCalledWith("stories", expect.objectContaining({ dynasty: "唐" }));
});
