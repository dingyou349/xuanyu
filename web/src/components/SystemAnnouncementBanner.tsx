import { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, ExternalLink, Info, Megaphone, X } from "lucide-react";
import { cn } from "@/design/cn";
import { isOssEdition } from "../cloudCapabilities";
import { apiOrigin, sendApiRequest } from "../platform/apiTransport";
import { isTauri } from "../platform/tauriBridge";
import { NOTICE_BANNER } from "./shared/surfaces";

type AnnouncementLevel = "info" | "warning" | "maintenance" | "success";

interface PublicAnnouncement {
  id: string;
  title: string;
  content: string;
  level: AnnouncementLevel;
  placement: string;
  linkText: string | null;
  linkUrl: string | null;
  dismissible: boolean;
}

interface MaintenanceNotice {
  aiPaused: boolean;
  message: string;
  estimatedEndAt: string | null;
}

const DISMISSED_STORAGE_KEY = "xuanyu.dismissed-announcements.v1";

function loadDismissedIds(): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = window.sessionStorage.getItem(DISMISSED_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((item): item is string => typeof item === "string" && item.length > 0));
  } catch {
    return new Set();
  }
}

function saveDismissedId(id: string): void {
  if (typeof window === "undefined") return;
  try {
    const next = loadDismissedIds();
    next.add(id);
    window.sessionStorage.setItem(DISMISSED_STORAGE_KEY, JSON.stringify([...next].slice(-50)));
  } catch {
    // Ignore storage quota or private browsing errors.
  }
}

function safeLinkUrl(raw: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) return trimmed;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" || parsed.protocol === "http:" ? parsed.href : null;
  } catch {
    return null;
  }
}

function formatEstimatedEnd(raw: string | null): string | null {
  if (!raw) return null;
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleString("zh-CN", { timeZone: "Asia/Shanghai", hour12: false });
}

function isLevel(value: unknown): value is AnnouncementLevel {
  return value === "info" || value === "warning" || value === "maintenance" || value === "success";
}

function parseNoticesPayload(payload: unknown): {
  announcements: PublicAnnouncement[];
  maintenance: MaintenanceNotice | null;
} {
  if (!payload || typeof payload !== "object") {
    return { announcements: [], maintenance: null };
  }
  const record = payload as Record<string, unknown>;
  const rawMaintenance = record.maintenance;
  const maintenance: MaintenanceNotice | null =
    rawMaintenance && typeof rawMaintenance === "object" && (rawMaintenance as Record<string, unknown>).aiPaused === true
      ? {
          aiPaused: true,
          message:
            typeof (rawMaintenance as Record<string, unknown>).message === "string"
              ? ((rawMaintenance as Record<string, unknown>).message as string)
              : "",
          estimatedEndAt:
            typeof (rawMaintenance as Record<string, unknown>).estimatedEndAt === "string"
              ? ((rawMaintenance as Record<string, unknown>).estimatedEndAt as string)
              : null,
        }
      : null;

  const announcements: PublicAnnouncement[] = [];
  if (Array.isArray(record.announcements)) {
    for (const entry of record.announcements) {
      if (!entry || typeof entry !== "object") continue;
      const item = entry as Record<string, unknown>;
      if (
        typeof item.id !== "string" ||
        !item.id ||
        typeof item.title !== "string" ||
        typeof item.content !== "string" ||
        item.placement !== "global_banner"
      ) {
        continue;
      }
      announcements.push({
        id: item.id,
        title: item.title,
        content: item.content,
        level: isLevel(item.level) ? item.level : "info",
        placement: "global_banner",
        linkText: typeof item.linkText === "string" && item.linkText.trim() ? item.linkText : null,
        linkUrl: typeof item.linkUrl === "string" ? item.linkUrl : null,
        dismissible: item.dismissible === true,
      });
    }
  }

  return { announcements, maintenance };
}

function bannerAccentClass(level: AnnouncementLevel): string {
  if (level === "warning" || level === "maintenance") {
    return "border-l-[3px] border-l-(--xy-warning) [&_svg.xy-notice-icon]:text-(--xy-warning)";
  }
  if (level === "success") {
    return "border-l-[3px] border-l-(--xy-success) [&_svg.xy-notice-icon]:text-(--xy-success)";
  }
  return "border-l-[3px] border-l-(--xy-accent) [&_svg.xy-notice-icon]:text-(--xy-accent)";
}

function NoticeIcon({ level }: { level: AnnouncementLevel }) {
  if (level === "warning" || level === "maintenance") {
    return <AlertTriangle size={16} className="xy-notice-icon shrink-0" aria-hidden="true" />;
  }
  if (level === "success") {
    return <CheckCircle2 size={16} className="xy-notice-icon shrink-0" aria-hidden="true" />;
  }
  if (level === "info") {
    return <Megaphone size={16} className="xy-notice-icon shrink-0" aria-hidden="true" />;
  }
  return <Info size={16} className="xy-notice-icon shrink-0" aria-hidden="true" />;
}

export function SystemAnnouncementBanner() {
  const [announcements, setAnnouncements] = useState<PublicAnnouncement[]>([]);
  const [maintenance, setMaintenance] = useState<MaintenanceNotice | null>(null);
  const [dismissed, setDismissed] = useState<Set<string>>(() => loadDismissedIds());

  useEffect(() => {
    if (typeof window === "undefined" || isOssEdition()) return;
    const origin = apiOrigin("cloud");
    if (isTauri() && !origin) return;
    if (
      origin &&
      !/^https:\/\//.test(origin) &&
      !import.meta.env.DEV &&
      !(window as { XUANYU_NATIVE_DEBUG?: boolean }).XUANYU_NATIVE_DEBUG
    ) {
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 8_000);
    const url = `${origin}/api/v2/system/notices`;

    void (async () => {
      try {
        const res = await sendApiRequest(url, {
          method: "GET",
          headers: { Accept: "application/json" },
          signal: controller.signal,
        });
        if (!res.ok || controller.signal.aborted) return;
        const payload: unknown = await res.json();
        if (controller.signal.aborted) return;
        const parsed = parseNoticesPayload(payload);
        setAnnouncements(parsed.announcements);
        setMaintenance(parsed.maintenance);
      } catch {
        // Fail silently in offline, local-only, or unconfigured cloud environments.
      } finally {
        window.clearTimeout(timer);
      }
    })();

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, []);

  const visibleAnnouncements = announcements.filter((item) => !dismissed.has(item.id));
  if (!maintenance?.aiPaused && visibleAnnouncements.length === 0) {
    return null;
  }

  const maintenanceEta = maintenance?.estimatedEndAt ? formatEstimatedEnd(maintenance.estimatedEndAt) : null;

  return (
    <div className="flex flex-col" role="region" aria-label="系统通知">
      {maintenance?.aiPaused ? (
        <div
          role="status"
          className={cn(
            NOTICE_BANNER,
            bannerAccentClass("maintenance"),
            "text-[length:var(--xy-text-sm)]",
          )}
        >
          <NoticeIcon level="maintenance" />
          <p className="m-0 flex-1 min-w-0 leading-normal">
            <strong className="font-semibold">AI 服务维护中：</strong>
            <span>{maintenance.message.trim() || "AI 解读功能暂不可用，排盘与典籍查询可正常使用。"}</span>
            {maintenanceEta ? (
              <span className="ml-2 text-xs text-xy-text-muted">预计恢复：{maintenanceEta}</span>
            ) : null}
          </p>
        </div>
      ) : null}

      {visibleAnnouncements.map((item) => {
        const href = safeLinkUrl(item.linkUrl);
        const isExternal = Boolean(href && /^https?:\/\//i.test(href));
        return (
          <div
            key={item.id}
            role="status"
            className={cn(
              NOTICE_BANNER,
              bannerAccentClass(item.level),
              "text-[length:var(--xy-text-sm)]",
            )}
          >
            <NoticeIcon level={item.level} />
            <div className="flex flex-1 flex-wrap items-baseline gap-x-2 gap-y-0.5 min-w-0 leading-normal">
              {item.title ? <strong className="font-semibold text-xy-text">{item.title}</strong> : null}
              {item.content ? <span className="text-xy-text-secondary">{item.content}</span> : null}
              {href ? (
                <a
                  href={href}
                  target={isExternal ? "_blank" : undefined}
                  rel={isExternal ? "noopener noreferrer" : undefined}
                  className="inline-flex items-center gap-1 font-medium text-xy-accent underline underline-offset-2 hover:opacity-80"
                >
                  <span>{item.linkText || "查看详情"}</span>
                  {isExternal ? <ExternalLink size={12} aria-hidden="true" /> : null}
                </a>
              ) : null}
            </div>
            {item.dismissible ? (
              <button
                type="button"
                aria-label={`关闭公告：${item.title || item.id}`}
                onClick={() => {
                  saveDismissedId(item.id);
                  setDismissed((prev) => new Set([...prev, item.id]));
                }}
                className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-sm border border-transparent text-xy-text-muted transition-colors hover:border-xy-border hover:bg-xy-surface-sunken hover:text-xy-text"
              >
                <X size={14} aria-hidden="true" />
              </button>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
