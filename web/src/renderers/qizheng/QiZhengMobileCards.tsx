import React from "react";
import {
  QIZHENG_PLANET_GUIDE,
  type FourRoleCard,
  type QiZhengSelectedTarget,
} from "./qizhengPlainGuide";

export interface QiZhengMobileCardsProps {
  natalPlanets: Array<{
    def: { id: string; label: string; fullName: string };
    displayDegree: number | null;
    zhi: string | null;
    dignity: string;
    motion: string;
    speed: number | null;
    mansion: string | null;
  }>;
  fourRoles: FourRoleCard[];
  selectedTarget: QiZhengSelectedTarget | null;
  onSelectTarget: (target: QiZhengSelectedTarget) => void;
}

export const QiZhengMobileCards: React.FC<QiZhengMobileCardsProps> = ({
  natalPlanets,
  fourRoles,
  selectedTarget,
  onSelectTarget,
}) => {
  const core = natalPlanets.filter((p) =>
    ["日", "月", "金", "木", "水", "火", "土", "罗", "计", "炁", "孛"].includes(p.def.label),
  );

  return (
    <div className="qizheng-mobile-cards-board" data-testid="qizheng-mobile-cards">
      <div className="qizheng-mobile-cards-head">
        <strong>十一曜落宫与宿度速览</strong>
        <span>点击任意卡片查看详情与相位</span>
      </div>
      <div className="qizheng-mobile-cards-grid">
        {core.map((p) => {
          const guide = QIZHENG_PLANET_GUIDE[p.def.label];
          const role = fourRoles.find((r) => r.planetLabel === p.def.label);
          const isSelected =
            selectedTarget?.kind === "planet" &&
            !selectedTarget.isTransit &&
            selectedTarget.id === p.def.id;
          return (
            <button
              key={p.def.id}
              type="button"
              className={`qizheng-mobile-planet-card ${isSelected ? "is-selected" : ""}`}
              onClick={() =>
                onSelectTarget({
                  kind: "planet",
                  id: p.def.id,
                  label: p.def.label,
                  fullName: p.def.fullName,
                  isTransit: false,
                  degree: p.displayDegree,
                  branch: p.zhi,
                  mansion: p.mansion,
                  dignity: p.dignity,
                  motion: p.motion,
                  speed: p.speed,
                })
              }
            >
              <div className="qizheng-mobile-planet-top">
                <span className="glyph">{p.def.label}</span>
                <strong>{p.def.fullName}</strong>
                {role && <span className={`qizheng-role-seal is-role-${role.roleKey}`}>{role.badge}</span>}
              </div>
              <div className="qizheng-mobile-planet-meta">
                <span>{p.zhi ? `${p.zhi}宫` : "暂无数据"}</span>
                <span>{p.mansion || "宿度暂无数据"}</span>
              </div>
              <div className="qizheng-mobile-planet-tags">
                {p.dignity && <em className="is-dignity">{p.dignity}</em>}
                {p.motion && <em>{p.motion}</em>}
                {guide && <small>{guide.group}</small>}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
