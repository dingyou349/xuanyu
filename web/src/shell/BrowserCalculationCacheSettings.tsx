import { useEffect, useId, useState, useSyncExternalStore } from "react";
import { Button } from "../components/ui/button";
import {
  downloadBrowserCalculationCache,
  inspectBrowserCalculationCache,
  removeBrowserCalculationCache,
  type BrowserDownloadProgress,
} from "../platform/browserCalculationDownloads";
import {
  activeResourceDownload,
  CalculationResourceProgress,
  calculationResourceGroups,
  calculationResourceLabels,
  formatCalculationBytes,
  useBrowserCalculationDownloads,
  type BrowserCalculationGroup,
} from "./BrowserCalculationDownloadNotice";

type CacheInspection = Awaited<ReturnType<typeof inspectBrowserCalculationCache>>;
type CacheTarget = BrowserCalculationGroup | "obsolete";
type CacheJob =
  | { state: "downloading" | "pausing"; controller: AbortController }
  | { state: "paused" | "removing" }
  | { state: "error"; message: string };
type CacheJobs = Partial<Record<CacheTarget, CacheJob>>;

// Downloads started in settings remain controllable when the dialog is reopened.
let cacheJobs: CacheJobs = {};
const jobListeners = new Set<() => void>();

function subscribeCacheJobs(listener: () => void) {
  jobListeners.add(listener);
  return () => { jobListeners.delete(listener); };
}

function getCacheJobs() { return cacheJobs; }

function setCacheJob(target: CacheTarget, job?: CacheJob) {
  cacheJobs = { ...cacheJobs, [target]: job };
  jobListeners.forEach(listener => listener());
}

function isBusy(job?: CacheJob) {
  return job?.state === "downloading" || job?.state === "pausing" || job?.state === "removing";
}

async function downloadCache(group: BrowserCalculationGroup) {
  if (isBusy(cacheJobs[group])) return;
  const controller = new AbortController();
  setCacheJob(group, { state: "downloading", controller });
  try {
    await downloadBrowserCalculationCache(group, controller.signal);
    setCacheJob(group);
  } catch (error) {
    if (controller.signal.aborted) {
      setCacheJob(group, { state: "paused" });
    } else {
      // Explicit calculation errors explain what to retry. Browser fetch errors may be untranslated.
      const message = error instanceof Error && error.name === "Error" && error.message
        ? error.message : "下载失败，请检查网络和浏览器剩余空间后重试。";
      setCacheJob(group, { state: "error", message });
    }
  }
}

function pauseCacheDownload(group: BrowserCalculationGroup) {
  const job = cacheJobs[group];
  if (job?.state !== "downloading") return;
  setCacheJob(group, { state: "pausing", controller: job.controller });
  job.controller.abort();
}

async function removeCache(target: CacheTarget) {
  if (isBusy(cacheJobs[target])) return;
  setCacheJob(target, { state: "removing" });
  try {
    await removeBrowserCalculationCache(target);
    setCacheJob(target);
  } catch {
    setCacheJob(target, { state: "error", message: "清理缓存失败，请重试。" });
  }
}

function CacheResourceRow({ group, cache, download, job, refreshing }: {
  group: BrowserCalculationGroup;
  cache: CacheInspection[BrowserCalculationGroup];
  download?: BrowserDownloadProgress;
  job?: CacheJob;
  refreshing: boolean;
}) {
  const id = useId();
  const label = calculationResourceLabels[group];
  const incomplete = cache.cachedFiles < cache.totalFiles;
  const pausable = job?.state === "downloading";
  const paused = incomplete && job?.state === "paused" && !download;
  const downloadLabel = pausable ? "暂停" : paused || cache.cachedFiles > 0 ? "继续下载" : "下载";
  const actionLabel = job?.state === "removing" ? "正在移除…" : "移除";
  const activity = job?.state === "pausing" ? "正在暂停…" : paused ? "已暂停" :
    job?.state === "downloading" && !download ? "正在准备下载…" : "";
  const locked = Boolean(download) || isBusy(job) || refreshing;

  return (
    <div role="group" aria-labelledby={id} className="xy-calculation-cache-row">
      <div className="xy-calculation-resource-line">
        <h4 id={id}>{label}</h4>
        <span className="xy-calculation-bytes">已缓存 {formatCalculationBytes(cache.cachedBytes)} / {formatCalculationBytes(cache.totalBytes)}</span>
      </div>
      {download && <CalculationResourceProgress download={download} label="正在下载" />}
      <span role="status" className={!activity ? "xy-sr-only" : "xy-calculation-cache-note"}>{activity}</span>
      {(incomplete || cache.cachedFiles > 0 || pausable) && <div className="xy-calculation-cache-actions">
        {(incomplete || pausable) && <Button type="button" variant="outline" size="sm"
          aria-label={pausable ? `暂停${label}下载` : `${downloadLabel}${label}`} disabled={!pausable && locked}
          onClick={() => pausable ? pauseCacheDownload(group) : void downloadCache(group)}>
          {downloadLabel}
        </Button>}
        {cache.cachedFiles > 0 && <Button type="button" variant="ghost" size="sm" disabled={locked}
          aria-label={`${actionLabel}${label}缓存`} onClick={() => void removeCache(group)}>
          {actionLabel}
        </Button>}
      </div>}
      {job?.state === "error" && <p role="alert" className="xy-calculation-cache-error">{job.message}</p>}
    </div>
  );
}

type ReadResult = { cache: CacheInspection; jobs: CacheJobs } | "error" | null;

export function BrowserCalculationCacheSettings() {
  const id = useId();
  const downloads = useBrowserCalculationDownloads();
  const jobs = useSyncExternalStore(subscribeCacheJobs, getCacheJobs, getCacheJobs);
  const activeJobKeys = downloads.map(download => `${download.group}:${download.key}`).join("\n");
  const [inspection, setInspection] = useState<ReadResult>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let relevant = true;
    void inspectBrowserCalculationCache().then(cache => {
      if (relevant) setInspection({ cache, jobs });
    }, () => {
      if (relevant) setInspection("error");
    });
    return () => { relevant = false; };
  }, [activeJobKeys, attempt, jobs]);

  return (
    <section className="xy-calculation-cache" aria-labelledby={id}>
      <h3 id={id} className="xy-field-label">本地计算资源</h3>
      {inspection === null ? <p role="status" className="xy-calculation-cache-note">正在读取缓存…</p> :
        inspection === "error" ? <div className="xy-calculation-resource-line">
          <p role="alert" className="xy-calculation-cache-error">暂时无法读取本地缓存。</p>
          <Button type="button" variant="outline" size="sm" onClick={() => { setInspection(null); setAttempt(value => value + 1); }}>重试</Button>
        </div> : !inspection.cache.available ? <p className="xy-calculation-cache-note">浏览器缓存不可用。联网时仍可下载资源用于本次排盘。</p> : <>
          <p className="xy-calculation-cache-note">资源会按需下载，也可提前下载。更新只下载新增或变更的文件。移除后，再次需要时会联网下载。</p>
          {calculationResourceGroups.map(group => <CacheResourceRow key={group} group={group} cache={inspection.cache[group]}
            download={activeResourceDownload(downloads, group)} job={jobs[group]} refreshing={inspection.jobs[group] !== jobs[group]} />)}
          {inspection.cache.obsoleteFiles > 0 && <div className="xy-calculation-cache-row">
            <div className="xy-calculation-resource-line">
              <span className="xy-calculation-bytes">旧版本缓存 {formatCalculationBytes(inspection.cache.obsoleteBytes)}</span>
              <Button type="button" variant="ghost" size="sm" disabled={isBusy(jobs.obsolete) || inspection.jobs.obsolete !== jobs.obsolete}
                onClick={() => void removeCache("obsolete")}>
                {jobs.obsolete?.state === "removing" ? "正在清理…" : "清理旧缓存"}
              </Button>
            </div>
            {jobs.obsolete?.state === "error" && <p role="alert" className="xy-calculation-cache-error">{jobs.obsolete.message}</p>}
          </div>}
        </>}
    </section>
  );
}
