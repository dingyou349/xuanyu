import React from "react";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { Dialog, DialogOverlay, DialogPopup, DialogPortal, DialogTitle } from "../components/ui/dialog";
import { Input } from "../components/ui/input";
import { claimChangesText, formatFullTime, fpGroups } from "./claimText";
import type { VerifyTechniqueOption } from "./claimDraft";
import type { VerifyClaimEntry, VerifyClaimVersion } from "./verifyStore";

export function ReviseLockedDialog({
  open,
  reason,
  onOpenChange,
  onReasonChange,
  onConfirm,
}: {
  open: boolean;
  reason: string;
  onOpenChange: (open: boolean) => void;
  onReasonChange: (next: string) => void;
  onConfirm: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogPortal>
        <DialogOverlay />
        <DialogPopup className="max-w-md p-5">
          <DialogTitle className="font-serif text-base font-semibold">修订已锁定的命题</DialogTitle>
          <p className="mt-2 text-xs leading-relaxed text-xy-text-secondary">
            当前版本已预注册锁定。保存改动后，旧锁定版本与运行记录将不可篡改地归档至留档列表，并记入总检验审计。
          </p>
          <Input
            aria-label="修订原因"
            value={reason}
            onChange={(e) => onReasonChange(e.target.value)}
            placeholder="请简述修订原因（如：补充遗漏的判据条件）"
            className="mt-3 text-xs"
          />
          <div className="mt-4 flex justify-end gap-2">
            <Button size="xs" variant="ghost" onClick={() => onOpenChange(false)}>取消</Button>
            <Button size="xs" onClick={onConfirm}>确认归档并保存新版</Button>
          </div>
        </DialogPopup>
      </DialogPortal>
    </Dialog>
  );
}

export function ExcludeCasesDialog({
  open,
  keys,
  names,
  reason,
  onOpenChange,
  onReasonChange,
  onConfirm,
}: {
  open: boolean;
  keys: readonly string[];
  names: Record<string, string>;
  reason: string;
  onOpenChange: (open: boolean) => void;
  onReasonChange: (next: string) => void;
  onConfirm: () => void;
}) {
  const who = keys.map((k) => names[k] || k).join("、");
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogPortal>
        <DialogOverlay />
        <DialogPopup className="max-w-md p-5">
          <DialogTitle className="font-serif text-base font-semibold">
            排除 {keys.length} 例（资料有误）
          </DialogTitle>
          <p className="mt-2 text-xs text-xy-text">{who}</p>
          <p className="mt-1 text-xs leading-relaxed text-xy-text-secondary">
            请写明资料有误的原因（至少 2 个字）。排除名单与理由会写入命题规则，任何复核者都能看到。
          </p>
          <Input
            aria-label="排除原因"
            value={reason}
            onChange={(e) => onReasonChange(e.target.value)}
            placeholder="如：出生时刻存在争议，资料等级应降为 C"
            className="mt-3 text-xs"
          />
          <div className="mt-4 flex justify-end gap-2">
            <Button size="xs" variant="ghost" onClick={() => onOpenChange(false)}>取消</Button>
            <Button size="xs" disabled={reason.trim().length < 2} onClick={onConfirm}>
              确认排除
            </Button>
          </div>
        </DialogPopup>
      </DialogPortal>
    </Dialog>
  );
}

export function VersionsHistoryDialog({
  open,
  entry,
  techOptions,
  onOpenChange,
  onCreateFromVersion,
}: {
  open: boolean;
  entry: VerifyClaimEntry | null;
  techOptions: readonly VerifyTechniqueOption[];
  onOpenChange: (open: boolean) => void;
  onCreateFromVersion: (version: VerifyClaimVersion, index: number) => void;
}) {
  const versions = entry?.versions || [];
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogPortal>
        <DialogOverlay />
        <DialogPopup className="max-w-xl p-5">
          <DialogTitle className="font-serif text-base font-semibold">
            锁定修订留档（仅追加，共 {versions.length} 版）
          </DialogTitle>
          <div className="mt-3 flex max-h-96 flex-col gap-2.5 overflow-y-auto text-xs">
            {versions.length === 0 ? (
              <div className="py-6 text-center text-xy-text-muted">暂无历史修订留档</div>
            ) : (
              versions.map((v, idx) => {
                const newer = idx === 0 ? entry?.claim : versions[idx - 1]?.claim;
                const diffs = claimChangesText(v.claim, newer, techOptions);
                return (
                  <div key={`${v.fp}-${idx}`} className="rounded-md border border-xy-border bg-xy-surface p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-xy-text">
                        第 {versions.length - idx} 版 · 锁定于 {formatFullTime(v.lockedAt)}
                      </span>
                      <Badge variant={v.sawResult ? "warning" : "outline"} className="text-[10px]">
                        {v.sawResult ? "看过全量结果后修订" : "看结果前修订"}
                      </Badge>
                    </div>
                    <code className="mt-1 block break-all font-mono text-[11px] text-xy-text-muted">
                      {fpGroups(v.fp)}
                    </code>
                    <div className="mt-1 text-xy-text-secondary">修订原因：{v.reason || "未填写"}</div>
                    {diffs.length > 0 && (
                      <div className="mt-1 text-xy-text-muted">与下一版差异：{diffs.join("；")}</div>
                    )}
                    <div className="mt-2 flex justify-end">
                      <Button size="xs" variant="outline" onClick={() => onCreateFromVersion(v, idx)}>
                        用这一版另建一条
                      </Button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </DialogPopup>
      </DialogPortal>
    </Dialog>
  );
}

/** Preserves exact recycle bin semantics & accessible labels tested by v316-verify-kernel.test.ts. */
export function TrashBinDialog({
  open,
  trash,
  trashError,
  trashDeleteId,
  onOpenChange,
  onRestore,
  onAskPermanentDelete,
  onCancelPermanentDelete,
  onConfirmPermanentDelete,
}: {
  open: boolean;
  trash: readonly VerifyClaimEntry[];
  trashError: string;
  trashDeleteId: string | null;
  onOpenChange: (open: boolean) => void;
  onRestore: (id: string) => void;
  onAskPermanentDelete: (id: string) => void;
  onCancelPermanentDelete: () => void;
  onConfirmPermanentDelete: (id: string) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogPortal>
        <DialogOverlay />
        <DialogPopup className="max-w-lg p-5">
          <DialogTitle className="font-serif text-base font-semibold">已删除断语回收站</DialogTitle>
          {trashError && <p role="alert" className="mt-2 text-xs text-xy-danger">{trashError}</p>}
          <div className="mt-3 flex max-h-72 flex-col gap-2 overflow-y-auto text-xs">
            {trash.length === 0 ? (
              <div className="py-6 text-center text-xy-text-muted">回收站为空</div>
            ) : (
              trash.map((t) => (
                <div
                  key={t.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded border border-xy-border bg-xy-surface p-2.5"
                >
                  {trashDeleteId === t.id ? (
                    <>
                      <span>永久删除「{t.title}」？此操作不可恢复。</span>
                      <div className="flex flex-wrap gap-1.5">
                        <Button size="xs" variant="outline" onClick={onCancelPermanentDelete}>取消</Button>
                        <Button size="xs" variant="destructive" onClick={() => onConfirmPermanentDelete(t.id)}>
                          确认删除
                        </Button>
                      </div>
                    </>
                  ) : (
                    <>
                      <span className="font-serif font-semibold">{t.title}</span>
                      <div className="flex flex-wrap gap-1.5">
                        <Button size="xs" variant="outline" onClick={() => onRestore(t.id)}>放回断语库</Button>
                        <Button size="xs" variant="ghost" onClick={() => onAskPermanentDelete(t.id)}>永久删除</Button>
                      </div>
                    </>
                  )}
                </div>
              ))
            )}
          </div>
        </DialogPopup>
      </DialogPortal>
    </Dialog>
  );
}
