import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { expect } from "vitest";

export async function openAiSettingsTab(name: string | RegExp) {
  let dialog = screen.queryByRole("dialog", { name: "AI 设置" });
  if (!dialog) {
    fireEvent.click(await screen.findByRole("button", { name: "打开 AI 设置" }));
    dialog = await screen.findByRole("dialog", { name: "AI 设置" });
  }
  const tabs = within(dialog).getByRole("tablist", { name: "AI 设置分类" });
  fireEvent.click(within(tabs).getByRole("tab", { name }));
  return dialog;
}

export async function closeAiSettings() {
  const dialog = screen.getByRole("dialog", { name: "AI 设置" });
  fireEvent.click(within(dialog).getByRole("button", { name: "关闭" }));
  await waitFor(() => expect(screen.queryByRole("dialog", { name: "AI 设置" })).toBeNull());
}

export function openAiContextPreview() {
  const preview = screen.getByTestId("ai-send-context-preview");
  const toggle = within(preview).getByRole("button", { name: /^(发送详情|详情|收起详情)$/ });
  if (toggle.getAttribute("aria-expanded") !== "true") fireEvent.click(toggle);
  expect(toggle).toHaveAttribute("aria-expanded", "true");
  return screen.getByTestId("ai-send-system-preview");
}

export async function openAiTaskCenter() {
  fireEvent.click(screen.getByRole("button", { name: "更多问策操作" }));
  const actions = await screen.findByRole("dialog", { name: "问策操作" });
  fireEvent.click(within(actions).getByRole("button", { name: /^任务中心/ }));
  return screen.findByRole("dialog", { name: "任务中心" });
}

export async function openAiHistory() {
  let dialog = screen.queryByRole("dialog", { name: "对话历史" });
  if (!dialog) {
    fireEvent.click(screen.getByRole("button", { name: "打开对话历史" }));
    dialog = await screen.findByRole("dialog", { name: "对话历史" });
  }
  return dialog;
}

export async function closeAiHistory() {
  const dialog = screen.getByRole("dialog", { name: "对话历史" });
  fireEvent.click(within(dialog).getByRole("button", { name: "关闭对话历史" }));
  await waitFor(() => expect(screen.queryByRole("dialog", { name: "对话历史" })).toBeNull());
}

export async function openAiTechniqueDetails(expand = true) {
  fireEvent.click(await screen.findByRole("button", { name: /^挂载设置/ }));
  const mount = await screen.findByRole("dialog", { name: "挂载设置" });
  fireEvent.click(within(mount).getByRole("button", { name: "更多技法与任务设置" }));
  const dialog = await screen.findByRole("dialog", { name: "技法与排盘设置" });
  const toggle = within(dialog).getByRole("button", { name: "选择技法详情与扩展选项" });
  if (expand && toggle.getAttribute("aria-expanded") !== "true") fireEvent.click(toggle);
  return dialog;
}

export async function closeAiTechniqueDetails() {
  const dialog = screen.getByRole("dialog", { name: "技法与排盘设置" });
  fireEvent.click(within(dialog).getByRole("button", { name: "完成" }));
  await waitFor(() => expect(screen.queryByRole("dialog", { name: "技法与排盘设置" })).toBeNull());
}
