/**
 * 帮助手册的「键」解析。
 *
 * 手册以 kind 为键登记；AI 解读 / 名人数据库 / 中国玄学史三页没有 kind，按页面键
 * （App.tsx 的 page 值）登记。HelpSheet 只认一个 key，故在入口把 (page, kind) 收敛成
 * 唯一 key：页面键优先，否则回落当前 kind。
 *
 * 独立成极小的文件，是因为 helpRegistry.ts 静态 import 了全部手册组件；若 App.tsx 直接
 * 引入 helpRegistry 取这几个字符串，帮助弹窗的 lazy 分包会失去意义。
 */
export const HELP_PAGE_KEYS = ["ai", "astrodata", "xuanshi", "dianji", "verify"] as const;
export const WORKSPACE_HELP_KEYS = ["home", "techniques", "lidian", "profile"] as const;

export type HelpPageKey = (typeof HELP_PAGE_KEYS)[number];
export type WorkspaceHelpKey = (typeof WORKSPACE_HELP_KEYS)[number];

function isHelpPageKey(value?: string | null): value is HelpPageKey {
  return typeof value === "string" && (HELP_PAGE_KEYS as readonly string[]).includes(value);
}

export function isWorkspaceHelpKey(value?: string | null): value is WorkspaceHelpKey {
  return typeof value === "string" && (WORKSPACE_HELP_KEYS as readonly string[]).includes(value);
}

/** (page, kind) → 帮助 key。页面键优先：工作台主页面与 AI/数据库/玄学史页不回落到残留 kind。 */
export function resolveHelpKey(page?: string | null, kind?: string | null, context?:{menu?:string;subtab?:string}): string {
  if (isHelpPageKey(page) || isWorkspaceHelpKey(page)) return page;
  if(page==='chart'&&context?.menu&&['direction','auxchart','relativechart','mingother','cnyibu','shusuan','cntradition','zeri'].includes(context.menu))return context.menu;
  return kind ?? "";
}
