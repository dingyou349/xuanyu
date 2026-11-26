import { Button as ShadcnButton } from "@/components/ui/button";
import React from "react";
import { calculatePalaceDirection, type MarkerItem } from "./luopanConstants";

/**
 * 简化几何画布 · 判定页（非原版判定）。
 *
 * 本页只呈现由真实标记坐标计算出的方位/宫位几何事实；不输出任何吉凶评分或判词。
 * 输入不足时明确「未取数：需要先完成纳气盘/门向」，并指向真实原版纳气盘工作台。
 * 历史版本写死的「综合评级 A+ 旺财旺丁」等假判词已全部移除。
 */
export function LuoPanReport({
  markers = [],
  entryDoorAngle = "",
  unitDoorNorth = "",
  center = 170,
  onOpenEngine,
}: {
  markers?: MarkerItem[];
  entryDoorAngle?: string;
  unitDoorNorth?: string;
  center?: number;
  onOpenEngine?: () => void;
}) {
  const rows = markers.map((m) => {
    const geo = calculatePalaceDirection(m.x, m.y, center, center);
    return { ...m, ...geo };
  });
  const missing = [
    markers.length === 0 ? "至少一个标记" : null,
    !unitDoorNorth.trim() ? "单元门真北角度" : null,
    !entryDoorAngle.trim() ? "入户门方向" : null,
  ].filter(Boolean) as string[];

  return (
    <div className="fengshui-report-pane">
      <header className="report-header">
        <h4>简化几何画布 · 标记方位与输入状态</h4>
        <span className="tag gold-tag">简化判定 · 不提供吉凶评级</span>
      </header>

      <div className="report-section-card">
        <h6>1. 输入状态</h6>
        <p>
          入户门角度：<strong>{entryDoorAngle.trim() || "未设置"}</strong>；单元门北向基准：
          <strong>{unitDoorNorth.trim() || "未设置"}</strong>。
        </p>
        {missing.length ? (
          <p role="status" className="fengshui-report-warning">
            未取数：需要先完成纳气盘/门向——尚缺 {missing.join("、")}。
            本简化画布不会用默认角度或通用判词代替真实输入。
          </p>
        ) : (
          <p className="fengshui-report-note">
            角度仅作为标注参数显示；本画布不据此推算吉凶。
          </p>
        )}
        <p className="fengshui-report-note">
          纳气盘法的真实评分、吉凶评级、龙虎灶台、破局危害与缓解建议，均在
          「纳气盘法（本地引擎）」工作台实算。
        </p>
        {onOpenEngine ? (
          <ShadcnButton unstyled type="button" className="fengshui-pill-btn highlight" style={{ marginTop: 8 }} onClick={onOpenEngine}>
            打开纳气盘工作台
          </ShadcnButton>
        ) : null}
      </div>

      <div className="report-section-card">
        <h6>2. 标记方位（由标记坐标真实计算）</h6>
        {rows.length === 0 ? (
          <p className="fengshui-report-note">当前还没有放置任何标记。</p>
        ) : (
          <ul className="advice-bullets">
            {rows.map((row) => (
              <li key={row.id}>
                {row.type}：{row.dir} {row.palace}（坐标 {row.x},{row.y}）
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
