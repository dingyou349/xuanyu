import React, { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, BookOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StudioInspectorCard, type InspectorBadgeItem, type InspectorMetricItem } from "../../components/workbench/StudioInspectorCard";
import { buildQimenBaGongPanelData } from "../../platform/qimen/DunJiaBaGongRules";
import {
  DOOR_META,
  NORMALIZE_PALACE,
  PALACES_LUOSHU,
  QIMEN_WU_HE,
  SPIRIT_META,
  STAR_META,
} from "./qimenConstants";
import type { PalaceEvaluation } from "./qimenEvaluator";
import type { QimenGlobalAlert } from "./qimenGuide";
import { lookupQimenXiang, type QimenXiangType } from "./qimenXiangParser";
import { QiMenPalaceReadings } from "./QiMenPalaceReadings";
import { asQimenPan, type QimenPanInput } from "./qimenTypes";

export interface QiMenPalaceInspectorCardProps {
  evaluation: PalaceEvaluation;
  pan: QimenPanInput;
  showInterpretations: boolean;
  globalAlerts?: QimenGlobalAlert[];
  jiGongLabel?: string;
  onSelectPalace: (pKey: string) => void;
  onClose?: () => void;
  onAskAi?: (palaceEval: PalaceEvaluation) => void;
  customBody?: React.ReactNode;
}

interface SymbolChip {
  id: string;
  label: string;
  type: QimenXiangType;
  value: string;
  role: string;
}

export const QiMenPalaceInspectorCard: React.FC<QiMenPalaceInspectorCardProps> = ({
  evaluation,
  pan,
  showInterpretations,
  globalAlerts = [],
  jiGongLabel = "寄坤二宫",
  onSelectPalace,
  onClose,
  onAskAi,
  customBody,
}) => {
  const [activeSymbolId, setActiveSymbolId] = useState<string | null>(null);

  useEffect(() => {
    setActiveSymbolId(null);
  }, [evaluation.pKey]);

  const isCenterPlain = evaluation.pKey === "中" && !evaluation.cell?.isFeipan;

  const panData = asQimenPan(pan);

  const inspectedCell = useMemo(() => {
    if (customBody || isCenterPlain || !Array.isArray(panData?.cells)) return null;
    return panData.cells.find(
      (cell) => NORMALIZE_PALACE[cell.palaceName] === evaluation.pKey,
    );
  }, [customBody, isCenterPlain, panData, evaluation.pKey]);

  const palaceReadings = useMemo(() => {
    if (!inspectedCell || panData?.isJinhan || inspectedCell.palaceNum == null) return null;
    return buildQimenBaGongPanelData(panData, inspectedCell.palaceNum);
  }, [inspectedCell, panData]);

  const symbolChips = useMemo<SymbolChip[]>(() => {
    if (isCenterPlain) {
      const stem = evaluation.cell?.tianGan || evaluation.cell?.diGan || evaluation.tian || evaluation.di;
      return stem ? [{ id: `center-${stem}`, label: `中干·${stem}`, type: "stem", value: stem, role: "中宫" }] : [];
    }
    const list: SymbolChip[] = [];
    if (evaluation.shen) list.push({ id: `god-${evaluation.shen}`, label: evaluation.shen, type: "god", value: evaluation.shen, role: "八神" });
    if (evaluation.xing) list.push({ id: `star-${evaluation.xing}`, label: evaluation.xing, type: "star", value: evaluation.xing, role: "九星" });
    if (evaluation.men) list.push({ id: `door-${evaluation.men}`, label: evaluation.men, type: "door", value: evaluation.men, role: "八门" });
    if (evaluation.tian) list.push({ id: `tian-${evaluation.tian}`, label: `天${evaluation.tian}`, type: "stem", value: evaluation.tian, role: "天盘" });
    if (evaluation.di) list.push({ id: `di-${evaluation.di}`, label: `地${evaluation.di}`, type: "stem", value: evaluation.di, role: "地盘" });
    if (evaluation.pKey && evaluation.pKey !== "中") {
      list.push({ id: `palace-${evaluation.pKey}`, label: `${evaluation.pm.name}`, type: "palace", value: evaluation.pKey, role: "宫卦" });
    }
    return list;
  }, [evaluation, isCenterPlain]);

  const activeChip = symbolChips.find((chip) => chip.id === activeSymbolId) || null;
  const activeXiang = useMemo(
    () => (activeChip ? lookupQimenXiang(activeChip.type, activeChip.value) : null),
    [activeChip],
  );

  const stepPalace = (delta: -1 | 1) => {
    const order = PALACES_LUOSHU.map((p) => p.key);
    const idx = order.indexOf(evaluation.pKey);
    const nextKey = order[(idx + delta + order.length) % order.length];
    if (nextKey) onSelectPalace(nextKey);
  };

  const badges: InspectorBadgeItem[] = [];
  if (evaluation.isZF) badges.push({ key: "zf", label: "值符所在", tone: "bronze" });
  if (evaluation.isZS) badges.push({ key: "zs", label: "值使所在", tone: "cinnabar" });
  if (evaluation.isKong) badges.push({ key: "kong", label: "旬空", tone: "accent" });
  if (evaluation.isMa) badges.push({ key: "ma", label: "驿马", tone: "warn" });
  if (evaluation.jiXing) badges.push({ key: "jx", label: "六仪击刑", tone: "cinnabar" });
  if (evaluation.ruMu) badges.push({ key: "rm", label: "奇仪入墓", tone: "bronze" });
  if (evaluation.menPo) badges.push({ key: "mp", label: "门迫", tone: "warn" });

  const metrics: InspectorMetricItem[] = isCenterPlain
    ? (() => {
        const stem = evaluation.cell?.tianGan || evaluation.cell?.diGan || evaluation.tian || evaluation.di;
        const pair = stem ? QIMEN_WU_HE[stem] : "";
        return [
          { key: "center-stem", label: "中宫寄干", value: stem ? `${stem}${pair ? `（合${pair}）` : ""}` : "—" },
          { key: "center-jigong", label: "转盘寄宫", value: jiGongLabel },
        ];
      })()
    : [
        {
          key: "god",
          label: "八神",
          value: evaluation.shen || "—",
        },
        {
          key: "star",
          label: "九星",
          value: `${evaluation.xing || "—"}${evaluation.starWangShuai ? ` · ${evaluation.starWangShuai}` : ""}`,
        },
        {
          key: "door",
          label: "八门",
          value: `${evaluation.men || "—"}${evaluation.doorWangShuai ? ` · ${evaluation.doorWangShuai}` : ""}`,
        },
        {
          key: "stems",
          label: "天地奇仪",
          value: `${evaluation.tian || "—"} / ${evaluation.di || "—"}${evaluation.tianChangSheng ? `（${evaluation.tianChangSheng.split("·")[0]}）` : ""}`,
        },
      ];

  return (
    <StudioInspectorCard
      testId="qimen-palace-inspector"
      ariaLabel={`${evaluation.pm.name}精判卡`}
      eyebrow="九宫精判"
      title={evaluation.pm.name}
      subtitle={`${evaluation.pm.direction} · ${evaluation.pm.bagua}`}
      badges={badges}
      metrics={metrics}
      onClose={onClose}
      closeLabel="关闭宫位精判卡"
      actions={
        <div className="qimen-inspector-stepper" role="group" aria-label="九宫步进">
          <Button type="button" size="xs" variant="outline" aria-label="上一宫" onClick={() => stepPalace(-1)}>
            <ChevronLeft size={12} aria-hidden="true" />
            <span>上一宫</span>
          </Button>
          <Button type="button" size="xs" variant="outline" aria-label="下一宫" onClick={() => stepPalace(1)}>
            <span>下一宫</span>
            <ChevronRight size={12} aria-hidden="true" />
          </Button>
        </div>
      }
      askAi={
        onAskAi
          ? {
              label: `问 AI 断${evaluation.pm.name}`,
              onClick: () => onAskAi(evaluation),
            }
          : undefined
      }
    >
      {customBody ? (
        customBody
      ) : isCenterPlain ? (
        <div className="qimen-center-inspector-copy">
          <p className="qimen-inspector-note">
            转盘奇门中五宫不独立布星门，天禽星与中宫奇仪按本局规则 <strong>{jiGongLabel}</strong> 随行参断。
          </p>
          {globalAlerts.length > 0 && (
            <div className="qimen-inspector-alerts">
              {globalAlerts.map((alert) => (
                <div key={alert.key} className={`qimen-alert-row is-${alert.tone}`}>
                  <strong>{alert.label}</strong>
                  <span>{alert.detail}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="qimen-inspector-stack">
          {/* 可点万物类象芯片组（首次激活 QimenXiangDoc.js 345 行词典） */}
          {symbolChips.length > 0 && (
            <div className="qimen-xiang-bar">
              <div className="qimen-xiang-bar-head">
                <BookOpen size={12} aria-hidden="true" />
                <span>点选符号查万物类象</span>
              </div>
              <div className="qimen-xiang-chips" role="group" aria-label="本宫万物类象速查">
                {symbolChips.map((chip) => {
                  const active = chip.id === activeSymbolId;
                  return (
                    <button
                      key={chip.id}
                      type="button"
                      className={`qimen-xiang-chip${active ? " is-active" : ""}`}
                      aria-pressed={active}
                      onClick={() => setActiveSymbolId(active ? null : chip.id)}
                    >
                      <small>{chip.role}</small>
                      <strong>{chip.label}</strong>
                    </button>
                  );
                })}
              </div>
              {activeXiang && (
                <div className="qimen-xiang-popover" role="region" aria-label={`${activeXiang.title}类象词条`}>
                  <div className="qimen-xiang-popover-head">
                    <strong>{activeXiang.title} · 类象速查</strong>
                    <button
                      type="button"
                      className="qimen-xiang-close"
                      onClick={() => setActiveSymbolId(null)}
                    >
                      收起
                    </button>
                  </div>
                  <div className="qimen-xiang-sections">
                    {activeXiang.sections.map((section, sIdx) => (
                      <div key={sIdx} className="qimen-xiang-section">
                        {section.title ? <div className="qimen-xiang-sec-title">{section.title}</div> : null}
                        {section.lines.map((segments, lIdx) => (
                          <p key={lIdx} className="qimen-xiang-line">
                            {segments.map((seg, kIdx) =>
                              seg.tone === "highlight" ? (
                                <mark key={kIdx} className="qimen-xiang-mark">{seg.text}</mark>
                              ) : seg.tone === "strong" ? (
                                <strong key={kIdx}>{seg.text}</strong>
                              ) : (
                                <React.Fragment key={kIdx}>{seg.text}</React.Fragment>
                              ),
                            )}
                          </p>
                        ))}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 宫内四曜简释 + 十二长生 */}
          <div className="qimen-inspector-specs">
            <div className="qimen-spec-row">
              <span className="qimen-spec-k">八神象意</span>
              <strong>{evaluation.shen || "—"}</strong>
              <small>{SPIRIT_META[evaluation.shen]?.desc || "神曜安宁"}</small>
            </div>
            <div className="qimen-spec-row">
              <span className="qimen-spec-k">九星旺衰</span>
              <strong>{evaluation.xing || "—"}</strong>
              <small>
                {STAR_META[evaluation.xing]?.nature || "星曜正位"}
                {evaluation.starWangShuai ? ` · 月令${evaluation.starWangShuai}` : ""}
              </small>
            </div>
            <div className="qimen-spec-row">
              <span className="qimen-spec-k">八门用事</span>
              <strong className={`qimen-door-pill is-${DOOR_META[evaluation.men]?.type || "neutral"}`}>
                {evaluation.men || "—"}
              </strong>
              <small>{DOOR_META[evaluation.men]?.desc || "门向明确"}</small>
            </div>
            <div className="qimen-spec-row">
              <span className="qimen-spec-k">天地奇仪</span>
              <strong>
                {evaluation.tian || "—"} / {evaluation.di || "—"}
              </strong>
              <small>
                {evaluation.tianChangSheng || evaluation.diChangSheng
                  ? `天盘${evaluation.tianChangSheng || "—"} · 地盘${evaluation.diChangSheng || "—"}`
                  : "天盘为客，地盘为主"}
              </small>
            </div>
          </div>

          {/* 完整原典克应（十干 / 八门 / 八神 / 演卦）或回落十干克应 */}
          {palaceReadings ? (
            <div className="qimen-inspector-readings">
              <QiMenPalaceReadings readings={palaceReadings} showInterpretations={showInterpretations} />
            </div>
          ) : evaluation.interaction ? (
            <div className={`qimen-interaction-box is-${evaluation.interaction.auspicious ? "ausp" : "inausp"}`}>
              <div className="qimen-interaction-head">
                <strong>{evaluation.interaction.title}</strong>
                <span>{evaluation.interaction.auspicious ? "大吉成格" : "刑制注意"}</span>
              </div>
              {showInterpretations && <p>{evaluation.interaction.text}</p>}
            </div>
          ) : null}
        </div>
      )}
    </StudioInspectorCard>
  );
};
