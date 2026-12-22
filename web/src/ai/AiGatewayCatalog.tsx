import { useEffect, useRef, useState } from "react";
import { Cpu } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatCredits, formatMultiplier } from "../../../shared/ai/subscription-presets.mjs";
import { apiV2, getSession, getSessionGeneration, isSessionCurrent } from "../api";
import type { Session } from "../types";

type Benefit = { id: string; productName?: string; expiresAt: string };
type Model = {
  id: string;
  displayName: string;
  description: string | null;
  available: boolean;
  supportsChat: boolean | null;
  supportsAnalysis: boolean | null;
  maxOutputTokens: number | null;
  isDefault: boolean;
  freeAllowed: boolean;
  creditMultiplier?: number;
  freeUnitsRequired?: number;
  freeDailyLimit: number | null;
  freeUsed: number | null;
  freeRemaining: number | null;
  benefits: Array<{
    benefitId: string;
    unitsRequired: number;
    remainingUnits: number;
    monthlyQuota?: number;
    periodEndsAt?: string;
  }>;
};
type Page = { items: Model[]; nextCursor: string | null };
type Preview = { modelId: string; operation: "chat" | "analysis"; providers: Array<{ id: string; name: string }> };

const count = (value: unknown) => value === null || (typeof value === "number" && Number.isFinite(value) && value >= 0);

function validPage(value: Page): boolean {
  return Boolean(
    value &&
      Array.isArray(value.items) &&
      (value.nextCursor === null || typeof value.nextCursor === "string") &&
      value.items.every(
        (item) =>
          item &&
          typeof item.id === "string" &&
          typeof item.displayName === "string" &&
          (item.description === null || typeof item.description === "string") &&
          typeof item.available === "boolean" &&
          typeof item.isDefault === "boolean" &&
          (typeof item.supportsChat === "boolean" || (!item.available && item.supportsChat === null)) &&
          (typeof item.supportsAnalysis === "boolean" || (!item.available && item.supportsAnalysis === null)) &&
          (item.maxOutputTokens === null ||
            (typeof item.maxOutputTokens === "number" && Number.isSafeInteger(item.maxOutputTokens) && item.maxOutputTokens >= 0)) &&
          typeof item.freeAllowed === "boolean" &&
          count(item.freeRemaining) &&
          count(item.freeDailyLimit) &&
          count(item.freeUsed) &&
          Array.isArray(item.benefits) &&
          item.benefits.every(
            (right) =>
              right &&
              typeof right.benefitId === "string" &&
              typeof right.unitsRequired === "number" &&
              Number.isFinite(right.unitsRequired) &&
              right.unitsRequired >= 0 &&
              typeof right.remainingUnits === "number" &&
              Number.isFinite(right.remainingUnits) &&
              right.remainingUnits >= 0,
          ),
      ),
  );
}

function formatExpiry(value: string): string {
  const date = new Date(value);
  return Number.isFinite(date.getTime())
    ? new Intl.DateTimeFormat("zh-CN", {
        timeZone: "Asia/Shanghai",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(date)
    : "未知";
}

export function AiGatewayCatalog({ session, benefits }: { session: Session; benefits?: Benefit[] }) {
  const generation = getSessionGeneration();
  const [items, setItems] = useState<Model[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [catalogState, setCatalogState] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState("");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [previewError, setPreviewError] = useState("");
  const [pending, setPending] = useState(false);
  const lock = useRef(false);
  const current = () => isSessionCurrent(generation) && getSession()?.user.id === session.user.id;

  useEffect(() => {
    let cancelled = false;
    setCatalogState("loading");
    setPreview(null);
    setPreviewError("");
    apiV2<Page>("/ai/models?limit=50")
      .then((page) => {
        if (cancelled || !current()) return;
        if (!validPage(page)) throw Error("云端模型响应无效");
        setItems(page.items);
        setCursor(page.nextCursor);
        setCatalogState("ready");
      })
      .catch((problem) => {
        if (!cancelled && current()) {
          setItems([]);
          setCursor(null);
          setCatalogState("error");
          setError(problem instanceof Error ? problem.message : "服务暂不可用");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [session.user.id, generation]);

  async function more() {
    if (!cursor || lock.current || !current()) return;
    lock.current = true;
    setPending(true);
    setError("");
    try {
      const page = await apiV2<Page>(`/ai/models?limit=50&after=${encodeURIComponent(cursor)}`);
      if (!current()) return;
      if (!validPage(page)) throw Error("云端模型响应无效");
      setItems((prev) => [...prev, ...page.items.filter((item) => !prev.some((old) => old.id === item.id))]);
      setCursor(page.nextCursor);
    } catch (problem) {
      if (current()) setError(problem instanceof Error ? problem.message : "模型读取失败");
    } finally {
      if (current()) {
        lock.current = false;
        setPending(false);
      }
    }
  }

  async function disclose(modelId: string, operation: "chat" | "analysis") {
    const model = items.find((item) => item.id === modelId);
    if (lock.current || !current() || !model?.available || (operation === "chat" ? model.supportsChat : model.supportsAnalysis) !== true) {
      return;
    }
    lock.current = true;
    setPending(true);
    setPreview(null);
    setPreviewError("");
    try {
      const value = await apiV2<{ routeId: string; providers: Array<{ id: string; name: string }>; consentToken: string }>(
        "/ai/consent",
        "POST",
        { modelId, operation },
      );
      if (!current()) return;
      if (
        !value ||
        typeof value.routeId !== "string" ||
        !Array.isArray(value.providers) ||
        !value.providers.length ||
        value.providers.some((p) => !p || typeof p.id !== "string" || typeof p.name !== "string") ||
        typeof value.consentToken !== "string"
      ) {
        throw Error("服务说明暂时不可用");
      }
      setPreview({ modelId, operation, providers: value.providers });
    } catch (problem) {
      if (current()) setPreviewError(problem instanceof Error ? problem.message : "服务说明暂时不可用");
    } finally {
      if (current()) {
        lock.current = false;
        setPending(false);
      }
    }
  }

  return (
    <section className="xy-sub-inset-card" aria-label="云端模型与额度">
      <div className="xy-sub-section-head">
        <div className="flex items-center gap-2">
          <Cpu className="size-4 text-xy-accent" aria-hidden="true" />
          <h2 className="xy-sub-section-heading">云端模型与积分倍率</h2>
        </div>
      </div>
      <p className="m-0 text-xs leading-relaxed text-xy-text-secondary">
        免费限时积分优先扣减，余额不足时自动顺延使用有效套餐积分；所有模型按实时倍率消耗，免费积分每月 1 日零点（北京时间）重置。
      </p>

      {catalogState === "loading" ? (
        <p role="status" className="m-0 text-sm text-xy-text-muted">正在读取云端模型…</p>
      ) : catalogState === "error" ? (
        <p role="alert" className="m-0 text-sm text-xy-danger">云端模型读取失败：{error}</p>
      ) : items.length === 0 ? (
        <p className="m-0 text-sm text-xy-text-muted">暂无可用云端模型。</p>
      ) : (
        <div className="xy-member-group-list">
          {items.map((model) => {
            const mult = model.creditMultiplier ?? model.freeUnitsRequired ?? 1;
            const multText = mult === 0 ? "限免 (0x)" : `${formatMultiplier(mult)} 积分/次`;
            return (
              <article className="xy-member-group-row" key={model.id}>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="m-0 text-sm font-semibold text-xy-text">{model.displayName}</h3>
                    <span className={`xy-sub-tier-pill ${mult === 0 ? "is-current" : "is-accent"}`}>{multText}</span>
                    {model.isDefault && <span className="xy-sub-tier-pill is-soft">默认推荐</span>}
                    {!model.available && <span className="xy-sub-tier-pill is-soft">暂不可用</span>}
                  </div>
                  {model.description && <p className="m-0 mt-1 text-xs text-xy-text-secondary">{model.description}</p>}
                  <p className="m-0 mt-1 text-xs text-xy-text-muted">
                    支持能力：
                    {model.supportsChat === null || model.supportsAnalysis === null
                      ? "检测中"
                      : [model.supportsChat && "对话问策", model.supportsAnalysis && "盘面分析"].filter(Boolean).join("、") || "暂未开放"}
                    {model.freeAllowed && (
                      <>
                        {" · "}
                        {model.freeDailyLimit !== null && model.freeDailyLimit >= 1_000_000 && mult === 0
                          ? "不限次数免费开放"
                          : `本月免费剩余 ${model.freeRemaining === null ? "未知" : formatCredits(model.freeRemaining)} / ${model.freeDailyLimit === null ? "未知" : formatCredits(model.freeDailyLimit)} 积分`}
                      </>
                    )}
                  </p>
                  {model.benefits.map((right) => {
                    const matched = benefits?.find((b) => b.id === right.benefitId);
                    return (
                      <p key={right.benefitId} className="m-0 mt-0.5 text-xs text-xy-text-secondary">
                        {matched?.productName || "会员积分池"} · 剩余 {formatCredits(right.remainingUnits)} 积分
                        {matched?.expiresAt ? ` · 到期 ${formatExpiry(matched.expiresAt)}` : ""}
                      </p>
                    );
                  })}
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <Button
                    type="button"
                    variant="ghost"
                    size="xs"
                    disabled={pending || !model.available || model.supportsChat !== true}
                    onClick={() => void disclose(model.id, "chat")}
                  >
                    对话服务说明
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="xs"
                    disabled={pending || !model.available || model.supportsAnalysis !== true}
                    onClick={() => void disclose(model.id, "analysis")}
                  >
                    分析服务说明
                  </Button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {catalogState === "ready" && error && <p role="alert" className="m-0 text-xs text-xy-danger">加载更多模型失败：{error}</p>}
      {cursor && (
        <div>
          <Button type="button" variant="outline" size="xs" disabled={pending} onClick={() => void more()}>
            加载更多模型
          </Button>
        </div>
      )}
      {previewError && <p role="alert" className="m-0 text-xs text-xy-danger">{previewError}</p>}
      {preview && (
        <p role="status" className="m-0 rounded-xl bg-xy-surface-sunken px-3 py-2 text-xs text-xy-text-secondary">
          {preview.operation === "chat" ? "对话问策" : "盘面分析"} · 当前提供方：
          {preview.providers.map((p) => p.name).join("、")}
        </p>
      )}
    </section>
  );
}
