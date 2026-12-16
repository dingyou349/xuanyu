import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Check, ListPlus, Play, Search, Square, Star, Trash2 } from "lucide-react";
import { parseModelIdBatch, providerSearchMatches } from "../../../../shared/ai/provider-setup";
import type { CustomApiConfig } from "../../aiModelService";
import { ModelCapabilityBadges } from "../ModelCapabilityBadges";
import {
  formatTokenCount,
  lookupUpstreamModelMetadata,
  type UpstreamModelMetadata,
} from "../providerTelemetry";
import {
  MODEL_FAMILY_FILTERS,
  PICKER_PAGE_SIZE,
  type Directory,
  type Probe,
} from "./presets";

function PickerPagination({
  label,
  count,
  page,
  onPage,
}: {
  label: string;
  count: number;
  page: number;
  onPage: (page: number) => void;
}) {
  const pages = Math.ceil(count / PICKER_PAGE_SIZE);
  if (pages <= 1) return null;
  return (
    <div className="ai-provider-pagination">
      <Button
        type="button"
        variant="ghost"
        size="sm"
        aria-label={`${label}上一页`}
        aria-disabled={page === 0}
        onClick={() => {
          if (page > 0) onPage(page - 1);
        }}
      >
        上一页
      </Button>
      <span role="status">
        {page + 1} / {pages} 页
      </span>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        aria-label={`${label}下一页`}
        aria-disabled={page + 1 === pages}
        onClick={() => {
          if (page + 1 < pages) onPage(page + 1);
        }}
      >
        下一页
      </Button>
    </div>
  );
}

export function ProviderModelSection({
  config,
  models,
  currentModel,
  canonical,
  suggestedModels,
  directory,
  directoryMeta,
  manualModel,
  modelQuery,
  modelFamily,
  modelPage,
  probes,
  onManualModelChange,
  onModelQueryChange,
  onModelFamilyChange,
  onModelPageChange,
  onFetchModels,
  onAddModel,
  onAddModelsBatch,
  onRemoveModel,
  onSetDefaultModel,
  onTestStream,
}: {
  config: CustomApiConfig;
  models: string[];
  currentModel?: string;
  canonical: string | null;
  suggestedModels: readonly string[];
  directory: Directory | null;
  directoryMeta: Record<string, UpstreamModelMetadata>;
  manualModel: string;
  modelQuery: string;
  modelFamily: string;
  modelPage: number;
  probes: Map<string, Probe>;
  onManualModelChange: (value: string) => void;
  onModelQueryChange: (value: string) => void;
  onModelFamilyChange: (family: string) => void;
  onModelPageChange: (page: number) => void;
  onFetchModels: () => void;
  onAddModel: (model: string) => void;
  onAddModelsBatch: (batch: readonly string[]) => void;
  onRemoveModel: (model: string) => void;
  onSetDefaultModel: (model: string) => void;
  onTestStream: (model: string) => void;
}) {
  const listedModels = directory && "models" in directory ? directory.models : null;
  const availableFamilies =
    listedModels && listedModels.length > 12
      ? MODEL_FAMILY_FILTERS.filter((family) => listedModels.some((model) => providerSearchMatches(family, model)))
      : [];
  const matchingModels = (listedModels ?? []).filter((model) => {
    if (modelFamily === "__selected__" && !models.includes(model)) return false;
    if (modelFamily && modelFamily !== "__selected__" && !providerSearchMatches(modelFamily, model)) return false;
    return providerSearchMatches(modelQuery, model);
  });
  const parsedManualModels = parseModelIdBatch(manualModel).filter((item) => !models.includes(item));
  const canAddModel = parsedManualModels.length > 0;
  const pageModels = matchingModels.slice(modelPage * PICKER_PAGE_SIZE, (modelPage + 1) * PICKER_PAGE_SIZE);
  const unselectedOnPage = pageModels.filter((model) => !models.includes(model));

  function addManualModel() {
    if (!canAddModel) return;
    onAddModelsBatch(parsedManualModels);
    onManualModelChange("");
  }

  return (
    <section className="ai-provider-group" aria-label="模型">
      <div className="ai-provider-section-heading">
        <h3>
          模型 <span className="ai-provider-section-count">{models.length} 个已添加</span>
        </h3>
        <div className="ai-provider-actions">
          <Button
            type="button"
            variant="outline"
            size="sm"
            loading={!!(directory && "loading" in directory)}
            disabled={!canonical}
            onClick={onFetchModels}
          >
            {!(directory && "loading" in directory) && <ListPlus aria-hidden="true" />}
            {directory && "loading" in directory ? "读取中…" : listedModels ? "刷新模型" : "获取模型"}
          </Button>
        </div>
      </div>
      <div className="ai-provider-add-model">
        <Input
          aria-label="模型 ID"
          value={manualModel}
          maxLength={1000}
          placeholder="输入模型 ID（支持逗号批量粘贴多个）"
          spellCheck={false}
          autoCorrect="off"
          autoCapitalize="none"
          autoComplete="off"
          enterKeyHint="done"
          onChange={(event) => onManualModelChange(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.nativeEvent.isComposing) {
              event.preventDefault();
              addManualModel();
            }
          }}
        />
        <Button type="button" variant="outline" size="sm" disabled={!canAddModel} onClick={addManualModel}>
          {parsedManualModels.length > 1 ? `添加 ${parsedManualModels.length} 个模型` : "添加模型"}
        </Button>
      </div>
      {!listedModels && suggestedModels.length > 0 && (
        <div className="ai-provider-suggested-block">
          <small className="help">推荐常用模型（点按即可添加或移除）：</small>
          <div className="ai-provider-actions" aria-label="预设模型">
            {suggestedModels.map((model) => (
              <Button
                type="button"
                variant="outline"
                size="field"
                key={model}
                aria-pressed={models.includes(model)}
                onClick={() => (models.includes(model) ? onRemoveModel(model) : onAddModel(model))}
              >
                <span>{model}</span>
                <ModelCapabilityBadges
                  modelId={model}
                  context={{ endpoint: config.endpoint, protocol: config.providerPreset }}
                  compact
                  max={2}
                />
              </Button>
            ))}
          </div>
        </div>
      )}
      {directory && "error" in directory && <p role="alert">{directory.error}。也可手动填写模型 ID。</p>}
      {listedModels && (
        <div className="ai-provider-picker">
          <div className="ai-provider-section-heading">
            <h4>可选模型</h4>
            <div className="ai-provider-actions">
              <small role="status">
                {listedModels.length} 个模型 · 已选 {listedModels.filter((model) => models.includes(model)).length} 个
              </small>
              {unselectedOnPage.length > 1 && (
                <Button type="button" variant="ghost" size="xs" onClick={() => onAddModelsBatch(unselectedOnPage)}>
                  全选本页
                </Button>
              )}
            </div>
          </div>
          {listedModels.length > 0 && (
            <label className="ai-provider-search">
              <Input
                className="pl-9"
                aria-label="搜索模型"
                placeholder="搜索模型名称"
                value={modelQuery}
                enterKeyHint="search"
                spellCheck={false}
                onChange={(event) => {
                  onModelQueryChange(event.target.value);
                  onModelPageChange(0);
                }}
              />
              <Search aria-hidden="true" size={16} />
            </label>
          )}
          {availableFamilies.length > 0 && (
            <div className="ai-provider-family-filters" role="group" aria-label="按模型系列筛选">
              <Button
                type="button"
                variant={modelFamily === "" ? "secondary" : "ghost"}
                size="xs"
                aria-pressed={modelFamily === ""}
                onClick={() => {
                  onModelFamilyChange("");
                  onModelPageChange(0);
                }}
              >
                全部
              </Button>
              {availableFamilies.map((family) => (
                <Button
                  key={family}
                  type="button"
                  variant={modelFamily === family ? "secondary" : "ghost"}
                  size="xs"
                  aria-pressed={modelFamily === family}
                  onClick={() => {
                    onModelFamilyChange(family);
                    onModelPageChange(0);
                  }}
                >
                  {family}
                </Button>
              ))}
              {models.length > 0 && (
                <Button
                  type="button"
                  variant={modelFamily === "__selected__" ? "secondary" : "ghost"}
                  size="xs"
                  aria-pressed={modelFamily === "__selected__"}
                  onClick={() => {
                    onModelFamilyChange("__selected__");
                    onModelPageChange(0);
                  }}
                >
                  已选
                </Button>
              )}
            </div>
          )}
          <div className="ai-provider-options ai-provider-catalog">
            {pageModels.map((model) => {
              const meta = directoryMeta[model];
              return (
                <label className="ai-provider-choice" key={model}>
                  <Checkbox
                    aria-label={`选择模型 ${model}`}
                    checked={models.includes(model)}
                    onCheckedChange={(checked) => (checked ? onAddModel(model) : onRemoveModel(model))}
                  />
                  <span>{model}</span>
                  {meta?.contextLength && (
                    <span className="ai-provider-meta-pill" title="支持容量">
                      {formatTokenCount(meta.contextLength)}
                    </span>
                  )}
                  {meta?.supportsReasoning && (
                    <span className="ai-provider-meta-pill is-reasoning" title="支持调节思考深度">
                      思考
                    </span>
                  )}
                  <ModelCapabilityBadges
                    modelId={model}
                    context={{ endpoint: config.endpoint, protocol: config.providerPreset }}
                    exclude={meta?.supportsReasoning ? ["reasoning"] : undefined}
                    compact
                    max={3}
                  />
                </label>
              );
            })}
            {!matchingModels.length && (
              <p className="help">{listedModels.length ? "未找到匹配的模型。" : "目录为空，可以手动填写模型 ID。"}</p>
            )}
          </div>
          <PickerPagination label="可选模型" count={matchingModels.length} page={modelPage} onPage={onModelPageChange} />
        </div>
      )}
      {models.length ? (
        <ul className="ai-provider-models" aria-label="已添加模型">
          {models.map((model) => {
            const probe = probes.get(model);
            const testing = !!probe && "loading" in probe;
            const meta =
              directoryMeta[model] ?? lookupUpstreamModelMetadata({ fetchedAt: 0, models: directoryMeta }, model);
            return (
              <li key={model} className="ai-provider-model">
                <div className="ai-provider-model-heading">
                  <strong>{model}</strong>
                  <div className="ai-provider-model-tags">
                    {meta?.contextLength && (
                      <span className="ai-provider-meta-pill" title="支持容量">
                        {formatTokenCount(meta.contextLength)} 容量
                      </span>
                    )}
                    {meta?.supportsReasoning && (
                      <span className="ai-provider-meta-pill is-reasoning" title="支持调节思考深度">
                        思考
                      </span>
                    )}
                    <ModelCapabilityBadges
                      modelId={model}
                      context={{ endpoint: config.endpoint, protocol: config.providerPreset }}
                      exclude={meta?.supportsReasoning ? ["reasoning"] : undefined}
                      compact
                      max={3}
                    />
                    {config.model === model && (
                      <small>
                        <Star size={12} aria-hidden="true" />
                        默认模型
                      </small>
                    )}
                    {currentModel === model && (
                      <small className="ai-provider-current-mark">
                        <Check size={12} aria-hidden="true" />
                        使用中
                      </small>
                    )}
                  </div>
                </div>
                <div className="ai-provider-actions ai-provider-model-actions">
                  {config.model !== model && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`将 ${model} 设为默认`}
                      title="设为默认"
                      onClick={() => onSetDefaultModel(model)}
                    >
                      <Star aria-hidden="true" />
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    aria-label={`${testing ? "停止测试" : "测试流式"} ${model}`}
                    disabled={!canonical}
                    onClick={() => onTestStream(model)}
                  >
                    {testing ? <Square aria-hidden="true" /> : <Play aria-hidden="true" />}
                    {testing ? "停止" : "测试"}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`移除模型 ${model}`}
                    title="移除模型"
                    onClick={() => onRemoveModel(model)}
                  >
                    <Trash2 aria-hidden="true" />
                  </Button>
                </div>
                {probe && (
                  <p role="status" data-result={"ok" in probe ? (probe.ok ? "ok" : "error") : "pending"}>
                    {"loading" in probe ? "测试中…" : probe.message}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="help">添加模型后即可测试并在输入栏选用。</p>
      )}
    </section>
  );
}
