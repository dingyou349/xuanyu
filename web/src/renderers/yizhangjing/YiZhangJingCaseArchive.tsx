import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { SectionHeader } from "@/components/shared/SectionHeader";
import { INFO_CARD } from "@/components/shared/surfaces";
import type { ArchiveRepository } from "../../archive/repository";
import { FieldSelect, ToastNotice } from "../../components/shared";
import { useLocalCaseArchive, type LocalCaseSavePayload } from "../../components/shared/useLocalCaseArchive";
import { parseYiZhangJingCase, type YiZhangJingCaseSnapshot } from "./yizhangjingCase";

export type YiZhangJingCaseSavePayload = LocalCaseSavePayload;

export interface YiZhangJingCaseArchiveProps {
  /** 测试注入；生产缺省用全局本地档案库。 */
  repository?: ArchiveRepository;
  buildSave: () => YiZhangJingCaseSavePayload;
  saveBlockedReason: string;
  loadedId: string | null;
  loadedName?: string;
  onLoad: (snapshot: YiZhangJingCaseSnapshot) => void;
  onClearLoaded: () => void;
}

export function YiZhangJingCaseArchive(props: YiZhangJingCaseArchiveProps) {
  const { saveBlockedReason, loadedId, loadedName } = props;
  const { records, selectedId, setSelectedId, busy, notice, setNotice, listError, save, load, clearLoaded } = useLocalCaseArchive({ ...props, kind: "yizhangjing", parseRecord: parseYiZhangJingCase, initialRecords: null });

  return (
    <Card as="section" size="sm" className={`${INFO_CARD} yizhangjing-case-archive gap-2 py-2`} data-testid="yizhangjing-case-archive" aria-label="一掌经事盘存档">
      <SectionHeader title="事盘存档" titleAs="h3" className="items-center"
        description={!records ? "正在读取事盘…" : records.length === 0 && !listError && !loadedId ? "暂无已存事盘" : undefined}
        action={
          <Button size="sm" disabled={busy !== null || !!saveBlockedReason} title={saveBlockedReason || "保存当前真实输入、完整模型与排盘设置"} onClick={() => { void save(); }} variant="outline" type="button">
            {busy === "save" ? "保存中…" : "存为事盘"}
          </Button>
        }
      />
      {records && records.length > 0 && (
        <div className="yizhangjing-archive-actions">
          <FieldSelect ariaLabel="已存事盘" value={selectedId} disabled={busy !== null}
            onChange={(value) => { setSelectedId(value); setNotice(null); }}
            options={records.map((row) => ({ value: row.id, label: row.name }))} />
          <Button size="sm" disabled={busy !== null || !selectedId} onClick={() => { void load(); }} variant="outline" type="button">
            {busy === "load" ? "载入中…" : "载入事盘"}
          </Button>
        </div>
      )}
      {saveBlockedReason && !loadedId ? <div className="yizhangjing-info-note" role="status">{saveBlockedReason}</div> : null}
      {listError ? <div data-inspector-status="error" className="text-xs text-xy-danger" role="status">{listError}</div> : null}
      <ToastNotice message={notice?.text ?? ""} tone={notice?.tone === "error" ? "danger" : "success"} onConsumed={() => setNotice(null)} />
      {loadedId ? (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-xy-border pt-2">
          <p className="yizhangjing-info-note min-w-0 flex-1">当前显示档案原结果（不重算）{loadedName ? `：${loadedName}` : ""}。</p>
          <Button size="sm" disabled={busy !== null} onClick={clearLoaded} variant="outline" type="button">返回当前盘</Button>
        </div>
      ) : null}
    </Card>
  );
}
