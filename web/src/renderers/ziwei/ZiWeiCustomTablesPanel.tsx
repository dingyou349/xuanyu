import React, { useState } from "react";
import { Input } from "@/components/ui/input";
import {
  GAN_LIST,
  SI_HUA_NAMES,
  siHuaTableToDraft,
  validateSihuaDraft,
  type SiHuaTable,
} from "./ziweiDisplayOverrides";
import { CustomTableFeedback } from "./ZiWeiCustomBrightnessEditor";
import "./ziwei-custom-display.css";

export {
  ZiWeiCustomBrightnessEditor,
  type ZiWeiCustomBrightnessEditorProps,
} from "./ZiWeiCustomBrightnessEditor";

export interface ZiWeiCustomSihuaEditorProps {
  /** 打开编辑器时的初始表（已保存的自定义表；无则内置流派表）。 */
  initialTable: SiHuaTable;
  /** 「载入当前流派表」按钮使用的内置流派表。 */
  presetTable: SiHuaTable;
  /** 已保存配置修复或回退提示。 */
  storageNotice?: string | null;
  /** 返回是否成功持久化保存；失败时仅应用本次显示。 */
  onSave: (table: SiHuaTable) => boolean;
  onCancel: () => void;
}

/**
 * 自定义十干四化编辑器：10 天干 × 禄权科忌。
 * 保存严格校验（10 干齐全、每行 4 星非空且不重复）；只改显示层徽标。
 */
export const ZiWeiCustomSihuaEditor: React.FC<ZiWeiCustomSihuaEditorProps> = ({
  initialTable,
  presetTable,
  storageNotice,
  onSave,
  onCancel,
}) => {
  const [draft, setDraft] = useState<Record<string, string[]>>(() => siHuaTableToDraft(initialTable));
  const [errors, setErrors] = useState<string[]>([]);
  const [status, setStatus] = useState<string | null>(null);

  const updateCell = (gan: string, huaIdx: number, value: string) => {
    setDraft((prev) => ({
      ...prev,
      [gan]: (prev[gan] || ["", "", "", ""]).map((cell, idx) => (idx === huaIdx ? value : cell)),
    }));
    if (errors.length > 0) setErrors([]);
    if (status) setStatus(null);
  };

  const handleSave = () => {
    const validation = validateSihuaDraft(draft);
    if (!validation.ok) {
      setErrors(validation.errors);
      setStatus(null);
      return;
    }
    const persisted = onSave(validation.table);
    setDraft(siHuaTableToDraft(validation.table));
    setErrors([]);
    setStatus(
      persisted
        ? "已保存自定义四化表；盘面四化徽标已即时更新（未重新排盘）。"
        : "自定义四化表已应用到当前盘面，但未能长期保存，刷新后可能恢复默认。",
    );
  };

  const handleLoadPreset = () => {
    setDraft(siHuaTableToDraft(presetTable));
    setErrors([]);
    setStatus("已载入当前内置流派表；点击保存后才会生效。");
  };

  return (
    <div className="ziwei-custom-editor" data-testid="ziwei-custom-sihua-editor">
      <div className="ziwei-custom-editor-head">
        <strong>自定义十干四化</strong>
        <span className="ziwei-custom-tag">显示层</span>
      </div>
      <p className="ziwei-custom-note">
        按 10 天干 × 禄/权/科/忌 编辑。保存后只改变生年四化、运限四化、宫干自化与日干四化徽标，不改动星曜落宫。
      </p>
      {storageNotice && (
        <div className="ziwei-custom-warning" role="status">
          {storageNotice}
        </div>
      )}
      <div className="ziwei-custom-sihua-table" role="group" aria-label="自定义十干四化表">
        <div className="ziwei-custom-sihua-row ziwei-custom-sihua-head" aria-hidden="true">
          <span>天干</span>
          {SI_HUA_NAMES.map((hua) => (
            <span key={hua}>{hua}</span>
          ))}
        </div>
        {GAN_LIST.map((gan) => (
          <div className="ziwei-custom-sihua-row" key={gan}>
            <span className="ziwei-custom-gan">{gan}</span>
            {SI_HUA_NAMES.map((hua, huaIdx) => (
              <Input
                unstyled
                key={hua}
                type="text"
                className="xuanyu-text-input ziwei-custom-input"
                value={draft[gan]?.[huaIdx] ?? ""}
                aria-label={`${gan}-${hua}`}
                placeholder={huaIdx === 0 ? "星名" : ""}
                onChange={(e) => updateCell(gan, huaIdx, e.target.value)}
              />
            ))}
          </div>
        ))}
      </div>

      <CustomTableFeedback errors={errors} status={status} />

      <div className="ziwei-custom-actions">
        <button type="button" className="ziwei-custom-save-btn" onClick={handleSave}>
          保存自定义四化
        </button>
        <button type="button" className="ziwei-custom-secondary-btn" onClick={handleLoadPreset}>
          载入当前流派表
        </button>
        <button type="button" className="ziwei-custom-cancel-btn" onClick={onCancel}>
          取消
        </button>
      </div>
    </div>
  );
};
