import { useEffect, useId, useMemo, useRef, useState } from "react";
import { ChevronDown, Cloud, Search } from "lucide-react";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Input as ShadcnInput } from "@/components/ui/input";
import { ResponsiveDialog } from "@/components/ui/responsive-dialog";
import { useCompactViewport } from "@/hooks/useCompactViewport";
import { Popover, PopoverContent, PopoverTrigger } from "../components/ui/popover";
import type {
  AiMode,
  CustomApiProfile,
  CustomModelSelection,
  ThinkingLevel,
} from "../aiModelService";
import { providerSearchMatches } from "../../../shared/ai/provider-setup";
import { ProviderBrandIcon } from "./ProviderBrandIcon";
import { loadFavoriteModelKeys, toggleFavoriteModelKey } from "./favoriteModels";
import { ASK_MODES, type AskMode } from "./AiAgentModeMenu";
import type { AiConnectivityStatus } from "./panel/useAiConnectivityCheck";
import type { AiActiveQuotaSummary } from "./panel/useAiServerCatalog";
import type {
  ModelReasoningSupport,
  ProviderModelMetaCache,
  ProviderQuotaSnapshot,
} from "./providerTelemetry";
import {
  buildCustomModelItems,
  buildProviderLabels,
  buildServerModelItems,
  groupCustomModelSections,
  resolveSelectedModelDisplay,
  type UnifiedModelItem,
} from "./composerModelCatalog";
import { AiComposerModelList } from "./AiComposerModelList";
import {
  AiComposerModelPanelFooter,
  AiComposerModelPanelHeader,
} from "./AiComposerModelPanelFooter";
import "./ai-connectivity.css";

export interface AiComposerModelControlsProps {
  mode: AiMode;
  model: string;
  providers: CustomApiProfile[];
  customSelection: CustomModelSelection | null;
  serverModel?: string;
  serverModels?: string[];
  serverModelWeights?: Record<string, number>;
  serverDefaultModel?: string;
  serverProviderLabel?: string;
  followsServerDefault?: boolean;
  serverCatalogState?: "signed-out" | "loading" | "ready" | "error";
  serverCatalogMessage?: string;
  trialAvailable?: boolean;
  trialDailyLimit?: number;
  onRefreshServerModels?: () => void;
  connectivityStatus?: AiConnectivityStatus;
  connectivityLabel?: string;
  connectivityPinging?: boolean;
  quotaSummary?: AiActiveQuotaSummary | null;
  onRecheckConnectivity?: () => void;
  onDeepPing?: () => void;
  onOpenSubscription?: () => void;
  onLogin?: () => void;
  askMode?: AskMode;
  piToolsAvailable?: boolean;
  onAskModeChange?: (mode: AskMode) => void;
  thinkingLevel: ThinkingLevel;
  reasoningAvailable: boolean;
  reasoningSupport?: ModelReasoningSupport;
  reasoningHint?: string;
  reasoningSource?: "upstream" | "model-id" | "none";
  providerQuotas?: Record<string, ProviderQuotaSnapshot>;
  providerQuotaLoading?: Record<string, boolean>;
  providerModelSyncing?: Record<string, boolean>;
  providerSyncNotice?: string;
  upstreamMetaMap?: Record<string, ProviderModelMetaCache>;
  onRefreshProviderQuota?: (providerId: string) => void;
  onSyncProviderModels?: (providerId: string) => void;
  disabled: boolean;
  onModelChange: (selection: string | CustomModelSelection) => void;
  onThinkingChange: (level: ThinkingLevel) => void;
  onManageProviders: () => void;
}

export function AiComposerModelControls({
  mode,
  model,
  providers,
  customSelection,
  serverModel,
  serverModels = [],
  serverModelWeights,
  serverDefaultModel,
  serverProviderLabel,
  followsServerDefault,
  serverCatalogState,
  serverCatalogMessage,
  trialAvailable,
  trialDailyLimit = 50,
  onRefreshServerModels,
  connectivityStatus,
  connectivityLabel,
  connectivityPinging,
  quotaSummary,
  onRecheckConnectivity,
  onDeepPing,
  onOpenSubscription,
  onLogin,
  askMode,
  piToolsAvailable = false,
  onAskModeChange,
  thinkingLevel,
  reasoningAvailable,
  reasoningSupport,
  providerQuotas,
  providerQuotaLoading,
  providerModelSyncing,
  providerSyncNotice,
  upstreamMetaMap,
  onRefreshProviderQuota,
  onSyncProviderModels,
  disabled,
  onModelChange,
  onThinkingChange,
  onManageProviders,
}: AiComposerModelControlsProps) {
  const compactDrawer = useCompactViewport("(max-width: 767px)");
  const listboxId = useId();
  const listRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [favorites, setFavorites] = useState<string[]>(() => loadFavoriteModelKeys());
  const autoSyncedOnOpenRef = useRef<string | null>(null);

  useEffect(() => {
    if (!open) {
      setQuery("");
      autoSyncedOnOpenRef.current = null;
      return;
    }
    setFavorites(loadFavoriteModelKeys());
    if (mode !== "custom" || !customSelection?.providerId) return;
    const provider = providers.find((p) => p.id === customSelection.providerId);
    if (!provider || !provider.config.endpoint.trim()) return;
    if (autoSyncedOnOpenRef.current === provider.id) return;
    autoSyncedOnOpenRef.current = provider.id;
    const isLocal = /^http:\/\/(?:127\.0\.0\.1|localhost)(?::\d+)?(?:\/|$)/i.test(
      provider.config.endpoint.trim(),
    );
    if (!provider.config.apiKey.trim() && !isLocal) return;
    const metaCache = upstreamMetaMap?.[provider.id];
    const stale = !metaCache || Date.now() - metaCache.fetchedAt > 30 * 60 * 1000;
    if (stale && onSyncProviderModels && !providerModelSyncing?.[provider.id]) {
      onSyncProviderModels(provider.id);
    }
    if (!providerQuotas?.[provider.id] && onRefreshProviderQuota && !providerQuotaLoading?.[provider.id]) {
      onRefreshProviderQuota(provider.id);
    }
  }, [open, mode, customSelection?.providerId, providers]);

  const providerLabels = useMemo(() => buildProviderLabels(providers), [providers]);

  const isUnlimitedServer = Boolean(quotaSummary?.unlimited || trialDailyLimit >= 1_000_000);
  const serverItems = useMemo(
    () =>
      buildServerModelItems({
        serverModels,
        serverModelWeights,
        serverDefaultModel,
        serverProviderLabel,
        serverCatalogState,
        trialAvailable,
        trialDailyLimit,
        unlimited: isUnlimitedServer,
      }),
    [serverModels, serverModelWeights, serverDefaultModel, serverProviderLabel, serverCatalogState, trialAvailable, trialDailyLimit, isUnlimitedServer],
  );

  const customItems = useMemo(
    () => buildCustomModelItems(providers, providerLabels, upstreamMetaMap),
    [providers, providerLabels, upstreamMetaMap],
  );

  const allItems = useMemo(() => [...serverItems, ...customItems], [serverItems, customItems]);

  const { selectedKey, currentFullLabel, currentTriggerLabel, activeBrandIcon } =
    resolveSelectedModelDisplay({
      mode,
      model,
      providers,
      providerLabels,
      customSelection,
      serverModel,
      followsServerDefault,
      allItems,
    });

  const filteredServerItems = useMemo(
    () => serverItems.filter((item) => providerSearchMatches(query, ...item.searchFields)),
    [serverItems, query],
  );
  const filteredCustomItems = useMemo(
    () => customItems.filter((item) => providerSearchMatches(query, ...item.searchFields)),
    [customItems, query],
  );
  const favoriteItems = useMemo(() => {
    const map = new Map(allItems.map((item) => [item.key, item]));
    return favorites
      .map((key) => map.get(key))
      .filter((item): item is UnifiedModelItem => Boolean(item))
      .filter((item) => providerSearchMatches(query, ...item.searchFields));
  }, [allItems, favorites, query]);

  const groupedCustomSections = useMemo(
    () => groupCustomModelSections(filteredCustomItems),
    [filteredCustomItems],
  );

  const handleToggleFavorite = (key: string) => {
    setFavorites((prev) => toggleFavoriteModelKey(prev, key));
  };

  const handleSelectRow = (item: UnifiedModelItem) => {
    if (disabled) return;
    onModelChange(item.selection);
  };

  const handleListKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
    const container = listRef.current;
    if (!container) return;
    const options = Array.from(
      container.querySelectorAll<HTMLButtonElement>('button[role="option"]:not(:disabled)'),
    );
    if (!options.length) return;
    const currentIndex = options.indexOf(document.activeElement as HTMLButtonElement);
    event.preventDefault();
    if (event.key === "Home") {
      options[0]?.focus();
      return;
    }
    if (event.key === "End") {
      options[options.length - 1]?.focus();
      return;
    }
    const delta = event.key === "ArrowDown" ? 1 : -1;
    const nextIndex =
      currentIndex < 0
        ? delta > 0
          ? 0
          : options.length - 1
        : (currentIndex + delta + options.length) % options.length;
    options[nextIndex]?.focus();
  };

  const hasAnyMatches =
    favoriteItems.length > 0 || filteredServerItems.length > 0 || filteredCustomItems.length > 0;
  const showSignedOutCloudPromo =
    serverCatalogState === "signed-out" && !trialAvailable && serverModels.length === 0;

  const triggerContent = (
    <>
      {connectivityStatus && connectivityStatus !== "idle" && (
        <span
          className="xy-ai-conn-dot"
          data-status={connectivityStatus}
          title={connectivityLabel}
          aria-hidden="true"
        />
      )}
      {activeBrandIcon ? (
        <ProviderBrandIcon icon={activeBrandIcon} size="sm" className="xy-model-trigger-brand" />
      ) : (
        <Cloud size={13} className="xy-model-trigger-cloud" aria-hidden="true" />
      )}
      <span className="ai-model-trigger-label" title={currentFullLabel}>
        {currentTriggerLabel}
      </span>
      {askMode && askMode !== "chat" && (
        <span className="xy-oracle-pill-seal-dot" title={ASK_MODES[askMode]} aria-hidden="true" />
      )}
      <ChevronDown size={13} aria-hidden="true" />
    </>
  );

  const panelInner = (
    <div className="xy-model-panel-inner">
      <AiComposerModelPanelHeader
        mode={mode}
        connectivityStatus={connectivityStatus}
        connectivityLabel={connectivityLabel}
        connectivityPinging={connectivityPinging}
        onDeepPing={onDeepPing}
        onRecheckConnectivity={onRecheckConnectivity}
      />

      <label className="xy-model-search">
        <ShadcnInput
          ref={searchRef}
          type="search"
          role="combobox"
          aria-expanded="true"
          aria-autocomplete="list"
          aria-controls={listboxId}
          aria-label="对话模型"
          className="pl-8"
          placeholder="搜索模型或能力"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown") {
              const first = listRef.current?.querySelector<HTMLButtonElement>(
                'button[role="option"]:not(:disabled)',
              );
              if (first) {
                event.preventDefault();
                first.focus();
              }
            }
          }}
        />
        <Search size={14} aria-hidden="true" />
      </label>

      <AiComposerModelList
        listboxId={listboxId}
        listRef={listRef}
        selectedKey={selectedKey}
        favorites={favorites}
        disabled={disabled}
        query={query}
        favoriteItems={favoriteItems}
        filteredServerItems={filteredServerItems}
        groupedCustomSections={groupedCustomSections}
        hasAnyMatches={hasAnyMatches}
        showSignedOutCloudPromo={showSignedOutCloudPromo}
        quotaSummary={quotaSummary}
        serverCatalogState={serverCatalogState}
        serverCatalogMessage={serverCatalogMessage}
        serverProviderLabel={serverProviderLabel}
        serverDefaultModel={serverDefaultModel}
        serverModelsCount={serverModels.length}
        trialDailyLimit={trialDailyLimit}
        providerQuotas={providerQuotas}
        providerQuotaLoading={providerQuotaLoading}
        providerModelSyncing={providerModelSyncing}
        onRefreshServerModels={onRefreshServerModels}
        onRefreshProviderQuota={onRefreshProviderQuota}
        onSyncProviderModels={onSyncProviderModels}
        onLogin={onLogin}
        onManageProviders={onManageProviders}
        onClosePanel={() => setOpen(false)}
        onSelectRow={handleSelectRow}
        onToggleFavorite={handleToggleFavorite}
        onListKeyDown={handleListKeyDown}
      />

      {providerSyncNotice && (
        <p className="xy-model-sync-notice" role="status">
          {providerSyncNotice}
        </p>
      )}

      <AiComposerModelPanelFooter
        model={model}
        thinkingLevel={thinkingLevel}
        reasoningAvailable={reasoningAvailable}
        reasoningSupport={reasoningSupport}
        disabled={disabled}
        askMode={askMode}
        piToolsAvailable={piToolsAvailable}
        onThinkingChange={onThinkingChange}
        onAskModeChange={onAskModeChange}
        onManageProviders={onManageProviders}
        onOpenSubscription={isUnlimitedServer ? undefined : onOpenSubscription}
        onClosePanel={() => setOpen(false)}
      />
    </div>
  );

  return (
    <div className="ai-composer-model-controls">
      {compactDrawer ? (
        <>
          <ShadcnButton
            type="button"
            variant="ghost"
            size="xs"
            className="xy-oracle-pill xy-oracle-pill-engine ai-model-trigger"
            aria-label="选择模型和推理程度"
            aria-haspopup="dialog"
            aria-expanded={open}
            disabled={disabled}
            onClick={() => setOpen(true)}
          >
            {triggerContent}
          </ShadcnButton>
          <ResponsiveDialog
            open={open}
            onClose={() => setOpen(false)}
            label="模型和推理程度"
            className="xy-oracle-mobile-sheet xy-model-sheet"
          >
            <div className="xy-model-panel xy-model-panel--sheet">{panelInner}</div>
          </ResponsiveDialog>
        </>
      ) : (
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger
            render={
              <ShadcnButton
                type="button"
                variant="ghost"
                size="xs"
                className="xy-oracle-pill xy-oracle-pill-engine ai-model-trigger"
                aria-label="选择模型和推理程度"
                disabled={disabled}
              />
            }
          >
            {triggerContent}
          </PopoverTrigger>

          <PopoverContent
            side="top"
            align="end"
            sideOffset={8}
            collisionPadding={12}
            unstyled
            className="ai-reasoning-popover xy-model-panel"
            aria-label="模型和推理程度"
          >
            {panelInner}
          </PopoverContent>
        </Popover>
      )}
    </div>
  );
}
