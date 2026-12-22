import React, { type RefObject } from "react";
import {
  BookOpen,
  CheckCircle2,
  CloudUpload,
  Download,
  FileText,
  HardDrive,
  Pencil,
  Trash2,
  X,
} from "lucide-react";
import { formatStorageQuota } from "../../../shared/ai/subscription-presets.mjs";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "../components/ui/dialog";
import { Input } from "../components/ui/input";
import type { CloudDianjiFile } from "./cloudDianjiClient";
import type { CloudBookOfflineState } from "./cloudDianjiOfflineStore";
import { charCountText } from "./dianjiText";

const FORMAT_ACCEPT = ".txt,.md,.pdf,.epub";

function formatShortDate(iso: string): string {
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return "";
  return new Intl.DateTimeFormat("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function DianJiCloudUploadBox({
  fileInputRef,
  selectedFile,
  uploadTitle,
  uploadAuthor,
  uploadCategory,
  uploading,
  dragOver,
  onSetDragOver,
  onPickedFile,
  onChangeTitle,
  onChangeAuthor,
  onChangeCategory,
  onCancelSelection,
  onSubmit,
}: {
  fileInputRef: RefObject<HTMLInputElement | null>;
  selectedFile: File | null;
  uploadTitle: string;
  uploadAuthor: string;
  uploadCategory: string;
  uploading: boolean;
  dragOver: boolean;
  onSetDragOver: (over: boolean) => void;
  onPickedFile: (file: File | null | undefined) => void;
  onChangeTitle: (value: string) => void;
  onChangeAuthor: (value: string) => void;
  onChangeCategory: (value: string) => void;
  onCancelSelection: () => void;
  onSubmit: (e: React.FormEvent) => void;
}) {
  return (
    <form className="xy-dianji-cloud-upload-box" onSubmit={onSubmit}>
      <div
        className={`xy-dianji-cloud-dropzone${dragOver ? " is-drag-over" : ""}`}
        onDragOver={(e) => {
          e.preventDefault();
          onSetDragOver(true);
        }}
        onDragLeave={() => onSetDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          onSetDragOver(false);
          onPickedFile(e.dataTransfer.files?.[0]);
        }}
      >
        <CloudUpload className="size-5 text-xy-accent" aria-hidden="true" />
        <div className="xy-dianji-cloud-dropcopy">
          <strong>{selectedFile ? `已选文件：${selectedFile.name}` : "上传自定义典籍至云端"}</strong>
          <span>
            {selectedFile
              ? `大小 ${formatStorageQuota(selectedFile.size)} · 确认下方书目信息后点击开始上传`
              : "拖拽文件到此处或点击选择 · 支持 .txt（UTF-8 / GBK）、.md、.epub、.pdf，单文件不超过 50 MB"}
          </span>
        </div>
        <input
          ref={fileInputRef}
          type="file"
          accept={FORMAT_ACCEPT}
          aria-label="选择要上传的典籍文件"
          className="xy-dianji-cloud-file-input"
          onChange={(e) => onPickedFile(e.target.files?.[0])}
        />
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={uploading}
          onClick={() => fileInputRef.current?.click()}
        >
          {selectedFile ? "重新选择文件" : "选择本地文件"}
        </Button>
      </div>

      {selectedFile && (
        <div className="xy-dianji-cloud-meta-form">
          <label className="xy-dianji-cloud-field">
            <span>书名</span>
            <Input
              value={uploadTitle}
              onChange={(e) => onChangeTitle(e.target.value)}
              maxLength={180}
              placeholder="留空自动从文件名提取"
            />
          </label>
          <label className="xy-dianji-cloud-field">
            <span>作者 / 辑注（选填）</span>
            <Input
              value={uploadAuthor}
              onChange={(e) => onChangeAuthor(e.target.value)}
              maxLength={100}
              placeholder="如：无名氏"
            />
          </label>
          <label className="xy-dianji-cloud-field">
            <span>分类</span>
            <Input
              value={uploadCategory}
              onChange={(e) => onChangeCategory(e.target.value)}
              maxLength={50}
              placeholder="自藏典籍"
            />
          </label>
          <div className="xy-dianji-cloud-form-actions">
            <Button type="button" size="sm" variant="ghost" disabled={uploading} onClick={onCancelSelection}>
              取消
            </Button>
            <Button type="submit" size="sm" variant="default" disabled={uploading}>
              <CloudUpload className="size-3.5" />
              {uploading ? "上传解析中…" : "确认上传至云盘"}
            </Button>
          </div>
        </div>
      )}
    </form>
  );
}

export function DianJiCloudFileList({
  loading,
  files,
  offlineBooksById = {},
  activeSyncFileId = null,
  cachingBookId = null,
  confirmDeleteId,
  deletingId,
  downloadingId,
  pdfBusyId,
  onOpenFile,
  onCacheOffline,
  onRemoveOffline,
  onBeginEdit,
  onDownload,
  onRequestDelete,
  onCancelDelete,
  onConfirmDelete,
}: {
  loading: boolean;
  files: CloudDianjiFile[];
  offlineBooksById?: Record<string, CloudBookOfflineState>;
  activeSyncFileId?: string | null;
  cachingBookId?: string | null;
  confirmDeleteId: string | null;
  deletingId: string | null;
  downloadingId: string | null;
  pdfBusyId: string | null;
  onOpenFile: (file: CloudDianjiFile) => void;
  onCacheOffline?: (file: CloudDianjiFile) => void;
  onRemoveOffline?: (file: CloudDianjiFile) => void;
  onBeginEdit: (file: CloudDianjiFile) => void;
  onDownload: (file: CloudDianjiFile) => void;
  onRequestDelete: (id: string) => void;
  onCancelDelete: () => void;
  onConfirmDelete: (file: CloudDianjiFile) => void;
}) {
  if (loading && files.length === 0) {
    return <div className="xy-dianji-empty-state">正在读取云盘典籍列表…</div>;
  }
  if (files.length === 0) {
    return (
      <div className="xy-dianji-empty-state">
        <FileText className="size-6 opacity-50" aria-hidden="true" />
        <p>云端典籍库暂无藏书</p>
      </div>
    );
  }
  return (
    <div className="xy-dianji-cloud-list">
      {files.map((file) => {
        const isPdf = file.format === "pdf";
        const confirmingDelete = confirmDeleteId === file.id;
        const offlineState = offlineBooksById[file.id];
        const isOfflineReady = Boolean(offlineState?.complete && (!offlineState.updatedAt || offlineState.updatedAt === file.updatedAt));
        const isSyncingThis = activeSyncFileId === file.id || cachingBookId === file.id;
        return (
          <article key={file.id} className="xy-dianji-cloud-item">
            <div className="xy-dianji-cloud-item-main">
              <div className="xy-dianji-cloud-item-head">
                <h3 className="xy-dianji-cloud-item-title">{file.title}</h3>
                <Badge variant="outline">{file.format.toUpperCase()}</Badge>
                <Badge variant="secondary">{file.category || "自藏典籍"}</Badge>
                {isSyncingThis ? (
                  <Badge variant="outline" className="text-[10px]">离线缓存中…</Badge>
                ) : isOfflineReady ? (
                  <Badge variant="success" className="inline-flex items-center gap-1 text-[10px]">
                    <CheckCircle2 className="size-3" aria-hidden="true" /> 已离线
                  </Badge>
                ) : offlineState && offlineState.cachedChapters > 0 ? (
                  <Badge variant="outline" className="text-[10px] tabular-nums">
                    已缓存 {offlineState.cachedChapters}/{offlineState.totalChapters} 卷
                  </Badge>
                ) : null}
              </div>
              <p className="xy-dianji-cloud-item-meta">
                {file.author ? `${file.author} · ` : ""}
                {formatStorageQuota(file.sizeBytes)}
                {!isPdf && ` · ${file.chapterCount} 卷 · ${charCountText(file.charCount)}`}
                {file.updatedAt ? ` · 更新于 ${formatShortDate(file.updatedAt)}` : ""}
              </p>
            </div>

            <div className="xy-dianji-cloud-item-actions">
              <Button
                type="button"
                size="sm"
                variant="default"
                disabled={pdfBusyId === file.id}
                onClick={() => onOpenFile(file)}
              >
                <BookOpen className="size-3.5" />
                {pdfBusyId === file.id ? "加载中…" : isPdf ? (isOfflineReady ? "打开 PDF" : "在线预览 PDF") : "打开阅读"}
              </Button>
              {onCacheOffline && !isOfflineReady && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={isSyncingThis}
                  onClick={() => onCacheOffline(file)}
                >
                  <HardDrive className="size-3.5" />
                  {isSyncingThis ? "缓存中…" : "缓存离线"}
                </Button>
              )}
              {onRemoveOffline && isOfflineReady && isPdf && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => onRemoveOffline(file)}
                >
                  移除离线
                </Button>
              )}
              <Button type="button" size="sm" variant="outline" onClick={() => onBeginEdit(file)}>
                <Pencil className="size-3.5" />
                编辑信息
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={downloadingId === file.id}
                onClick={() => onDownload(file)}
              >
                <Download className="size-3.5" />
                {downloadingId === file.id ? "下载中…" : "下载"}
              </Button>
              {confirmingDelete ? (
                <>
                  <Button
                    type="button"
                    size="sm"
                    variant="destructive"
                    disabled={deletingId === file.id}
                    onClick={() => onConfirmDelete(file)}
                  >
                    {deletingId === file.id ? "删除中…" : "确认删除"}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={deletingId === file.id}
                    onClick={onCancelDelete}
                  >
                    取消
                  </Button>
                </>
              ) : (
                <Button type="button" size="sm" variant="ghost" onClick={() => onRequestDelete(file.id)}>
                  <Trash2 className="size-3.5" />
                  删除
                </Button>
              )}
            </div>
          </article>
        );
      })}
    </div>
  );
}

export function DianJiCloudDialogs({
  editing,
  editTitle,
  editAuthor,
  editCategory,
  editBusy,
  pdfPreview,
  onChangeEditTitle,
  onChangeEditAuthor,
  onChangeEditCategory,
  onCloseEdit,
  onSaveMeta,
  onClosePdf,
}: {
  editing: CloudDianjiFile | null;
  editTitle: string;
  editAuthor: string;
  editCategory: string;
  editBusy: boolean;
  pdfPreview: { title: string; filename: string; url: string } | null;
  onChangeEditTitle: (value: string) => void;
  onChangeEditAuthor: (value: string) => void;
  onChangeEditCategory: (value: string) => void;
  onCloseEdit: () => void;
  onSaveMeta: (e: React.FormEvent) => void;
  onClosePdf: () => void;
}) {
  return (
    <>
      <Dialog open={Boolean(editing)} onOpenChange={(open) => { if (!open && !editBusy) onCloseEdit(); }}>
        <DialogContent showCloseButton={false} className="sm:max-w-md p-5">
          <div className="flex items-start justify-between gap-2 pb-3 border-b border-xy-border">
            <DialogTitle className="font-serif text-base font-semibold">编辑云盘典籍信息</DialogTitle>
            <Button variant="ghost" size="icon-xs" aria-label="关闭编辑弹窗" onClick={() => !editBusy && onCloseEdit()}>
              <X className="size-4" />
            </Button>
          </div>
          <form className="flex flex-col gap-3 mt-3" onSubmit={onSaveMeta}>
            <label className="xy-dianji-cloud-field">
              <span>书名</span>
              <Input value={editTitle} onChange={(e) => onChangeEditTitle(e.target.value)} required maxLength={180} />
            </label>
            <label className="xy-dianji-cloud-field">
              <span>作者 / 辑注</span>
              <Input value={editAuthor} onChange={(e) => onChangeEditAuthor(e.target.value)} maxLength={100} />
            </label>
            <label className="xy-dianji-cloud-field">
              <span>分类</span>
              <Input value={editCategory} onChange={(e) => onChangeEditCategory(e.target.value)} maxLength={50} />
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="ghost" size="sm" disabled={editBusy} onClick={onCloseEdit}>
                取消
              </Button>
              <Button type="submit" variant="default" size="sm" disabled={editBusy}>
                {editBusy ? "保存中…" : "保存修改"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(pdfPreview)} onOpenChange={(open) => { if (!open) onClosePdf(); }}>
        <DialogContent showCloseButton={false} className="sm:max-w-4xl p-0">
          {pdfPreview && (
            <div className="flex flex-col h-[82vh]">
              <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-xy-border">
                <DialogTitle className="font-serif text-base font-semibold truncate">{pdfPreview.title}</DialogTitle>
                <div className="flex items-center gap-2">
                  <a href={pdfPreview.url} target="_blank" rel="noopener noreferrer" className="text-xs text-xy-accent underline">新标签打开</a>
                  <a href={pdfPreview.url} download={pdfPreview.filename} className="text-xs text-xy-accent underline">下载 PDF</a>
                  <Button type="button" variant="ghost" size="icon-xs" aria-label="关闭 PDF 预览" onClick={onClosePdf}>
                    <X className="size-4" />
                  </Button>
                </div>
              </div>
              <iframe src={pdfPreview.url} title={pdfPreview.title} className="xy-dianji-cloud-pdf-frame" />
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
