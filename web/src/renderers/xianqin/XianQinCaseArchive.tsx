import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { INFO_CARD } from "@/components/shared/surfaces";
import { SectionHeader } from "@/components/shared/SectionHeader";
import type { ArchiveRepository } from "../../archive/repository";
import { FieldSelect } from "../../components/shared/FieldSelect";
import { ToastNotice } from "../../components/shared/ToastHost";
import { useLocalCaseArchive, type LocalCaseSavePayload } from "../../components/shared/useLocalCaseArchive";
import { parseXianQinCase, type XianQinCaseSnapshot } from "./xianqinCase";

export type XianQinCaseSavePayload = LocalCaseSavePayload;

export interface XianQinCaseArchiveProps {
  /** 测试注入；生产缺省用全局本地档案库。 */
  repository?: ArchiveRepository;
  /** 由面板提供当前真实输入/结果/设置；不可保存时抛错（中文原因）。 */
  buildSave: () => XianQinCaseSavePayload;
  /** 非空表示禁止保存，并作为原因展示。 */
  saveBlockedReason: string;
  loadedId: string | null;
  loadedName?: string;
  onLoad: (snapshot: XianQinCaseSnapshot) => void;
  onClearLoaded: () => void;
}

export function XianQinCaseArchive(props: XianQinCaseArchiveProps) {
  const { saveBlockedReason, loadedId, loadedName } = props;
  const { records, selectedId, setSelectedId, busy, notice, setNotice, listError, save, load, clearLoaded } = useLocalCaseArchive({ ...props, kind: "xianqin", parseRecord: parseXianQinCase, initialRecords: [] });
  const rows = records ?? [];

  return (
    <Card as="section" size="sm" className={`${INFO_CARD} xianqin-case-archive mb-2 box-border max-w-full gap-2`} data-testid="xianqin-case-archive" aria-label="演禽事盘存档">
      <SectionHeader title="事盘存档 · 存为 / 载入" titleAs="h4" />
      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
        <Button size="sm" disabled={busy !== null || !!saveBlockedReason} title={saveBlockedReason || "保存当前真实输入、实算结果与演法设置"} onClick={() => { void save(); }} variant="outline" type="button">
          {busy === "save" ? "保存中…" : "存为事盘"}
        </Button>
        <div className="min-w-0 max-w-full flex-[1_1_8rem]">
          <FieldSelect ariaLabel="已存事盘" value={rows.length ? selectedId : "no-records"} disabled={busy !== null || !rows.length}
            onChange={(value) => { setSelectedId(value); setNotice(null); }}
            options={rows.length ? rows.map((row) => ({ value: row.id, label: row.name })) : [{ value: "no-records", label: "暂无已存事盘" }]} />
        </div>
        <Button size="sm" disabled={busy !== null || !selectedId} onClick={() => { void load(); }} variant="outline" type="button">
          {busy === "load" ? "载入中…" : "载入事盘"}
        </Button>
        {loadedId ? <Button size="sm" disabled={busy !== null} onClick={clearLoaded} variant="outline" type="button">返回当前盘</Button> : null}
      </div>
      {saveBlockedReason ? <div className="text-xs leading-relaxed text-xy-text-secondary" role="status">{saveBlockedReason}</div> : null}
      {listError ? <div className="text-xs leading-relaxed text-xy-danger" role="status">{listError}</div> : null}
      <ToastNotice message={notice?.text ?? ""} tone={notice?.tone === "error" ? "danger" : "success"} onConsumed={() => setNotice(null)} />
      {loadedId ? <div className="text-xs leading-relaxed text-xy-text-secondary">当前显示档案原结果（不重算）{loadedName ? `：${loadedName}` : ""}。</div> : null}
    </Card>
  );
}
