import { useEffect, useId, useState, useSyncExternalStore } from "react";
import { Button } from "../components/ui/button";
import { Disclosure } from "../components/ui/disclosure";
import type { BrowserCalculationAssets } from "../platform/browserCalculationAssets";
import type {
  BrowserCacheVerificationReport,
  BrowserCachedFileState,
} from "../platform/browserCalculationCache";
import {
  checkBrowserEngineUpdate,
  downloadBrowserCalculationCache,
  getBrowserCacheWarning,
  inspectBrowserCalculationCache,
  prepareBrowserEngineUpdate,
  removeBrowserCalculationCache,
  requestEnginePersistentStorage,
  subscribeBrowserDownloads,
  verifyBrowserCalculationCache,
  type BrowserDownloadProgress,
  type BrowserEngineUpdateCheckResult,
} from "../platform/browserCalculationDownloads";
import { prepareWebReleaseRefresh } from "../platform/webRelease";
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

const FILE_STATE_LABELS: Record<BrowserCachedFileState, string> = {
  cached: "已就绪",
  missing: "未下载",
  "size-mismatch": "待校验修复",
  "legacy-available": "可从旧版迁移",
  corrupted: "已损坏清理",
};

function CacheResourceRow({
  group,
  cache,
  download,
  job,
  refreshing,
  deltaSavedBytes,
  deltaPatchBytes,
}: {
  group: BrowserCalculationGroup;
  cache: CacheInspection[BrowserCalculationGroup];
  download?: BrowserDownloadProgress;
  job?: CacheJob;
  refreshing: boolean;
  deltaSavedBytes?: number;
  deltaPatchBytes?: number;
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
    <div role="group" aria-labelledby={id} className="xy-calculation-cache-row grid min-w-0 gap-2 border-t border-xy-border pt-2">
      <div className="xy-calculation-resource-line flex flex-wrap items-center justify-between gap-2">
        <h4 id={id} className="m-0 text-[length:var(--xy-text-sm)] font-semibold">{label}</h4>
        <span className="xy-calculation-bytes text-[length:var(--xy-text-xs)] leading-normal text-xy-text-secondary tabular-nums">已缓存 {formatCalculationBytes(cache.cachedBytes)} / {formatCalculationBytes(cache.totalBytes)}</span>
      </div>
      {group === "core" && incomplete && deltaPatchBytes !== undefined && deltaSavedBytes !== undefined && deltaSavedBytes > 0 && (
        <p className="m-0 text-[length:var(--xy-text-xs)] leading-normal text-xy-accent">
          可增量更新：预计仅需下载 {formatCalculationBytes(deltaPatchBytes)}（节省 {formatCalculationBytes(deltaSavedBytes)}）
        </p>
      )}
      {download && <CalculationResourceProgress download={download} label="正在下载" />}
      <span role="status" className={!activity ? "xy-sr-only" : "xy-calculation-cache-note m-0 text-[length:var(--xy-text-xs)] leading-normal text-xy-text-secondary"}>{activity}</span>
      {(incomplete || cache.cachedFiles > 0 || pausable) && <div className="xy-calculation-cache-actions flex flex-wrap items-center gap-2">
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
      {job?.state === "error" && <p role="alert" className="xy-calculation-cache-error m-0 text-[length:var(--xy-text-xs)] leading-normal text-xy-danger">{job.message}</p>}
    </div>
  );
}

type ReadResult = { cache: CacheInspection; jobs: CacheJobs } | "error" | null;

export function BrowserCalculationCacheSettings() {
  const id = useId();
  const downloads = useBrowserCalculationDownloads();
  const jobs = useSyncExternalStore(subscribeCacheJobs, getCacheJobs, getCacheJobs);
  const cacheWarning = useSyncExternalStore(subscribeBrowserDownloads, getBrowserCacheWarning, getBrowserCacheWarning);
  const activeJobKeys = downloads.map(download => `${download.group}:${download.key}`).join("\n");
  const [inspection, setInspection] = useState<ReadResult>(null);
  const [attempt, setAttempt] = useState(0);

  const [verifying, setVerifying] = useState(false);
  const [verifyReport, setVerifyReport] = useState<BrowserCacheVerificationReport | null>(null);
  const [verifyError, setVerifyError] = useState<string | null>(null);

  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updatePlan, setUpdatePlan] = useState<BrowserEngineUpdateCheckResult | null>(null);
  const [preparingUpdate, setPreparingUpdate] = useState(false);
  const [updateError, setUpdateError] = useState<string | null>(null);
  const [persistingStorage, setPersistingStorage] = useState(false);

  useEffect(() => {
    let relevant = true;
    void inspectBrowserCalculationCache().then(cache => {
      if (relevant) setInspection({ cache, jobs });
    }, () => {
      if (relevant) setInspection("error");
    });
    return () => { relevant = false; };
  }, [activeJobKeys, attempt, jobs]);

  const handleVerifyIntegrity = async () => {
    if (verifying) return;
    setVerifying(true);
    setVerifyError(null);
    try {
      const report = await verifyBrowserCalculationCache();
      setVerifyReport(report);
      setAttempt(v => v + 1);
    } catch {
      setVerifyError("完整性校验未完成，请稍后重试。");
    } finally {
      setVerifying(false);
    }
  };

  const handleCheckUpdate = async () => {
    if (checkingUpdate) return;
    setCheckingUpdate(true);
    setUpdateError(null);
    try {
      const plan = await checkBrowserEngineUpdate();
      setUpdatePlan(plan);
    } catch {
      setUpdateError("检查更新失败，请检查网络后重试。");
    } finally {
      setCheckingUpdate(false);
    }
  };

  const handlePrepareUpdate = async (remoteAssets: BrowserCalculationAssets) => {
    if (preparingUpdate) return;
    setPreparingUpdate(true);
    setUpdateError(null);
    try {
      await prepareBrowserEngineUpdate(remoteAssets);
      const refreshed = await checkBrowserEngineUpdate();
      setUpdatePlan(refreshed);
      setAttempt(v => v + 1);
    } catch (error) {
      const msg = error instanceof Error && error.message ? error.message : "预下载新版引擎失败，请稍后重试。";
      setUpdateError(msg);
    } finally {
      setPreparingUpdate(false);
    }
  };

  const handleSwitchRelease = async (version: string) => {
    setUpdateError(null);
    const controller = new AbortController();
    try {
      const target = await prepareWebReleaseRefresh(window.location.href, version, controller.signal);
      if (target) {
        window.location.replace(target);
        return;
      }
      setUpdateError("新版页面尚未准备完成，请稍后重试。");
    } catch {
      setUpdateError("暂时无法加载新版页面，请稍后重试。");
    }
  };

  const handleEnablePersistentStorage = async () => {
    if (persistingStorage) return;
    setPersistingStorage(true);
    try {
      await requestEnginePersistentStorage();
      setAttempt(v => v + 1);
    } finally {
      setPersistingStorage(false);
    }
  };

  const cache = inspection && inspection !== "error" ? inspection.cache : null;

  return (
    <section className="xy-calculation-cache grid min-w-0 gap-2" aria-labelledby={id}>
      <h3 id={id} className="xy-field-label m-0">本地计算资源</h3>
      {inspection === null ? <p role="status" className="xy-calculation-cache-note m-0 text-[length:var(--xy-text-xs)] leading-normal text-xy-text-secondary">正在读取缓存…</p> :
        inspection === "error" ? <div className="xy-calculation-resource-line flex flex-wrap items-center justify-between gap-2">
          <p role="alert" className="xy-calculation-cache-error m-0 text-[length:var(--xy-text-xs)] leading-normal text-xy-danger">暂时无法读取本地缓存。</p>
          <Button type="button" variant="outline" size="sm" onClick={() => { setInspection(null); setAttempt(value => value + 1); }}>重试</Button>
        </div> : !cache?.available ? <p className="xy-calculation-cache-note m-0 text-[length:var(--xy-text-xs)] leading-normal text-xy-text-secondary">浏览器缓存不可用。联网时仍可下载资源用于本次排盘。</p> : <>
          <p className="xy-calculation-cache-note m-0 text-[length:var(--xy-text-xs)] leading-normal text-xy-text-secondary">全部排盘均在本机完成，资源仅需下载一次。后续更新只拉取变更或增量差异包。</p>

          {(cache.engineVersion || cache.storagePersisted !== undefined || cache.storageEstimate) && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-xy-border bg-xy-surface px-2.5 py-1.5 text-[length:var(--xy-text-xs)] text-xy-text-secondary">
              <div className="flex flex-wrap items-center gap-2">
                {cache.engineVersion && (
                  <span className="tabular-nums">
                    引擎指纹 {cache.engineVersion.replace(/^wasm\+/, "").slice(0, 8)}
                  </span>
                )}
                {cache.storagePersisted === true && (
                  <span className="text-xy-accent">· 持久缓存保护已开启</span>
                )}
                {cache.storagePersisted === false && (
                  <span>· 防清理保护未开启</span>
                )}
                {cache.storageEstimate && cache.storageEstimate.quota > 0 && (
                  <span className="tabular-nums">
                    · 已用 {formatCalculationBytes(cache.storageEstimate.usage)}
                  </span>
                )}
              </div>
              {cache.storagePersisted === false && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={persistingStorage}
                  onClick={() => void handleEnablePersistentStorage()}
                >
                  {persistingStorage ? "正在开启…" : "开启防清理保护"}
                </Button>
              )}
            </div>
          )}

          {cacheWarning && (
            <p role="alert" className="xy-calculation-cache-error m-0 text-[length:var(--xy-text-xs)] leading-normal text-xy-danger">
              {cacheWarning}
            </p>
          )}

          {calculationResourceGroups.map(group => <CacheResourceRow key={group} group={group} cache={cache[group]}
            download={activeResourceDownload(downloads, group)} job={jobs[group]} refreshing={inspection.jobs[group] !== jobs[group]}
            deltaPatchBytes={group === "core" ? cache.availableDelta?.patchBytes : undefined}
            deltaSavedBytes={group === "core" ? cache.availableDelta?.savedBytes : undefined} />)}

          <div className="xy-calculation-cache-row flex flex-wrap items-center gap-2 border-t border-xy-border pt-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={verifying}
              onClick={() => void handleVerifyIntegrity()}
            >
              {verifying ? "正在校验…" : "校验完整性"}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={checkingUpdate || preparingUpdate}
              onClick={() => void handleCheckUpdate()}
            >
              {checkingUpdate ? "正在检查…" : "检查更新"}
            </Button>
          </div>

          {verifyError && (
            <p role="alert" className="xy-calculation-cache-error m-0 text-[length:var(--xy-text-xs)] leading-normal text-xy-danger">
              {verifyError}
            </p>
          )}
          {verifyReport && (
            <p role="status" className="xy-calculation-cache-note m-0 text-[length:var(--xy-text-xs)] leading-normal text-xy-text-secondary">
              {verifyReport.corruptedFiles > 0
                ? `发现 ${verifyReport.corruptedFiles} 个损坏或异常文件并已清理，可点击「继续下载」仅修复缺失项。`
                : verifyReport.missingFiles > 0
                ? `已核验 ${verifyReport.validFiles} 个本地文件完整可用，另有 ${verifyReport.missingFiles} 个文件尚未下载。`
                : `校验通过：全部 ${verifyReport.validFiles} 个本地计算文件完整可用。`}
            </p>
          )}

          {updateError && (
            <p role="alert" className="xy-calculation-cache-error m-0 text-[length:var(--xy-text-xs)] leading-normal text-xy-danger">
              {updateError}
            </p>
          )}
          {updatePlan && (
            <div role="status" className="grid gap-1.5 rounded-md border border-xy-border bg-xy-surface px-2.5 py-2 text-[length:var(--xy-text-xs)] text-xy-text-secondary">
              {updatePlan.kind === "unavailable" && (
                <span>{updatePlan.reason === "unconfigured" ? "当前为本地开发构建，无需检查线上引擎更新。" : "当前处于离线或网络受限状态，暂无法检查更新。"}</span>
              )}
              {updatePlan.kind === "up-to-date" && (
                <span className="text-xy-accent">当前版本与本地计算引擎均为最新。</span>
              )}
              {updatePlan.kind === "ui-only" && (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span>发现界面新版本，本地引擎未变动（无需重新下载）。</span>
                  <Button type="button" variant="outline" size="sm" onClick={() => void handleSwitchRelease(updatePlan.remoteVersion)}>
                    刷新切换新版
                  </Button>
                </div>
              )}
              {updatePlan.kind === "engine-update" && (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span>
                    {updatePlan.alreadyPrepared
                      ? "新版计算引擎已预下载完成，可直接切换。"
                      : updatePlan.usesDelta
                      ? `发现新版计算引擎（增量更新约 ${formatCalculationBytes(updatePlan.downloadBytes)}，节省 ${formatCalculationBytes(Math.max(0, updatePlan.fullBytes - updatePlan.downloadBytes))}）`
                      : `发现新版计算引擎（待下载约 ${formatCalculationBytes(updatePlan.downloadBytes)}）`}
                  </span>
                  {updatePlan.alreadyPrepared ? (
                    <Button type="button" variant="outline" size="sm" onClick={() => void handleSwitchRelease(updatePlan.remoteVersion)}>
                      立即刷新切换新版
                    </Button>
                  ) : updatePlan.remoteAssets ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={preparingUpdate}
                      onClick={() => void handlePrepareUpdate(updatePlan.remoteAssets!)}
                    >
                      {preparingUpdate ? "正在预下载…" : "预下载新版引擎"}
                    </Button>
                  ) : null}
                </div>
              )}
            </div>
          )}

          {cache.files && cache.files.length > 0 && (
            <Disclosure
              surface="plain"
              className="border-t border-xy-border pt-2 text-[length:var(--xy-text-xs)] text-xy-text-secondary"
              summaryClassName="font-medium text-xy-text"
              summary={`查看资源文件明细（${cache.files.length} 项）`}
            >
              <ul className="mt-1.5 grid gap-1 pl-0 list-none">
                {cache.files.map(file => (
                  <li key={file.url} className="flex flex-wrap items-center justify-between gap-2">
                    <span className="truncate">{file.name}</span>
                    <span className="tabular-nums">
                      {formatCalculationBytes(file.size)} · {FILE_STATE_LABELS[file.state]}
                    </span>
                  </li>
                ))}
              </ul>
            </Disclosure>
          )}

          {cache.obsoleteFiles > 0 && <div className="xy-calculation-cache-row grid min-w-0 gap-2 border-t border-xy-border pt-2">
            <div className="xy-calculation-resource-line flex flex-wrap items-center justify-between gap-2">
              <span className="xy-calculation-bytes text-[length:var(--xy-text-xs)] leading-normal text-xy-text-secondary tabular-nums">旧版本缓存 {formatCalculationBytes(cache.obsoleteBytes)}</span>
              <Button type="button" variant="ghost" size="sm" disabled={isBusy(jobs.obsolete) || inspection.jobs.obsolete !== jobs.obsolete}
                onClick={() => void removeCache("obsolete")}>
                {jobs.obsolete?.state === "removing" ? "正在清理…" : "清理旧缓存"}
              </Button>
            </div>
            {jobs.obsolete?.state === "error" && <p role="alert" className="xy-calculation-cache-error m-0 text-[length:var(--xy-text-xs)] leading-normal text-xy-danger">{jobs.obsolete.message}</p>}
          </div>}
        </>}
    </section>
  );
}
