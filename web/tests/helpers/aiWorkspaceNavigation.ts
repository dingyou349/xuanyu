import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { expect } from "vitest";

const SETTINGS_DIALOG_NAME = /模型接入与灵枢设置|AI 设置/;

function resolveTabTarget(name: string | RegExp): string | RegExp {
  if (name instanceof RegExp) {
    if (name.test("模型") || name.test("服务")) return /模型与额度/;
    if (name.test("进阶") || name.test("思考") || name.test("路由")) return /思考与路由/;
    if (name.test("资料") || name.test("记忆")) return /资料与记忆/;
    if (name.test("模版") || name.test("口径")) return /口径与模版/;
    return name;
  }
  if (/^(模型|服务|模型与服务|模型与接口|模型与额度)$/.test(name)) return /模型与额度/;
  if (/^(进阶|思考|路由|思考与路由)$/.test(name)) return /思考与路由/;
  if (/^(资料|记忆|资料与记忆)$/.test(name)) return /资料与记忆/;
  if (/^(模版|口径|口径与模版)$/.test(name)) return /口径与模版/;
  return name;
}

export async function openAiSettingsDialog() {
  let dialog = screen.queryByRole("dialog", { name: SETTINGS_DIALOG_NAME });
  if (!dialog) {
    const btn =
      screen.queryByRole("button", { name: "模型与设置" }) ||
      screen.queryByRole("button", { name: "打开 AI 设置" }) ||
      screen.queryByRole("button", { name: "连接模型" });
    if (btn) {
      fireEvent.click(btn);
    } else {
      fireEvent.click(await screen.findByRole("button", { name: "更多问策操作" }));
      const actions = await screen.findByRole("dialog", { name: "问策操作" });
      fireEvent.click(within(actions).getByRole("button", { name: "AI 设置" }));
    }
    dialog = await screen.findByRole("dialog", { name: SETTINGS_DIALOG_NAME });
  }
  return dialog;
}

export async function openAiSettingsTab(name: string | RegExp) {
  const dialog = await openAiSettingsDialog();
  const tabs = within(dialog).getByRole("tablist", { name: /灵枢设置分类|AI 设置分类/ });
  const direct = within(tabs).queryByRole("tab", { name });
  const tab = direct ?? within(tabs).getByRole("tab", { name: resolveTabTarget(name) });
  fireEvent.pointerDown(tab, { pointerType: "mouse" });
  fireEvent.click(tab);
  return dialog;
}

export async function closeAiSettings() {
  const dialog = screen.getByRole("dialog", { name: SETTINGS_DIALOG_NAME });
  fireEvent.click(within(dialog).getByRole("button", { name: "关闭" }));
  await waitFor(() => expect(screen.queryByRole("dialog", { name: SETTINGS_DIALOG_NAME })).toBeNull());
}

export function openAiContextPreview() {
  const preview = screen.getByTestId("ai-send-context-preview");
  const toggle = within(preview).getByRole("button", { name: /^(发送详情|详情|收起详情)$/ });
  if (toggle.getAttribute("aria-expanded") !== "true") fireEvent.click(toggle);
  expect(toggle).toHaveAttribute("aria-expanded", "true");
  return screen.getByTestId("ai-send-system-preview");
}

export async function openAiTaskCenter() {
  const settings = await openAiSettingsDialog();
  const tabs = within(settings).getByRole("tablist");
  const modelTab = within(tabs).queryByRole("tab", { name: /模型与额度/ });
  if (modelTab) {
    fireEvent.pointerDown(modelTab, { pointerType: "mouse" });
    fireEvent.click(modelTab);
  }
  fireEvent.click(within(settings).getByRole("button", { name: /^任务中心/ }));
  return screen.findByRole("dialog", { name: "任务中心" });
}

export async function openAiHistory() {
  let dialog = screen.queryByRole("dialog", { name: "对话历史" });
  if (!dialog) {
    const btn =
      screen.queryByRole("button", { name: "历史卷宗" }) ??
      screen.getByRole("button", { name: "打开对话历史" });
    fireEvent.click(btn);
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
  const trigger =
    screen.queryByRole("button", { name: /术数合参策略|自动合参|固定 \d+ 项/ }) ??
    (await screen.findByRole("button", { name: /^关联设置/ }));
  fireEvent.click(trigger);
  const more =
    (await screen.findByRole("button", { name: "更多技法与任务设置" }).catch(() => null)) ??
    screen.queryByRole("button", { name: "更多技法与任务设置" });
  if (more) {
    fireEvent.click(more);
  }
  const dialog = await screen.findByRole("dialog", { name: "技法与排盘设置" });
  const toggle = within(dialog).getByRole("button", { name: "选择技法详情与扩展选项" });
  if (expand && toggle.getAttribute("aria-expanded") !== "true") fireEvent.click(toggle);
  return dialog;
}

export async function closeAiTechniqueDetails() {
  const techDialog = screen.queryByRole("dialog", { name: "技法与排盘设置" });
  if (techDialog) {
    fireEvent.click(within(techDialog).getByRole("button", { name: "完成" }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "技法与排盘设置" })).toBeNull());
  }
}
