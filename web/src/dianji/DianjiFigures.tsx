import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { OPEN_SOURCE_META } from "../../../shared/legal/openSourceNotices";
import { Button } from "../components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "../components/ui/dialog";
import { Input } from "../components/ui/input";
import { openExternalUrl } from "../platform/tauriBridge";
import { installDianjiFigurePack, readDianjiFigurePack } from "./dianjiFigurePack";
import {
  fetchDianjiFigure,
  fetchDianjiFigureStatus,
  hasDianjiFigureService,
  putDianjiFigure,
  removeDianjiFigures,
  type DianjiFigureStatus,
} from "./dianjiFigureService";

const releases = `${OPEN_SOURCE_META.xingqueRepoUrl}/releases`;

const FigureContext = createContext({
  available: false,
  status: null as DianjiFigureStatus | null,
  version: 0,
  load: () => {},
  open: () => {},
});

export function DianjiFigures({ children }: { children: ReactNode }) {
  const available = hasDianjiFigureService();
  const [status, setStatus] = useState<DianjiFigureStatus | null>(null);
  const [version, setVersion] = useState(0);
  const [open, setOpen] = useState(false);
  const [reading, setReading] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [removing, setRemoving] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [message, setMessage] = useState("");
  const [statusError, setStatusError] = useState(false);
  const statusRequest = useRef<AbortController | null>(null);
  const installRequest = useRef<AbortController | null>(null);
  const mounted = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      statusRequest.current?.abort();
      statusRequest.current = null;
      installRequest.current?.abort();
    };
  }, []);

  const load = useCallback(() => {
    if (!available || statusRequest.current) return;
    const request = new AbortController();
    statusRequest.current = request;
    fetchDianjiFigureStatus(request.signal).then((value) => {
      if (!request.signal.aborted) {
        setStatus(value);
        setStatusError(false);
      }
    }).catch(() => {
      if (!request.signal.aborted) setStatusError(true);
    }).finally(() => {
      if (statusRequest.current === request) statusRequest.current = null;
    });
  }, [available]);

  const refresh = () => {
    if (!mounted.current) return;
    statusRequest.current?.abort();
    statusRequest.current = null;
    setVersion((current) => current + 1);
    load();
  };

  const show = () => {
    setOpen(true);
    load();
  };

  const install = async (file: File) => {
    if (installRequest.current || removing) return;
    const request = new AbortController();
    installRequest.current = request;
    setReading(true);
    setMessage("");
    try {
      const pack = await readDianjiFigurePack(await file.arrayBuffer());
      setReading(false);
      if (!request.signal.aborted) setProgress({ done: 0, total: pack.entries.length });
      const result = await installDianjiFigurePack(pack, putDianjiFigure, request.signal, (done, total) => {
        setProgress({ done, total });
      });
      setMessage(`${result.cancelled ? "安装已取消。已安装的图版会保留。" : ""}新增 ${result.written} 幅，已有 ${result.skipped} 幅，${result.failed} 幅未装上，包内缺少 ${result.missing} 幅。`);
    } catch (error) {
      setMessage(error instanceof Error && !(error instanceof SyntaxError) ? error.message : "图版清单格式有误");
    } finally {
      installRequest.current = null;
      setReading(false);
      setProgress(null);
      refresh();
    }
  };

  const remove = async () => {
    setRemoving(true);
    setConfirmRemove(false);
    setMessage("");
    try {
      const { removed } = await removeDianjiFigures();
      setMessage(`已卸载 ${removed} 幅图版。`);
    } catch {
      setMessage("卸载图版失败，请重试。");
    } finally {
      setRemoving(false);
      refresh();
    }
  };

  const busy = reading || progress !== null || removing;
  return (
    <FigureContext.Provider value={{ available, status, version, load, open: show }}>
      {children}
      <Dialog open={open} onOpenChange={(next) => {
        setOpen(next);
        if (!next) setConfirmRemove(false);
      }}>
        <DialogContent>
          <DialogTitle>原书图版</DialogTitle>
          <DialogDescription>请从来源发布页下载原书图版扩展包，再选择该文件安装。</DialogDescription>
          <div aria-live="polite" className="space-y-2 text-sm text-xy-text-secondary">
            <p>{statusError ? "本机服务暂时无法连接。" : status ? `已安装 ${status.installed} / ${status.total} 幅` : "正在读取图版状态…"}</p>
            {reading && <p>正在读取图版包…</p>}
            {progress && <p>正在安装 {progress.done} / {progress.total} 幅…</p>}
            {message && <p>{message}</p>}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="ghost" onClick={() => void openExternalUrl(releases)}>图版发布页</Button>
            <label className="text-sm">
              <span className="sr-only">选择图版压缩包</span>
              <Input type="file" accept=".zip,application/zip" disabled={busy} onChange={(event) => {
                const file = event.currentTarget.files?.[0];
                event.currentTarget.value = "";
                if (file) void install(file);
              }} />
            </label>
            {(reading || progress) && <Button size="sm" variant="outline" onClick={() => installRequest.current?.abort()}>取消安装</Button>}
            {statusError && <Button size="sm" variant="outline" onClick={load}>重新连接</Button>}
            {!!status?.installed && !confirmRemove && <Button size="sm" variant="outline" disabled={busy} onClick={() => setConfirmRemove(true)}>卸载全部图版</Button>}
          </div>
          {confirmRemove && (
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span>卸载后可重新选包安装。</span>
              <Button size="sm" variant="outline" onClick={() => setConfirmRemove(false)}>取消</Button>
              <Button size="sm" variant="destructive" disabled={busy} onClick={() => void remove()}>确认卸载</Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </FigureContext.Provider>
  );
}

export function useDianjiFigurePack() {
  return useContext(FigureContext);
}

export function DianjiFigurePackButton() {
  const { available, open } = useContext(FigureContext);
  return available ? <Button size="xs" variant="ghost" onClick={open}>原书图版</Button> : null;
}

export function DianjiFigure({ book, img, caption }: { book: string; img?: string; caption: string }) {
  const { available, status, version, load, open } = useContext(FigureContext);
  const anchor = useRef<HTMLElement>(null);
  const [near, setNear] = useState(false);
  const [src, setSrc] = useState("");
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!available || !img) return;
    const element = anchor.current;
    if (!element || typeof IntersectionObserver !== "function") {
      setNear(true);
      return;
    }
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        setNear(true);
        observer.disconnect();
      }
    }, { rootMargin: "100%" });
    observer.observe(element);
    return () => observer.disconnect();
  }, [available, img]);

  useEffect(() => {
    if (near && !status) load();
  }, [near, status, load]);

  const installed = !!status?.installed;
  useEffect(() => {
    setSrc("");
    setFailed(false);
    if (!available || !near || !installed || !img) return;
    const request = new AbortController();
    let url = "";
    fetchDianjiFigure(book, img, request.signal).then((blob) => {
      if (!request.signal.aborted) {
        url = URL.createObjectURL(blob);
        setSrc(url);
      }
    }).catch(() => {
      if (!request.signal.aborted) setFailed(true);
    });
    return () => {
      request.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [available, near, installed, img, book, version]);

  return (
    <figure ref={anchor} className="xy-dianji-fig-block">
      {src && <img src={src} alt={caption || "原书插图"} className="mx-auto max-h-[32rem] max-w-full object-contain" />}
      <figcaption>{src ? caption : `〔原书插图说明：${caption || "原书图"}〕`}</figcaption>
      {available && img && ((status && !installed) || failed) && (
        <Button size="xs" variant="outline" onClick={open}>{failed ? "补装图版" : "安装图版"}</Button>
      )}
    </figure>
  );
}
