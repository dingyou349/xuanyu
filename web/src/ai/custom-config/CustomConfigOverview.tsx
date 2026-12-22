import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Check, ChevronRight, Download, Plus, Radar, Search, ShieldOff, Sparkles, Upload } from "lucide-react";
import type { ChangeEvent, RefObject } from "react";
import {
  GENERIC_PROTOCOL_TEMPLATES,
  normalizeProviderFormBase,
  type GenericProtocolTemplate,
} from "../../../../shared/ai/provider-setup";
import type { CustomApiProfile, CustomModelSelection } from "../../aiModelService";
import { isOpenRouterOAuthSupported, startOpenRouterOAuth } from "../openRouterAuth";
import { ProviderBrandIcon } from "../ProviderBrandIcon";
import {
  PROTOCOL_SHORT_CODE,
  protocolLabel,
  quickStartDomesticPresets,
  quickStartOtherPresets,
  quickStartSubscriptionPresets,
  resolveProfileBrandIcon,
  type ProviderPreset,
} from "./presets";

export function ProviderBackupPanel({
  id,
  profilesCount,
  storedSecretsCount,
  backupImportText,
  backupError,
  onDownloadBackup,
  onRequestWipeSecrets,
  onBackupImportTextChange,
  onFileImport,
  onApplyBackupImport,
}: {
  id: string;
  profilesCount: number;
  storedSecretsCount: number;
  backupImportText: string;
  backupError: string;
  onDownloadBackup: (includeSecrets: boolean) => void;
  onRequestWipeSecrets: () => void;
  onBackupImportTextChange: (value: string) => void;
  onFileImport: (event: ChangeEvent<HTMLInputElement>) => void;
  onApplyBackupImport: (raw: string) => void;
}) {
  return (
    <section id={`${id}-backup`} className="ai-provider-backup-panel" aria-label="导入与导出供应商备份">
      <div className="ai-provider-backup-row">
        <div className="ai-provider-backup-copy">
          <strong>配置备份与本机密钥管理</strong>
          <small>个人密钥仅保存在你的本机浏览器，支持导出脱敏配置或一键清空本机密钥。</small>
        </div>
        <div className="ai-provider-actions">
          <Button type="button" variant="outline" size="sm" disabled={!profilesCount} onClick={() => onDownloadBackup(false)}>
            <Download size={14} aria-hidden="true" />
            导出脱敏配置
          </Button>
          <Button type="button" variant="outline" size="sm" disabled={!profilesCount} onClick={() => onDownloadBackup(true)}>
            <Download size={14} aria-hidden="true" />
            导出含密钥备份
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={storedSecretsCount === 0}
            onClick={onRequestWipeSecrets}
          >
            <ShieldOff size={14} aria-hidden="true" />
            清空本机密钥{storedSecretsCount > 0 ? `（${storedSecretsCount}）` : ""}
          </Button>
        </div>
      </div>
      <div className="ai-provider-backup-import">
        <label className="ai-provider-field">
          导入备份（粘贴内容或选择备份文件）
          <Textarea
            rows={2}
            value={backupImportText}
            placeholder="粘贴从玄语导出的供应商备份文件内容…"
            autoComplete="off"
            spellCheck={false}
            onChange={(event) => onBackupImportTextChange(event.target.value)}
          />
        </label>
        <div className="ai-provider-actions">
          <Input
            type="file"
            accept=".json,application/json"
            aria-label="选择供应商备份文件"
            className="ai-provider-file-input"
            onChange={onFileImport}
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={!backupImportText.trim()}
            onClick={() => onApplyBackupImport(backupImportText)}
          >
            <Upload size={14} aria-hidden="true" />
            解析并合并到草稿
          </Button>
        </div>
        {backupError && (
          <p role="alert" className="ai-provider-backup-error">
            {backupError}
          </p>
        )}
      </div>
    </section>
  );
}

export function ProviderSidebarList({
  profilesCount,
  foundProfiles,
  profileQuery,
  editingId,
  currentSelection,
  editor,
  compact,
  error,
  addButtonRef,
  listRef,
  selectedRowRef,
  onAddProvider,
  onProfileQueryChange,
  onEditProvider,
}: {
  profilesCount: number;
  foundProfiles: CustomApiProfile[];
  profileQuery: string;
  editingId?: string;
  currentSelection?: CustomModelSelection | null;
  editor: boolean;
  compact: boolean;
  error?: string;
  addButtonRef: RefObject<HTMLButtonElement | null>;
  listRef: RefObject<HTMLDivElement | null>;
  selectedRowRef: RefObject<HTMLButtonElement | null>;
  onAddProvider: () => void;
  onProfileQueryChange: (value: string) => void;
  onEditProvider: (providerId: string) => void;
}) {
  return (
    <aside className="ai-provider-list" aria-label="我的供应商">
      <div className="ai-provider-section-heading">
        <h3>我的供应商</h3>
        <Button ref={addButtonRef} type="button" variant="outline" size="sm" onClick={onAddProvider} disabled={!!error || profilesCount >= 50}>
          <Plus aria-hidden="true" />
          新增供应商
        </Button>
      </div>
      {profilesCount > 1 && (
        <label className="ai-provider-search">
          <Input
            type="search"
            className="pl-9"
            aria-label="搜索供应商"
            placeholder="名称、地址或模型"
            value={profileQuery}
            onChange={(event) => {
              onProfileQueryChange(event.target.value);
              const scroller = compact ? listRef.current?.parentElement : listRef.current;
              if (scroller) scroller.scrollTop = 0;
            }}
          />
          <Search aria-hidden="true" size={16} />
        </label>
      )}
      <div ref={listRef} className="ai-provider-rows">
        {foundProfiles.map((profile) => {
          const base = normalizeProviderFormBase(profile.config.endpoint);
          const host = base ? new URL(base).host : "待填写地址";
          const icon = resolveProfileBrandIcon(profile.config.endpoint, profile.config.providerPreset, profile.name);
          return (
            <Button
              unstyled
              type="button"
              className="ai-provider-option ai-provider-row"
              key={profile.id}
              ref={profile.id === editingId ? selectedRowRef : undefined}
              aria-pressed={editor && profile.id === editingId}
              onClick={() => onEditProvider(profile.id)}
            >
              <ProviderBrandIcon icon={icon} size="md" />
              <span className="ai-provider-row-main">
                <strong title={profile.name}>{profile.name || "未命名供应商"}</strong>
                <small>
                  <span title={host}>{host}</span> · <span>{profile.models.length} 个模型</span>
                </small>
              </span>
              {profile.id === currentSelection?.providerId && (
                <span className="ai-provider-current-mark">
                  <Check size={13} aria-hidden="true" />
                  使用中
                </span>
              )}
              {profile.id !== currentSelection?.providerId && (
                <ChevronRight className="ai-provider-row-arrow" size={16} aria-hidden="true" />
              )}
            </Button>
          );
        })}
        {!foundProfiles.length && (
          <p className="ai-provider-empty help">
            {profilesCount ? "未找到匹配的供应商。" : "还没有供应商。新增连接或点击常用预设即可开始。"}
          </p>
        )}
      </div>
    </aside>
  );
}

export function ProviderQuickStart({
  error,
  scanningLocal,
  localScanHint,
  quickPasteText,
  quickPasteError,
  onAddProvider,
  onAddProtocolProvider,
  onScanLocalEngines,
  onOAuthError,
  onQuickPasteTextChange,
  onAddFromQuickPaste,
}: {
  error?: string;
  scanningLocal: boolean;
  localScanHint: string;
  quickPasteText: string;
  quickPasteError: string;
  onAddProvider: (preset: ProviderPreset) => void;
  onAddProtocolProvider: (template: GenericProtocolTemplate) => void;
  onScanLocalEngines: () => void;
  onOAuthError: (message: string) => void;
  onQuickPasteTextChange: (value: string) => void;
  onAddFromQuickPaste: () => void;
}) {
  return (
    <div className="ai-provider-editor ai-provider-quickstart" aria-label="快速接入常用大模型">
      {(
        [
          {
            id: "domestic",
            title: "国内直连推荐",
            subtitle: "境内网络直接可用 · 粘贴密钥后一键验证即聊，多家赠送免费额度",
            items: quickStartDomesticPresets,
            showTools: false,
          },
          {
            id: "subscription",
            title: "开发者与官方订阅套餐",
            subtitle: "ClinePass / OpenCode Go / CommandCode / Kilo 与主流 Coding Plan 包月聚合",
            items: quickStartSubscriptionPresets,
            showTools: false,
          },
          {
            id: "other",
            title: "国际主流 · 本地免费",
            subtitle: "支持全球旗舰模型、OpenRouter 一键授权与本机离线模型",
            items: quickStartOtherPresets,
            showTools: true,
          },
        ] as const
      ).map((section) => (
        <section key={section.id} className="ai-provider-group">
          <div className="ai-provider-section-heading">
            <h3>{section.title}</h3>
            <small className="ai-provider-section-count">{section.subtitle}</small>
          </div>
          <div className="ai-provider-quickstart-grid">
            {section.items.map((item) => (
              <Button
                unstyled
                key={`${item.protocol}:${item.endpoint}`}
                type="button"
                className="ai-provider-quickstart-card"
                disabled={!!error}
                onClick={() => onAddProvider(item)}
              >
                <ProviderBrandIcon icon={item.icon} size="md" />
                <span className="ai-provider-preset-copy">
                  <span className="ai-provider-preset-title-row">
                    <strong>{item.label}</strong>
                    {item.badge && <span className="ai-provider-badge-pill">{item.badge}</span>}
                  </span>
                  <small>{item.summary || protocolLabel(item.protocol)}</small>
                </span>
              </Button>
            ))}
          </div>
          {section.showTools && (
            <div className="ai-provider-quickstart-tools">
              {isOpenRouterOAuthSupported() && (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={!!error}
                  onClick={() =>
                    void startOpenRouterOAuth().catch((err) =>
                      onOAuthError(err instanceof Error ? err.message : "发起 OpenRouter 授权失败。"),
                    )
                  }
                >
                  <Sparkles size={14} aria-hidden="true" />
                  一键授权 OpenRouter（免复制 Key）
                </Button>
              )}
              <Button type="button" variant="outline" size="sm" loading={scanningLocal} disabled={!!error} onClick={onScanLocalEngines}>
                {!scanningLocal && <Radar size={14} aria-hidden="true" />}
                {scanningLocal ? "正在扫描本机服务…" : "扫描本机 Ollama / LM Studio"}
              </Button>
              {localScanHint && (
                <small className="help" role="status">
                  {localScanHint}
                </small>
              )}
            </div>
          )}
        </section>
      ))}
      <section className="ai-provider-group" aria-label="通用协议与自定义中转">
        <div className="ai-provider-section-heading">
          <h3>通用协议 / 自定义中转</h3>
          <small className="ai-provider-section-count">
            适配 One-API / New-API / LiteLLM、OpenAI Responses 与 Anthropic 兼容网关
          </small>
        </div>
        <div className="ai-provider-quickstart-grid">
          {GENERIC_PROTOCOL_TEMPLATES.map((template) => (
            <Button
              unstyled
              key={template.protocol}
              type="button"
              className="ai-provider-quickstart-card is-custom"
              disabled={!!error}
              onClick={() => onAddProtocolProvider(template)}
            >
              <span className="ai-provider-brand-badge is-md is-protocol" aria-hidden="true">
                {PROTOCOL_SHORT_CODE[template.protocol]}
              </span>
              <span className="ai-provider-preset-copy">
                <span className="ai-provider-preset-title-row">
                  <strong>{template.label}</strong>
                  <span className="ai-provider-badge-pill">{template.badge}</span>
                </span>
                <small>{template.summary}</small>
              </span>
            </Button>
          ))}
        </div>
      </section>
      <section className="ai-provider-group" aria-label="智能粘贴一键导入">
        <div className="ai-provider-section-heading">
          <h3>
            <Sparkles size={14} className="ai-provider-inline-icon" aria-hidden="true" /> 智能粘贴一键导入
          </h3>
          <small className="ai-provider-section-count">
            自动识别 OpenAI / Responses / Anthropic / Gemini 的 cURL、中转文本或 .env 配置
          </small>
        </div>
        <Textarea
          rows={3}
          aria-label="粘贴模型服务配置或 cURL"
          placeholder={
            "支持直接粘贴示例，例如：\nBase URL: https://api.example.com/v1\nAPI Key: sk-xxxx\nModel: deepseek-chat\n或任意 cURL 命令"
          }
          value={quickPasteText}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          onChange={(event) => onQuickPasteTextChange(event.target.value)}
        />
        <div className="ai-provider-actions">
          <Button type="button" variant="outline" size="sm" disabled={!quickPasteText.trim() || !!error} onClick={onAddFromQuickPaste}>
            <Sparkles size={14} aria-hidden="true" />
            识别并创建配置
          </Button>
        </div>
        {quickPasteError && (
          <p role="alert" className="ai-provider-backup-error">
            {quickPasteError}
          </p>
        )}
      </section>
    </div>
  );
}
