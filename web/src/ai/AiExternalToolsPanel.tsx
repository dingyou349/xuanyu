import { useState, type FormEvent } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { FieldRow } from "@/components/shared/FieldLayout";
import { FieldSelect } from "@/components/shared/FieldSelect";
import { SectionHeader } from "@/components/shared/SectionHeader";
import { INFO_CARD } from "@/components/shared/surfaces";
import { isWebSearchProvider, readAiExternalTools, saveAiExternalTools, WEB_SEARCH_PROVIDERS, type AiExternalToolSettings } from "./aiExternalTools";

export function AiExternalToolsPanel() {
  const [settings, setSettings] = useState(readAiExternalTools);
  const [status, setStatus] = useState<{ error: boolean; text: string } | null>(null);
  function update<K extends keyof AiExternalToolSettings>(key: K, value: AiExternalToolSettings[K]) {
    setSettings(previous => ({ ...previous, [key]: value }));
    setStatus(null);
  }
  function save(event: FormEvent) {
    event.preventDefault();
    try {
      saveAiExternalTools(settings);
      setStatus({ error: false, text: "外部工具设置已保存。" });
    } catch (error) {
      setStatus({ error: true, text: error instanceof Error ? error.message : "外部工具设置保存失败。" });
    }
  }
  const switchRow = (key: "mcpEnabled" | "webSearchEnabled" | "webReadEnabled", label: string) => <label className="ai-workspace-switch-row">
    <Checkbox checked={settings[key]} onCheckedChange={checked => update(key, checked)} />{label}
  </label>;
  const field = (key: "mcpUrl" | "mcpToken" | "webUrl" | "webToken", label: string, type: "url" | "password") => <FieldRow
    wrapControl density="compact" className="ai-workspace-field" label={label}>
    <Input aria-label={label} type={type} value={settings[key]} maxLength={2048} autoComplete="off" onChange={event => update(key, event.target.value)} />
  </FieldRow>;
  const provider = settings.searchProvider;
  const providerInfo = WEB_SEARCH_PROVIDERS[provider];
  const profile = settings.searchProfiles[provider] ?? { url: "", token: "" };
  const profileField = (key: "url" | "token", label: string) => <FieldRow
    wrapControl density="compact" className="ai-workspace-field" label={label}>
    <Input aria-label={label} type={key === "url" ? "url" : "password"} value={profile[key]}
      placeholder={key === "url" ? providerInfo.base : undefined} maxLength={2048} autoComplete="off"
      onChange={event => update("searchProfiles", { ...settings.searchProfiles, [provider]: { ...profile, [key]: event.target.value } })} />
  </FieldRow>;
  return <Card size="sm" className={`${INFO_CARD} ai-workspace-card`}>
    <SectionHeader title="外部只读工具" titleAs="h3" titleClassName="ai-workspace-folder-heading" />
    <p className="ai-workspace-field-hint">在问策的参考查询范围中使用。连接和发送参数需逐次确认，服务须允许来自当前应用的跨域请求。</p>
    <form onSubmit={save}>
      {switchRow("mcpEnabled", "启用外部 MCP")}
      {settings.mcpEnabled && <>
        {field("mcpUrl", "MCP Streamable HTTP 地址", "url")}
        {field("mcpToken", "MCP Bearer 令牌（可选）", "password")}
      </>}
      {switchRow("webSearchEnabled", "启用联网检索")}
      {settings.webSearchEnabled && <>
        <FieldSelect
          label="检索服务"
          ariaLabel="检索服务"
          density="compact"
          className="ai-workspace-field"
          value={provider}
          onChange={next => {
            if (isWebSearchProvider(next)) update("searchProvider", next);
          }}
          options={Object.entries(WEB_SEARCH_PROVIDERS).map(([key, info]) => ({ value: key, label: info.label }))}
        />
        {provider !== "tavily" && <>
          {profileField("url", provider === "custom" ? "完整检索地址" : `${providerInfo.label} 服务地址`)}
          {provider !== "searxng" && profileField("token", providerInfo.requireKey ? `${providerInfo.label} 密钥` : "自定义服务密钥（可选）")}
        </>}
      </>}
      {switchRow("webReadEnabled", "启用网页读取")}
      {((settings.webSearchEnabled && provider === "tavily") || settings.webReadEnabled) && <>
        {field("webUrl", "Tavily 兼容服务地址", "url")}
        {field("webToken", "Tavily 服务密钥（可选）", "password")}
      </>}
      <Button type="submit" variant="outline" size="sm">保存外部工具设置</Button>
      {status && <p role={status.error ? "alert" : "status"}>{status.text}</p>}
    </form>
  </Card>;
}
