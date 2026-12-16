import React, { useState } from "react";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Input as ShadcnInput } from "@/components/ui/input";
import { Textarea as ShadcnTextarea } from "@/components/ui/textarea";
import { FieldSelect } from "../../components/shared/FieldSelect";
import { ToastNotice } from "../../components/shared/ToastHost";
import { readJsonStorage, writeJsonStorage } from "../shared/rendererStorage";
import {
  asRecord,
  type QiMenChartParamsInput,
  type QiMenRecalculateHandler,
  type QimenJinhanInfo,
  type UnknownRecord,
} from "./qimenTypes";

export type JinhanCaseRecord = {
  id: string;
  name: string;
  savedAt: string;
  params: UnknownRecord;
  sourceFingerprint: { dayGz: string; pantype: string; menPai: string };
  snapshot: string;
  fullPan: unknown;
};

const CASE_KEY = "xuanyu.qimen.jinhan.saved-cases.v1";

function readCases(): JinhanCaseRecord[] {
  const parsed = readJsonStorage<JinhanCaseRecord[]>(CASE_KEY, []);
  return Array.isArray(parsed)
    ? parsed.filter((c: JinhanCaseRecord) => c?.id && c?.name && c?.params && c?.sourceFingerprint)
    : [];
}

function persistCases(cases: JinhanCaseRecord[]) {
  writeJsonStorage(CASE_KEY, cases);
}

export interface UseQiMenJinhanCasesArgs {
  chartParams?: QiMenChartParamsInput;
  jinhan: QimenJinhanInfo;
  menPai: string;
  snapshot: string;
  effectivePan: unknown;
  canRecalculate: boolean;
  onRecalculate: QiMenRecalculateHandler;
  onSave?: () => void;
}

export function useQiMenJinhanCases({
  chartParams,
  jinhan,
  menPai,
  snapshot,
  effectivePan,
  canRecalculate,
  onRecalculate,
  onSave,
}: UseQiMenJinhanCasesArgs) {
  const [caseName, setCaseName] = useState("金函日家案例");
  const [savedCases, setSavedCases] = useState<JinhanCaseRecord[]>(readCases);
  const [caseId, setCaseId] = useState("");
  const [notice, setNotice] = useState("");
  const [showSnapshot, setShowSnapshot] = useState(false);

  const selectedCase = savedCases.find((c) => c.id === caseId);

  const saveCase = () => {
    const paramsRec = asRecord(chartParams);
    if (!paramsRec.date || !paramsRec.time) {
      setNotice("缺少原始公历日期和时间，不能形成可恢复案例。");
      return;
    }
    const record: JinhanCaseRecord = {
      id: `${Date.now()}-${savedCases.length}`,
      name: caseName.trim() || "金函日家案例",
      savedAt: new Date().toISOString(),
      params: structuredClone(paramsRec),
      sourceFingerprint: {
        dayGz: String(jinhan.dayGz || ""),
        pantype: String(jinhan.pantype || ""),
        menPai,
      },
      snapshot,
      fullPan: effectivePan,
    };
    try {
      const next = [record, ...savedCases].slice(0, 100);
      persistCases(next);
      setSavedCases(next);
      setCaseId(record.id);
      setNotice("已保存完整盘、源文本及计算参数，可重算恢复。");
      onSave?.();
    } catch {
      setNotice("本机案例存储失败，未声明保存成功。");
    }
  };

  const restoreCase = () => {
    if (!selectedCase) {
      setNotice("没有选中的有效金函案例。");
      return;
    }
    if (!canRecalculate) {
      setNotice("当前暂无法重新排盘，请检查起局参数后重试。");
      return;
    }
    const opts = asRecord(selectedCase.params.options);
    if (Number(opts.paiPanType ?? selectedCase.params.paiPanType) !== 6) {
      setNotice("保存的不是金函日家盘，拒绝恢复。");
      return;
    }
    setNotice("已读取案例，正在按保存的时空参数重新计算。");
    onRecalculate(structuredClone(selectedCase.params));
  };

  const deleteCase = () => {
    if (!selectedCase) return;
    try {
      const next = savedCases.filter((x) => x.id !== selectedCase.id);
      persistCases(next);
      setSavedCases(next);
      setCaseId("");
      setNotice("已删除选中案例。");
    } catch {
      setNotice("删除失败，本机存储未改变。");
    }
  };

  const exportSnapshot = () => {
    const blob = new Blob([snapshot], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    try {
      const a = document.createElement("a");
      a.href = url;
      a.download = `金函日家-${String(jinhan.dayGz || "暂无数据")}-${menPai}.txt`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setNotice("已生成金函完整盘文字文件。");
    } finally {
      URL.revokeObjectURL(url);
    }
  };

  return {
    caseName,
    setCaseName,
    savedCases,
    caseId,
    setCaseId,
    selectedCase,
    notice,
    setNotice,
    showSnapshot,
    setShowSnapshot,
    saveCase,
    restoreCase,
    deleteCase,
    exportSnapshot,
  };
}

export interface QiMenJinhanCasePanelProps {
  provenance: string;
  menPai: string;
  onChangeMenPai: (value: string) => void;
  caseName: string;
  onCaseNameChange: (value: string) => void;
  savedCases: JinhanCaseRecord[];
  caseId: string;
  onCaseIdChange: (value: string) => void;
  hasSelectedCase: boolean;
  notice: string;
  onNoticeConsumed: () => void;
  showSnapshot: boolean;
  onToggleSnapshot: () => void;
  snapshot: string;
  onSaveCase: () => void;
  onRestoreCase: () => void;
  onDeleteCase: () => void;
  onExportSnapshot: () => void;
}

export const QiMenJinhanCasePanel: React.FC<QiMenJinhanCasePanelProps> = ({
  provenance,
  menPai,
  onChangeMenPai,
  caseName,
  onCaseNameChange,
  savedCases,
  caseId,
  onCaseIdChange,
  hasSelectedCase,
  notice,
  onNoticeConsumed,
  showSnapshot,
  onToggleSnapshot,
  snapshot,
  onSaveCase,
  onRestoreCase,
  onDeleteCase,
  onExportSnapshot,
}) => (
  <details className="qimen-jinhan-case-panel" open>
    <summary>案例与盘面文本</summary>
    <section aria-label="金函日家完整技法操作台" className="qimen-jinhan-case-controls">
      <p className="qimen-muted-copy">数据来源：{provenance}</p>
      <FieldSelect
        ariaLabel="金函日家门派"
        value={menPai}
        onChange={(v) => onChangeMenPai(String(v))}
        options={[
          { value: "book", label: "书表直录（默认）" },
          { value: "shun", label: "全顺变体（休门北起顺布）" },
        ]}
      />
      <label className="qimen-jinhan-label">
        <span>案例名称</span>
        <ShadcnInput aria-label="金函案例名称" value={caseName} onChange={(e) => onCaseNameChange(e.target.value)} />
      </label>
      <div className="qimen-jinhan-btn-row">
        <ShadcnButton variant="default" size="sm" type="button" onClick={onSaveCase}>
          保存完整金函案例
        </ShadcnButton>
      </div>
      <FieldSelect
        ariaLabel="已存金函案例"
        value={caseId}
        onChange={(v) => onCaseIdChange(String(v))}
        options={[
          { value: "", label: "选择已有案例" },
          ...savedCases.map((c) => ({
            value: c.id,
            label: `${c.name} · ${c.sourceFingerprint.dayGz} · ${c.sourceFingerprint.pantype}盘`,
          })),
        ]}
      />
      <div className="qimen-jinhan-btn-row">
        <ShadcnButton variant="outline" size="sm" type="button" onClick={onRestoreCase} disabled={!hasSelectedCase}>
          原始时空重算恢复
        </ShadcnButton>
        <ShadcnButton variant="destructive" size="sm" type="button" onClick={onDeleteCase} disabled={!hasSelectedCase}>
          删除案例
        </ShadcnButton>
      </div>
      <div className="qimen-jinhan-btn-row">
        <ShadcnButton variant="outline" size="sm" type="button" onClick={onToggleSnapshot}>
          完整盘文本
        </ShadcnButton>
        <ShadcnButton variant="outline" size="sm" type="button" onClick={onExportSnapshot}>
          导出完整盘文本
        </ShadcnButton>
      </div>
      <ToastNotice message={notice} onConsumed={onNoticeConsumed} />
      {showSnapshot && <ShadcnTextarea aria-label="金函日家完整盘文本" rows={12} readOnly value={snapshot} />}
    </section>
  </details>
);
