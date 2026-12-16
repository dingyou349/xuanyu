import React from "react";
import { StudioInspectorCard, type InspectorMetricItem } from "../../components/workbench/StudioInspectorCard";
import {
  QIZHENG_PALACE_GUIDE,
  QIZHENG_PLANET_GUIDE,
  type FourRoleCard,
  type QiZhengSelectedTarget,
} from "./qizhengPlainGuide";

export interface QiZhengInspectorCardProps {
  target: QiZhengSelectedTarget;
  mode: "plain" | "pro";
  fourRoles?: FourRoleCard[];
  aspects?: Array<{ key: string; from: string; aspect: string; to: string; state: string; orb: string; color: string }>;
  onClose: () => void;
  onAskAi?: (prompt: string) => void;
}

export const QiZhengInspectorCard: React.FC<QiZhengInspectorCardProps> = ({
  target,
  mode,
  fourRoles = [],
  aspects = [],
  onClose,
  onAskAi,
}) => {
  if (target.kind === "planet") {
    const guide = QIZHENG_PLANET_GUIDE[target.label] || {
      group: "七政" as const,
      element: "星曜",
      keyword: "盘面星曜",
      plain: "点击星曜可查看所在宫位、宿度与相位连接。",
      proNote: "结合本盘恩难仇用、庙旺与宿度综合参断。",
    };
    const roleMatch = fourRoles.find((r) => r.planetLabel === target.label);
    const relatedAspects = aspects
      .filter((row) => row.from === target.label || row.to === target.label || row.from === target.fullName || row.to === target.fullName)
      .slice(0, 6);

    const askPrompt = target.isElectionDynamic
      ? `请结合当前天星择日盘，详细解读动盘「${target.fullName}（${target.label}）」${
          target.mountainText ? `落「${target.mountainText}」` : ""
        }${target.azimuth != null && Number.isFinite(target.azimuth) ? `、罗盘方位 ${target.azimuth.toFixed(1)}°` : ""}${
          target.altitude != null && Number.isFinite(target.altitude)
            ? `、地平高度 ${target.altitude >= 0 ? "+" : "−"}${Math.abs(target.altitude).toFixed(2)}°（${target.altitude >= 0 ? "地平以上" : "地平以下"}）`
            : ""
        }的到山到向、吊冲吉凶与择时建议。`
      : `请结合我的七政四余命盘，详细解读${target.isTransit ? "流年" : "本命"}「${target.fullName}（${target.label}）」${
          target.branch ? `落${target.branch}宫` : ""
        }${target.mansion ? `、躔${target.mansion}` : ""}${
          target.dignity ? `（${target.dignity}）` : ""
        }${roleMatch ? `，在本盘扮演「${roleMatch.title}」` : ""}的具体象义、相位互动与现实建议。`;

    const metrics: InspectorMetricItem[] = [
      { key: "element", label: "五行", value: guide.element },
    ];
    if (target.mountainText) metrics.push({ key: "mountain", label: "落山向", value: target.mountainText });
    if (target.azimuth != null && Number.isFinite(target.azimuth)) {
      metrics.push({ key: "azimuth", label: "罗盘方位", value: `${target.azimuth.toFixed(1)}°` });
    }
    if (target.altitude != null && Number.isFinite(target.altitude)) {
      metrics.push({
        key: "altitude",
        label: "地平高度",
        value: `${target.altitude >= 0 ? "+" : "−"}${Math.abs(target.altitude).toFixed(2)}°（${target.altitude >= 0 ? "地平上" : "地平下"}）`,
      });
    }
    if (target.branch) metrics.push({ key: "branch", label: "落宫", value: `${target.branch}宫` });
    if (target.mansion) metrics.push({ key: "mansion", label: "入宿", value: target.mansion });
    if (target.degree != null && Number.isFinite(target.degree)) {
      metrics.push({ key: "degree", label: target.coordinate || "坐标", value: `${target.degree.toFixed(2)}°` });
    }

    return (
      <StudioInspectorCard
        as="article"
        className="qizheng-inspector-card is-planet"
        testId="qizheng-inspector-card"
        title={`${target.fullName}${target.isElectionDynamic ? "（动盘）" : target.isTransit ? "（流年）" : ""}`}
        onClose={onClose}
        closeLabel="关闭七政释义卡"
        customBadges={
          <>
            <span className="qizheng-inspector-cat">{target.isElectionDynamic ? "择日动星" : guide.group}</span>
            {target.dignity && <span className="qizheng-inspector-light">{target.dignity}</span>}
            {target.motion && <span className="qizheng-inspector-cat">{target.motion}</span>}
            {roleMatch && !target.isElectionDynamic && (
              <span className={`qizheng-inspector-role is-role-${roleMatch.roleKey}`}>
                {roleMatch.badge}星 · {roleMatch.tone}
              </span>
            )}
          </>
        }
        metrics={metrics}
        askAi={onAskAi ? { label: "AI 深解此曜", onClick: () => onAskAi(askPrompt) } : undefined}
      >
        <p className="qizheng-inspector-body">
          <b>{guide.keyword}：</b>
          {mode === "plain" ? guide.plain : guide.proNote}
        </p>

        {relatedAspects.length > 0 && (
          <div className="qizheng-inspector-aspects">
            <span className="qizheng-inspector-sublabel">盘面入相（已在圆盘高亮连线）：</span>
            <div className="qizheng-inspector-aspect-chips">
              {relatedAspects.map((row) => (
                <span key={row.key} className="qizheng-aspect-pill">
                  <b>{row.from}</b>
                  <em style={{ color: row.color }}>{row.aspect}</em>
                  <b>{row.to}</b>
                  <small>{row.orb}</small>
                </span>
              ))}
            </div>
          </div>
        )}
      </StudioInspectorCard>
    );
  }

  if (target.kind === "palace") {
    const guide = QIZHENG_PALACE_GUIDE[target.houseName] ||
      QIZHENG_PALACE_GUIDE[target.houseName.replace(/[宫宮]$/, "")] || {
        domain: "十二人事宫位",
        focus: "结合宫内落星、宫主星庙旺及对宫照曜综合参看。",
        questionHint: "适合观察此宫所主的生活议题",
      };
    const askPrompt = `请结合我的七政四余命盘，深入解读【${target.houseName}（${target.branch}宫${
      target.branchLord ? `，宫主 ${target.branchLord}` : ""
    }）】的落星配置、三方会照与现实建议。`;

    return (
      <StudioInspectorCard
        as="article"
        className="qizheng-inspector-card is-palace"
        testId="qizheng-inspector-card"
        title={target.houseName}
        onClose={onClose}
        closeLabel="关闭七政释义卡"
        customBadges={
          <>
            <span className="qizheng-inspector-cat">{target.branch}宫</span>
            {target.houseNumber && <span className="qizheng-inspector-cat">第 {target.houseNumber} 宫</span>}
            {target.branchLord && <span className="qizheng-inspector-light">宫主 {target.branchLord}</span>}
          </>
        }
        askAi={onAskAi ? { label: "AI 深解此宫", onClick: () => onAskAi(askPrompt) } : undefined}
      >
        <p className="qizheng-inspector-body">
          <b>司掌 · {guide.domain}：</b>
          {guide.focus}
        </p>
        <p className="qizheng-inspector-hint">{guide.questionHint}</p>
      </StudioInspectorCard>
    );
  }

  if (target.kind === "mountain") {
    const askPrompt = `请结合当前天星择日盘，解读二十四山「${target.shan}山（${target.plateLabel}，中心方位 ${target.centerDeg.toFixed(1)}°，五行属${target.element}）」${
      target.occupants?.length ? `（当前动星入山：${target.occupants.join("、")}）` : ""
    }在造葬、修方与天星到山到向中的宜忌。`;

    const metrics: InspectorMetricItem[] = [
      { key: "centerDeg", label: "罗盘中线", value: `${target.centerDeg.toFixed(1)}°` },
      { key: "plate", label: "盘层", value: target.plateLabel },
    ];
    if (target.occupants && target.occupants.length > 0) {
      metrics.push({ key: "occupants", label: "入山动星", value: target.occupants.join("、") });
    }

    return (
      <StudioInspectorCard
        as="article"
        className="qizheng-inspector-card is-mansion"
        testId="qizheng-inspector-card"
        title={`${target.shan}山`}
        onClose={onClose}
        closeLabel="关闭七政释义卡"
        customBadges={
          <>
            <span className="qizheng-inspector-cat">二十四山 · {target.plateLabel}</span>
            <span className="qizheng-inspector-light">五行属{target.element}</span>
          </>
        }
        metrics={metrics}
        askAi={onAskAi ? { label: "AI 深解此山", onClick: () => onAskAi(askPrompt) } : undefined}
      >
        <p className="qizheng-inspector-body">
          天星择日以二十四山接引星光：动盘吉星（日、月、木、金等）临山、拱照或三合吊冲时为得气，遇火罗土计直冲则宜制化避让。
        </p>
      </StudioInspectorCard>
    );
  }

  // mansion
  const askPrompt = `请结合我的七政四余命盘，讲解「${target.fullName || `${target.name}宿`}」${
    target.occupants?.length ? `（本盘所躔星曜：${target.occupants.join("、")}）` : ""
  }在七政宿度体系中的象义与对我命盘的影响。`;

  const metrics: InspectorMetricItem[] = [];
  if (target.startLon != null && Number.isFinite(target.startLon)) {
    metrics.push({ key: "startLon", label: "宿界起点", value: `${target.startLon.toFixed(2)}°` });
  }
  if (target.span != null && Number.isFinite(target.span)) {
    metrics.push({ key: "span", label: "宿跨度", value: `${target.span.toFixed(2)}°` });
  }
  if (target.occupants && target.occupants.length > 0) {
    metrics.push({ key: "occupants", label: "所躔星曜", value: target.occupants.join("、") });
  }

  return (
    <StudioInspectorCard
      as="article"
      className="qizheng-inspector-card is-mansion"
      testId="qizheng-inspector-card"
      title={target.fullName || `${target.name}宿`}
      onClose={onClose}
      closeLabel="关闭七政释义卡"
      customBadges={<span className="qizheng-inspector-cat">二十八宿</span>}
      metrics={metrics}
      askAi={onAskAi ? { label: "AI 深解此宿", onClick: () => onAskAi(askPrompt) } : undefined}
    >
      <p className="qizheng-inspector-body">
        二十八宿为七政四余定度根基：星曜入宿即受该宿宿主打气，若为恩星之宿则易得助，若逢难星之宿则宜察制化。
      </p>
    </StudioInspectorCard>
  );
};
