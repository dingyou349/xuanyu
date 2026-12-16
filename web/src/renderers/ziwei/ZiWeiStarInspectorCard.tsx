import React, { useMemo } from "react";
import { StudioInspectorCard, type InspectorMetricItem } from "../../components/workbench/StudioInspectorCard";
import { getZiWeiStarInfo } from "./ziweiStarInfo";

export interface SelectedZiWeiStar {
  starName: string;
  starlight?: string;
  houseName: string;
  houseGanzi: string;
  houseBranch: string;
  sihuaBadges?: { type: string; isSelf?: boolean }[];
  luckHua?: { hua: string };
  systemTag?: string;
  mergedSystems?: string[];
}

export interface ZiWeiStarInspectorCardProps {
  star: SelectedZiWeiStar;
  mode: "plain" | "pro";
  onClose: () => void;
  onAskAi?: (prompt: string) => void;
}

export const ZiWeiStarInspectorCard: React.FC<ZiWeiStarInspectorCardProps> = ({
  star,
  mode,
  onClose,
  onAskAi,
}) => {
  const info = useMemo(
    () =>
      getZiWeiStarInfo(
        star.starName,
        star.houseName,
        star.starlight,
        star.sihuaBadges,
        star.luckHua,
      ),
    [star],
  );

  const toneClass =
    info.category === "main"
      ? "is-main"
      : info.category === "assist" || info.category === "minor_good"
        ? "is-assist"
        : info.category === "evil" || info.category === "minor_bad"
          ? "is-evil"
          : "is-small";

  const askPrompt = `请结合我的紫微命盘，用${mode === "plain" ? "清晰简明视角" : "专业斗数视角"}详解落于【${star.houseName}（${star.houseGanzi}）】的「${star.starName}${star.starlight ? `·${star.starlight}` : ""}」星曜及其三方四化影响。`;

  const metrics: InspectorMetricItem[] = [];
  if (info.wuxing) metrics.push({ key: "wuxing", label: "五行", value: info.wuxing });
  if (info.dou) metrics.push({ key: "dou", label: "斗属", value: info.dou });
  if (info.huaqi) metrics.push({ key: "huaqi", label: "化气", value: info.huaqi });
  if (info.zhu) metrics.push({ key: "zhu", label: "司职", value: info.zhu });

  return (
    <StudioInspectorCard
      as="section"
      className={`ziwei-star-inspector ${toneClass}`}
      ariaLabel={`${star.starName}星曜释义卡`}
      testId="ziwei-star-inspector-card"
      title={info.name}
      onClose={onClose}
      closeLabel="关闭星曜释义卡"
      customBadges={
        <>
          {info.currentStarlight && (
            <span
              className={`ziwei-star-inspector-light ${
                info.currentStarlight === "庙" || info.currentStarlight === "旺"
                  ? "is-bright"
                  : info.currentStarlight === "陷"
                    ? "is-dim"
                    : ""
              }`}
            >
              {info.currentStarlight}
            </span>
          )}
          <span className="ziwei-star-inspector-cat">{star.systemTag || info.categoryZh}</span>
        </>
      }
      metrics={metrics}
      askAi={
        onAskAi
          ? {
              label: "问 AI 详解此星",
              onClick: () => onAskAi(askPrompt),
            }
          : undefined
      }
    >
      <div className="ziwei-star-inspector-loc">
        落 <b>{star.houseName}</b> · {star.houseGanzi}（{star.houseBranch}）
        {star.mergedSystems && star.mergedSystems.length > 1 && (
          <span className="ziwei-star-inspector-merged">
            同宫归并：{star.mergedSystems.join(" / ")}
          </span>
        )}
      </div>

      {/* 四化引动 */}
      {info.sihuaList && info.sihuaList.length > 0 && (
        <div className="ziwei-star-inspector-sihua">
          {info.sihuaList.map((sh, idx) => (
            <div key={idx} className="ziwei-star-sihua-row">
              <span className={`ziwei-star-sihua-tag ${sh.isSelf ? "is-self" : sh.isLuck ? "is-luck" : "is-born"}`}>
                {sh.label}
              </span>
              <span className="ziwei-star-sihua-desc">{sh.desc}</span>
            </div>
          ))}
        </div>
      )}

      {/* 庙旺解读 */}
      {info.brightnessDesc && (
        <p className="ziwei-star-inspector-bright">
          <b>庙旺：</b>
          {info.brightnessDesc}
        </p>
      )}

      {/* 入宫解评 + 本性 */}
      {info.palaceNote && (
        <p className="ziwei-star-inspector-body">
          <b>入宫解评：</b>
          {info.palaceNote}
        </p>
      )}
      <p className="ziwei-star-inspector-body">
        <b>星曜本性：</b>
        {info.nature}
      </p>

      {/* 专业模式展示典籍赋文 */}
      {mode === "pro" && info.classicQuote && (
        <blockquote className="ziwei-star-inspector-quote">{info.classicQuote}</blockquote>
      )}
    </StudioInspectorCard>
  );
};
