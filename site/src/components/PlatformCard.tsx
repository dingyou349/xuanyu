import type { DownloadPlatform, Locale, SiteCopy } from "../content/types";
import { Button } from "@/components/ui/button";
import { DownloadIcon, ExternalIcon } from "./Icons";

interface Props {
  platform: DownloadPlatform;
  index: number;
  locale: Locale;
  copy: SiteCopy;
}

function formatBytes(value: number, locale: Locale): string {
  if (!Number.isFinite(value) || value <= 0) return "—";
  const units = ["B", "KB", "MB", "GB"];
  let amount = value;
  let unit = 0;
  while (amount >= 1024 && unit < units.length - 1) {
    amount /= 1024;
    unit += 1;
  }
  const fractionDigits = unit >= 2 ? 2 : unit === 1 ? 1 : 0;
  return `${new Intl.NumberFormat(locale === "zh" ? "zh-CN" : "en-US", {
    minimumFractionDigits: unit >= 2 ? 2 : 0,
    maximumFractionDigits: fractionDigits,
  }).format(amount)} ${units[unit]}`;
}

export function PlatformCard({ platform, index, locale, copy }: Props) {
  const pending = platform.status === "pending";
  const label = locale === "zh" ? platform.labelZh : platform.labelEn;
  const requirements = locale === "zh" ? platform.requirementsZh : platform.requirementsEn;
  const install = locale === "zh" ? platform.installZh : platform.installEn;
  const notes = locale === "zh" ? platform.notesZh : platform.notesEn;
  const downloadHref = platform.url || platform.mirror || "";
  const hasDownload = !pending && Boolean(downloadHref);

  return (
    <article
      className={`platform-card${pending ? " platform-card--pending" : ""}`}
      id={`platform-${platform.id}`}
      data-index={index}
    >
      <div className="platform-card__head">
        <h2>{label}</h2>
        <span className={`status-badge status-badge--${pending ? "upcoming" : "ready"}`}>
          <span className="status-badge__dot" aria-hidden="true" />
          <span>{pending ? copy.download.statusBannerTitle : copy.download.publishedLabel}</span>
        </span>
      </div>

      <dl className="platform-card__specs">
        <div>
          <dt>{copy.download.requirementsLabel}</dt>
          <dd>{requirements}</dd>
        </div>
        <div>
          <dt>{copy.download.installLabel}</dt>
          <dd>{install}</dd>
        </div>
        <div>
          <dt>{copy.download.notesLabel}</dt>
          <dd>{notes}</dd>
        </div>
      </dl>

      {!pending ? (
        <dl className="platform-card__artifact">
          {platform.version ? (
            <div>
              <dt>{copy.download.currentVersionLabel}</dt>
              <dd>{platform.version}</dd>
            </div>
          ) : null}
          {platform.file ? (
            <div>
              <dt>{copy.download.fileLabel}</dt>
              <dd>
                <code>{platform.file}</code>
              </dd>
            </div>
          ) : null}
          {platform.size ? (
            <div>
              <dt>{copy.download.sizeLabel}</dt>
              <dd>{formatBytes(platform.size, locale)}</dd>
            </div>
          ) : null}
          {platform.sha256 ? (
            <div className="platform-card__sha">
              <dt>{copy.download.shaLabel}</dt>
              <dd>
                <code>{platform.sha256}</code>
              </dd>
            </div>
          ) : null}
        </dl>
      ) : null}

      <div className="platform-card__actions">
        {pending ? (
          <>
            <Button unstyled type="button" className="button button--disabled button--wide" disabled>
              <DownloadIcon width={16} height={16} />
              {copy.download.pendingButton}
            </Button>
            <p className="platform-card__pending-note">{copy.download.pendingNote}</p>
          </>
        ) : hasDownload ? (
          <>
            <a
              className="button button--primary button--wide"
              href={downloadHref}
              target={platform.url ? "_blank" : undefined}
              rel={platform.url ? "noopener noreferrer" : undefined}
            >
              <DownloadIcon width={16} height={16} />
              {copy.download.downloadButton}
              {platform.url ? <ExternalIcon width={13} height={13} /> : null}
            </a>
            {platform.mirror && platform.url ? (
              <a className="button button--quiet button--wide" href={platform.mirror}>
                {copy.download.mirrorButton}
              </a>
            ) : null}
          </>
        ) : (
          <p className="platform-card__pending-note">{copy.download.noArtifact}</p>
        )}
      </div>
    </article>
  );
}
