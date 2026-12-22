import { ResultFeedback } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { useState, type ReactNode } from "react";
import { archiveRepository } from "../../archive/repository";
import { AppModal, TextAreaField, TextInput } from "../../components/shared";
import type { Params } from "../../types";

export interface ZeriSaveCasePayload {
  params: Record<string, unknown> | Params;
  result: unknown;
  search?: unknown;
}

export interface ZeriSaveCaseConfig {
  schema: string;
  module: string;
  successMessage?: string;
  validate?: () => string | null;
  buildPayload: () => Promise<ZeriSaveCasePayload | null> | ZeriSaveCasePayload | null;
}

/** Shared local-case archive state machine for Zeri workspaces. */
export function useZeriSaveCase({ schema, module, successMessage = "事盘已保存到本地档案。", validate, buildPayload }: ZeriSaveCaseConfig) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const openWith = (defaultName: string) => {
    setName(defaultName);
    setNotes("");
    setError("");
    setMessage("");
    setOpen(true);
  };

  const close = () => {
    if (!busy) setOpen(false);
  };

  const clearMessage = () => setMessage("");

  const save = async () => {
    if (busy) return;
    const trimmed = name.trim();
    if (!trimmed) { setError("请输入事件名称。"); return; }
    const preError = validate?.();
    if (preError) { setError(preError); return; }
    setBusy(true);
    setError("");
    try {
      const payload = await buildPayload();
      if (!payload) return;
      await archiveRepository.saveLocal(
        { kind: "zeri", name: trimmed, params: payload.params as Params, result: payload.result, coreVersion: schema, calculatedAt: new Date().toISOString() },
        { recordType: "case", name: trimmed, notes, settings: { schema, module, ...(payload.search !== undefined ? { search: payload.search } : {}) } },
      );
      setOpen(false);
      setMessage(successMessage);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return { open, name, setName, notes, setNotes, error, message, busy, openWith, close, clearMessage, save };
}

export function ZeriSaveCaseModal({
  controller,
  idPrefix,
  title = "存为事盘",
  submitLabel = "保存事盘",
  className,
  summary,
}: {
  controller: ReturnType<typeof useZeriSaveCase>;
  idPrefix: string;
  title?: string;
  submitLabel?: string;
  className?: string;
  summary: ReactNode;
}) {
  return (
    <AppModal open={controller.open} title={title} width={420} className={className} closable={!controller.busy} onClose={controller.close} footer={<>
      <Button disabled={controller.busy} onClick={controller.close} variant="outline" type="button">取消</Button>
      <Button variant="default" loading={controller.busy} onClick={() => void controller.save()} type="button">{submitLabel}</Button>
    </>}>
      <div className="xy-case-modal-fields">
        <div className="tianxing-field">
          <label htmlFor={`${idPrefix}-name`}>事件名称</label>
          <TextInput id={`${idPrefix}-name`} aria-label="事件名称" value={controller.name} maxLength={80} onChange={event => controller.setName(event.target.value)} />
        </div>
        <div className="tianxing-field">
          <label htmlFor={`${idPrefix}-notes`}>备注</label>
          <TextAreaField id={`${idPrefix}-notes`} aria-label="备注" value={controller.notes} maxLength={20000} onChange={event => controller.setNotes(event.target.value)} />
        </div>
        <p>{summary}</p>
        {controller.error && <ResultFeedback error={<>{controller.error}</>} />}
      </div>
    </AppModal>
  );
}
