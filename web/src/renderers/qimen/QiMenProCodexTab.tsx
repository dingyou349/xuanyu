import React from "react";
import { Button } from "@/components/ui/button";
import { KeyValueRow } from "@/components/shared/KeyValueRow";
import { InspectorSection } from "@/components/workbench/InspectorSection";
import type { PalaceEvaluation } from "./qimenEvaluator";
import { QiMenSettingsSourceNativePanel } from "./QiMenSettingsSourceNativePanel";
import { readPanGanZhi, readPanYiMa, type QimenPanData, type UnknownRecord } from "./qimenTypes";

export interface QiMenProCodexTabProps {
  pan?: QimenPanData;
  opts: UnknownRecord;
  chartParams: UnknownRecord;
  chartResult: UnknownRecord;
  palaceEvaluations: PalaceEvaluation[];
  jieqiText: string;
  juText: string;
  xunShou: string;
  gzStr: string;
  displayKongWang: string[];
  settingsSourceOpen: boolean;
  setSettingsSourceOpen: (open: boolean | ((v: boolean) => boolean)) => void;
  snapshotOpen: boolean;
  setSnapshotOpen: (open: boolean | ((v: boolean) => boolean)) => void;
  fullSnapshot: string;
  exportFullSnapshot?: () => void;
  hideExtensions: boolean;
  codexExtra?: React.ReactNode;
}

export const QiMenProCodexTab: React.FC<QiMenProCodexTabProps> = ({
  pan,
  opts,
  chartParams,
  chartResult,
  palaceEvaluations,
  jieqiText,
  juText,
  xunShou,
  gzStr,
  displayKongWang,
  settingsSourceOpen,
  setSettingsSourceOpen,
  snapshotOpen,
  setSnapshotOpen,
  fullSnapshot,
  exportFullSnapshot,
  hideExtensions,
  codexExtra,
}) => {
  const panGz = readPanGanZhi(pan);
  const panYiMa = readPanYiMa(pan);
  const paramRows: Array<[string, unknown]> = [
    ["命式", pan?.options?.sexLabel],
    ["起盘方式", pan?.qimenModeLabel || pan?.options?.paiPanLabel || opts.qimenMode],
    ["盘式", pan?.options?.schoolLabel || opts.school],
    ["定局法", pan?.options?.dingFaLabel || pan?.options?.qijuMethodLabel || opts.qijuMethod],
    ["符头", pan?.fuTou],
    ["节气", jieqiText],
    ["局数", juText],
    ["旬首", xunShou],
    ["日空", pan?.xunKong?.["日空"] || displayKongWang.join("、")],
    ["移星", pan?.options?.shiftLabel],
    ["换日", pan?.options?.daySwitchLabel],
    ["时间算法", pan?.options?.timeAlgLabel],
    [
      "奇门封局",
      pan?.options?.fengJuLabel ||
        (pan?.fengJu === true ? "已封局" : pan?.fengJu === false ? "未封局" : ""),
    ],
    ["马星", panYiMa?.text],
    ["农历", pan?.lunarText],
    ["直接时间", chartParams.time || chartResult.timeStr],
    ["真太阳时", chartResult.realSunTime || pan?.realSunTime],
    [
      "干支",
      panGz
        ? [panGz.year, panGz.month, panGz.day, panGz.time].filter(Boolean).join(" · ")
        : gzStr,
    ],
  ];

  return (
    <div className="qimen-pro-stack">
      {!hideExtensions && (
        <>
          <InspectorSection
            title="全盘原典文字"
            action={
              <div className="qimen-codex-actions">
                <Button
                  type="button"
                  size="xs"
                  variant="outline"
                  aria-expanded={snapshotOpen}
                  aria-label={snapshotOpen ? "收起全盘文字" : "展开全盘文字"}
                  disabled={!fullSnapshot}
                  onClick={() => setSnapshotOpen(!snapshotOpen)}
                >
                  {snapshotOpen ? "收起全文" : "展开全文"}
                </Button>
                <Button
                  type="button"
                  size="xs"
                  variant="secondary"
                  disabled={!fullSnapshot}
                  aria-label="导出奇门全盘完整文字"
                  onClick={exportFullSnapshot}
                >
                  导出 TXT
                </Button>
              </div>
            }
          >
            {snapshotOpen && fullSnapshot ? (
              <pre aria-label="奇门全盘完整文字" className="qimen-source-pre">
                {fullSnapshot}
              </pre>
            ) : (
              <p className="qimen-muted-copy">
                {fullSnapshot ? "可展开浏览 16 段原典逐字全文或一键导出 TXT 存档。" : "当前盘面未含完整九宫快照文本。"}
              </p>
            )}
          </InspectorSection>

          <InspectorSection
            title="暗干及起局参数计算"
            action={
              <Button
                type="button"
                size="xs"
                variant="outline"
                aria-expanded={settingsSourceOpen}
                aria-label="展开奇门暗干起局参数计算"
                onClick={() => setSettingsSourceOpen(!settingsSourceOpen)}
              >
                {settingsSourceOpen ? "收起" : "展开"}
              </Button>
            }
          >
            {settingsSourceOpen ? (
              <QiMenSettingsSourceNativePanel
                evaluations={palaceEvaluations}
                pan={pan?.cells ? pan : undefined}
              />
            ) : (
              <p className="qimen-muted-copy">点击展开查看暗干排布与起局详细派生参数。</p>
            )}
          </InspectorSection>

          <InspectorSection title="排盘参数清单">
            <dl className="m-0">
              {paramRows.map(([label, value]) => (
                <KeyValueRow as="div" key={label} label={label} value={String(value || "—")} />
              ))}
            </dl>
          </InspectorSection>
        </>
      )}

      {codexExtra}
    </div>
  );
};
