import { useEffect, useState } from "react";
import { Button as ShadcnButton } from "@/components/ui/button";
import type { QimenYearGuaInfo } from "../../platform/calendar/qimenYearGua";

/** 六爻卦象（原版 GuaChartDiv 的等价轻量版）：yao[0] 为初爻，自下而上绘制。 */
function GuaYaoChart({ yao }: { yao: number[] | null }) {
  if (!yao || yao.length !== 6) return null;
  const width = 40;
  const lineHeight = 3;
  const gap = 3;
  const height = 6 * lineHeight + 5 * gap;
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label="奇门年卦卦象"
      style={{ flex: "0 0 auto", color: "var(--xy-gold)" }}>
      {yao.toReversed().map((v, i) => {
        const top = i * (lineHeight + gap);
        return v === 1 ? (
          <rect key={i} x={0} y={top} width={width} height={lineHeight} fill="currentColor" />
        ) : (
          <g key={i} fill="currentColor">
            <rect x={0} y={top} width={17} height={lineHeight} />
            <rect x={23} y={top} width={17} height={lineHeight} />
          </g>
        );
      })}
    </svg>
  );
}

/**
 * 奇门年卦：真实卦名 + 原版 /gua/desc 释文。
 * 点击展开「卦象与卦义」（原版 clickYearGua → GuaChartDiv + desc 外链）；
 * 年表查不到 → null 显式缺省；卦名在而释文缺（原版「离」即如此）→ 只给卦名。
 */
export function QimenYearGuaBlock({ info }: { info: QimenYearGuaInfo | null }) {
  const [open, setOpen] = useState(false);
  useEffect(() => { setOpen(false); }, [info?.year, info?.name]);
  if (!info) {
    return (
      <div className="calendar-p4-missing">
        奇门年卦：暂无数据（该年不在年卦表 1–10230 内）
      </div>
    );
  }
  if (!info.desc && !info.yao) {
    return <div className="calendar-p4-qimen-yeargua">奇门年卦：{info.name}（释文暂无数据）</div>;
  }
  return (
    <div className="calendar-p4-qimen-yeargua">
      <ShadcnButton unstyled type="button" className="calendar-p4-qimen-yeargua-toggle" aria-expanded={open}
        onClick={() => setOpen((v) => !v)}>
        奇门年卦：{info.name}
      </ShadcnButton>
      {open ? (
        <div className="calendar-p4-qimen-yeargua-panel" aria-label="奇门年卦卦象与卦义">
          <GuaYaoChart yao={info.yao} />
          <div className="calendar-p4-qimen-yeargua-text">
            <strong>{info.name}{info.guaname ? `（${info.guaname}）` : ""}</strong>
            {info.guaCi ? <span>卦辞：{info.guaCi}</span> : null}
            {info.desc ? (
              info.url ? (
                <a href={info.url} target="_blank" rel="noreferrer">{info.desc}</a>
              ) : (
                <span>{info.desc}</span>
              )
            ) : (
              <span className="calendar-p4-missing">释文暂无数据（暂仅列卦名）</span>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
