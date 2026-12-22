import React from "react";
import { ExternalLink, X } from "lucide-react";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "../components/ui/dialog";
import { DianjiOfflineManagementPanel } from "./DianjiOfflineManagementPanel";
import type { DianjiAboutResponse } from "./dianjiTypes";

export function DianJiWorkspaceDialogs({
  offlineOpen,
  onChangeOfflineOpen,
  aboutOpen,
  onChangeAboutOpen,
  aboutData,
}: {
  offlineOpen: boolean;
  onChangeOfflineOpen: (open: boolean) => void;
  aboutOpen: boolean;
  onChangeAboutOpen: (open: boolean) => void;
  aboutData: DianjiAboutResponse | null;
}) {
  return (
    <>
      <Dialog open={offlineOpen} onOpenChange={onChangeOfflineOpen}>
        <DialogContent showCloseButton={false} className="sm:max-w-lg p-0" data-testid="dianji-offline-dialog">
          <div className="flex max-h-[82vh] flex-col gap-4 overflow-y-auto p-5 text-xs leading-relaxed">
            <div className="flex items-start justify-between gap-3 border-b border-xy-border pb-3">
              <div>
                <DialogTitle className="font-serif text-lg font-semibold">
                  本地离线阅读与书库管理
                </DialogTitle>
                <p className="mt-1 text-xy-text-muted">
                  断网或外出时亦可随时研读古籍、检索全文，并完整保留版本与开放来源署名。
                </p>
              </div>
              <Button variant="ghost" size="icon-xs" aria-label="关闭离线管理" onClick={() => onChangeOfflineOpen(false)}>
                <X className="size-4" />
              </Button>
            </div>

            <DianjiOfflineManagementPanel />
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={aboutOpen} onOpenChange={onChangeAboutOpen}>
        <DialogContent showCloseButton={false} className="sm:max-w-2xl p-0">
          <div className="flex max-h-[82vh] flex-col gap-4 overflow-y-auto p-5 text-xs leading-relaxed">
            <div className="flex items-start justify-between gap-3 border-b border-xy-border pb-3">
              <div>
                <DialogTitle className="font-serif text-lg font-semibold">
                  典籍书库 · 开放来源与许可声明
                </DialogTitle>
                <p className="mt-1 text-xy-text-muted">
                  古籍书库收录 186 种术数典籍，保留原出处、版次与开放许可署名。
                </p>
              </div>
              <Button variant="ghost" size="icon-xs" aria-label="关闭许可声明" onClick={() => onChangeAboutOpen(false)}>
                <X className="size-4" />
              </Button>
            </div>

            <div className="rounded-lg border border-xy-border bg-xy-surface-sunken p-3.5 text-xy-text">
              {aboutData?.statement ??
                "古籍原作属公版；本库的数字文本取自漢籍リポジトリ (Kanripo) 与中文维基文库 (Wikisource)，按「署名—相同方式共享 4.0 (CC BY-SA 4.0)」许可使用；影印本取自维基共享资源 (Wikimedia Commons) 公有领域扫描件。"}
            </div>

            {aboutData?.providers && (
              <div className="grid gap-2.5">
                {aboutData.providers.map((p) => (
                  <div key={p.key} className="rounded-lg border border-xy-border bg-xy-surface p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <strong className="text-sm text-xy-text">{p.name}</strong>
                      <div className="flex items-center gap-1.5">
                        <Badge variant="outline">{p.books} 种</Badge>
                        <Badge variant="secondary">{p.license}</Badge>
                      </div>
                    </div>
                    <p className="mt-1 text-xy-text-secondary">{p.note}</p>
                    <a
                      href={p.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-1 inline-flex items-center gap-1 text-xy-accent underline"
                    >
                      {p.url} <ExternalLink className="size-3" />
                    </a>
                  </div>
                ))}
              </div>
            )}

            {aboutData?.readingLayerNote && (
              <div className="rounded-lg border border-xy-border bg-xy-surface-sunken p-3 text-xy-text-secondary">
                <strong className="text-xy-text">阅读层与底本层说明：</strong>
                {aboutData.readingLayerNote}
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
