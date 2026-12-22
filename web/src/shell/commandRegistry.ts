// Single-source command registry shared by Command Palette, Keyboard Shortcuts, and AI page tools.

export const COMMAND_GROUP_ORDER = [
  "当前页",
  "前往",
  "命盘与事盘",
  "界面",
  "导出",
  "设置",
  "帮助",
] as const;

export type CommandGroup = (typeof COMMAND_GROUP_ORDER)[number];
export type CommandAgentKind = "ui" | "write" | "user";

export interface RegisteredCommand {
  id: string;
  title: string;
  group: CommandGroup;
  keywords?: string;
  hint?: string;
  keys?: string;
  disabled?: boolean;
  disabledReason?: string;
  overDialog?: boolean;
  hidden?: boolean;
  agent: CommandAgentKind;
  run: () => void | { ok: boolean; message?: string };
}

export interface NormalizedCommand extends RegisteredCommand {
  keywords: string;
  disabled: boolean;
}

export interface RunCommandResult {
  ok: boolean;
  reason?: "not-found" | "disabled" | "failed";
  message?: string;
  command?: NormalizedCommand;
}

export const COMMANDS_CHANGED_EVENT = "xuanyu:commands-changed";

type CommandProvider = () => RegisteredCommand[];
const providers = new Map<unknown, CommandProvider>();

function notifyChanged(): void {
  if (typeof window === "undefined") return;
  try {
    window.dispatchEvent(new CustomEvent(COMMANDS_CHANGED_EVENT));
  } catch {
    /* ignore */
  }
}

export function registerCommands(
  owner: unknown,
  source: RegisteredCommand[] | CommandProvider,
): () => void {
  const fn: CommandProvider = typeof source === "function" ? source : () => source;
  providers.set(owner, fn);
  notifyChanged();
  return () => {
    if (providers.get(owner) === fn) {
      providers.delete(owner);
      notifyChanged();
    }
  };
}

function normalize(raw: RegisteredCommand | null | undefined): NormalizedCommand | null {
  if (!raw || !raw.id || !raw.title || typeof raw.run !== "function") return null;
  const group: CommandGroup = COMMAND_GROUP_ORDER.includes(raw.group) ? raw.group : "界面";
  const agent: CommandAgentKind =
    raw.agent === "ui" || raw.agent === "write" || raw.agent === "user" ? raw.agent : "user";
  return {
    ...raw,
    id: String(raw.id),
    title: String(raw.title),
    group,
    keywords: String(raw.keywords ?? ""),
    agent,
    disabled: Boolean(raw.disabled),
  };
}

export function listCommands(): NormalizedCommand[] {
  const seen = new Set<string>();
  const collected: NormalizedCommand[] = [];
  providers.forEach((provider) => {
    let items: RegisteredCommand[] = [];
    try {
      items = provider() ?? [];
    } catch {
      items = [];
    }
    if (!Array.isArray(items)) return;
    for (const raw of items) {
      const cmd = normalize(raw);
      if (!cmd || seen.has(cmd.id)) continue;
      seen.add(cmd.id);
      collected.push(cmd);
    }
  });
  const rank = (cmd: NormalizedCommand) => COMMAND_GROUP_ORDER.indexOf(cmd.group);
  return collected
    .map((cmd, order) => ({ cmd, order }))
    .sort((a, b) => rank(a.cmd) - rank(b.cmd) || a.order - b.order)
    .map((entry) => entry.cmd);
}

export function findCommand(id: string): NormalizedCommand | null {
  const target = String(id);
  return listCommands().find((cmd) => cmd.id === target) ?? null;
}

export function runCommand(id: string): RunCommandResult {
  const cmd = findCommand(id);
  if (!cmd) return { ok: false, reason: "not-found" };
  if (cmd.disabled) return { ok: false, reason: "disabled", command: cmd };
  try {
    const res = cmd.run();
    if (res && typeof res === "object" && res.ok === false) {
      return { ok: false, reason: "failed", message: res.message, command: cmd };
    }
    return { ok: true, command: cmd };
  } catch (error) {
    return {
      ok: false,
      reason: "failed",
      message: error instanceof Error ? error.message : String(error),
      command: cmd,
    };
  }
}

export function __resetCommandsForTests(): void {
  providers.clear();
}
