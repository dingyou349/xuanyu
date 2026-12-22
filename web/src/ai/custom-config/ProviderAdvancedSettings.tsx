import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { Textarea } from "@/components/ui/textarea";
import { ChevronDown } from "lucide-react";
import type { CustomApiConfig } from "../../aiModelService";
import type { ProtocolChoice } from "./presets";

export function ProviderAdvancedSettings({
  config,
  currentProtocol,
  onChangeConfig,
}: {
  config: CustomApiConfig;
  currentProtocol: ProtocolChoice;
  onChangeConfig: (changes: Partial<CustomApiConfig>) => void;
}) {
  return (
    <details className="ai-provider-group ai-provider-advanced">
      <summary>
        高级请求设置
        <ChevronDown aria-hidden="true" size={16} />
      </summary>
      <div className="ai-provider-parameters">
        <div className="ai-provider-field">
          <span>回答发散度 (Temperature: {config.temperature})</span>
          <Slider
            thumbLabel="Temperature"
            min={0}
            max={1.5}
            step={0.1}
            disabled={config.providerPreset === "anthropic"}
            value={config.temperature}
            onValueChange={(temperature) => onChangeConfig({ temperature })}
          />
          <small className="help">数值越低回答越严谨，越高越有创意</small>
        </div>
        <label className="ai-provider-field">
          单次回复长度上限（可选，留空跟随上游默认）
          <Input
            type="number"
            min={1}
            placeholder="跟随上游默认（不限制）"
            value={config.maxTokens > 0 ? config.maxTokens : ""}
            onChange={(event) => {
              const raw = event.target.value.trim();
              if (!raw) {
                onChangeConfig({ maxTokens: 0 });
                return;
              }
              const parsed = parseInt(raw, 10);
              if (Number.isInteger(parsed) && parsed >= 1) {
                onChangeConfig({ maxTokens: parsed });
              }
            }}
          />
          <small className="help">留空时直接由上游模型默认决定输出长度，本地不做截断</small>
        </label>
      </div>
      <label className="ai-provider-field">
        额外请求头（进阶，JSON 对象）
        <Textarea
          rows={3}
          value={config.extraHeadersJson ?? ""}
          placeholder={
            currentProtocol === "anthropic"
              ? '{"anthropic-version":"2023-06-01","x-tenant":"示例"}'
              : '{"x-tenant":"示例"}'
          }
          onChange={(event) => onChangeConfig({ extraHeadersJson: event.target.value })}
        />
      </label>
      <label className="ai-provider-field">
        额外请求体（进阶，JSON 对象）
        <Textarea
          rows={3}
          value={config.extraBodyJson ?? ""}
          placeholder='{"frequency_penalty":0.2}'
          onChange={(event) => onChangeConfig({ extraBodyJson: event.target.value })}
        />
      </label>
      <div className="ai-provider-parameters">
        {(
          [
            ["requestTimeoutMs", "连接超时（秒）", "120", "等待建立连接的最长时间"],
            ["streamStallMs", "等待回复超时（秒）", "180", "等待回复无响应多久后自动中断"],
            ["streamMaxMs", "单次回答最长耗时（秒）", "1800", "单次生成回答的绝对时长上限"],
          ] as const
        ).map(([key, label, fallback, hint]) => (
          <label className="ai-provider-field" key={key} title={hint}>
            {label}
            <Input
              type="number"
              min={1}
              max={3600}
              step={1}
              placeholder={fallback}
              value={config[key] === undefined ? "" : Math.round(config[key]! / 1000)}
              onChange={(event) =>
                onChangeConfig({
                  [key]: event.target.value === "" ? undefined : Math.round(Number(event.target.value) * 1000),
                })
              }
            />
            <small className="help">{hint}</small>
          </label>
        ))}
      </div>
    </details>
  );
}
