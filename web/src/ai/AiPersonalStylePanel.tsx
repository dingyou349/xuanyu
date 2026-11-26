import { FieldRow } from "@/components/shared/FieldLayout";
import { Button } from "@/components/ui/button";

import { XQCheckbox } from '../components/xq-ui/XQCheckbox';
import { XQTextArea } from '../components/xq-ui/XQInput';
import { AiWorkspaceSection } from './AiWorkspaceCard';
import { PERSONAL_STYLE_LIMIT, type PersonalStyleSettings } from './personalStyle';

export function AiPersonalStylePanel({ settings, draft, onDraftChange, onSave, onEnabledChange }: {
  settings: PersonalStyleSettings;
  draft: string;
  onDraftChange: (text: string) => void;
  onSave: () => void;
  onEnabledChange: (enabled: boolean) => void;
}) {
  const changed = draft !== settings.text;
  return <AiWorkspaceSection ariaLabel="个人口径设置" title="个人口径"
    hint="仅保存在当前浏览器，同一浏览器的账号共用；启用后，已保存的口径会随对话发送给所选模型服务。">
    <FieldRow wrapControl density="compact" className="ai-workspace-field ai-personal-style-field" label={<>流派偏好、术语、禁忌与输出格式</>}><XQTextArea aria-label="个人口径" value={draft} maxLength={PERSONAL_STYLE_LIMIT}
        onChange={event => onDraftChange(event.target.value)} placeholder="例如：先说明判断依据，再分点给出结论。" /></FieldRow>
    <XQCheckbox label="启用个人口径注入" checked={settings.enabled} onChange={onEnabledChange} />
    <div className="ai-workspace-field-row">
      <Button variant="default" onClick={onSave} disabled={!changed} type="button">保存个人口径</Button>
      <span className="ai-workspace-field-hint">{changed ? '修改尚未保存，本轮仍使用已保存的内容。' : '已保存的内容用于下一次发送。'}</span>
    </div>
  </AiWorkspaceSection>;
}
