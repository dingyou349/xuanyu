import type { KeyboardEvent, RefObject } from "react";
import { Check, Cloud, LogIn, Plus, RefreshCw, Star, Wallet } from "lucide-react";
import { Button as ShadcnButton } from "@/components/ui/button";
import { ProviderBrandIcon } from "./ProviderBrandIcon";
import { ModelCapabilityBadges } from "./ModelCapabilityBadges";
import type { AiActiveQuotaSummary } from "./panel/useAiServerCatalog";
import {
  formatResetCountdown,
  type ProviderQuotaSnapshot,
} from "./providerTelemetry";
import type { CustomModelSection, UnifiedModelItem } from "./composerModelCatalog";

interface AiComposerModelListProps {
  listboxId: string;
  listRef: RefObject<HTMLDivElement | null>;
  selectedKey: string;
  favorites: string[];
  disabled: boolean;
  query: string;
  favoriteItems: UnifiedModelItem[];
  filteredServerItems: UnifiedModelItem[];
  groupedCustomSections: CustomModelSection[];
  hasAnyMatches: boolean;
  showSignedOutCloudPromo: boolean;
  quotaSummary?: AiActiveQuotaSummary | null;
  serverCatalogState?: "signed-out" | "loading" | "ready" | "error";
  serverCatalogMessage?: string;
  serverProviderLabel?: string;
  serverDefaultModel?: string;
  serverModelsCount: number;
  trialDailyLimit: number;
  providerQuotas?: Record<string, ProviderQuotaSnapshot>;
  providerQuotaLoading?: Record<string, boolean>;
  providerModelSyncing?: Record<string, boolean>;
  onRefreshServerModels?: () => void;
  onRefreshProviderQuota?: (providerId: string) => void;
  onSyncProviderModels?: (providerId: string) => void;
  onLogin?: () => void;
  onManageProviders: () => void;
  onClosePanel: () => void;
  onSelectRow: (item: UnifiedModelItem) => void;
  onToggleFavorite: (key: string) => void;
  onListKeyDown: (event: KeyboardEvent<HTMLDivElement>) => void;
}

function ModelOptionRow({
  item,
  isActive,
  isStarred,
  disabled,
  onSelect,
  onToggleFavorite,
}: {
  item: UnifiedModelItem;
  isActive: boolean;
  isStarred: boolean;
  disabled: boolean;
  onSelect: (item: UnifiedModelItem) => void;
  onToggleFavorite: (key: string) => void;
}) {
  const accessibleOptionName =
    item.kind === "custom" ? `${item.subtitle} · ${item.title}` : item.title;

  return (
    <div className={`xy-model-row-wrap${isActive ? " is-active" : ""}`}>
      <ShadcnButton
        type="button"
        variant="ghost"
        size="sm"
        role="option"
        data-value={item.key}
        aria-selected={isActive}
        aria-label={accessibleOptionName}
        disabled={disabled}
        className="xy-model-row h-auto"
        onClick={() => onSelect(item)}
      >
        {item.brandIcon ? (
          <ProviderBrandIcon icon={item.brandIcon} size="sm" />
        ) : (
          <span className="xy-model-cloud-badge" aria-hidden="true">
            <Cloud size={13} />
          </span>
        )}
        <span className="xy-model-row-copy">
          <span className="xy-model-row-top">
            <strong className="xy-model-row-title">{item.title}</strong>
            {item.modelId && (
              <ModelCapabilityBadges
                modelId={item.modelId}
                context={item.capContext}
                compact
                max={3}
              />
            )}
          </span>
          <small className="xy-model-row-sub">{item.subtitle}</small>
        </span>
        {isActive && <Check size={14} className="xy-model-row-check" aria-hidden="true" />}
      </ShadcnButton>
      <ShadcnButton
        type="button"
        variant="ghost"
        size="icon-xs"
        className={`xy-model-star-btn${isStarred ? " is-starred" : ""}`}
        aria-pressed={isStarred}
        aria-label={isStarred ? `取消收藏 ${item.title}` : `收藏常用模型 ${item.title}`}
        title={isStarred ? "取消常用收藏" : "星标到常用区"}
        onClick={() => onToggleFavorite(item.key)}
      >
        <Star size={13} fill={isStarred ? "currentColor" : "none"} aria-hidden="true" />
      </ShadcnButton>
    </div>
  );
}

export function AiComposerModelList(props: AiComposerModelListProps) {
  const {
    listboxId,
    listRef,
    selectedKey,
    favorites,
    disabled,
    query,
    favoriteItems,
    filteredServerItems,
    groupedCustomSections,
    hasAnyMatches,
    showSignedOutCloudPromo,
    quotaSummary,
    serverCatalogState,
    serverCatalogMessage,
    serverProviderLabel,
    serverDefaultModel,
    serverModelsCount,
    trialDailyLimit,
    providerQuotas,
    providerQuotaLoading,
    providerModelSyncing,
    onRefreshServerModels,
    onRefreshProviderQuota,
    onSyncProviderModels,
    onLogin,
    onManageProviders,
    onClosePanel,
    onSelectRow,
    onToggleFavorite,
    onListKeyDown,
  } = props;

  const renderRow = (item: UnifiedModelItem, sectionPrefix: string) => (
    <ModelOptionRow
      key={`${sectionPrefix}:${item.key}`}
      item={item}
      isActive={item.key === selectedKey}
      isStarred={favorites.includes(item.key)}
      disabled={disabled}
      onSelect={onSelectRow}
      onToggleFavorite={onToggleFavorite}
    />
  );

  return (
    <div
      id={listboxId}
      ref={listRef}
      className="xy-model-list"
      role="listbox"
      aria-label="对话模型"
      onKeyDown={onListKeyDown}
    >
      {favoriteItems.length > 0 && (
        <div className="xy-model-group" role="group" aria-label="收藏">
          <div className="xy-model-group-head">
            <strong>
              <Star size={11} fill="currentColor" aria-hidden="true" /> 收藏
            </strong>
            <span className="xy-telemetry-num">{favoriteItems.length}</span>
          </div>
          {favoriteItems.map((item) => renderRow(item, "fav"))}
        </div>
      )}

      {(filteredServerItems.length > 0 || showSignedOutCloudPromo) && (
        <div className="xy-model-group" role="group" aria-label="云端模型">
          <div className="xy-model-group-head">
            <strong>云端模型</strong>
            <div className="xy-model-group-meta">
              {quotaSummary && (
                <span className="xy-telemetry-num">
                  {quotaSummary.unlimited ? "不限次数" : `余 ${quotaSummary.totalRemaining} 点`}
                </span>
              )}
              {serverCatalogState && serverCatalogState !== "signed-out" && onRefreshServerModels && (
                <ShadcnButton
                  type="button"
                  variant="ghost"
                  size="xs"
                  className="xy-model-inline-refresh h-auto"
                  aria-disabled={serverCatalogState === "loading"}
                  onClick={() => {
                    if (serverCatalogState !== "loading") onRefreshServerModels();
                  }}
                >
                  刷新
                </ShadcnButton>
              )}
            </div>
          </div>

          {showSignedOutCloudPromo ? (
            <div className="xy-model-cloud-promo">
              <span>登录后每日赠 10 点免费额度</span>
              {onLogin && (
                <ShadcnButton
                  type="button"
                  size="xs"
                  variant="default"
                  onClick={() => {
                    onClosePanel();
                    onLogin();
                  }}
                >
                  <LogIn size={12} aria-hidden="true" />
                  登录
                </ShadcnButton>
              )}
            </div>
          ) : (
            <>
              {filteredServerItems.map((item) => renderRow(item, "server"))}
              {serverCatalogState && serverCatalogState !== "ready" && (
                <p className="xy-model-catalog-hint" role="status">
                  {serverCatalogState === "loading"
                    ? "加载中…"
                    : serverCatalogState === "signed-out"
                      ? trialDailyLimit >= 1_000_000
                        ? "免登录可直接不限次数使用"
                        : `未登录每日可免费调用 ${trialDailyLimit} 次`
                      : serverCatalogMessage || "加载失败"}
                </p>
              )}
              {serverCatalogState === "ready" && serverProviderLabel && (
                <p className="xy-model-catalog-hint" role="status">
                  {serverProviderLabel}
                  {serverDefaultModel ? ` · 默认 ${serverDefaultModel}` : ""} · {serverModelsCount} 个云端模型
                </p>
              )}
            </>
          )}
        </div>
      )}

      {groupedCustomSections.length > 0 ? (
        groupedCustomSections.map((section) => {
          const quota = section.providerId ? providerQuotas?.[section.providerId] : undefined;
          const quotaBusy = Boolean(section.providerId && providerQuotaLoading?.[section.providerId]);
          const syncBusy = Boolean(section.providerId && providerModelSyncing?.[section.providerId]);
          return (
            <div
              key={section.providerName}
              className="xy-model-group"
              role="group"
              aria-label={section.providerName}
            >
              <div className="xy-model-group-head">
                <strong>{section.providerName}</strong>
                <div className="xy-model-group-meta">
                  {quota &&
                    (quota.status === "ok" ||
                      quota.status === "local-free" ||
                      quota.status === "local-tracked") && (
                      <span
                        className={`xy-model-provider-quota xy-telemetry-num${quota.status === "local-tracked" ? " is-local" : ""}`}
                        title={quota.detail || quota.headline}
                      >
                        {quota.headline}
                      </span>
                    )}
                  {section.providerId && onRefreshProviderQuota && quota?.status !== "local-free" && (
                    <ShadcnButton
                      type="button"
                      variant="ghost"
                      size="xs"
                      className="xy-model-inline-refresh h-auto"
                      aria-disabled={quotaBusy}
                      title="刷新当前额度"
                      onClick={() => {
                        if (!quotaBusy && section.providerId) onRefreshProviderQuota(section.providerId);
                      }}
                    >
                      <Wallet size={10} aria-hidden="true" />
                      {quotaBusy ? "查询中…" : "查额度"}
                    </ShadcnButton>
                  )}
                  {section.providerId && onSyncProviderModels && (
                    <ShadcnButton
                      type="button"
                      variant="ghost"
                      size="xs"
                      className="xy-model-inline-refresh h-auto"
                      aria-disabled={syncBusy}
                      title="更新模型列表"
                      onClick={() => {
                        if (!syncBusy && section.providerId) onSyncProviderModels(section.providerId);
                      }}
                    >
                      <RefreshCw size={10} className={syncBusy ? "is-spinning" : undefined} aria-hidden="true" />
                      {syncBusy ? "更新中…" : "更新"}
                    </ShadcnButton>
                  )}
                  <span className="xy-telemetry-num">{section.items.length}</span>
                </div>
              </div>
              {quota?.windows && quota.windows.length > 0 && (
                <div className="xy-model-quota-windows" aria-label={`${section.providerName} 额度`}>
                  {quota.windows.map((win) => {
                    const pct = Math.min(100, Math.max(0, win.percentUsed));
                    const level = pct >= 92 ? "danger" : pct >= 75 ? "warn" : "normal";
                    const resetText = formatResetCountdown(win.resetsAt);
                    return (
                      <div
                        key={win.id}
                        className="xy-model-quota-win"
                        title={`${win.label} 已用 ${pct}%${resetText ? `（${resetText}）` : ""}`}
                      >
                        <div className="xy-model-quota-win-row xy-telemetry-num">
                          <span>{win.shortLabel}</span>
                          <strong>{pct}%</strong>
                        </div>
                        <div className="xy-model-quota-win-bar">
                          <div
                            className="xy-model-quota-win-fill"
                            data-level={level}
                            style={{ width: `${pct > 0 ? Math.max(3, pct) : 0}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                  {quota.balanceLabel && (
                    <span className="xy-model-quota-balance xy-telemetry-num">{quota.balanceLabel}</span>
                  )}
                </div>
              )}
              {section.items.map((item) => renderRow(item, "custom"))}
            </div>
          );
        })
      ) : !query.trim() ? (
        <div className="xy-model-group" role="group" aria-label="我的自定义模型">
          <div className="xy-model-group-head">
            <strong>我的自定义模型</strong>
          </div>
          <div className="xy-model-empty-custom">
            <span>支持 DeepSeek / 硅基流动 / OpenRouter 一键授权 / Ollama 本地免费</span>
            <ShadcnButton
              type="button"
              size="xs"
              variant="outline"
              onClick={() => {
                onClosePanel();
                onManageProviders();
              }}
            >
              <Plus size={12} aria-hidden="true" />
              添加自定义模型
            </ShadcnButton>
          </div>
        </div>
      ) : null}

      {query.trim() && !hasAnyMatches && (
        <p className="xy-model-empty-search" role="status">
          未找到匹配「{query.trim()}」的模型，可清空搜索或接入新供应商。
        </p>
      )}
    </div>
  );
}
