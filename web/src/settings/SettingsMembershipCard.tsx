import { useEffect, useState } from "react";
import { ChevronRight, Crown, Sparkles, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AI_FREE_MONTHLY_CREDITS, formatCredits, formatStorageQuota } from "../../../shared/ai/subscription-presets.mjs";
import { resolveActiveSubscriptionTier, type ActiveSubscriptionInfo } from "../ai/subscriptionPlanModels";
import type { CommerceModelsPage } from "../ai/serverCatalogQueries";
import { api, apiV2 } from "../api";
import type { MembershipRight } from "../membership/types";
import type { Session } from "../types";

export interface SettingsMembershipCardProps {
  session: Session | null;
  onOpenSubscription?: () => void;
  onNavigate?: (page: string) => void;
  onClose?: () => void;
}

export function SettingsMembershipCard({
  session,
  onOpenSubscription,
  onNavigate,
  onClose,
}: SettingsMembershipCardProps) {
  const [activePlan, setActivePlan] = useState<ActiveSubscriptionInfo>(() => resolveActiveSubscriptionTier());
  const [totalCredits, setTotalCredits] = useState<number | null>(null);
  const [storageQuotaBytes, setStorageQuotaBytes] = useState<number>(0);

  useEffect(() => {
    if (!session) {
      setActivePlan(resolveActiveSubscriptionTier());
      setTotalCredits(null);
      setStorageQuotaBytes(0);
      return;
    }
    let cancelled = false;
    Promise.allSettled([
      api<MembershipRight[]>("/me/memberships"),
      apiV2<CommerceModelsPage>("/ai/models?limit=1"),
    ]).then(([rightsRes, modelsRes]) => {
      if (cancelled) return;
      if (rightsRes.status === "fulfilled" && Array.isArray(rightsRes.value)) {
        setActivePlan(resolveActiveSubscriptionTier(rightsRes.value));
      }
      if (modelsRes.status === "fulfilled" && modelsRes.value) {
        const summary = modelsRes.value.creditSummary;
        const sample = modelsRes.value.items?.[0];
        const freeRem = summary?.freeRemaining ?? sample?.freeRemaining ?? 0;
        const benRem =
          summary?.benefitRemaining ??
          (sample ? sample.benefits.reduce((s, r) => s + Math.max(0, r.remainingUnits), 0) : 0);
        const bonus = summary?.bonusCredits ?? sample?.bonusUnits ?? 0;
        setTotalCredits(freeRem + benRem + bonus);
        setStorageQuotaBytes(summary?.cloudStorageQuotaBytes ?? 0);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [session?.user.id]);

  const isPaid = Boolean(session && activePlan.tierKey !== "free");

  const openMemberTab = (tab?: "plans" | "topups") => {
    onClose?.();
    if (tab && onNavigate) {
      try {
        window.sessionStorage.setItem("xuanyu.membership.initialTab", tab);
      } catch {
        /* ignore */
      }
      window.dispatchEvent(new CustomEvent("xuanyu:membership-tab", { detail: tab }));
      onNavigate("member");
      return;
    }
    if (onOpenSubscription) onOpenSubscription();
    else onNavigate?.("member");
  };

  return (
    <section
      className="flex flex-col gap-3 rounded-[20px] border border-xy-hairline bg-[var(--xy-glass-inset-group,var(--xy-surface-sunken))] p-4"
      aria-label="会员与云端积分概览"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span
            className="inline-flex size-10 shrink-0 items-center justify-center rounded-2xl bg-xy-accent-soft text-xy-accent"
            aria-hidden="true"
          >
            {isPaid ? <Crown className="size-5" /> : <Sparkles className="size-5" />}
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <strong className="text-sm font-semibold text-xy-text">
                {session ? (isPaid ? activePlan.planName : "云端会员与积分") : "云端会员与积分"}
              </strong>
              <span className="xy-cgpt-scope-badge">
                {isPaid
                  ? activePlan.daysRemaining != null
                    ? `剩余 ${activePlan.daysRemaining} 天`
                    : "会员生效中"
                  : "排盘技法永久免费"}
              </span>
            </div>
            <p className="m-0 mt-0.5 text-xs text-xy-text-secondary">
              {session
                ? totalCredits !== null
                  ? `当前可用 ${formatCredits(totalCredits)} 积分${storageQuotaBytes > 0 ? ` · ${formatStorageQuota(storageQuotaBytes)} 云盘` : ""}`
                  : "管理 Go / Plus / Pro 订阅、365 天长效加油包与账单明细"
                : `登录后每月免费领取 ${formatCredits(AI_FREE_MONTHLY_CREDITS)} 积分，按需升级更大额度`}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-1.5">
          {onNavigate && (
            <Button type="button" variant="ghost" size="xs" onClick={() => openMemberTab("topups")}>
              <Zap className="size-3.5 text-xy-accent" aria-hidden="true" />
              <span>加油包</span>
            </Button>
          )}
          <Button type="button" variant="outline" size="xs" onClick={() => openMemberTab(onNavigate ? "plans" : undefined)}>
            <span>{isPaid ? "管理会员" : "查看方案"}</span>
            <ChevronRight className="size-3.5" aria-hidden="true" />
          </Button>
        </div>
      </div>
    </section>
  );
}
