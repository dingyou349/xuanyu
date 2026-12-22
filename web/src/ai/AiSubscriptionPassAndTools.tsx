import type { RefObject } from "react";
import { Crown, Gift, HardDrive, LogIn, RefreshCw, Sparkles } from "lucide-react";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  AI_FREE_MONTHLY_CREDITS,
  AI_MODEL_WEIGHT_TIERS,
  formatCredits,
  formatMultiplier,
  formatStorageQuota,
} from "../../../shared/ai/subscription-presets.mjs";
import { navigateAppPath } from "../routes/router";
import type { Session } from "../types";
import type { CommerceModelItem } from "./serverCatalogQueries";
import type { ActiveSubscriptionInfo, PublicStorefront16688View } from "./subscriptionPlanModels";

export function AiSubscriptionQuotaCard(props: {
  session?: Session | null;
  activePlan?: ActiveSubscriptionInfo;
  freeRemaining: number;
  freeMonthlyQuota: number;
  benefitRemaining: number;
  benefitMonthlyQuota: number;
  bonusCredits: number;
  cloudStorageQuotaBytes: number;
  cloudStorageUsedBytes: number;
  driveUsagePct: number;
  loading: boolean;
  onRefresh: () => void;
  onLogin?: () => void;
}) {
  const {
    session,
    activePlan,
    freeRemaining,
    freeMonthlyQuota,
    benefitRemaining,
    benefitMonthlyQuota,
    bonusCredits,
    cloudStorageQuotaBytes,
    cloudStorageUsedBytes,
    driveUsagePct,
    loading,
    onRefresh,
    onLogin,
  } = props;

  const tierKey = activePlan?.tierKey ?? "free";
  const isPaid = Boolean(session && tierKey !== "free");
  const freePct = freeMonthlyQuota > 0 ? Math.min(100, Math.round((freeRemaining / freeMonthlyQuota) * 100)) : 0;
  const benefitPct =
    benefitMonthlyQuota > 0 ? Math.min(100, Math.round((benefitRemaining / benefitMonthlyQuota) * 100)) : 0;

  return (
    <section className="xy-sub-pass" aria-label="我的会员通行证与实时额度">
      <div className="xy-sub-pass-head">
        <div className="xy-sub-pass-id" data-tier={tierKey}>
          <span className="xy-sub-pass-emblem" aria-hidden="true">
            {isPaid ? <Crown className="size-5" /> : <Sparkles className="size-5" />}
          </span>
          <div className="xy-sub-pass-copy">
            <div className="xy-sub-pass-title-row">
              <strong className="xy-sub-pass-name">
                {session ? (isPaid ? activePlan?.planName : "Free 体验通行证") : "玄语云端 AI 通行证"}
              </strong>
              {session ? (
                isPaid ? (
                  <span className="xy-sub-pass-pill">
                    {activePlan?.daysRemaining != null ? `剩余 ${activePlan.daysRemaining} 天` : "会员生效中"}
                  </span>
                ) : (
                  <span className="xy-sub-pass-pill is-muted">每月自动重置</span>
                )
              ) : (
                <span className="xy-sub-pass-pill">新客即领 {formatCredits(AI_FREE_MONTHLY_CREDITS)} 积分</span>
              )}
            </div>
            <p className="xy-sub-pass-sub">
              {session
                ? isPaid
                  ? "优先消耗免费积分，再用会员月度积分与长效加油包；全部排盘技法永久免费。"
                  : "全部玄学技法永久免费；按需升级 Go / Plus / Pro 解锁更高积分与云盘同步。"
                : "登录后即可每月免费领取云端问策积分，或随时配置个人模型密钥直连。"}
            </p>
          </div>
        </div>

        <div className="xy-sub-pass-actions">
          {session ? (
            <>
              <ShadcnButton type="button" size="sm" variant="outline" onClick={() => navigateAppPath("/dianji")}>
                <HardDrive size={13} aria-hidden="true" />
                前往我的云典
              </ShadcnButton>
              <ShadcnButton type="button" size="sm" variant="ghost" disabled={loading} onClick={onRefresh}>
                <RefreshCw size={13} className={loading ? "xy-ai-conn-spin" : undefined} aria-hidden="true" />
                刷新积分
              </ShadcnButton>
            </>
          ) : (
            onLogin && (
              <ShadcnButton type="button" size="sm" variant="default" onClick={onLogin}>
                <LogIn size={13} aria-hidden="true" />
                登录领 {formatCredits(AI_FREE_MONTHLY_CREDITS)} 积分
              </ShadcnButton>
            )
          )}
        </div>
      </div>

      <div className="xy-sub-pass-gauges">
        <div className="xy-sub-gauge">
          <div className="xy-sub-gauge-top">
            <span className="xy-sub-gauge-label">限时免费积分（本月剩余）</span>
          </div>
          <span className="xy-sub-gauge-val">
            {session
              ? `${formatCredits(freeRemaining)} / ${formatCredits(freeMonthlyQuota)} 积分`
              : `登录后每月 ${formatCredits(AI_FREE_MONTHLY_CREDITS)} 积分`}
          </span>
          {session && (
            <div className="xy-sub-meter" aria-hidden="true">
              <div className="xy-sub-meter-fill" style={{ width: `${freePct}%` }} />
            </div>
          )}
        </div>

        {session && (
          <>
            <div className="xy-sub-gauge">
              <div className="xy-sub-gauge-top">
                <span className="xy-sub-gauge-label">会员月度积分剩余</span>
              </div>
              <span className="xy-sub-gauge-val">
                {benefitMonthlyQuota > 0
                  ? `${formatCredits(benefitRemaining)} / ${formatCredits(benefitMonthlyQuota)} 积分`
                  : `${formatCredits(benefitRemaining)} 积分`}
              </span>
              {benefitMonthlyQuota > 0 && (
                <div className="xy-sub-meter" aria-hidden="true">
                  <div className="xy-sub-meter-fill" style={{ width: `${benefitPct}%` }} />
                </div>
              )}
            </div>

            {bonusCredits > 0 && (
              <div className="xy-sub-gauge">
                <div className="xy-sub-gauge-top">
                  <span className="xy-sub-gauge-label">加赠永久积分</span>
                </div>
                <span className="xy-sub-gauge-val">{formatCredits(bonusCredits)} 积分</span>
              </div>
            )}

            <div className="xy-sub-gauge">
              <div className="xy-sub-gauge-top">
                <span className="xy-sub-gauge-label">专属云盘空间（典籍同步）</span>
              </div>
              <span className="xy-sub-gauge-val">
                {cloudStorageQuotaBytes > 0
                  ? `${formatStorageQuota(cloudStorageUsedBytes)} / ${formatStorageQuota(cloudStorageQuotaBytes)}`
                  : "未开通（限时免费档不提供）"}
              </span>
              {cloudStorageQuotaBytes > 0 && (
                <div className="xy-sub-meter" aria-hidden="true">
                  <div className="xy-sub-meter-fill" style={{ width: `${driveUsagePct}%` }} />
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </section>
  );
}

export function AiSubscriptionModelWeights({ models }: { models: readonly CommerceModelItem[] }) {
  return (
    <section className="xy-sub-inset-card" aria-label="模型积分消耗倍率规则">
      <div className="xy-sub-section-head">
        <strong className="text-sm font-semibold text-xy-text">按次 × 模型倍率扣减积分（实时生效）</strong>
        <span className="text-xs text-xy-text-muted">
          {AI_MODEL_WEIGHT_TIERS.fast.label} 1x · {AI_MODEL_WEIGHT_TIERS.balanced.label} 2x ·{" "}
          {AI_MODEL_WEIGHT_TIERS.flagship.label} 5x
        </span>
      </div>
      {models.length > 0 ? (
        <div className="xy-ai-sub-multiplier-list">
          {models.slice(0, 12).map((m) => {
            const mult = m.creditMultiplier ?? m.freeUnitsRequired ?? 1;
            return (
              <span key={m.id} className={`xy-ai-sub-multiplier-chip${mult === 0 ? " is-free" : ""}`}>
                <span>{m.displayName || m.id}</span>
                <strong>{mult === 0 ? "0x 限免" : formatMultiplier(mult)}</strong>
              </span>
            );
          })}
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2 text-xs text-xy-text-secondary">
          <span className="xy-ai-sub-multiplier-chip">
            <span>{AI_MODEL_WEIGHT_TIERS.fast.label}</span>
            <strong>1x 积分/次</strong>
          </span>
          <span className="xy-ai-sub-multiplier-chip">
            <span>{AI_MODEL_WEIGHT_TIERS.balanced.label}</span>
            <strong>2x 积分/次</strong>
          </span>
          <span className="xy-ai-sub-multiplier-chip">
            <span>{AI_MODEL_WEIGHT_TIERS.flagship.label}</span>
            <strong>5x 积分/次</strong>
          </span>
        </div>
      )}
    </section>
  );
}

export function AiSubscriptionRedeemCard(props: {
  session?: Session | null;
  storefront16688: PublicStorefront16688View | null;
  redeemInput: string;
  redeeming: boolean;
  inputRef: RefObject<HTMLInputElement | null>;
  onChange: (value: string) => void;
  onSubmit: () => void;
}) {
  const { session, storefront16688, redeemInput, redeeming, inputRef, onChange, onSubmit } = props;
  return (
    <section className="xy-sub-inset-card" aria-label="卡密兑换激活">
      <div className="xy-ai-conn-main">
        <Gift size={16} className="xy-ai-conn-icon" aria-hidden="true" />
        <div className="xy-ai-conn-copy">
          <strong className="xy-ai-conn-title">卡密 / 兑换码激活</strong>
          <span className="xy-ai-conn-detail">
            {storefront16688?.enabled && storefront16688.notice
              ? storefront16688.notice
              : "输入订阅卡密即可即时叠加月度积分与专属云盘空间，同套餐自动顺延有效期。"}
          </span>
        </div>
      </div>
      <form
        className="xy-ai-sub-redeem-row"
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit();
        }}
      >
        <Input
          ref={inputRef}
          name="code"
          className="xy-ai-sub-redeem-input"
          aria-label="输入卡密兑换码"
          placeholder="例如 XY-MO-XXXX-XXXX-XXXX"
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck={false}
          enterKeyHint="done"
          value={redeemInput}
          disabled={redeeming}
          onChange={(e) => onChange(e.target.value)}
        />
        <ShadcnButton type="submit" size="default" variant="default" className="max-md:w-full" disabled={redeeming}>
          {redeeming ? "兑换中…" : session ? "立即兑换" : "登录后兑换"}
        </ShadcnButton>
      </form>
    </section>
  );
}
