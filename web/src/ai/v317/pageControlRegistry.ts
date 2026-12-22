// Safe, accessible DOM control scanner and executor for AI in-page operations.
// Works seamlessly on #home embedded right-hand stage AND standalone technique studios.
// Destructive, sensitive, auth, payment, export, and confirmation controls are strictly excluded.

import { matchesUserQuery, readOriginalText } from "../../locale/scriptMode.js";

export type PageControlKind =
  | "button"
  | "tab"
  | "radio"
  | "checkbox"
  | "switch"
  | "select"
  | "text"
  | "menuitem"
  | "option"
  | "link"
  | "expand";

export interface PageControlState {
  checked?: boolean;
  selected?: boolean;
  pressed?: boolean;
  expanded?: boolean;
  value?: string;
}

export interface PageControlDescriptor {
  ref: string;
  kind: PageControlKind;
  name: string;
  checked?: boolean;
  selected?: boolean;
  pressed?: boolean;
  expanded?: boolean;
  value?: string;
  disabled?: boolean;
  blocked?: string;
}

export interface PageControlPreview {
  title: string;
  controlName: string;
  kind: string;
  before: string;
  after: string;
  reject?: { code: string; message: string };
}

export interface PageControlScanResult {
  area: "page" | "dialog";
  title: string;
  controls: PageControlDescriptor[];
  total: number;
  userOnly?: boolean;
}

export interface PageControlOperationResult {
  ok: boolean;
  code?: string;
  message?: string;
  data?: {
    name: string;
    kind: PageControlKind;
    before: PageControlState;
    after: PageControlState | null;
    gone: boolean;
    dialog: string | null;
  };
}

export const DENY_NAME_RE =
  /删|清空|清除|清理|移除|移出|移入回收站|回收站|彻底|恢复|还原|重置|复位|覆盖|替换|撤销|撤回|归档|放弃|丢弃|合并|注销|退出登录|断开|密钥|令牌|口令|密码|授权|允许|批准|采纳|放行|信任|同意|安装|更新|升级|导入|导出|备份|下载|上传|找回|放回|并回|并入|卸掉|卸载|解除|采信|拿掉|丢掉|以本机为准|购买|付款|支付|充值|打印|\b(delete|remove|clear|erase|reset|restore|revert|overwrite|replace|undo|archive|discard|merge|sign out|log ?out|api key|token|password|authori[sz]e|allow|approve|accept|trust|install|update|upgrade|import|export|back ?up|download|upload|buy|pay|print)\b/i;

const EXPORT_NAME_RE = /\b(PNG|JPG|SVG|PDF|CSV|JSON|TXT|ZIP|Word)\b/;
const ALLOW_NAME_RE = /^(重置盘|更新时间|恢复默认视角|重算当前)$/;
const DENY_ZONE =
  '[role="alertdialog"], [data-agent-deny], [data-ai-chat-surface], .ai-agent-run, .xy-danger-zone';
const CONTROL_SEL =
  'button, [role="button"], [role="tab"], [role="radio"], [role="checkbox"], [role="switch"], [role="menuitem"], [role="menuitemradio"], [role="option"], [role="combobox"], input, textarea, select, summary, a[href]';
const TEXT_INPUT_RE = /^(|text|search|number|tel|email|url|date|time|datetime-local)$/i;
const MAX_LIST = 300;

interface ScanEntry {
  el: HTMLElement;
  kind: PageControlKind;
  name: string;
}

let lastScan = new Map<string, ScanEntry>();
let scanSeq = 0;

const squeeze = (raw: string | null | undefined): string =>
  String(raw ?? "").replace(/\s+/g, " ").trim();

const isLaidOut = (): boolean =>
  typeof document !== "undefined" && document.documentElement.getClientRects().length > 0;

function originalText(node: Element | null): string {
  return node ? readOriginalText(node, (n: Element) => n.textContent ?? "") : "";
}

function readAttr(el: Element | null, name: string): string {
  return el ? readOriginalText(el, (n: Element) => n.getAttribute(name) ?? "") : "";
}

function cssEsc(value: string): string {
  return value.replace(/["\\]/g, "\\$&");
}

export function isControlShown(el: HTMLElement | null): boolean {
  if (!el || !el.isConnected) return false;
  if (el.closest('[hidden], [aria-hidden="true"], [data-state="closed"]')) return false;
  const style = typeof window !== "undefined" ? window.getComputedStyle(el) : null;
  if (style && (style.display === "none" || style.visibility === "hidden")) return false;
  return !(isLaidOut() && el.getClientRects().length === 0);
}

export function controlName(el: HTMLElement): string {
  const by = el.getAttribute("aria-labelledby");
  const labelledBy = by
    ? by
        .split(/\s+/)
        .map((id) => originalText(document.getElementById(id)))
        .join(" ")
    : "";
  const forLabel = el.id ? originalText(document.querySelector(`label[for="${cssEsc(el.id)}"]`)) : "";
  const own = squeeze(readAttr(el, "aria-label")) || squeeze(labelledBy) || squeeze(forLabel);
  if (own) return own.slice(0, 80);

  const isField = /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName);
  if (!isField) {
    const txt = squeeze(originalText(el));
    if (txt) return txt.slice(0, 80);
  }
  const wrap = isField ? el.closest("label") : null;
  const row = el.closest(".xy-setting-row, .xy-cgpt-row, .xy-field");
  const rowLabel = row?.querySelector("label, .xy-cgpt-row-label, .xy-field-label") ?? null;
  return squeeze(
    originalText(wrap) || originalText(rowLabel) || readAttr(el, "placeholder") || readAttr(el, "title"),
  ).slice(0, 80);
}

export function controlKind(el: HTMLElement): PageControlKind {
  const role = el.getAttribute("role");
  if (role === "tab") return "tab";
  if (role === "switch") return "switch";
  if (role === "menuitem" || role === "menuitemradio") return "menuitem";
  if (role === "option") return "option";
  if (role === "radio") return "radio";
  if (role === "checkbox") return "checkbox";
  if (role === "combobox") return "select";
  if (el.tagName === "INPUT") {
    const type = (el.getAttribute("type") ?? "").toLowerCase();
    if (type === "radio") return "radio";
    if (type === "checkbox") return "checkbox";
    return TEXT_INPUT_RE.test(type) ? "text" : "button";
  }
  if (el.tagName === "TEXTAREA") return "text";
  if (el.tagName === "SELECT") return "select";
  if (el.tagName === "A") return "link";
  if (el.tagName === "SUMMARY") return "expand";
  return "button";
}

export function controlState(el: HTMLElement, kind: PageControlKind): PageControlState {
  const out: PageControlState = {};
  if (kind === "radio" || kind === "checkbox") {
    out.checked =
      el instanceof HTMLInputElement ? el.checked : el.getAttribute("aria-checked") === "true";
  } else if (kind === "switch") {
    out.checked =
      el instanceof HTMLInputElement
        ? el.checked
        : el.getAttribute("aria-checked") === "true" || el.getAttribute("data-checked") !== null;
  } else if (kind === "tab" || kind === "option") {
    out.selected = el.getAttribute("aria-selected") === "true";
  } else if (kind === "select") {
    out.value =
      el instanceof HTMLSelectElement
        ? squeeze(el.selectedOptions[0]?.textContent)
        : squeeze(originalText(el));
  } else if (kind === "text" && (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement)) {
    out.value = el.value.slice(0, 200);
  }
  const pressed = el.getAttribute("aria-pressed");
  if (pressed !== null) out.pressed = pressed === "true";
  const expanded = el.getAttribute("aria-expanded");
  if (expanded !== null && kind !== "select") out.expanded = expanded === "true";
  return out;
}

function isDisabled(el: HTMLElement): boolean {
  return Boolean(
    ("disabled" in el && (el as HTMLButtonElement).disabled) ||
      el.getAttribute("aria-disabled") === "true" ||
      el.closest("fieldset[disabled]"),
  );
}

export function blockedReason(el: HTMLElement, kind: PageControlKind, name: string): string {
  if (el.closest(DENY_ZONE)) return "该区域仅限你本人操作";
  if (el instanceof HTMLInputElement) {
    const t = (el.type || "").toLowerCase();
    if (t === "password" || t === "file" || t === "hidden") return "密码框或文件选择框仅限你本人操作";
  }
  if (kind === "link") {
    const href = el.getAttribute("href") ?? "";
    if (!href.startsWith("#")) return "外部链接仅限你本人打开";
  }
  if (!name) return "该控件缺少可读名称";
  const variant = el.getAttribute("data-variant") ?? "";
  if (variant === "destructive" || el.classList.contains("is-danger")) {
    return "高风险操作仅限你本人执行";
  }
  const combined = `${name} ${readAttr(el, "title")}`;
  if (!ALLOW_NAME_RE.test(name) && (DENY_NAME_RE.test(combined) || EXPORT_NAME_RE.test(combined))) {
    return "删除、重置、导出、认证或付款类操作仅限你本人执行";
  }
  return "";
}

function dialogTitle(root: HTMLElement | null): string {
  if (!root) return "";
  const heading = root.querySelector("h1, h2, h3, [role='heading']");
  return squeeze(readAttr(root, "aria-label") || originalText(heading)).slice(0, 80);
}

export function resolveControlRoots(): {
  roots: HTMLElement[];
  area: "page" | "dialog";
  top: HTMLElement | null;
  userOnly?: boolean;
} {
  if (typeof document === "undefined") return { roots: [], area: "page", top: null };
  const dialogs = Array.from(document.querySelectorAll<HTMLElement>('[role="dialog"], [role="alertdialog"]')).filter(
    (el) => isControlShown(el) && !el.closest(".xy-palette-popup"),
  );
  if (dialogs.length > 0) {
    const top = dialogs[dialogs.length - 1] ?? null;
    if (!top) return { roots: [], area: "dialog", top: null, userOnly: true };
    const allowed =
      top.getAttribute("role") !== "alertdialog" &&
      Boolean(top.closest("[data-agent-ok]") || top.querySelector("[data-agent-ok]"));
    return allowed
      ? { roots: [top], area: "dialog", top }
      : { roots: [], area: "dialog", top, userOnly: true };
  }
  // Prefer embedded right-hand stage workbench on #home when active, plus standalone #xy-main.
  const embeddedStage = document.querySelector<HTMLElement>("[data-home-stage-root]");
  const main = document.getElementById("xy-main") ?? document.querySelector<HTMLElement>("main");
  const roots = [embeddedStage, main].filter((el): el is HTMLElement => Boolean(el && isControlShown(el)));
  const uniqueRoots = roots.filter((el, idx) => !roots.some((other, j) => j !== idx && other.contains(el) && j < idx));
  return { roots: uniqueRoots, area: "page", top: null };
}

export function scanControls(filter?: { query?: string; kind?: PageControlKind }): PageControlScanResult {
  const { roots, area, top, userOnly } = resolveControlRoots();
  lastScan = new Map();
  scanSeq += 1;
  const rows: ScanEntry[] = [];
  const seen = new Set<HTMLElement>();

  for (const root of roots) {
    for (const el of Array.from(root.querySelectorAll<HTMLElement>(CONTROL_SEL))) {
      if (seen.has(el) || !isControlShown(el)) continue;
      if (el.closest("[data-ai-chat-surface]")) continue;
      seen.add(el);
      const kind = controlKind(el);
      const name = controlName(el);
      rows.push({ el, kind, name });
    }
  }

  const q = squeeze(filter?.query);
  const picked = rows.filter(
    (row) => (!filter?.kind || row.kind === filter.kind) && (!q || matchesUserQuery(row.name, q)),
  );
  const controls: PageControlDescriptor[] = picked.slice(0, MAX_LIST).map((row, idx) => {
    const ref = `s${scanSeq}c${idx + 1}`;
    lastScan.set(ref, row);
    const blocked = blockedReason(row.el, row.kind, row.name);
    return {
      ref,
      kind: row.kind,
      name: row.name,
      ...controlState(row.el, row.kind),
      ...(isDisabled(row.el) ? { disabled: true } : {}),
      ...(blocked ? { blocked } : {}),
    };
  });

  return {
    area,
    title: dialogTitle(top),
    controls,
    total: picked.length,
    ...(userOnly ? { userOnly: true } : {}),
  };
}

const wantOn = (val: string): boolean => /^(true|on|1|开|是)$/i.test(val.trim());

export function checkControl(
  ref: string,
  value?: string,
): { ok: true; hit: ScanEntry } | { ok: false; code: string; message: string } {
  const hit = lastScan.get(ref);
  if (!hit) {
    return { ok: false, code: "E_ARGS_INVALID", message: "未找到该控件编号，请先重新列出当前页控件。" };
  }
  const { el, kind, name } = hit;
  if (!isControlShown(el) || controlName(el) !== name) {
    return { ok: false, code: "E_ARGS_INVALID", message: `「${name}」已离开当前视图，请重新列出后再操作。` };
  }
  const { roots, userOnly, top } = resolveControlRoots();
  if (userOnly) {
    return { ok: false, code: "E_USER_ONLY", message: `「${dialogTitle(top) || "当前窗口"}」仅限你本人操作。` };
  }
  if (!roots.some((r) => r.contains(el))) {
    return { ok: false, code: "E_ARGS_INVALID", message: `「${name}」当前被窗口遮挡，请重新列出控件。` };
  }
  const blocked = blockedReason(el, kind, name);
  if (blocked) return { ok: false, code: "E_USER_ONLY", message: `「${name || "未命名控件"}」不允许由 AI 操作：${blocked}` };
  if (isDisabled(el)) return { ok: false, code: "E_ARGS_INVALID", message: `「${name}」当前不可用。` };
  if (value !== undefined && kind === "select" && !ALLOW_NAME_RE.test(value.trim()) && DENY_NAME_RE.test(value)) {
    return { ok: false, code: "E_USER_ONLY", message: `选项「${value}」仅限你本人选择。` };
  }
  return { ok: true, hit };
}

export function previewControl(ref: string, value?: string): PageControlPreview {
  const checked = checkControl(ref, value);
  if (!checked.ok) {
    return {
      title: "操作当前页控件",
      controlName: ref,
      kind: "unknown",
      before: "",
      after: "",
      reject: { code: checked.code, message: checked.message },
    };
  }
  const { el, kind, name } = checked.hit;
  const now = controlState(el, kind);
  const before =
    now.value !== undefined
      ? now.value
      : now.checked !== undefined
        ? now.checked
          ? "开启"
          : "关闭"
        : now.selected !== undefined
          ? now.selected
            ? "已选中"
            : "未选中"
          : "";
  const nextBool =
    kind === "checkbox" || kind === "switch"
      ? value === undefined
        ? !now.checked
        : wantOn(value)
      : null;
  const after = nextBool !== null ? (nextBool ? "开启" : "关闭") : value !== undefined ? value : "触发点击";
  return { title: `操作「${name}」`, controlName: name, kind, before, after };
}

function setNativeInputValue(el: HTMLInputElement | HTMLTextAreaElement, value: string): void {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
  if (setter) setter.call(el, value);
  else el.value = value;
  el.dispatchEvent(new Event("input", { bubbles: true }));
  el.dispatchEvent(new Event("change", { bubbles: true }));
}

function pulseSpotlight(el: HTMLElement): void {
  try {
    el.setAttribute("data-ai-spotlight", "1");
    window.setTimeout(() => {
      el.removeAttribute("data-ai-spotlight");
    }, 1400);
  } catch {
    /* ignore */
  }
}

export async function operateControl(
  ref: string,
  value?: string,
  wait: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms)),
): Promise<PageControlOperationResult> {
  const checked = checkControl(ref, value);
  if (!checked.ok) return checked;
  const { el, kind, name } = checked.hit;
  const before = controlState(el, kind);

  if (kind === "text") {
    if (value === undefined) return { ok: false, code: "E_ARGS_INVALID", message: `「${name}」是输入框，需要提供输入内容。` };
    if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
      if (el.readOnly) return { ok: false, code: "E_ARGS_INVALID", message: `「${name}」为只读输入框。` };
      el.focus();
      setNativeInputValue(el, value);
      if (el instanceof HTMLInputElement) el.blur();
    }
  } else if (kind === "select") {
    if (value === undefined) return { ok: false, code: "E_ARGS_INVALID", message: `「${name}」是选择器，需要提供目标选项文本。` };
    if (el instanceof HTMLSelectElement) {
      const target = Array.from(el.options).find((opt) => squeeze(opt.textContent) === value.trim());
      if (!target) return { ok: false, code: "E_ARGS_INVALID", message: `「${name}」中未找到选项「${value}」。` };
      el.value = target.value;
      el.dispatchEvent(new Event("change", { bubbles: true }));
    } else {
      el.click();
      await wait(120);
      const option = Array.from(document.querySelectorAll<HTMLElement>('[role="option"], [role="menuitemradio"]')).find(
        (opt) => isControlShown(opt) && squeeze(originalText(opt)) === value.trim(),
      );
      if (!option) return { ok: false, code: "E_ARGS_INVALID", message: `「${name}」下拉中未找到「${value}」。` };
      option.click();
    }
  } else if (kind === "checkbox" || kind === "switch") {
    const desired = value !== undefined ? wantOn(value) : !before.checked;
    if (desired !== before.checked) el.click();
  } else {
    el.click();
  }

  pulseSpotlight(el);
  await wait(240);
  const still = isControlShown(el);
  const { area, top } = resolveControlRoots();
  return {
    ok: true,
    data: {
      name,
      kind,
      before,
      after: still ? controlState(el, kind) : null,
      gone: !still,
      dialog: area === "dialog" ? dialogTitle(top) || "已打开窗口" : null,
    },
  };
}

export function __resetPageControlsForTests(): void {
  lastScan = new Map();
  scanSeq = 0;
}
