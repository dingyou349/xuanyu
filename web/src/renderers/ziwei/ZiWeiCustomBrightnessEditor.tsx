import React, { useMemo, useState } from "react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { DI_ZI } from "./ziweiConstants";
import {
  BRIGHTNESS_GRADES,
  brightnessTableToJson,
  buildBrightnessTemplate,
  validateBrightnessTable,
  type ChartStarRef,
  type StarLightTable,
} from "./ziweiDisplayOverrides";
import "./ziwei-custom-display.css";

const PICKER_GRADES = ["庙", "旺", "得", "利", "平", "不", "陷"] as const;
const CYCLE_SEQUENCE = ["", ...PICKER_GRADES] as const;
const CORE_MAIN_STARS = [
  "紫微", "天机", "太阳", "武曲", "天同", "廉贞", "天府",
  "太阴", "贪狼", "巨门", "天相", "天梁", "七杀", "破军",
];

function gradeTone(grade: string): "bright" | "mid" | "dim" | "empty" {
  if (!grade) return "empty";
  if (grade === "庙" || grade === "旺") return "bright";
  if (grade === "陷" || grade === "不" || grade === "闲") return "dim";
  return "mid";
}

function normalizeGridDraft(table: StarLightTable | null): Record<string, Record<string, string>> {
  const out: Record<string, Record<string, string>> = {};
  if (!table) return out;
  for (const [star, row] of Object.entries(table)) {
    if (!star || !row) continue;
    const cleanRow: Record<string, string> = {};
    for (const [branch, val] of Object.entries(row)) {
      if (DI_ZI.includes(branch) && typeof val === "string" && val.trim()) {
        cleanRow[branch] = val.trim();
      }
    }
    if (Object.keys(cleanRow).length > 0) out[star] = cleanRow;
  }
  return out;
}

export function CustomTableFeedback({ errors, status }: { errors: string[]; status: string | null }) {
  return (
    <>
      {errors.length > 0 && (
        <div className="ziwei-custom-error" role="alert">
          <strong>未保存：</strong>
          <ul>{errors.map((message) => <li key={message}>{message}</li>)}</ul>
        </div>
      )}
      {status && <div className="ziwei-custom-success" role="status">{status}</div>}
    </>
  );
}

export interface ZiWeiCustomBrightnessEditorProps {
  initialTable: StarLightTable | null;
  storageNotice?: string | null;
  /** 当前盘出现的星曜/地支，用于生成覆盖模板与默认星曜行。 */
  chartStars: ChartStarRef[];
  onSave: (table: StarLightTable) => boolean;
  onCancel: () => void;
}

/**
 * 可视化星曜 × 地支亮度网格选择器（支持点按循环或画笔直选，并附折叠导入/导出配置）。
 */
export const ZiWeiCustomBrightnessEditor: React.FC<ZiWeiCustomBrightnessEditorProps> = ({
  initialTable,
  storageNotice,
  chartStars,
  onSave,
  onCancel,
}) => {
  const [grid, setGrid] = useState<Record<string, Record<string, string>>>(() => normalizeGridDraft(initialTable));
  const [activeBrush, setActiveBrush] = useState<"cycle" | string>("cycle");
  const [customStarInput, setCustomStarInput] = useState("");
  const [extraStars, setExtraStars] = useState<string[]>([]);
  const [ioOpen, setIoOpen] = useState(false);
  const [ioText, setIoText] = useState(() => brightnessTableToJson(initialTable));
  const [errors, setErrors] = useState<string[]>([]);
  const [status, setStatus] = useState<string | null>(null);

  const distinctChartStars = useMemo(() => {
    const names = new Set<string>();
    for (const item of chartStars) {
      if (item.name) names.add(item.name);
    }
    return Array.from(names);
  }, [chartStars]);

  const starRows = useMemo(() => {
    const names = new Set<string>();
    for (const star of Object.keys(grid)) names.add(star);
    for (const star of extraStars) names.add(star);
    const seed = distinctChartStars.length > 0 ? distinctChartStars : CORE_MAIN_STARS;
    for (const star of seed) names.add(star);
    return Array.from(names);
  }, [grid, extraStars, distinctChartStars]);

  const { starCount, cellCount } = useMemo(() => {
    let sCount = 0;
    let cCount = 0;
    for (const row of Object.values(grid)) {
      const len = Object.keys(row).length;
      if (len > 0) {
        sCount += 1;
        cCount += len;
      }
    }
    return { starCount: sCount, cellCount: cCount };
  }, [grid]);

  const updateCell = (star: string, branch: string) => {
    setGrid((prev) => {
      const current = prev[star]?.[branch] || "";
      let nextVal = "";
      if (activeBrush === "cycle") {
        const curIdx = CYCLE_SEQUENCE.indexOf(current as (typeof CYCLE_SEQUENCE)[number]);
        nextVal = CYCLE_SEQUENCE[(curIdx + 1) % CYCLE_SEQUENCE.length];
      } else {
        nextVal = activeBrush === "__clear__" ? "" : activeBrush;
      }
      const nextRow = { ...(prev[star] || {}) };
      if (nextVal) nextRow[branch] = nextVal;
      else delete nextRow[branch];
      const nextGrid = { ...prev };
      if (Object.keys(nextRow).length > 0) nextGrid[star] = nextRow;
      else delete nextGrid[star];
      return nextGrid;
    });
    if (errors.length > 0) setErrors([]);
    if (status) setStatus(null);
  };

  const handleAddStar = () => {
    const name = customStarInput.trim();
    if (!name) return;
    if (!starRows.includes(name)) setExtraStars((prev) => [name, ...prev]);
    setCustomStarInput("");
  };

  const handleSave = () => {
    const validation = validateBrightnessTable(grid);
    if (!validation.ok) {
      setErrors(validation.errors);
      setStatus(null);
      return;
    }
    const persisted = onSave(validation.table);
    setGrid(normalizeGridDraft(validation.table));
    setIoText(brightnessTableToJson(validation.table));
    setErrors([]);
    const savedStars = Object.keys(validation.table).length;
    const savedCells = Object.values(validation.table).reduce((sum, r) => sum + Object.keys(r).length, 0);
    const coverage = `已覆盖 ${savedStars} 颗星、${savedCells} 个星/支格；未覆盖的星曜/地支回退「经典通用」内置表。`;
    setStatus(
      persisted
        ? `已保存自定义亮度表：${coverage}盘面亮度已即时更新（未重新排盘）。`
        : `自定义亮度表已应用到当前盘面，但未能长期保存，刷新后可能恢复默认。${coverage}`,
    );
  };

  const handleLoadTemplate = () => {
    const tpl = buildBrightnessTemplate(chartStars);
    setGrid(normalizeGridDraft(tpl));
    setIoText(brightnessTableToJson(tpl));
    setErrors([]);
    setStatus("已载入本盘星曜亮度模板，点击格子即可微调，保存后生效。");
  };

  const handleClear = () => {
    setGrid({});
    setIoText("");
    setErrors([]);
    setStatus(null);
  };

  const handleApplyImport = () => {
    const validation = validateBrightnessTable(ioText);
    if (!validation.ok) {
      setErrors(validation.errors);
      setStatus(null);
      return;
    }
    setGrid(normalizeGridDraft(validation.table));
    setErrors([]);
    setStatus("已导入配置到上方网格，请检查后点击「保存自定义亮度」。");
  };

  const handleCopyConfig = async () => {
    const text = brightnessTableToJson(Object.keys(grid).length > 0 ? grid : null);
    setIoText(text);
    try {
      await navigator.clipboard?.writeText(text);
      setStatus("已复制当前亮度配置文本。");
    } catch {
      setStatus("已更新下方配置文本，可直接选中复制。");
    }
  };

  return (
    <div className="ziwei-custom-editor" data-testid="ziwei-custom-brightness-editor">
      <div className="ziwei-custom-editor-head">
        <strong>自定义星曜庙旺</strong>
        <span className="ziwei-custom-tag">已设 {starCount} 星 · {cellCount} 格</span>
      </div>
      <p className="ziwei-custom-note">
        点击下方「星曜 × 地支」格子即可设定庙旺亮度，也可先选上方档位再批量点选。未覆盖的星曜/地支回退「经典通用」内置表，只改亮度文字，不重新排盘。
      </p>
      {storageNotice && (
        <div className="ziwei-custom-warning" role="status">
          {storageNotice}
        </div>
      )}

      <div className="ziwei-brightness-brush-bar" role="group" aria-label="亮度档位快捷画笔">
        <button
          type="button"
          className={`ziwei-brightness-brush-pill${activeBrush === "cycle" ? " is-active" : ""}`}
          aria-pressed={activeBrush === "cycle"}
          onClick={() => setActiveBrush("cycle")}
        >
          点按循环
        </button>
        {PICKER_GRADES.map((grade) => (
          <button
            key={grade}
            type="button"
            className={`ziwei-brightness-brush-pill is-tone-${gradeTone(grade)}${activeBrush === grade ? " is-active" : ""}`}
            aria-pressed={activeBrush === grade}
            onClick={() => setActiveBrush(grade)}
          >
            {grade}
          </button>
        ))}
        <button
          type="button"
          className={`ziwei-brightness-brush-pill${activeBrush === "__clear__" ? " is-active" : ""}`}
          aria-pressed={activeBrush === "__clear__"}
          onClick={() => setActiveBrush("__clear__")}
        >
          恢复默认
        </button>
      </div>

      <div className="ziwei-brightness-grid-wrap" role="region" aria-label="星曜与地支亮度网格选择器">
        <div className="ziwei-brightness-grid">
          <div className="ziwei-brightness-row ziwei-brightness-head-row" aria-hidden="true">
            <span className="ziwei-brightness-star-col">星曜</span>
            {DI_ZI.map((branch) => (
              <span key={branch} className="ziwei-brightness-branch-head">{branch}</span>
            ))}
          </div>
          {starRows.map((star) => (
            <div key={star} className="ziwei-brightness-row">
              <span className="ziwei-brightness-star-col">{star}</span>
              {DI_ZI.map((branch) => {
                const grade = grid[star]?.[branch] || "";
                return (
                  <button
                    key={`${star}-${branch}`}
                    type="button"
                    className={`ziwei-brightness-cell is-tone-${gradeTone(grade)}`}
                    aria-label={`${star}在${branch}宫亮度：${grade || "默认"}`}
                    title={`${star} · ${branch}宫（${grade || "默认回退内置表"}）`}
                    onClick={() => updateCell(star, branch)}
                  >
                    {grade || "·"}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </div>

      <div className="ziwei-brightness-add-row">
        <Input
          unstyled
          type="text"
          className="xuanyu-text-input ziwei-custom-input"
          value={customStarInput}
          aria-label="新增自定义亮度星曜"
          placeholder="补充其他星名（如：文昌 / 火星）"
          onChange={(e) => setCustomStarInput(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); handleAddStar(); } }}
        />
        <button type="button" className="ziwei-custom-secondary-btn" onClick={handleAddStar}>
          添加星曜
        </button>
        <button
          type="button"
          className="ziwei-custom-secondary-btn"
          aria-expanded={ioOpen}
          onClick={() => {
            if (!ioOpen) setIoText(brightnessTableToJson(Object.keys(grid).length > 0 ? grid : null));
            setIoOpen((prev) => !prev);
          }}
        >
          导入/导出配置
        </button>
      </div>

      {ioOpen && (
        <div className="ziwei-brightness-io-box">
          <label className="ziwei-custom-label" htmlFor="ziwei-custom-brightness-config">
            配置文本（可备份或粘贴他处导出的亮度表）
          </label>
          <Textarea
            id="ziwei-custom-brightness-config"
            className="ziwei-custom-textarea"
            aria-label="自定义亮度配置文本"
            value={ioText}
            onChange={(e) => {
              setIoText(e.target.value);
              if (errors.length > 0) setErrors([]);
            }}
            rows={5}
            spellCheck={false}
            placeholder={'{\n  "太阳": { "子": "陷" }\n}'}
          />
          <div className="ziwei-custom-actions">
            <button type="button" className="ziwei-custom-secondary-btn" onClick={handleApplyImport}>
              应用导入配置
            </button>
            <button type="button" className="ziwei-custom-secondary-btn" onClick={() => void handleCopyConfig()}>
              复制当前配置
            </button>
          </div>
        </div>
      )}

      <div className="ziwei-custom-coverage">
        <span>本盘出现星曜（{distinctChartStars.length}）：{distinctChartStars.join("、") || "暂无数据"}</span>
        <span className="ziwei-custom-note-inline">
          可选档位：{BRIGHTNESS_GRADES.join(" / ")}；未覆盖的星曜/地支回退「经典通用」内置表。
        </span>
      </div>

      <CustomTableFeedback errors={errors} status={status} />

      <div className="ziwei-custom-actions">
        <button type="button" className="ziwei-custom-save-btn" onClick={handleSave}>
          保存自定义亮度
        </button>
        <button type="button" className="ziwei-custom-secondary-btn" onClick={handleLoadTemplate}>
          载入本盘星曜模板
        </button>
        <button type="button" className="ziwei-custom-secondary-btn" onClick={handleClear}>
          清空
        </button>
        <button type="button" className="ziwei-custom-cancel-btn" onClick={onCancel}>
          取消
        </button>
      </div>
    </div>
  );
};
