import { useState } from "react";
import { beforeEach, expect, it } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { AiMaterialsPanel } from "../src/ai/AiMaterialsPanel";
import {
  DEFAULT_ADVANCED_SETTINGS,
  loadMaterials,
  saveBundles,
  saveMaterials,
  type AiLocalMaterial,
} from "../src/ai/aiWorkspaceStore";

const initialMaterials: AiLocalMaterial[] = [
  { id: "new", name: "最新资料", content: "相同正文", folderId: null, enabled: true, createdAt: 3, updatedAt: 3 },
  { id: "referenced", name: "组合引用", content: "相同正文", folderId: null, enabled: false, createdAt: 2, updatedAt: 2 },
  { id: "old", name: "更早副本", content: "相同正文", folderId: null, enabled: false, createdAt: 1, updatedAt: 1 },
  { id: "different", name: "不同资料", content: "不相同的正文", folderId: null, enabled: false, createdAt: 1, updatedAt: 1 },
];

function saveBundle(materialIds: string[]) {
  expect(saveBundles([{
    id: "bundle", name: "已保存组合", materialIds, templateId: null,
    techniqueKeys: [], mode: "platform", systemPrompt: "", settings: DEFAULT_ADVANCED_SETTINGS,
    createdAt: 10,
  }])).toBe(true);
}

function Harness() {
  const [materials, setMaterials] = useState(initialMaterials);
  return <AiMaterialsPanel materials={materials} folders={[]} onChangeMaterials={(next) => { saveMaterials(next); setMaterials(next); }} onChangeFolders={() => {}} />;
}

beforeEach(() => {
  localStorage.clear();
  expect(saveMaterials(initialMaterials)).toBe(true);
});

it("资料启用状态可通过关联标签切换并保存", () => {
  render(<Harness />);
  const checkbox = screen.getByRole("checkbox", { name: "启用资料 最新资料" });
  expect(checkbox).toBeChecked();
  const label = checkbox.closest("label");
  expect(label).not.toBeNull();
  fireEvent.click(within(label!).getByText("已启用"));
  expect(checkbox).not.toBeChecked();
  expect(loadMaterials().find(material => material.id === "new")?.enabled).toBe(false);
  expect(screen.getByRole("checkbox", { name: "启用资料 组合引用" })).not.toBeChecked();
});

it("去重需要确认，并保留被已保存组合引用的副本", () => {
  saveBundle(["referenced"]);
  render(<Harness />);

  fireEvent.click(screen.getByRole("button", { name: "去重" }));
  expect(screen.getByText(/将删除 1 份/)).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "取消去重" }));
  expect(screen.getByText("更早副本")).toBeVisible();

  fireEvent.click(screen.getByRole("button", { name: "去重" }));
  fireEvent.click(screen.getByRole("button", { name: "确认删除重复资料" }));
  expect(screen.queryByText("更早副本")).toBeNull();
  expect(screen.getByText("最新资料")).toBeVisible();
  expect(screen.getByText("组合引用")).toBeVisible();
  expect(screen.getByText("不同资料")).toBeVisible();
});

it("确认前组合引用发生变化时重新检查，不删除新引用的资料", () => {
  render(<Harness />);
  fireEvent.click(screen.getByRole("button", { name: "去重" }));
  expect(screen.getByText(/将删除 2 份/)).toBeVisible();

  saveBundle(["old"]);
  fireEvent.click(screen.getByRole("button", { name: "确认删除重复资料" }));
  expect(screen.getByText("更早副本")).toBeVisible();
  expect(screen.getByText("组合引用")).toBeVisible();
  expect(screen.getByText(/资料或组合已变化/)).toBeVisible();
});

it("另一窗口修改资料后，不用过期页面的内容覆盖本机资料", () => {
  render(<Harness />);
  fireEvent.click(screen.getByRole("button", { name: "去重" }));
  expect(screen.getByText(/将删除 2 份/)).toBeVisible();

  expect(saveMaterials([...initialMaterials, {
    id: "other-window", name: "另一窗口的新资料", content: "新内容", folderId: null,
    enabled: false, createdAt: 5, updatedAt: 5,
  }])).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: "确认删除重复资料" }));
  expect(screen.getByText("更早副本")).toBeVisible();
  expect(screen.getByText(/资料或组合已变化/)).toBeVisible();
});
