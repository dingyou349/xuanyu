import { useEffect, useRef, useState } from "react";
import { Check, Copy, QrCode, Smartphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ResponsiveDialog } from "@/components/ui/responsive-dialog";
import { ToastNotice } from "@/components/shared/ToastHost";
import { Icon } from "@/design/icons";
import { resolveTechniqueCapabilities } from "@/design/techniqueCapabilities";
import { copyAiExportText } from "@/platform/aiExportIO";
import type { Chart, Kind } from "@/types";

export interface SharedChartPayload {
  kind: Kind;
  menu?: string;
  subtab?: string;
  name?: string;
  date?: string;
  time?: string;
  zone?: string;
  latitude?: number;
  longitude?: number;
  cityName?: string;
  gender?: "male" | "female";
  hsys?: number;
  zodiacal?: number;
}

const VALID_DATE_RE = /^-?\d{4,5}-\d{2}-\d{2}$/;
const VALID_TIME_RE = /^([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/;
const VALID_ZONE_RE = /^[+-](?:0\d|1[0-4]):[0-5]\d$/;

function normalizeShareGender(raw: unknown): "male" | "female" | undefined {
  const value = String(raw ?? "").trim().toLowerCase();
  if (value === "male" || value === "m" || value === "1" || value === "男") return "male";
  if (value === "female" || value === "f" || value === "0" || value === "女") return "female";
  return undefined;
}

function isPublicHttpOrigin(origin: string): boolean {
  if (!/^https?:\/\//i.test(origin)) return false;
  if (/^https?:\/\/xuanyu\.local(?:\/|$)/i.test(origin)) return false;
  return true;
}

function resolvePublicBaseUrl(origin?: string, pathname?: string): string {
  const rawOrigin = origin ?? (typeof window !== "undefined" ? window.location.origin : "");
  const rawPath = pathname ?? (typeof window !== "undefined" ? window.location.pathname : "/");
  if (!rawOrigin || !isPublicHttpOrigin(rawOrigin)) return "";
  return `${rawOrigin.replace(/\/+$/, "")}${rawPath || "/"}`;
}

/**
 * Build a self-contained shareable URL that recreates the active chart on any device.
 * Never encodes dead local hashes (`#chart/view/...` or `#chart/local/...`) or `https://xuanyu.local/`.
 */
export function buildChartShareUrl(input: {
  chart?: Chart | null;
  kind?: string;
  menu?: string;
  subtab?: string;
  fallbackHash?: string;
  origin?: string;
  pathname?: string;
}): string {
  const base = resolvePublicBaseUrl(input.origin, input.pathname);
  const chart = input.chart;
  if (chart && chart.kind) {
    const caps = resolveTechniqueCapabilities({ menuId: input.menu, subtabId: input.subtab, kind: chart.kind });
    const params = new URLSearchParams();
    params.set("kind", chart.kind);
    const p = (chart.params ?? {}) as unknown as Record<string, unknown>;
    const str = (key: string) => (p[key] === undefined || p[key] === null ? "" : String(p[key]).trim());
    const date = str("date");
    const time = str("time");
    const zone = str("zone");
    const latRaw = p.latitude ?? p.lat;
    const lonRaw = p.longitude ?? p.lon;
    const city = str("cityName") || str("place");
    const gender = caps.requiresGender ? normalizeShareGender(p.gender) : undefined;
    const name = (chart.name || "").trim();

    if (caps.timeKind !== "none") {
      if (date) params.set("date", date);
      if (time) params.set("time", time);
      if (zone) params.set("tz", zone);
    }
    if (caps.requiresLocation) {
      if (latRaw !== undefined && latRaw !== null && Number.isFinite(Number(latRaw))) {
        params.set("lat", String(Number(Number(latRaw).toFixed(4))));
      }
      if (lonRaw !== undefined && lonRaw !== null && Number.isFinite(Number(lonRaw))) {
        params.set("lon", String(Number(Number(lonRaw).toFixed(4))));
      }
      if (city) params.set("city", city.slice(0, 60));
    }
    if (gender) params.set("gender", gender);
    if (name) params.set("name", name.slice(0, 40));
    if (input.menu) params.set("menu", input.menu);
    if (input.subtab) params.set("subtab", input.subtab);
    if (caps.usesAstroHouseZodiac) {
      if (typeof p.hsys === "number" && Number.isFinite(p.hsys)) params.set("hsys", String(p.hsys));
      if (typeof p.zodiacal === "number" && Number.isFinite(p.zodiacal)) params.set("zodiacal", String(p.zodiacal));
    }

    const hash = `#share?${params.toString()}`;
    return base ? `${base}${hash}` : hash;
  }

  const rawPath = (input.fallbackHash ?? "").trim();
  const isDeadLocal = /^[#/]?chart\/(?:local|view)\//i.test(rawPath);
  const cleanPath = !rawPath || isDeadLocal ? "/home" : rawPath.startsWith("/") ? rawPath : `/${rawPath.replace(/^#/, "")}`;
  return base ? `${base.replace(/\/+$/, "")}${cleanPath}` : cleanPath;
}

/**
 * Parse a self-contained `#share?...` URL hash back into chart calculation parameters.
 */
export function parseChartShareHash(rawHash: string): SharedChartPayload | null {
  const cleaned = String(rawHash || "").trim().replace(/^#/, "");
  if (!/^share\?/i.test(cleaned)) return null;
  const query = cleaned.slice(cleaned.indexOf("?") + 1);
  if (!query) return null;

  const params = new URLSearchParams(query);
  const kind = params.get("kind")?.trim();
  if (!kind || !/^[a-z0-9_-]{1,40}$/i.test(kind)) return null;

  const payload: SharedChartPayload = { kind: kind as Kind };
  const menu = params.get("menu")?.trim();
  if (menu && /^[a-z0-9_-]{1,40}$/i.test(menu)) payload.menu = menu;
  const subtab = params.get("subtab")?.trim();
  if (subtab && /^[a-z0-9_-]{1,40}$/i.test(subtab)) payload.subtab = subtab;

  const name = params.get("name")?.trim();
  if (name) payload.name = name.slice(0, 80);

  const date = params.get("date")?.trim();
  if (date && VALID_DATE_RE.test(date)) payload.date = date;

  const time = params.get("time")?.trim();
  if (time && VALID_TIME_RE.test(time)) {
    payload.time = time.length === 5 ? `${time}:00` : time;
  }

  const zone = (params.get("tz") ?? params.get("zone"))?.trim();
  if (zone && VALID_ZONE_RE.test(zone)) payload.zone = zone;

  const latStr = params.get("lat")?.trim();
  if (latStr !== undefined && latStr !== "") {
    const lat = Number(latStr);
    if (Number.isFinite(lat) && lat >= -90 && lat <= 90) payload.latitude = lat;
  }
  const lonStr = params.get("lon")?.trim();
  if (lonStr !== undefined && lonStr !== "") {
    const lon = Number(lonStr);
    if (Number.isFinite(lon) && lon >= -180 && lon <= 180) payload.longitude = lon;
  }

  const city = (params.get("city") ?? params.get("cityName"))?.trim();
  if (city) payload.cityName = city.slice(0, 80);

  const gender = normalizeShareGender(params.get("gender"));
  if (gender) payload.gender = gender;

  const hsysStr = params.get("hsys")?.trim();
  if (hsysStr !== undefined && hsysStr !== "") {
    const hsys = Number(hsysStr);
    if (Number.isInteger(hsys) && hsys >= 0 && hsys <= 20) payload.hsys = hsys;
  }
  const zodiacalStr = params.get("zodiacal")?.trim();
  if (zodiacalStr !== undefined && zodiacalStr !== "") {
    const zodiacal = Number(zodiacalStr);
    if (Number.isInteger(zodiacal) && (zodiacal === 0 || zodiacal === 1)) payload.zodiacal = zodiacal;
  }

  return payload;
}

export function useChartShareRestore(onRestore: (shared: SharedChartPayload) => void) {
  const appliedHash = useRef("");
  const callbackRef = useRef(onRestore);
  callbackRef.current = onRestore;

  useEffect(() => {
    if (typeof window === "undefined") return;
    const apply = () => {
      const hash = window.location.hash;
      if (!hash || hash === appliedHash.current) return;
      const shared = parseChartShareHash(hash);
      if (!shared) return;
      appliedHash.current = hash;
      callbackRef.current(shared);
    };
    apply();
    window.addEventListener("hashchange", apply);
    return () => window.removeEventListener("hashchange", apply);
  }, []);
}

type QrModule = {
  toDataURL?: (text: string, options?: Record<string, unknown>) => Promise<string>;
  default?: QrModule;
};

export interface BrandQrContentProps {
  url: string;
  active?: boolean;
  hasChartParams?: boolean;
  onStatus?: (message: string, tone?: "info" | "danger") => void;
}

export function BrandQrContent({ url, active = true, hasChartParams = false, onStatus }: BrandQrContentProps) {
  const [dataUrl, setDataUrl] = useState("");
  const [failed, setFailed] = useState(false);
  const [copied, setCopied] = useState(false);

  const resolvedUrl = url.trim();
  const isShareableHttp = /^https?:\/\//i.test(resolvedUrl);

  useEffect(() => {
    if (!active) return;
    if (!resolvedUrl) {
      setDataUrl("");
      setFailed(false);
      return;
    }
    let alive = true;
    setFailed(false);
    import("qrcode")
      .then(async (mod) => {
        const loaded = mod as unknown as QrModule;
        const factory = loaded.default ?? loaded;
        if (!factory.toDataURL) throw new Error("qrcode unavailable");
        const png = await factory.toDataURL(resolvedUrl, {
          type: "image/png",
          width: 320,
          margin: 1,
          color: { dark: "#171B18", light: "#FAFBF7" },
        });
        if (alive) setDataUrl(png);
      })
      .catch(() => {
        if (alive) setFailed(true);
      });
    return () => {
      alive = false;
    };
  }, [active, resolvedUrl]);

  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => () => {
    if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
  }, []);

  const handleCopyLink = async () => {
    if (!resolvedUrl) return;
    const ok = await copyAiExportText(resolvedUrl);
    if (ok) {
      setCopied(true);
      onStatus?.("已复制跨端分享链接", "info");
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => {
        setCopied(false);
        copyTimerRef.current = null;
      }, 2000);
    } else {
      onStatus?.("复制失败，请手动选中下方链接复制", "danger");
    }
  };

  return (
    <div className="grid justify-items-center gap-3.5 text-center">
      <div className="inline-flex items-center gap-1.5 rounded-full border border-xy-border bg-xy-surface-sunken/70 px-3 py-1 text-xs text-xy-text-secondary">
        <Smartphone size={13} aria-hidden="true" />
        <span>
          {hasChartParams
            ? "手机扫码即可自动复原当前命盘参数并排盘"
            : "手机扫码即可继续浏览当前页面"}
        </span>
      </div>

      <div className="flex min-h-[228px] min-w-[228px] items-center justify-center rounded-2xl border border-xy-border bg-xy-surface-raised p-3 shadow-sm">
        {!resolvedUrl ? (
          <p className="m-0 max-w-[200px] text-xs leading-relaxed text-xy-text-muted">
            当前页面暂无可分享链接。
          </p>
        ) : failed ? (
          <div className="grid justify-items-center gap-2 px-3">
            <QrCode size={28} className="text-xy-text-muted" aria-hidden="true" />
            <p className="m-0 max-w-[200px] text-xs leading-relaxed text-xy-text-secondary">
              二维码图形暂无法生成，可直接复制下方链接在手机浏览器打开。
            </p>
          </div>
        ) : dataUrl ? (
          <img
            src={dataUrl}
            alt="跨端分享二维码"
            width={204}
            height={204}
            className="rounded-lg"
          />
        ) : (
          <span className="inline-flex items-center gap-2 text-xs text-xy-text-muted" role="status">
            <span className="xy-spinner" aria-hidden="true" />
            <span>正在生成二维码…</span>
          </span>
        )}
      </div>

      {!isShareableHttp && resolvedUrl ? (
        <p className="m-0 text-xs leading-relaxed text-xy-text-muted">
          当前为离线桌面端，可复制下方链接在网页版中直接打开对应命盘。
        </p>
      ) : null}

      {resolvedUrl ? (
        <div className="grid w-full gap-2">
          <code
            data-testid="brand-share-url"
            className="block max-h-20 overflow-auto rounded-lg border border-xy-border bg-xy-surface-sunken/60 px-3 py-2 text-left text-[11px] leading-relaxed break-all text-xy-text-secondary"
          >
            {resolvedUrl}
          </code>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="min-h-(--xy-touch) w-full sm:min-h-9"
            onClick={() => { void handleCopyLink(); }}
          >
            {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
            <span>{copied ? "已复制链接" : "复制分享链接"}</span>
          </Button>
        </div>
      ) : null}
    </div>
  );
}

export interface BrandQrDialogProps {
  open: boolean;
  url: string;
  hasChartParams?: boolean;
  onClose: () => void;
}

export function BrandQrDialog({ open, url, hasChartParams, onClose }: BrandQrDialogProps) {
  const [statusMessage, setStatusMessage] = useState("");
  const [statusTone, setStatusTone] = useState<"info" | "danger">("info");

  useEffect(() => {
    if (!open) setStatusMessage("");
  }, [open]);

  return (
    <ResponsiveDialog
      open={open}
      label="跨端分享二维码"
      onClose={onClose}
      className="sm:max-w-[420px]"
    >
      <div className="grid gap-4 p-4 sm:p-5">
        <header className="flex items-center justify-between gap-2">
          <h3 className="m-0 text-base font-semibold text-xy-text">跨端分享</h3>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="关闭跨端分享"
            onClick={onClose}
          >
            <Icon name="close" size={16} />
          </Button>
        </header>
        <BrandQrContent
          url={url}
          active={open}
          hasChartParams={hasChartParams}
          onStatus={(msg, tone) => {
            setStatusMessage(msg);
            setStatusTone(tone ?? "info");
          }}
        />
        <ToastNotice message={statusMessage} tone={statusTone} onConsumed={() => setStatusMessage("")} />
      </div>
    </ResponsiveDialog>
  );
}
