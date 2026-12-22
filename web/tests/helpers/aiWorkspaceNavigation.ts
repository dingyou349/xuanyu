import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { expect } from "vitest";

const SETTINGS_DIALOG_NAME = /^(设置|全局设置)$|模型接入与灵枢设置|AI 设置/;

function resolveTabTarget(name: string | RegExp): string | RegExp {
  if (name instanceof RegExp) {
    if (name.test("模型") || name.test("服务") || name.test("进阶") || name.test("思考") || name.test("路由")) {
      return /模型与推演|模型与额度/;
    }
    if (name.test("记忆") || name.test("个性") || name.test("模版") || name.test("口径")) {
      return /个性化|口径与模版/;
    }
    if (name.test("资料") || name.test("数据")) return /资料与数据|资料与记忆/;
    return name;
  }
  if (/^(模型|服务|模型与服务|模型与接口|模型与额度|模型与推演|进阶|思考|路由|思考与路由)$/.test(name)) {
    return /模型与推演|模型与额度/;
  }
  if (/^(记忆|个性|个性化|模版|口径|口径与模版)$/.test(name)) return /个性化|口径与模版/;
  if (/^(资料|数据|资料与数据|资料与记忆)$/.test(name)) return /资料与数据|资料与记忆/;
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
  const modelTab = within(tabs).queryByRole("tab", { name: /模型与推演|模型与额度/ });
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

export type AiTechniqueDialogTab = "select" | "source" | "preview";

export function openAiTechniqueTab(dialog: HTMLElement, tab: AiTechniqueDialogTab) {
  const label = tab === "select" ? /^选技法/ : tab === "source" ? /^盘面与合盘/ : /^资料与预览/;
  const tablist = within(dialog).getByRole("tablist", { name: "合参设置分区" });
  const btn = within(tablist).getByRole("tab", { name: label });
  if (btn.getAttribute("aria-selected") !== "true") {
    fireEvent.pointerDown(btn, { pointerType: "mouse" });
    fireEvent.click(btn);
  }
  return dialog;
}

export async function openAiTechniqueDetails(expand = true, tab: AiTechniqueDialogTab = "select") {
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
  if (tab === "select") {
    const toggle = within(dialog).getByRole("button", { name: "选择技法详情与扩展选项" });
    if (expand && toggle.getAttribute("aria-expanded") !== "true") fireEvent.click(toggle);
  } else {
    openAiTechniqueTab(dialog, tab);
  }
  return dialog;
}

export async function closeAiTechniqueDetails() {
  const techDialog = screen.queryByRole("dialog", { name: "技法与排盘设置" });
  if (techDialog) {
    fireEvent.click(within(techDialog).getByRole("button", { name: "完成" }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "技法与排盘设置" })).toBeNull());
  }
}
