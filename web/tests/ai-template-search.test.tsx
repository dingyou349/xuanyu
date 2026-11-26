import { openAiSettingsTab } from "./helpers/aiWorkspaceNavigation";
import { beforeEach, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { AIPanel } from "../src/AIPanel";
import { DEFAULT_ADVANCED_SETTINGS, saveBundles, saveTemplates } from "../src/ai/aiWorkspaceStore";

beforeEach(() => { localStorage.clear(); sessionStorage.clear(); });

it("searches templates and bundles without changing their saved content", async () => {
  saveTemplates([{ id: "template", name: "命理模板", content: "分析财运 {{user_prompt}}", createdAt: 1, updatedAt: 1 }]);
  saveBundles([{ id: "bundle", name: "紫微组合", materialIds: [], templateId: null,
    techniqueKeys: [], mode: "platform", systemPrompt: "按古典口径", settings: DEFAULT_ADVANCED_SETTINGS, createdAt: 1 }]);
  render(<AIPanel session={null} currentChart={null} />);
  await openAiSettingsTab(/模版/);
  fireEvent.change(screen.getByRole("searchbox", { name: "搜索模版与组合" }), { target: { value: "财运" } });
  expect(screen.getByText("命理模板")).toBeVisible();
  expect(screen.queryByText("紫微组合")).toBeNull();
  fireEvent.change(screen.getByRole("searchbox", { name: "搜索模版与组合" }), { target: { value: "古典" } });
  expect(screen.queryByText("命理模板")).toBeNull();
  expect(screen.getByText("紫微组合")).toBeVisible();
  fireEvent.change(screen.getByRole("searchbox", { name: "搜索模版与组合" }), { target: { value: "" } });
  expect(screen.getByText("命理模板")).toBeVisible();
  expect(screen.getByText("紫微组合")).toBeVisible();
});
