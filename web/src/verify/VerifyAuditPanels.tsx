import React, { useState } from "react";
import { Download, FileCheck2, History, Lock, ShieldCheck } from "lucide-react";
import { Button } from "../components/ui/button";
import { Checkbox } from "../components/ui/checkbox";
import type { VerifyRunRecord } from "./certMatch";
import { claimFileBase, formatFullTime, formatShortTime, fpGroups } from "./claimText";
import type { StatementResult } from "./verifyKernel";
import type { VerifyClaimEntry } from "./verifyStore";
import styles from "./verify-proof-desk.module.css";

/** Counterexample list with case jump (`openCase`) and clickable exclusion (`askExclude`). */
export function CounterexamplesList({
  st,
  run,
  excluded,
  onExclude,
  onOpenCase,
}: {
  st: StatementResult;
  run: VerifyRunRecord;
  excluded: readonly string[];
  onExclude?: (keys: string[], names: Record<string, string>) => void;
  onOpenCase?: (key: string, name: string) => void;
}) {
  const keys = st.counterexampleKeys || [];
  const [showAll, setShowAll] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  if (!keys.length) return null;
  const names = run.names || {};
  const visible = showAll ? keys : keys.slice(0, 8);

  const toggleKey = (key: string, checked: boolean) => {
    setPicked((prev) => (checked ? [...prev, key] : prev.filter((k) => k !== key)));
  };

  return (
    <div className="rounded-md border border-xy-danger/40 bg-xy-surface p-3 text-xs">
      <div className="mb-2 font-semibold text-xy-danger">
        反例 {st.counterexamples ?? keys.length} 人（点击姓名复制并在数据库或命盘列表中检索）
      </div>
      <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
        {visible.map((k) => {
          const label = names[k] || k;
          const isOut = excluded.includes(k);
          return (
            <li key={k} className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {onExclude && !isOut && (
                  <Checkbox
                    checked={picked.includes(k)}
                    onCheckedChange={(checked) => toggleKey(k, Boolean(checked))}
                    aria-label={`选中「${label}」`}
                  />
                )}
                <button
                  type="button"
                  className="border-0 bg-transparent p-0 text-xs font-medium text-xy-accent hover:underline"
                  onClick={() => onOpenCase?.(k, label)}
                >
                  {label}
                </button>
                <span className="xy-telemetry-num text-[11px] text-xy-text-muted">
                  {k}{isOut ? " · 已排除" : ""}
                </span>
              </div>
              {onExclude && !isOut && (
                <Button size="xs" variant="ghost" onClick={() => onExclude([k], names)}>
                  资料有误，排除…
                </Button>
              )}
            </li>
          );
        })}
      </ul>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        {keys.length > 8 && !showAll && (
          <Button size="xs" variant="ghost" onClick={() => setShowAll(true)}>
            查看全部 {keys.length} 例
          </Button>
        )}
        {onExclude && picked.length > 0 && (
          <Button
            size="xs"
            variant="outline"
            onClick={() => {
              onExclude(picked, names);
              setPicked([]);
            }}
          >
            排除所选 {picked.length} 人…
          </Button>
        )}
      </div>
    </div>
  );
}

/** 3-step independent reproducibility guide (`别人怎么复核`). */
export function ReproHowToBox({
  title,
  onExportClaim,
  onVerifyCertificate,
}: {
  title: string;
  onExportClaim: () => void;
  onVerifyCertificate: () => void;
}) {
  const base = claimFileBase(title, "命题");
  return (
    <section aria-label="别人怎么复核">
      <div className={styles.sectionHead}>
        <h3 className={styles.sectionTitle}>别人怎么复核</h3>
        <span className={styles.sectionSub}>不依赖本机，照同一份命题文件独立重算</span>
      </div>
      <ol className={styles.reproGrid}>
        <li className={styles.reproStep}>
          <strong className="text-xy-text">1. 导出命题文件</strong>
          <span>条件、结果、样本与门槛原样写入「{base}.claim.json」。</span>
          <div className="mt-auto pt-1">
            <Button size="xs" variant="outline" onClick={onExportClaim}>
              <FileCheck2 className="size-3.5" /> 导出命题文件
            </Button>
          </div>
        </li>
        <li className={styles.reproStep}>
          <strong className="text-xy-text">2. 独立运行重算</strong>
          <code className="break-all font-mono text-[11px] text-xy-text">
            horosa verify {base}.claim.json
          </code>
          <span>得到带防篡改签名的校验证明（含计数、p 值与裁决）。</span>
        </li>
        <li className={styles.reproStep}>
          <strong className="text-xy-text">3. 导入校验证明</strong>
          <span>自动核验命题防篡改校验码与精确重算结果。</span>
          <div className="mt-auto pt-1">
            <Button size="xs" variant="outline" onClick={onVerifyCertificate}>
              <ShieldCheck className="size-3.5" /> 核验校验证明
            </Button>
          </div>
        </li>
      </ol>
    </section>
  );
}

/** Bottom `锁定与留档` audit section with grouped SHA-256 fingerprint and anonymized export. */
export function ArchiveLockSection({
  entry,
  archiveRef,
  anonymizeExport,
  onToggleAnonymize,
  onExportBundle,
  onOpenVersions,
}: {
  entry: VerifyClaimEntry;
  archiveRef: React.RefObject<HTMLHeadingElement | null>;
  anonymizeExport: boolean;
  onToggleAnonymize: (next: boolean) => void;
  onExportBundle: () => void;
  onOpenVersions: () => void;
}) {
  const sawCount = entry.versions.filter((v) => v.sawResult).length;
  const versionSummary = [
    `第 ${entry.versions.length + 1} 版`,
    entry.versions.length
      ? sawCount > 0
        ? `此前 ${sawCount} 版看过结论后修订`
        : "此前修订均在看结果之前"
      : "尚未修订",
    entry.versions[0]?.reason ? `最近理由：${entry.versions[0].reason}` : "",
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <section className={styles.archiveBox} aria-label="锁定与留档" data-testid="verify-archive-section">
      <div className={styles.sectionHead}>
        <h3 ref={archiveRef} tabIndex={-1} className={styles.sectionTitle}>
          <span className="inline-flex items-center gap-1.5">
            <Lock className="size-3.5 text-xy-accent" /> 锁定与留档
          </span>
        </h3>
        <span className={styles.sectionSub}>看过结果再改，审计记录清晰可见</span>
      </div>

      <dl className={styles.archiveDl}>
        <dt className={styles.archiveDt}>锁定于</dt>
        <dd className={styles.archiveDd}>
          {entry.locked ? formatFullTime(entry.locked.at) : "尚未锁定（首次完整运行或手动预注册时锁定）"}
        </dd>
        {entry.locked && (
          <>
            <dt className={styles.archiveDt}>指纹</dt>
            <dd className={styles.archiveDd}>
              <code className={styles.fpCode}>{fpGroups(entry.locked.fp)}</code>
              <span className="text-[11px] text-xy-text-muted">规范化命题防篡改校验码</span>
            </dd>
          </>
        )}
        <dt className={styles.archiveDt}>版本</dt>
        <dd className={styles.archiveDd}>{versionSummary}</dd>
        {entry.runLog.length > 0 && (
          <>
            <dt className={styles.archiveDt}>运行</dt>
            <dd className={styles.archiveDd}>
              本版共运行 {entry.runLog.length} 次：
              {entry.runLog
                .slice(0, 4)
                .map((log) => `${formatShortTime(log.at)} ${log.verdict}`)
                .join("；")}
            </dd>
          </>
        )}
      </dl>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-xy-border pt-2.5 text-xs">
        <label data-slot="inline-label" className="inline-flex cursor-pointer items-center gap-1.5 text-xy-text-muted">
          <input
            type="checkbox"
            checked={anonymizeExport}
            onChange={(e) => onToggleAnonymize(e.target.checked)}
          />
          匿名导出样本
        </label>
        <div className="flex flex-wrap items-center gap-1.5">
          {entry.versions.length > 0 && (
            <Button size="xs" variant="outline" onClick={onOpenVersions}>
              <History className="size-3.5" /> 旧版留档 ({entry.versions.length})
            </Button>
          )}
          <Button size="xs" variant="outline" onClick={onExportBundle}>
            <Download className="size-3.5" /> 导出断语包
          </Button>
        </div>
      </div>
    </section>
  );
}
