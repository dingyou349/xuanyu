import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { CheckboxField, RadioSegmentedControl } from "@/components/shared";
import { SUPPORTED_TECHNIQUES } from "../../aiTechniqueContext";
import { PERSONAL_STYLE_LIMIT } from "../personalStyle";
import {
  PERSONAL_LAYER_LIMIT,
  PERSONAL_SESSION_LIMIT,
  savePersonalStyleLayer,
  type PersonalStyleLayersRead,
} from "../personalStyleLayers";

export type StyleLayerScope = "global" | "subject" | "technique" | "session";

export interface AgentPersonalStylePanelProps {
  enabled: boolean;
  onToggleEnabled: (enabled: boolean) => void;
  globalSavedText: string;
  globalDraft: string;
  onChangeGlobalDraft: (value: string) => void;
  onSaveGlobalDraft: () => void;
  globalError: string;
  layersRead: PersonalStyleLayersRead;
  subjectKey: string;
  subjectLabel: string;
  selectedTechniqueKeys: string[];
  sessionId: string | null;
  sessionPersona: string;
  onSaveSessionPersona: (text: string) => { ok: boolean; warning?: string; error?: string };
}

export function AgentPersonalStylePanel({
  enabled,
  onToggleEnabled,
  globalSavedText,
  globalDraft,
  onChangeGlobalDraft,
  onSaveGlobalDraft,
  globalError,
  layersRead,
  subjectKey,
  subjectLabel,
  selectedTechniqueKeys,
  sessionId,
  sessionPersona,
  onSaveSessionPersona,
}: AgentPersonalStylePanelProps) {
  const [scope, setScope] = useState<StyleLayerScope>("global");
  const activeTechKey = selectedTechniqueKeys[0] || SUPPORTED_TECHNIQUES[0]?.key || "natal";
  const activeTechName = SUPPORTED_TECHNIQUES.find((t) => t.key === activeTechKey)?.name || activeTechKey;

  const savedSubjectText = subjectKey ? layersRead.layers.bySubject[subjectKey] || "" : "";
  const savedTechText = activeTechKey ? layersRead.layers.byTechnique[activeTechKey] || "" : "";

  const [subjectDraft, setSubjectDraft] = useState(savedSubjectText);
  const [techDraft, setTechDraft] = useState(savedTechText);
  const [sessionDraft, setSessionDraft] = useState(sessionPersona);
  const [layerNotice, setLayerNotice] = useState("");
  const [layerError, setLayerError] = useState("");

  useEffect(() => {
    setSubjectDraft(savedSubjectText);
  }, [savedSubjectText, subjectKey]);

  useEffect(() => {
    setTechDraft(savedTechText);
  }, [savedTechText, activeTechKey]);

  useEffect(() => {
    setSessionDraft(sessionPersona);
  }, [sessionId, sessionPersona]);

  const handleSaveSubject = () => {
    setLayerError("");
    setLayerNotice("");
    if (!subjectKey) {
      setLayerError("请先挂载命主或案例后再保存命主口径。");
      return;
    }
    try {
      savePersonalStyleLayer("subject", subjectKey, subjectDraft);
      setLayerNotice("已保存命主口径");
    } catch (err) {
      setLayerError(err instanceof Error ? err.message : "命主口径保存失败");
    }
  };

  const handleSaveTech = () => {
    setLayerError("");
    setLayerNotice("");
    try {
      savePersonalStyleLayer("technique", activeTechKey, techDraft);
      setLayerNotice("已保存技法口径");
    } catch (err) {
      setLayerError(err instanceof Error ? err.message : "技法口径保存失败");
    }
  };

  const handleSaveSession = () => {
    setLayerError("");
    setLayerNotice("");
    const res = onSaveSessionPersona(sessionDraft);
    if (!res.ok) {
      setLayerError(res.error || "会话口径保存失败，请检查本机存储后重试。");
      return;
    }
    if (res.warning) {
      setLayerNotice(res.warning);
      return;
    }
    setLayerNotice("已保存会话口径");
  };

  return (
    <div className="flex flex-col gap-2">
      <CheckboxField
        checked={enabled}
        onChange={(checked) => onToggleEnabled(Boolean(checked))}
        label="启用个人口径注入"
      />

      <RadioSegmentedControl
        size="sm"
        ariaLabel="个人口径层级"
        value={scope}
        onChange={(next) => {
          setScope(next);
          setLayerError("");
          setLayerNotice("");
        }}
        options={[
          { value: "global", label: "全局" },
          { value: "subject", label: "命主" },
          { value: "technique", label: "技法" },
          { value: "session", label: "会话" },
        ]}
      />

      {!layersRead.valid && (
        <p className="text-xs text-xy-danger" role="alert">
          本机分层口径无法读取，当前仅使用全局口径。
        </p>
      )}

      {scope === "global" && (
        <>
          <Textarea
            aria-label="个人口径"
            value={globalDraft}
            maxLength={PERSONAL_STYLE_LIMIT}
            placeholder="填写你偏好的行文风格、术数术语规范或推演口径（仅保存在本机）"
            onChange={(event) => onChangeGlobalDraft(event.target.value)}
          />
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="default"
              size="xs"
              disabled={globalDraft === globalSavedText}
              onClick={onSaveGlobalDraft}
            >
              保存个人口径
            </Button>
            <span className="text-xs text-xy-text-muted">
              {globalDraft !== globalSavedText ? "修改尚未保存，本轮仍使用已保存的内容。" : "已保存的内容用于下一次发送。"}
            </span>
          </div>
          {globalError && (
            <p className="text-xs text-xy-danger" role="alert">
              {globalError}
            </p>
          )}
        </>
      )}

      {scope === "subject" && (
        <>
          <span className="text-xs text-xy-text-muted">
            当前命主：{subjectLabel || "未选择命主"}
          </span>
          <Textarea
            aria-label="命主口径"
            value={subjectDraft}
            maxLength={PERSONAL_LAYER_LIMIT}
            placeholder="填写仅针对当前命主的解读偏好（如重点关注的宫位、十神或背景说明）"
            onChange={(event) => setSubjectDraft(event.target.value)}
          />
          <div className="flex items-center gap-2">
            <Button type="button" variant="default" size="xs" onClick={handleSaveSubject}>
              保存命主口径
            </Button>
          </div>
        </>
      )}

      {scope === "technique" && (
        <>
          <span className="text-xs text-xy-text-muted">
            当前技法：{activeTechName}
          </span>
          <Textarea
            aria-label="技法口径"
            value={techDraft}
            maxLength={PERSONAL_LAYER_LIMIT}
            placeholder="填写针对当前主技法的规则偏好（如宫制、神煞取舍或用神思路）"
            onChange={(event) => setTechDraft(event.target.value)}
          />
          <div className="flex items-center gap-2">
            <Button type="button" variant="default" size="xs" onClick={handleSaveTech}>
              保存技法口径
            </Button>
          </div>
        </>
      )}

      {scope === "session" && (
        <>
          <Textarea
            aria-label="会话口径"
            value={sessionDraft}
            maxLength={PERSONAL_SESSION_LIMIT}
            placeholder="填写仅在当前对话生效的临时口径"
            onChange={(event) => setSessionDraft(event.target.value)}
          />
          <div className="flex items-center gap-2">
            <Button type="button" variant="default" size="xs" onClick={handleSaveSession}>
              保存会话口径
            </Button>
          </div>
        </>
      )}

      {layerNotice && (
        <p className="text-xs text-xy-text-secondary" role="status">
          {layerNotice}
        </p>
      )}
      {layerError && (
        <p className="text-xs text-xy-danger" role="alert">
          {layerError}
        </p>
      )}
    </div>
  );
}
