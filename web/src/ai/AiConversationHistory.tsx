import { OverlayShell } from "@/components/ui/overlay-chrome";
import { Button as ShadcnButton } from "@/components/ui/button";
import { LiquidTabIndicator } from "@/components/ui/liquid-tab-indicator";
import { Input as ShadcnInput } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { NativeSelect as ShadcnNativeSelect } from "@/components/ui/native-select";
import { useEffect, useMemo, useState, type RefObject } from "react";
import { Archive, ArchiveRestore, ChevronDown, Download, Ellipsis, MessageSquarePlus, Star, X } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import type { ChatSession } from "../aiModelService";
import type { InterchangeExportFormat } from "../archive/interchangeExport";
import type { ConversationSyncSnapshot } from "./aiConversationSync";
import { Dialog, DialogOverlay, DialogPopup, DialogPortal } from "../components/ui/dialog";
import { resolveSolarTerm } from "../design/solarTerms";

/**
 * 会话所属节气。按天缓存：一天只会算一次交节，几十条会话也只有几十次。
 * 交节时刻算不出来时返回空字符串，这些会话归入「更早」分组。
 */
const termCache = new Map<string, string>();
function sessionTerm(dateLike?: string | number): string {
  if (dateLike === undefined || dateLike === null || dateLike === "") return "";
  const date = new Date(dateLike);
  if (Number.isNaN(date.getTime())) return "";
  const key = `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;
  const cached = termCache.get(key);
  if (cached !== undefined) return cached;
  const state = resolveSolarTerm(date);
  const label = state ? state.current.name : "";
  termCache.set(key, label);
  return label;
}

interface HistoryProps {
  sessions: ChatSession[];
  activeId: string | null;
  onNew: () => void;
  onSelect: (session: ChatSession) => void;
  onSetFlags: (id: string, flags: { favorite?: boolean; archived?: boolean }) => boolean | void;
  onExport?: (ids: string[], format?: InterchangeExportFormat) => Promise<void>;
  sync?: ConversationSyncSnapshot | null;
  anonymousCount?: number;
  onRetry?: () => void;
  onImport?: () => void;
}

function historyMetadata(session: ChatSession) {
  const messages = Array.isArray(session.messages) ? session.messages : [];
  const sources: Array<{ provider?: string; model?: string }> = [];
  const cases = new Set<string>();
  for (const message of messages) {
    if (!message || typeof message !== "object") continue;
    for (const name of [message.mountedSources?.self, message.mountedSources?.partner]) {
      if (typeof name === "string" && name.trim()) cases.add(name.trim());
    }
    if (message.modelInfo && typeof message.modelInfo === "object") sources.push(message.modelInfo);
    if (Array.isArray(message.comparison?.candidates)) {
      for (const candidate of message.comparison.candidates) {
        if (candidate && candidate.status !== "error" && candidate.text && typeof candidate.model === "string" && candidate.model.trim()) {
          sources.push({ provider: message.modelInfo?.provider, model: candidate.model.trim() });
        }
      }
    }
  }
  return { sources, cases };
}

const EXPORT_FORMATS = [
  ["json", "导出 JSON"], ["csv", "导出 CSV"], ["ndjson", "导出 NDJSON"], ["md", "导出 Markdown"],
] as const;

export function AiConversationHistory({ sessions, activeId, onNew, onSelect, onSetFlags, onExport, sync, anonymousCount = 0, onRetry, onImport, onClose }: HistoryProps & { onClose?: () => void }) {
  const [query, setQuery] = useState("");
  const [view, setView] = useState<"recent" | "favorite" | "archived">("recent");
  const [provider, setProvider] = useState("");
  const [model, setModel] = useState("");
  const [caseName, setCaseName] = useState("");
  const [managing, setManaging] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [exporting, setExporting] = useState(false);
  const metadata = useMemo(() => new Map(sessions.map(session => [session.id, historyMetadata(session)])), [sessions]);
  const options = useMemo(() => {
    const models = new Set<string>(), cases = new Set<string>();
    for (const item of metadata.values()) {
      for (const source of item.sources) if (typeof source.model === "string" && source.model.trim()) models.add(source.model.trim());
      for (const name of item.cases) cases.add(name);
    }
    return { models: [...models].sort((a, b) => a.localeCompare(b)), cases: [...cases].sort((a, b) => a.localeCompare(b)) };
  }, [metadata]);
  const visible = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase();
    return sessions.filter((session) => {
      if (view === "archived" ? !session.archived : session.archived) return false;
      if (view === "favorite" && !session.favorite) return false;
      const item = metadata.get(session.id)!;
      if ((provider || model) && !item.sources.some(source => (!provider || source.provider === provider) && (!model || source.model === model))) return false;
      if (caseName && !item.cases.has(caseName)) return false;
      if (!needle) return true;
      return [session.title, session.chartInfo?.name, ...(Array.isArray(session.messages) ? session.messages.map((message) => message.content) : [])]
        .some((value) => typeof value === "string" && value.toLocaleLowerCase().includes(needle));
    });
  }, [sessions, query, view, metadata, provider, model, caseName]);
  // 按节气分组：同一节气的对话排在一起，节气名就是分组标题。
  const grouped = useMemo(() => {
    const groups: Array<{ term: string; items: ChatSession[] }> = [];
    for (const session of visible) {
      const term = sessionTerm(session.updatedAt || session.createdAt);
      const last = groups[groups.length - 1];
      if (last && last.term === term) last.items.push(session);
      else groups.push({ term, items: [session] });
    }
    return groups;
  }, [visible]);
  useEffect(() => {
    const visibleIds = new Set(visible.map(session => session.id));
    setSelectedIds(current => {
      const next = current.filter(id => visibleIds.has(id));
      return next.length === current.length ? current : next;
    });
  }, [visible]);
  const selectedVisible = visible.filter(session => selectedIds.includes(session.id));
  const allSelected = visible.length > 0 && selectedVisible.length === visible.length;
  function setSelected(id: string, checked: boolean) {
    setSelectedIds(current => checked ? [...new Set([...current, id])] : current.filter(item => item !== id));
  }
  function applyToSelection(flags: { favorite?: boolean; archived?: boolean }) {
    const failed = selectedVisible.filter(session => onSetFlags(session.id, flags) === false).map(session => session.id);
    setSelectedIds(failed);
  }
  return (
    <nav className="ai-conversation-history" aria-label={sync ? "账号对话历史" : "本机对话历史"}>
      <div className="ai-history-head">
        <div className="ai-history-heading">对话</div>
        <ShadcnButton type="button" variant="outline" size="sm" className="ai-history-new" onClick={onNew}>
          <MessageSquarePlus size={16} aria-hidden="true" />
          <span>新对话</span>
        </ShadcnButton>
        {onClose && <ShadcnButton type="button" variant="ghost" size="icon" className="ai-history-close" aria-label="关闭对话历史" onClick={onClose}>
          <X aria-hidden="true" />
        </ShadcnButton>}
      </div>
      <label className="ai-history-search">
        <span className="xy-sr-only">搜索对话</span>
        <ShadcnInput  type="search" aria-label="搜索对话" placeholder="搜索对话" value={query} onChange={(event) => setQuery(event.target.value)} />
      </label>
      <div className="ai-history-filters xy-has-tab-indicator" aria-label="对话筛选">
        <ShadcnButton type="button" variant="ghost" size="xs" aria-pressed={view === "recent"} onClick={() => setView("recent")}>最近</ShadcnButton>
        <ShadcnButton type="button" variant="ghost" size="xs" aria-pressed={view === "favorite"} onClick={() => setView("favorite")}>收藏</ShadcnButton>
        <ShadcnButton type="button" variant="ghost" size="xs" aria-pressed={view === "archived"} onClick={() => setView("archived")}>归档</ShadcnButton>
        <LiquidTabIndicator />
      </div>
      <div className="ai-history-tools">
        <details className="ai-history-more-filters">
          <summary>更多筛选</summary>
          <div>
            <ShadcnNativeSelect aria-label="服务来源" value={provider} onChange={event => setProvider(event.target.value)}>
              <option value="">全部服务</option><option value="server">云端模型</option>
              <option value="custom">自定义模型</option>
            </ShadcnNativeSelect>
            <ShadcnNativeSelect  aria-label="模型筛选" value={model} onChange={event => setModel(event.target.value)}>
              <option value="">全部模型</option>{options.models.map(value => <option key={value} value={value}>{value}</option>)}
            </ShadcnNativeSelect>
            <ShadcnNativeSelect  aria-label="案例筛选" value={caseName} onChange={event => setCaseName(event.target.value)}>
              <option value="">全部案例</option>{options.cases.map(value => <option key={value} value={value}>{value}</option>)}
            </ShadcnNativeSelect>
            <small>按已记录的信息筛选；旧对话未记录的字段无法筛选。案例按名称匹配。</small>
          </div>
        </details>
        <ShadcnButton type="button" variant="ghost" size="xs" className="ai-history-manage" aria-pressed={managing}
          onClick={() => { setManaging(value => !value); setSelectedIds([]); }}>
          {managing ? "完成批量管理" : "批量管理"}
        </ShadcnButton>
      </div>
      {managing && <div className="ai-history-batch" aria-label="批量管理对话">
        <label className="ai-history-batch-select-all">
          <Checkbox aria-label="全选当前结果" checked={allSelected} disabled={!visible.length}
            onCheckedChange={checked => setSelectedIds(checked ? visible.map(session => session.id) : [])} />
          全选当前结果 · 已选 {selectedVisible.length}
        </label>
        <div className="ai-history-batch-actions">
          <ShadcnButton type="button" variant="outline" size="xs" disabled={!selectedVisible.length} onClick={() => applyToSelection({ favorite: true })}>批量收藏</ShadcnButton>
          <ShadcnButton type="button" variant="outline" size="xs" disabled={!selectedVisible.length} onClick={() => applyToSelection({ favorite: false })}>取消收藏</ShadcnButton>
          <ShadcnButton type="button" variant="outline" size="xs" disabled={!selectedVisible.length} onClick={() => applyToSelection({ archived: true })}>批量归档</ShadcnButton>
          <ShadcnButton type="button" variant="outline" size="xs" disabled={!selectedVisible.length} onClick={() => applyToSelection({ archived: false })}>取消归档</ShadcnButton>
          <DropdownMenu modal={false}>
            <DropdownMenuTrigger
              disabled={!selectedVisible.length || !onExport || exporting}
              render={<ShadcnButton type="button" variant="outline" size="xs" />}
            >
              <span>{exporting ? "正在导出" : "批量导出"}</span>
              <ChevronDown size={12} aria-hidden="true" />
            </DropdownMenuTrigger>
            <DropdownMenuContent aria-label="选择批量导出格式">
              {EXPORT_FORMATS.map(([fmt, label]) => (
                <DropdownMenuItem
                  key={fmt}
                  onClick={async () => {
                    if (!onExport) return;
                    setExporting(true);
                    try {
                      await onExport(selectedVisible.map((session) => session.id), fmt);
                    } finally {
                      setExporting(false);
                    }
                  }}
                >
                  <Download size={14} aria-hidden="true" />
                  {label}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        <small>支持导出所选对话为 JSON / CSV / NDJSON / Markdown。</small>
      </div>}
      <div className="ai-history-scroll">
      {visible.length ? (
        grouped.map((group) => (
          <section key={group.term || "older"} className="ai-history-group">
            {group.term && (
              <div className="ai-history-term-cap">
                <em>{group.term}</em>
              </div>
            )}
            <ul className="ai-history-list">
              {group.items.map((session) => (
                <li key={session.id}>
                  {managing && <label className="ai-history-row-check">
                    <Checkbox aria-label={`选择对话 ${session.title || "未命名对话"}`}
                      checked={selectedIds.includes(session.id)} onCheckedChange={checked => setSelected(session.id, checked)} />
                  </label>}
                  <ShadcnButton
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="ai-history-select justify-start"
                    title={session.title || "未命名对话"}
                    aria-current={activeId === session.id ? "true" : undefined}
                    onClick={() => onSelect(session)}
                  >
                    {session.title || "未命名对话"}
                  </ShadcnButton>
                  <DropdownMenu modal={false}>
                    <DropdownMenuTrigger aria-label={`对话操作 ${session.title || "未命名对话"}`}
                      render={<ShadcnButton type="button" variant="ghost" size="icon-sm" className="ai-history-row-action" />}>
                      <Ellipsis size={17} aria-hidden="true" />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent className="ai-history-row-menu" aria-label={`对话操作 ${session.title || "未命名对话"}`}>
                      <DropdownMenuItem onClick={() => onSetFlags(session.id, { favorite: !session.favorite })}>
                        <Star size={15} fill={session.favorite ? "currentColor" : "none"} aria-hidden="true" />
                        {session.favorite ? "取消收藏" : "收藏"}
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => onSetFlags(session.id, { archived: !session.archived })}>
                        {session.archived ? <ArchiveRestore size={15} aria-hidden="true" /> : <Archive size={15} aria-hidden="true" />}
                        {session.archived ? "恢复" : "归档"}
                      </DropdownMenuItem>
                      {onExport && (
                        <>
                          <DropdownMenuSeparator />
                          {EXPORT_FORMATS.map(([fmt, label]) => (
                            <DropdownMenuItem
                              key={fmt}
                              onClick={() => {
                                void onExport([session.id], fmt);
                              }}
                            >
                              <Download size={14} aria-hidden="true" />
                              {label}
                            </DropdownMenuItem>
                          ))}
                        </>
                      )}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </li>
              ))}
            </ul>
          </section>
        ))
      ) : <p className="ai-history-empty">{sessions.length ? "没有匹配的对话。" : sync ? "开始对话后，记录会同步到当前账号。" : "开始对话后，记录会保存在本机。"}</p>}
      </div>
      {sync && <div className="ai-history-sync">
        <p role="status">{sync.status === "idle" ? "等待同步对话" : sync.status === "syncing" ? "正在同步对话…"
          : sync.status === "offline" ? `同步暂不可用${sync.pendingCount ? ` · ${sync.pendingCount} 条待同步` : ""}`
          : sync.status === "storage-error" ? "本机缓存不可用，请检查浏览器存储。"
          : sync.status === "limit-reached" ? `云端对话达到数量或空间上限，${sync.pendingCount} 条待同步内容保存在本机。`
          : sync.status === "cloud-full" ? `云端存储空间暂不足，${sync.pendingCount} 条待同步内容保存在本机。`
          : sync.pendingCount ? `${sync.pendingCount} 条待同步` : "账号对话已同步"}</p>
        {sync.conflictCount > 0 && <p>其他设备有更新，本机修改已保留为冲突副本。</p>}
        {["offline", "limit-reached", "cloud-full"].includes(sync.status) && <ShadcnButton type="button" variant="outline" size="xs" onClick={onRetry}>重试同步</ShadcnButton>}
        {anonymousCount > 0 && <ShadcnButton type="button" variant="outline" size="xs" onClick={onImport}>导入本机对话（{anonymousCount}）</ShadcnButton>}
      </div>}
    </nav>
  );
}

export function AiConversationDrawer({ open, onClose, finalFocus, light = false, ...history }: HistoryProps & {
  open: boolean;
  onClose: () => void;
  finalFocus?: RefObject<HTMLButtonElement | null>;
  /** 手机问策全屏页是独立浅色域，抽屉跟着同一套令牌走。 */
  light?: boolean;
}) {
  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next) onClose(); }}>
      <DialogPortal>
        <DialogOverlay unstyled className="ai-history-overlay" />
        <DialogPopup className={`ai-history-drawer${light ? " wm-sheet" : ""}`} data-xy-motion="side-left" aria-label="对话历史" finalFocus={finalFocus}><OverlayShell variant="plain" bodyClassName="ai-history-body">
          <AiConversationHistory {...history} onClose={onClose} onNew={() => { history.onNew(); onClose(); }} onSelect={(session) => { history.onSelect(session); onClose(); }} />
        </OverlayShell></DialogPopup>
      </DialogPortal>
    </Dialog>
  );
}
