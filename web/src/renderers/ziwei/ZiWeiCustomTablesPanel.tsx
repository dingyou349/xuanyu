import { Input as ShadcnInput } from "@/components/ui/input";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Textarea as ShadcnTextarea } from "@/components/ui/textarea";
import React, { useMemo, useState } from "react";
import {
  BRIGHTNESS_GRADES,
  GAN_LIST,
  SI_HUA_NAMES,
  brightnessTableToJson,
  buildBrightnessTemplate,
  siHuaTableToDraft,
  validateBrightnessTable,
  validateSihuaDraft,
  type ChartStarRef,
  type SiHuaTable,
  type StarLightTable,
} from "./ziweiDisplayOverrides";
import "./ziwei-custom-display.css";

export interface ZiWeiCustomSihuaEditorProps {
  /** 打开编辑器时的初始表（已保存的自定义表；无则内置流派表）。 */
  initialTable: SiHuaTable;
  /** 「载入当前流派表」按钮使用的内置流派表。 */
  presetTable: SiHuaTable;
  /** 本地坏数据/补全提示。 */
  storageNotice?: string | null;
  /** 返回是否成功写入 localStorage；失败时仅应用本次显示。 */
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
        : "自定义四化表已应用到盘面，但写入本地存储失败，刷新后将失效。",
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
        按 10 天干 × 禄/权/科/忌 编辑。保存后只改变生年四化、宫干自化与日干四化徽标，不重新排盘、不改动星曜落宫。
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
              <ShadcnInput unstyled
                key={hua}
                type="text"
                className="horosa-text-input ziwei-custom-input"
                value={draft[gan]?.[huaIdx] ?? ""}
                aria-label={`${gan}-${hua}`}
                placeholder={huaIdx === 0 ? "星名" : ""}
                onChange={(e) => updateCell(gan, huaIdx, e.target.value)}
              />
            ))}
          </div>
        ))}
      </div>

      {errors.length > 0 && (
        <div className="ziwei-custom-error" role="alert">
          <strong>未保存：</strong>
          <ul>
            {errors.map((message) => (
              <li key={message}>{message}</li>
            ))}
          </ul>
        </div>
      )}
      {status && (
        <div className="ziwei-custom-success" role="status">
          {status}
        </div>
      )}

      <div className="ziwei-custom-actions">
        <ShadcnButton unstyled type="button" className="ziwei-custom-save-btn" onClick={handleSave}>
          保存自定义四化
        </ShadcnButton>
        <ShadcnButton unstyled type="button" className="ziwei-custom-secondary-btn" onClick={handleLoadPreset}>
          载入当前流派表
        </ShadcnButton>
        <ShadcnButton unstyled type="button" className="ziwei-custom-cancel-btn" onClick={onCancel}>
          取消
        </ShadcnButton>
      </div>
    </div>
  );
};

export interface ZiWeiCustomBrightnessEditorProps {
  initialTable: StarLightTable | null;
  storageNotice?: string | null;
  /** 当前盘出现的星曜/地支，用于生成覆盖模板与提示。 */
  chartStars: ChartStarRef[];
  onSave: (table: StarLightTable) => boolean;
  onCancel: () => void;
}

/**
 * 自定义庙旺亮度编辑器（JSON 粘贴）。
 * 可只保存部分星曜/地支；未覆盖项回退「经典通用」内置表，内置表未载则沿用本盘原值。
 */
export const ZiWeiCustomBrightnessEditor: React.FC<ZiWeiCustomBrightnessEditorProps> = ({
  initialTable,
  storageNotice,
  chartStars,
  onSave,
  onCancel,
}) => {
  const [jsonText, setJsonText] = useState<string>(() => brightnessTableToJson(initialTable));
  const [errors, setErrors] = useState<string[]>([]);
  const [status, setStatus] = useState<string | null>(null);

  const templateJson = useMemo(
    () => brightnessTableToJson(buildBrightnessTemplate(chartStars)),
    [chartStars],
  );

  const distinctChartStars = useMemo(() => {
    const names = new Set<string>();
    for (const item of chartStars) {
      if (item.name) names.add(item.name);
    }
    return Array.from(names);
  }, [chartStars]);

  const handleSave = () => {
    const validation = validateBrightnessTable(jsonText);
    if (!validation.ok) {
      setErrors(validation.errors);
      setStatus(null);
      return;
    }
    const persisted = onSave(validation.table);
    setJsonText(brightnessTableToJson(validation.table));
    setErrors([]);
    const starCount = Object.keys(validation.table).length;
    const cellCount = Object.values(validation.table).reduce(
      (sum, row) => sum + Object.keys(row).length,
      0,
    );
    const coverage = `已覆盖 ${starCount} 颗星、${cellCount} 个星/支格；未覆盖的星曜/地支回退「经典通用」内置表。`;
    setStatus(
      persisted
        ? `已保存自定义亮度表：${coverage}盘面亮度已即时更新（未重新排盘）。`
        : `自定义亮度表已应用到盘面，但写入本地存储失败，刷新后将失效。${coverage}`,
    );
  };

  return (
    <div className="ziwei-custom-editor" data-testid="ziwei-custom-brightness-editor">
      <div className="ziwei-custom-editor-head">
        <strong>自定义星曜庙旺</strong>
        <span className="ziwei-custom-tag">显示层</span>
      </div>
      <p className="ziwei-custom-note">
        粘贴 JSON：{"{ \"太阳\": { \"子\": \"陷\" } }"}。亮度限 庙/旺/得/地/利/平/闲/不/陷；可只保存部分星曜，
        未覆盖的星曜或地支回退「经典通用」内置表（内置表未载则沿用本盘原值），只改亮度文字，不重新排盘。
      </p>
      {storageNotice && (
        <div className="ziwei-custom-warning" role="status">
          {storageNotice}
        </div>
      )}
      <label className="ziwei-custom-label" htmlFor="ziwei-custom-brightness-json">
        自定义亮度表 JSON
      </label>
      <ShadcnTextarea unstyled
        id="ziwei-custom-brightness-json"
        className="ziwei-custom-textarea"
        aria-label="自定义亮度表 JSON"
        value={jsonText}
        onChange={(e) => {
          setJsonText(e.target.value);
          if (errors.length > 0) setErrors([]);
          if (status) setStatus(null);
        }}
        rows={10}
        spellCheck={false}
        placeholder={'{\n  "太阳": { "子": "陷" }\n}'}
      />
      <div className="ziwei-custom-coverage">
        <span>本盘出现星曜（{distinctChartStars.length}）：{distinctChartStars.join("、") || "未取数"}</span>
        <span className="ziwei-custom-note-inline">
          未覆盖的星曜/地支回退「经典通用」内置表，并在悬浮提示中同步。
        </span>
      </div>

      {errors.length > 0 && (
        <div className="ziwei-custom-error" role="alert">
          <strong>未保存：</strong>
          <ul>
            {errors.map((message) => (
              <li key={message}>{message}</li>
            ))}
          </ul>
        </div>
      )}
      {status && (
        <div className="ziwei-custom-success" role="status">
          {status}
        </div>
      )}

      <div className="ziwei-custom-actions">
        <ShadcnButton unstyled type="button" className="ziwei-custom-save-btn" onClick={handleSave}>
          保存自定义亮度
        </ShadcnButton>
        <ShadcnButton unstyled
          type="button"
          className="ziwei-custom-secondary-btn"
          onClick={() => {
            setJsonText(templateJson);
            setErrors([]);
            setStatus("已载入本盘星曜模板（无亮度的星暂以「平」占位），请按需修改后保存。");
          }}
        >
          载入本盘星曜模板
        </ShadcnButton>
        <ShadcnButton unstyled
          type="button"
          className="ziwei-custom-secondary-btn"
          onClick={() => {
            setJsonText("");
            setErrors([]);
            setStatus(null);
          }}
        >
          清空
        </ShadcnButton>
        <ShadcnButton unstyled type="button" className="ziwei-custom-cancel-btn" onClick={onCancel}>
          取消
        </ShadcnButton>
      </div>
      <p className="ziwei-custom-note-inline">
        亮度档位：{BRIGHTNESS_GRADES.join(" / ")}。
      </p>
    </div>
  );
};
