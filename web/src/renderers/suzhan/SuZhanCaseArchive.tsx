import { Button } from "@/components/ui/button";
import { useEffect, useRef, useState } from "react";
import { TextInput, AppModal, FieldSelect, TextAreaField, ToastNotice } from "../../components/shared";
import { archiveRepository } from "../../archive/repository";
import { archiveError } from "../../archive/SavePanel";
import type { ArchiveSummary } from "../../archive/types";
import { buildSuZhanCase, parseSuZhanCase, type SuZhanCaseInput, type SuZhanCaseSource } from "../../platform/suzhan/suzhanCase";

function caseArchiveError(error: unknown): string {
  if (error instanceof Error && /read.?only/i.test(error.message))
    return "本地档案数据库为只读，请检查数据目录的写入权限后重试。";
  return archiveError(error);
}

/** 只在独立宿盘挂载。读写都走既有本地档案；请求过期时不覆盖新盘。 */
export function SuZhanCaseArchive({ source, sourceKey, onLoad }: {
  source: SuZhanCaseSource | null;
  sourceKey: string;
  onLoad: (input: SuZhanCaseInput) => void;
}) {
  const [mode, setMode] = useState<"save" | "load" | null>(null);
  const [openedKey, setOpenedKey] = useState("");
  const [name, setName] = useState("");
  const [notes, setNotes] = useState("");
  const [rows, setRows] = useState<ArchiveSummary[]>([]);
  const [selected, setSelected] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const live = useRef(true), inFlight = useRef(false), generation = useRef(0), currentKey = useRef(sourceKey);
  const loadPopup = useRef<HTMLElement | null>(null);
  const sourceVersion = useRef(0);
  if (currentKey.current !== sourceKey) { currentKey.current = sourceKey; sourceVersion.current += 1; }
  useEffect(() => {
    live.current = true;
    return () => { live.current = false; generation.current += 1; };
  }, []);
  const close = () => {
    if (inFlight.current) return;
    generation.current += 1;
    setMode(null); setError("");
  };
  const openSave = () => {
    if (!source) return;
    setOpenedKey(sourceKey); setName(`宿盘占断 ${source.birth.date} ${source.birth.time}`);
    setNotes(""); setError(""); setNotice(""); setMode("save");
  };
  const openLoad = async () => {
    if (inFlight.current) return;
    const token = ++generation.current;
    inFlight.current = true; setBusy(true); setMode("load"); setError(""); setNotice(""); setRows([]); setSelected("");
    try {
      const result = await archiveRepository.listLocal({ kind: "suzhan", recordType: "case" });
      if (!live.current || token !== generation.current) return;
      setRows(result); setSelected(result[0]?.id ?? "");
    } catch (reason) {
      if (live.current && token === generation.current) setError(`读取事盘失败：${archiveError(reason)}`);
    } finally {
      inFlight.current = false;
      if (live.current && token === generation.current) setBusy(false);
    }
  };
  const save = async () => {
    if (inFlight.current || !source || openedKey !== currentKey.current) return;
    const token = generation.current;
    inFlight.current = true; setBusy(true); setError("");
    try {
      const payload = buildSuZhanCase(source, name, notes);
      await archiveRepository.saveLocal(payload.chart, payload.metadata);
      if (!live.current || token !== generation.current) return;
      setMode(null); setNotice("宿盘事盘已保存到本地档案。");
    } catch (reason) {
      if (live.current && token === generation.current) setError(`保存失败：${caseArchiveError(reason)}`);
    } finally {
      inFlight.current = false;
      if (live.current && token === generation.current) setBusy(false);
    }
  };
  const load = async () => {
    if (inFlight.current || !selected) return;
    const token = generation.current, startedVersion = sourceVersion.current;
    inFlight.current = true; setBusy(true); setError("");
    try {
      const record = await archiveRepository.getLocal(selected);
      if (!live.current || token !== generation.current) return;
      if (sourceVersion.current !== startedVersion) throw Error("盘面已变化，请重新选择事盘。");
      if (!record) throw Error("事盘不存在或已移入回收站。");
      const input = parseSuZhanCase(record);
      onLoad(input);
      setMode(null); setNotice("已载入事盘，正在按保存的时地和盘式重算。");
    } catch (reason) {
      if (live.current && token === generation.current) setError(`载入失败：${archiveError(reason)}`);
    } finally {
      inFlight.current = false;
      if (live.current && token === generation.current) setBusy(false);
    }
  };
  const changed = mode === "save" && openedKey !== sourceKey;
  return <div className="suzhan-case-actions" aria-label="宿盘事盘">
    <Button size="sm" aria-label="宿盘存为事件盘" disabled={!source} onClick={openSave} variant="outline" type="button">保存</Button>
    <Button size="sm" aria-label="载入宿盘事盘" onClick={() => { void openLoad(); }} variant="outline" type="button">载入</Button>
    <ToastNotice message={notice} onConsumed={() => setNotice("")} />
    <AppModal open={mode === "save"} title="存为宿盘事盘" width={480} closable={!busy} onClose={close} footer={<>
      <Button disabled={busy} onClick={close} variant="outline" type="button">取消</Button>
      <Button variant="default" disabled={busy || changed || !source} onClick={() => { void save(); }} type="button">保存到本地</Button>
    </>}>
      <div className="xy-case-modal-fields">
        <p>保存当前真实盘面、时地、盘式及解读快照，仅保存在本设备。</p>
        <label>事件名称<TextInput aria-label="事件名称" value={name} maxLength={160} onChange={event => setName(event.target.value)} /></label>
        <label>备注<TextAreaField aria-label="备注" value={notes} onChange={event => setNotes(event.target.value)} /></label>
        {changed && <p role="alert">盘面已变化，请关闭后重新保存。</p>}
        {error && <p role="alert">{error}</p>}
      </div>
    </AppModal>
    <AppModal open={mode === "load"} title="载入宿盘事盘" width={480} closable={!busy} onClose={close} footer={<>
      <Button disabled={busy} onClick={close} variant="outline" type="button">取消</Button>
      <Button variant="default" disabled={busy || !selected} onClick={() => { void load(); }} type="button">载入并重算</Button>
    </>}>
      <div className="xy-case-modal-fields">
        <p>选择本地保存的宿盘事盘。载入后会按事盘时地与盘式重新计算。</p>
        <div ref={node => { loadPopup.current = node?.closest<HTMLElement>('[role="dialog"]') ?? null; }}>
          <FieldSelect label="已存宿盘事盘" value={selected} disabled={busy || !rows.length} portalContainer={loadPopup}
            options={rows.length ? rows.map(row => ({ value: row.id, label: row.name })) : [{ value: "", label: busy ? "正在读取…" : "暂无已存宿盘事盘" }]}
            onChange={value => { setSelected(value); setError(""); }} />
        </div>
        {error && <p role="alert">{error}</p>}
      </div>
    </AppModal>
  </div>;
}
