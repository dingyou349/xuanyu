// Tiered-approval AI in-page control tools (list_commands, run_command, list_page_controls, operate_page_control).
// - Respects user preference "AI 照话操作当前页" (isAiPageControlEnabled).
// - Read-only discovery (list_commands, list_page_controls) and read-only navigation/view commands (agent === "ui") execute automatically.
// - Mutating controls or write commands pause via PiTool.authorize (authorizationScope: "local") showing target control + before -> after preview.
// - Destructive/sensitive/auth/export/payment controls are strictly denied before authorization.

import { matchesUserQuery } from "../../locale/scriptMode.js";
import { findCommand, listCommands, runCommand, type CommandGroup } from "../../shell/commandRegistry";
import type { PiTool } from "../piAgentRuntime";
import { boundedJson, enumSchema, objectSchema, textSchema } from "../readOnlyToolHelpers";
import { isAiPageControlEnabled } from "./pageControlPrefs";
import {
  operateControl,
  previewControl,
  resolveControlRoots,
  scanControls,
  type PageControlKind,
} from "./pageControlRegistry";

const CONTROL_KINDS: readonly PageControlKind[] = [
  "button",
  "tab",
  "radio",
  "checkbox",
  "switch",
  "select",
  "text",
  "menuitem",
  "option",
  "link",
  "expand",
];

const COMMAND_GROUPS: readonly CommandGroup[] = [
  "当前页",
  "前往",
  "命盘与事盘",
  "界面",
  "导出",
  "设置",
  "帮助",
];

const DISABLED_ERROR = "你已在设置中关闭「AI 照话操作当前页」，如需由 AI 代为操作页面，请先在设置 → 个性化中开启。";
const NO_DOM_ERROR = "当前环境没有可交互页面。";

function ensureEnabled(): void {
  if (!isAiPageControlEnabled()) throw new Error(DISABLED_ERROR);
  if (typeof document === "undefined") throw new Error(NO_DOM_ERROR);
}

function asRecord(args: unknown): Record<string, unknown> {
  if (!args || typeof args !== "object" || Array.isArray(args)) return {};
  return args as Record<string, unknown>;
}

function optionalString(value: unknown, maxLen: number): string | undefined {
  if (value === undefined || value === null || value === "") return undefined;
  if (typeof value !== "string") throw new Error("参数必须为文本。");
  if (value.length > maxLen) throw new Error(`参数长度不能超过 ${maxLen} 字。`);
  return value;
}

export function formatPageControlApprovalPreview(
  title: string,
  target: string,
  before: string,
  after: string,
): string {
  const lines = [title, `目标控件：${target}`];
  if (before && after) lines.push(`变更预览：${before} → ${after}`);
  else if (after) lines.push(`执行动作：${after}`);
  return lines.join("\n");
}

export function createV317PageControlTools(): PiTool[] {
  if (!isAiPageControlEnabled()) return [];

  const listCommandsTool: PiTool = {
    name: "list_commands",
    label: "查看可用页面命令",
    description:
      "列出当前软件可执行的全部命令（前往技法页、当前页视图动作、主题外观、设置与帮助），包含命令编号与权限级别（ui 可直接执行，write 需经你确认，user 仅限你本人操作）。",
    parameters: objectSchema({
      query: { ...textSchema(40), description: "按名称或关键词筛选" },
      group: { ...enumSchema(...COMMAND_GROUPS), description: "按分组筛选" },
    }),
    async prepare(args) {
      ensureEnabled();
      const input = asRecord(args);
      const query = optionalString(input.query, 40)?.trim() ?? "";
      const group = optionalString(input.group, 20) as CommandGroup | undefined;
      const rows = listCommands().filter(
        (cmd) =>
          (!group || cmd.group === group) &&
          (!query || matchesUserQuery(`${cmd.title} ${cmd.keywords} ${cmd.hint ?? ""} ${cmd.id}`, query)),
      );
      const commands = rows.map((cmd) => ({
        id: cmd.id,
        title: cmd.title,
        group: cmd.group,
        ...(cmd.hint ? { in: cmd.hint } : {}),
        ...(cmd.keys ? { shortcut: cmd.keys } : {}),
        by: cmd.agent,
        ...(cmd.disabled ? { disabled: true, why: cmd.disabledReason ?? "" } : {}),
      }));
      return {
        content: boundedJson({
          route: typeof window !== "undefined" ? `${window.location.pathname}${window.location.search}` || "/home" : "",
          commands,
          total: commands.length,
        }),
      };
    },
  };

  const runCommandTool: PiTool = {
    name: "run_command",
    label: "执行页面只读命令",
    description:
      "执行一条仅切换导航或显示状态的只读命令（by 为 ui），例如切换技法页、切换昼夜外观、打开手册或快捷键速查；不修改任何数据。",
    parameters: objectSchema(
      {
        command: { ...textSchema(80, 1), description: "命令编号（取自 list_commands 中 by 为 ui 的项）" },
      },
      ["command"],
    ),
    async prepare(args) {
      ensureEnabled();
      const input = asRecord(args);
      const id = optionalString(input.command, 80);
      if (!id) throw new Error("请提供要执行的命令编号。");
      const cmd = findCommand(id);
      if (!cmd) throw new Error(`未找到命令 ${id}，请先调用 list_commands 查看当前可用命令。`);
      if (cmd.agent === "user") throw new Error(`「${cmd.title}」仅限你本人操作。`);
      if (cmd.agent === "write") {
        throw new Error(`「${cmd.title}」会改动当前盘面或数据，请改用 operate_page_control（command: "${cmd.id}"）由你确认后执行。`);
      }
      const roots = resolveControlRoots();
      if (roots.area === "dialog" && !cmd.overDialog) {
        throw new Error(`当前有窗口「${roots.top ? roots.top.getAttribute("aria-label") || "弹窗" : "弹窗"}」打开，请先关闭后再切页。`);
      }
      const res = runCommand(cmd.id);
      if (!res.ok) {
        throw new Error(
          res.reason === "disabled"
            ? `「${cmd.title}」当前不可用：${cmd.disabledReason ?? "暂未就绪"}`
            : `「${cmd.title}」未能执行：${res.message ?? "请稍后重试"}`,
        );
      }
      return {
        label: `执行「${cmd.title}」`,
        content: boundedJson({
          ok: true,
          command: cmd.id,
          title: cmd.title,
          route: typeof window !== "undefined" ? `${window.location.pathname}${window.location.search}` || "/home" : "",
        }),
      };
    },
  };

  const listPageControlsTool: PiTool = {
    name: "list_page_controls",
    label: "扫描当前页可操作控件",
    description:
      "列出当前工作台（含首页右侧实时盘面与独立技法页）中可见的交互控件（按钮、页签、单选、开关、选择器、输入框）及其当前状态与编号。标有 blocked 的控件仅限你本人操作。",
    parameters: objectSchema({
      query: { ...textSchema(40), description: "按控件名称筛选" },
      kind: { ...enumSchema(...CONTROL_KINDS), description: "按控件类型筛选" },
    }),
    async prepare(args) {
      ensureEnabled();
      const input = asRecord(args);
      const query = optionalString(input.query, 40);
      const kind = optionalString(input.kind, 20) as PageControlKind | undefined;
      const result = scanControls({ query, kind });
      return {
        content: boundedJson({
          route: typeof window !== "undefined" ? `${window.location.pathname}${window.location.search}` || "/home" : "",
          ...result,
        }),
      };
    },
  };

  const operatePageControlTool: PiTool = {
    name: "operate_page_control",
    label: "操作当前页控件",
    description:
      "在获得你的确认后操作当前页的一个控件（ref 取自 list_page_controls）或执行一条会改动当前盘面/状态的命令（command 取自 list_commands 中 by 为 write 的项）。删除、清空、重置、导出、付款、授权类控件一律禁止。",
    authorizationScope: "local",
    parameters: objectSchema({
      ref: { ...textSchema(24), description: "控件编号（如 s1c3，与 command 二选一）" },
      value: { ...textSchema(2000), description: "目标值：选择器填选项文字，输入框填文本，开关/勾选填 true 或 false" },
      command: { ...textSchema(80), description: "写入类命令编号（与 ref 二选一）" },
    }),
    authorize(args) {
      ensureEnabled();
      const input = asRecord(args);
      const ref = optionalString(input.ref, 24);
      const commandId = optionalString(input.command, 80);
      const value = optionalString(input.value, 2000);
      if (Boolean(ref) === Boolean(commandId)) {
        throw new Error("ref 与 command 必须且只能提供一个。");
      }
      if (ref) {
        const preview = previewControl(ref, value);
        if (preview.reject) throw new Error(preview.reject.message);
        return formatPageControlApprovalPreview(
          preview.title,
          preview.controlName,
          preview.before,
          preview.after,
        );
      }
      const cmd = findCommand(commandId ?? "");
      if (!cmd) throw new Error(`未找到命令 ${commandId}。`);
      if (cmd.agent === "user") throw new Error(`「${cmd.title}」仅限你本人操作。`);
      return formatPageControlApprovalPreview(`执行「${cmd.title}」`, cmd.title, "", "执行命令");
    },
    async prepare(args) {
      ensureEnabled();
      const input = asRecord(args);
      const ref = optionalString(input.ref, 24);
      const commandId = optionalString(input.command, 80);
      const value = optionalString(input.value, 2000);
      if (Boolean(ref) === Boolean(commandId)) {
        throw new Error("ref 与 command 必须且只能提供一个。");
      }
      if (commandId) {
        const cmd = findCommand(commandId);
        if (!cmd) throw new Error(`未找到命令 ${commandId}。`);
        if (cmd.agent === "user") throw new Error(`「${cmd.title}」仅限你本人操作。`);
        const res = runCommand(cmd.id);
        if (!res.ok) throw new Error(res.message ?? `「${cmd.title}」未能执行。`);
        return {
          label: `执行「${cmd.title}」`,
          content: boundedJson({ ok: true, command: cmd.id, title: cmd.title }),
        };
      }
      const res = await operateControl(ref ?? "", value);
      if (!res.ok) throw new Error(res.message ?? "未能操作该控件。");
      return {
        label: `操作「${res.data?.name ?? ref}」`,
        content: boundedJson({
          ok: true,
          ...res.data,
          route: typeof window !== "undefined" ? `${window.location.pathname}${window.location.search}` || "/home" : "",
        }),
      };
    },
  };

  return [listCommandsTool, runCommandTool, listPageControlsTool, operatePageControlTool];
}
