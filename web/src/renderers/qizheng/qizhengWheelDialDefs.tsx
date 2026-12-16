import React from 'react';

/**
 * 七政圆盘天象精密表盘 SVG 渐变与外框定义。
 * 注意：装饰环不使用 .moira-ring-major / .moira-ring-minor 类名，
 * 以免干扰结构圆环计数与语义测试。
 */
export function QizhengWheelDialChrome({
  idPrefix,
  radius,
}: {
  idPrefix: string;
  radius: number;
}) {
  const discGradId = `${idPrefix}-dial-disc`;
  const hubGradId = `${idPrefix}-hub-glow`;
  return (
    <>
      <defs>
        <radialGradient id={discGradId} cx="50%" cy="46%" r="58%">
          <stop offset="0%" stopColor="var(--qizheng-dial-inner, var(--qizheng-chart-paper))" />
          <stop offset="72%" stopColor="var(--qizheng-dial-mid, var(--qizheng-chart-paper))" />
          <stop offset="100%" stopColor="var(--qizheng-dial-outer, var(--qizheng-chart-scale))" />
        </radialGradient>
        <radialGradient id={hubGradId} cx="50%" cy="45%" r="55%">
          <stop offset="0%" stopColor="var(--qizheng-hub-highlight, var(--qizheng-chart-center))" />
          <stop offset="100%" stopColor="var(--qizheng-chart-center, var(--moira-bg))" />
        </radialGradient>
      </defs>
      <g className="qizheng-dial-backdrop" pointerEvents="none" aria-hidden="true">
        <circle
          cx={0}
          cy={0}
          r={radius + 14}
          fill="var(--qizheng-dial-bezel-fill, transparent)"
          stroke="var(--qizheng-dial-bezel-stroke, var(--qizheng-chart-rule))"
          strokeWidth="1.2"
          className="qizheng-dial-bezel"
        />
        <circle
          cx={0}
          cy={0}
          r={radius + 4}
          fill={`url(#${discGradId})`}
          stroke="var(--qizheng-dial-rim-stroke, var(--qizheng-chart-rule-strong))"
          strokeWidth="1.4"
          className="qizheng-dial-disc"
        />
      </g>
    </>
  );
}
