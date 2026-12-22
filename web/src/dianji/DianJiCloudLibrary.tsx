import React, { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Crown, HardDrive, LogIn, RefreshCw, WifiOff } from "lucide-react";
import { formatStorageQuota } from "../../../shared/ai/subscription-presets.mjs";
import { ApiError } from "../api";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { queryKeys } from "../platform/queryClient";
import type { Session } from "../types";
import {
  deleteCloudDianjiFile,
  fetchCloudDianjiBlobUrl,
  fetchCloudDianjiFiles,
  toCloudBookId,
  updateCloudDianjiMeta,
  uploadCloudDianjiFile,
  type CloudDianjiFile,
  type CloudDriveQuota,
} from "./cloudDianjiClient";
import {
  cacheCloudBookOnDemand,
  getCloudDianjiOfflineSnapshot,
  removeCloudBookOfflineCache,
  scheduleCloudDianjiBackgroundSync,
  subscribeCloudDianjiOffline,
  syncCloudDianjiBooksNow,
} from "./cloudDianjiOfflineManager";
import { DianJiCloudDialogs, DianJiCloudFileList, DianJiCloudUploadBox } from "./DianJiCloudSections";

export interface DianJiCloudLibraryProps {
  session?: Session | null;
  onLogin?: () => void;
  onOpenMemberPage?: () => void;
  onOpenCloudBook: (cloudBookId: string, chapter?: number) => void;
}

const TIER_LABEL: Record<CloudDriveQuota["tierKey"], string> = {
  free: "Free · 限时免费",
  go: "Go 会员",
  plus: "Plus 会员",
  pro: "Pro 会员",
};

function errorMessage(err: unknown, fallback: string): string {
  if (err instanceof ApiError && err.message) return err.message;
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

export function DianJiCloudLibrary({
  session,
  onLogin,
  onOpenMemberPage,
  onOpenCloudBook,
}: DianJiCloudLibraryProps) {
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [quota, setQuota] = useState<CloudDriveQuota | null>(null);
  const [files, setFiles] = useState<CloudDianjiFile[]>([]);
  const [fromOfflineCache, setFromOfflineCache] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [feedback, setFeedback] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [cachingBookId, setCachingBookId] = useState<string | null>(null);

  const cloudOffline = useSyncExternalStore(
    subscribeCloudDianjiOffline,
    getCloudDianjiOfflineSnapshot,
    getCloudDianjiOfflineSnapshot,
  );

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploadTitle, setUploadTitle] = useState("");
  const [uploadAuthor, setUploadAuthor] = useState("");
  const [uploadCategory, setUploadCategory] = useState("自藏典籍");
  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);

  const [editing, setEditing] = useState<CloudDianjiFile | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editAuthor, setEditAuthor] = useState("");
  const [editCategory, setEditCategory] = useState("");
  const [editBusy, setEditBusy] = useState(false);

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [pdfPreview, setPdfPreview] = useState<{ title: string; filename: string; url: string } | null>(null);
  const [pdfBusyId, setPdfBusyId] = useState<string | null>(null);

  const loadFiles = useCallback(async () => {
    if (!session) {
      setQuota(null);
      setFiles([]);
      setLoadError("");
      return;
    }
    setLoading(true);
    setLoadError("");
    try {
      const res = await fetchCloudDianjiFiles();
      setQuota(res.quota);
      setFiles(res.files);
      setFromOfflineCache(Boolean(res.fromOfflineCache));
      if (!res.fromOfflineCache && res.files.length > 0 && session?.user.id) {
        scheduleCloudDianjiBackgroundSync({
          userId: session.user.id,
          files: res.files,
          priority: "foreground",
        });
      }
    } catch (err) {
      setLoadError(errorMessage(err, "云盘典籍列表加载失败，请稍后重试"));
    } finally {
      setLoading(false);
    }
  }, [session]);

  useEffect(() => {
    void loadFiles();
  }, [loadFiles]);

  useEffect(() => {
    return () => {
      if (pdfPreview?.url) {
        URL.revokeObjectURL(pdfPreview.url);
      }
    };
  }, [pdfPreview]);

  const handlePickedFile = (file: File | null | undefined) => {
    if (!file) return;
    setSelectedFile(file);
    const stem = file.name.replace(/\.[^.]+$/, "").trim();
    setUploadTitle(stem || "未命名典籍");
    setFeedback(null);
  };

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile || uploading) return;
    setUploading(true);
    setFeedback(null);
    try {
      const res = await uploadCloudDianjiFile({
        file: selectedFile,
        title: uploadTitle.trim() || undefined,
        author: uploadAuthor.trim() || undefined,
        category: uploadCategory.trim() || undefined,
      });
      setQuota(res.quota);
      setFiles((prev) => {
        const next = [res.file, ...prev.filter((item) => item.id !== res.file.id)];
        if (session?.user.id) {
          scheduleCloudDianjiBackgroundSync({ userId: session.user.id, files: next, priority: "foreground" });
        }
        return next;
      });
      setSelectedFile(null);
      setUploadTitle("");
      setUploadAuthor("");
      setUploadCategory("自藏典籍");
      if (fileInputRef.current) fileInputRef.current.value = "";
      setFeedback({
        tone: "ok",
        text: `已上传《${res.file.title}》至个人云盘（${res.file.format.toUpperCase()} · ${formatStorageQuota(res.file.sizeBytes)}）。`,
      });
    } catch (err) {
      setFeedback({
        tone: "error",
        text: errorMessage(err, "上传失败，请检查文件格式与可用空间"),
      });
    } finally {
      setUploading(false);
    }
  };

  const handleOpenFile = async (file: CloudDianjiFile) => {
    if (file.format !== "pdf") {
      onOpenCloudBook(toCloudBookId(file.id), 0);
      return;
    }
    setPdfBusyId(file.id);
    setFeedback(null);
    try {
      const { url } = await fetchCloudDianjiBlobUrl(file.id, false, undefined, file.updatedAt);
      setPdfPreview((prev) => {
        if (prev?.url) URL.revokeObjectURL(prev.url);
        return { title: file.title, filename: file.originalFilename, url };
      });
    } catch (err) {
      setFeedback({
        tone: "error",
        text: errorMessage(err, "PDF 原文打开失败，请重试或下载查看"),
      });
    } finally {
      setPdfBusyId(null);
    }
  };

  const handleDownload = async (file: CloudDianjiFile) => {
    setDownloadingId(file.id);
    try {
      const { url } = await fetchCloudDianjiBlobUrl(file.id, true, undefined, file.updatedAt);
      const a = document.createElement("a");
      a.href = url;
      a.download = file.originalFilename || `${file.title}.${file.format}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      setFeedback({
        tone: "error",
        text: errorMessage(err, "文件下载失败，请稍后重试"),
      });
    } finally {
      setDownloadingId(null);
    }
  };

  const handleCacheSingleBook = async (file: CloudDianjiFile) => {
    if (cachingBookId) return;
    setCachingBookId(file.id);
    setFeedback(null);
    try {
      await cacheCloudBookOnDemand(file);
      setFeedback({ tone: "ok", text: `《${file.title}》已离线缓存在本机，断网亦可随时打开。` });
    } catch (err) {
      setFeedback({
        tone: "error",
        text: errorMessage(err, `《${file.title}》离线缓存失败，请稍后重试`),
      });
    } finally {
      setCachingBookId(null);
    }
  };

  const handleRemoveSingleBookCache = async (file: CloudDianjiFile) => {
    await removeCloudBookOfflineCache(file.id);
    setFeedback({ tone: "ok", text: `已移除《${file.title}》的本机离线副本（云端文件保留）。` });
  };

  const handleSaveMeta = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing || editBusy) return;
    const cleanTitle = editTitle.trim();
    if (!cleanTitle) {
      setFeedback({ tone: "error", text: "书名不能为空" });
      return;
    }
    setEditBusy(true);
    try {
      const updated = await updateCloudDianjiMeta(editing.id, {
        title: cleanTitle,
        author: editAuthor.trim(),
        category: editCategory.trim() || "自藏典籍",
      });
      setFiles((prev) => {
        const next = prev.map((item) => (item.id === updated.id ? updated : item));
        if (session?.user.id) {
          scheduleCloudDianjiBackgroundSync({ userId: session.user.id, files: next, priority: "foreground" });
        }
        return next;
      });
      void queryClient.invalidateQueries({ queryKey: queryKeys.dianji.book(toCloudBookId(updated.id)) });
      setEditing(null);
      setFeedback({ tone: "ok", text: `已更新《${updated.title}》书目信息。` });
    } catch (err) {
      setFeedback({
        tone: "error",
        text: errorMessage(err, "书目信息更新失败"),
      });
    } finally {
      setEditBusy(false);
    }
  };

  const handleConfirmDelete = async (file: CloudDianjiFile) => {
    if (deletingId) return;
    setDeletingId(file.id);
    try {
      const res = await deleteCloudDianjiFile(file.id);
      setQuota(res.quota);
      setFiles((prev) => prev.filter((item) => item.id !== file.id));
      setConfirmDeleteId(null);
      void queryClient.invalidateQueries({ queryKey: queryKeys.dianji.book(toCloudBookId(file.id)) });
      setFeedback({ tone: "ok", text: `已删除《${file.title}》，云盘空间已释放。` });
    } catch (err) {
      setFeedback({
        tone: "error",
        text: errorMessage(err, "删除失败，请稍后重试"),
      });
    } finally {
      setDeletingId(null);
    }
  };

  if (!session) {
    return (
      <section className="xy-dianji-cloud-root" aria-label="我的云典">
        <div className="xy-dianji-cloud-empty">
          <HardDrive className="size-8 text-xy-accent" aria-hidden="true" />
          <h2 className="xy-dianji-cloud-empty-title">个人云端典籍库</h2>
          <p className="xy-dianji-cloud-empty-desc">
            支持上传自定义古籍与研究文献（TXT / MD / PDF / EPUB）至云端长期保存、分章阅读与多端同步。Go 档享 500 MB、Plus 享 2 GB、Pro 享 10 GB 云盘空间。
          </p>
          {onLogin && (
            <Button type="button" variant="default" size="sm" onClick={onLogin}>
              <LogIn className="size-3.5" />
              登录查看我的云典
            </Button>
          )}
        </div>
      </section>
    );
  }

  const usedBytes = quota?.usedBytes ?? 0;
  const quotaBytes = quota?.quotaBytes ?? 0;
  const usagePercent = quotaBytes > 0 ? Math.min(100, Math.round((usedBytes / quotaBytes) * 100)) : 0;
  const freeNoQuota = quota !== null && quota.quotaBytes <= 0;

  return (
    <section className="xy-dianji-cloud-root" aria-label="我的云典">
      <div className="xy-dianji-cloud-quota-card">
        <div className="xy-dianji-cloud-quota-info">
          <div className="xy-dianji-cloud-quota-head">
            <HardDrive className="size-4 text-xy-accent" aria-hidden="true" />
            <h2 className="xy-dianji-cloud-quota-title">我的云盘典籍空间</h2>
            {quota && <Badge variant="secondary">{TIER_LABEL[quota.tierKey]}</Badge>}
          </div>
          <p className="xy-dianji-cloud-quota-stats">
            {quota
              ? quota.quotaBytes > 0
                ? `已用 ${formatStorageQuota(quota.usedBytes)} / ${formatStorageQuota(quota.quotaBytes)}（共 ${files.length} 部典籍 · 单文件上限 ${formatStorageQuota(quota.maxFileBytes)}）`
                : `Free 限时免费档暂不提供云盘空间（已存 ${files.length} 部典籍）`
              : "正在查询云盘配额…"}
          </p>
          {quota && quota.quotaBytes > 0 && (
            <div className="xy-dianji-cloud-meter" aria-hidden="true">
              <div className="xy-dianji-cloud-meter-fill" style={{ width: `${usagePercent}%` }} />
            </div>
          )}
        </div>
        <div className="xy-dianji-cloud-quota-actions">
          {files.length > 0 && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={cloudOffline.syncing || fromOfflineCache}
              onClick={() => void syncCloudDianjiBooksNow({ userId: session.user.id, files, manual: true })}
            >
              <CheckCircle2 className={`size-3.5 ${cloudOffline.syncing ? "animate-pulse text-xy-accent" : "text-xy-success"}`} />
              {cloudOffline.syncing
                ? `同步中 ${cloudOffline.doneBooks}/${cloudOffline.totalBooks || files.length}`
                : `已离线 ${cloudOffline.summary.completeBookCount}/${files.length}`}
            </Button>
          )}
          <Button type="button" variant="ghost" size="sm" disabled={loading} onClick={() => void loadFiles()}>
            <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} />
            刷新列表
          </Button>
          {onOpenMemberPage && (
            <Button type="button" variant={freeNoQuota ? "default" : "outline"} size="sm" onClick={onOpenMemberPage}>
              <Crown className="size-3.5" />
              {freeNoQuota ? "升级开通云盘空间" : "管理会员与扩容"}
            </Button>
          )}
        </div>
      </div>

      {fromOfflineCache && (
        <div className="xy-dianji-cloud-notice" role="status">
          <p className="inline-flex items-center gap-1.5">
            <WifiOff className="size-3.5 shrink-0" aria-hidden="true" />
            <span>当前处于离线状态，正在浏览本机已缓存的云典书单；标有「已离线」的典籍可直接打开阅读。</span>
          </p>
        </div>
      )}

      {freeNoQuota && (
        <div className="xy-dianji-cloud-notice" role="status">
          <p>
            {files.length > 0
              ? "当前账号会员已到期，暂无上传新典籍权限；你此前保存至云端的典籍仍可正常阅读、下载与删除，续费会员即可恢复上传。"
              : "Free 限时免费档不提供云盘空间；升级至 Go（500 MB）、Plus（2 GB）或 Pro（10 GB）后，即可上传个人典籍（TXT / MD / PDF / EPUB）至云端永久保存与跨端阅读。"}
          </p>
          {onOpenMemberPage && (
            <Button type="button" size="sm" variant="outline" onClick={onOpenMemberPage}>
              查看会员套餐
            </Button>
          )}
        </div>
      )}

      {quota?.uploadAllowed && (
        <DianJiCloudUploadBox
          fileInputRef={fileInputRef}
          selectedFile={selectedFile}
          uploadTitle={uploadTitle}
          uploadAuthor={uploadAuthor}
          uploadCategory={uploadCategory}
          uploading={uploading}
          dragOver={dragOver}
          onSetDragOver={setDragOver}
          onPickedFile={handlePickedFile}
          onChangeTitle={setUploadTitle}
          onChangeAuthor={setUploadAuthor}
          onChangeCategory={setUploadCategory}
          onCancelSelection={() => {
            setSelectedFile(null);
            if (fileInputRef.current) fileInputRef.current.value = "";
          }}
          onSubmit={(e) => void handleUploadSubmit(e)}
        />
      )}

      {feedback && (
        <div
          className={`xy-dianji-cloud-feedback${feedback.tone === "error" ? " is-error" : ""}`}
          role={feedback.tone === "error" ? "alert" : "status"}
        >
          {feedback.text}
        </div>
      )}

      {loadError && (
        <div className="xy-dianji-cloud-feedback is-error" role="alert">
          {loadError}
        </div>
      )}

      <DianJiCloudFileList
        loading={loading}
        files={files}
        offlineBooksById={cloudOffline.summary.booksById}
        activeSyncFileId={cloudOffline.activeFileId}
        cachingBookId={cachingBookId}
        confirmDeleteId={confirmDeleteId}
        deletingId={deletingId}
        downloadingId={downloadingId}
        pdfBusyId={pdfBusyId}
        onOpenFile={(file) => void handleOpenFile(file)}
        onCacheOffline={(file) => void handleCacheSingleBook(file)}
        onRemoveOffline={(file) => void handleRemoveSingleBookCache(file)}
        onBeginEdit={(file) => {
          setEditing(file);
          setEditTitle(file.title);
          setEditAuthor(file.author);
          setEditCategory(file.category || "自藏典籍");
        }}
        onDownload={(file) => void handleDownload(file)}
        onRequestDelete={setConfirmDeleteId}
        onCancelDelete={() => setConfirmDeleteId(null)}
        onConfirmDelete={(file) => void handleConfirmDelete(file)}
      />

      <DianJiCloudDialogs
        editing={editing}
        editTitle={editTitle}
        editAuthor={editAuthor}
        editCategory={editCategory}
        editBusy={editBusy}
        pdfPreview={pdfPreview}
        onChangeEditTitle={setEditTitle}
        onChangeEditAuthor={setEditAuthor}
        onChangeEditCategory={setEditCategory}
        onCloseEdit={() => setEditing(null)}
        onSaveMeta={(e) => void handleSaveMeta(e)}
        onClosePdf={() =>
          setPdfPreview((prev) => {
            if (prev?.url) URL.revokeObjectURL(prev.url);
            return null;
          })
        }
      />
    </section>
  );
}
