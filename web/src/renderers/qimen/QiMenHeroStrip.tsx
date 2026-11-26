import React from "react";
import { literal, object } from "../../utils/resultValue";
import { GAN_COLOR_MAP, ZHI_COLOR_MAP } from "./qimenConstants";

export interface QiMenHeroStripProps {
  selected: Record<string, unknown>;
  zhiFuStarGong: unknown[];
  zhiShiMenGong: unknown[];
  zhiFuPalace: string;
  zhiShiPalace: string;
  xunKong: Record<string, unknown>;
  maXing: Record<string, unknown>;
  chartParams?: Record<string, unknown>;
  chartResult?: Record<string, unknown>;
  /** 盘式标签的悬停说明（承载原先独立一行的局法追溯文案）。 */
  boardTagTitle?: string;
}

interface PillarItem {
  key: string;
  label: string;
  gan: string;
  zhi: string;
  ganColor: string;
  zhiColor: string;
}

export function QiMenHeroStrip({
  selected,
  zhiFuStarGong,
  zhiShiMenGong,
  zhiFuPalace,
  zhiShiPalace,
  xunKong,
  maXing,
  chartParams,
  chartResult,
  boardTagTitle,
}: QiMenHeroStripProps) {
  const r = chartResult || {};
  const p = chartParams || {};
  const opts = object(p.options);
  const pan = (r.pan || (selected as any).pan) as any;

  // 1. 局数、节气、旬首
  const juText = String(pan?.juText || selected["排局"] || r.ju || pan?.jinhan?.ju || "—");
  const jieqiText = String(pan?.jieqiText || selected["節氣"] || selected["节气"] || "");
  const xunShou = String(pan?.xunShou || selected["旬首"] || "—");

  // 2. 值符、值使
  const zhiFuStar = String(pan?.zhiFu || zhiFuStarGong[0] || "—");
  const zhiShiDoor = String(pan?.zhiShi || zhiShiMenGong[0] || "—");

  // 3. 盘式标签
  const boardTag =
    String(pan?.options?.boardTag || r.modeLabel || opts.boardTag || "") ||
    [opts.qimenMode, opts.school].filter(Boolean).join(" · ");

  // 4. 时间提取
  const dateRaw = String(p.date || r.dateStr || "");
  const timeRaw = String(p.time || r.timeStr || "");
  // Only a value returned with this result belongs to the current calculation.
  const solarRaw = String(r.realSunTime || pan?.realSunTime || "");

  const formatDisplayDate = (dStr: string) => {
    const match = dStr.match(/^(-?)(\d+)[/-](\d{1,2})[/-](\d{1,2})$/);
    if (match) {
      const year = match[1] ? `公元前${Number(match[2])}` : match[2];
      return `${year}年${match[3].padStart(2, "0")}月${match[4].padStart(2, "0")}日`;
    }
    return dStr || "日期未取数";
  };

  const formatDisplayHm = (tStr: string) => {
    const match = tStr.match(/(\d{1,2}):(\d{2})/);
    if (match) {
      return `${match[1].padStart(2, "0")}:${match[2]}`;
    }
    return tStr.slice(0, 5) || "--:--";
  };

  const dateTitle = formatDisplayDate(dateRaw);
  const clockHm = formatDisplayHm(timeRaw);
  const solarHm = solarRaw ? formatDisplayHm(solarRaw) : "—";

  // 5. 四柱干支解析
  const parseGanzhi = (): PillarItem[] => {
    const gz = object(pan?.ganzhi || r.ganzhi || selected.ganzhi);
    const rawGz = String(selected["干支"] || r.ganzhiStr || "");
    let y = "", m = "", d = "", t = "";
    const gzMatch = rawGz.match(/([甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥])年?\s*([甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥])月?\s*([甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥])日?\s*([甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥])时?/);
    if (gzMatch) {
      y = gzMatch[1];
      m = gzMatch[2];
      d = gzMatch[3];
      t = gzMatch[4];
    }

    const items = [
      { key: "year", label: "年", gz: String(gz.year || y) },
      { key: "month", label: "月", gz: String(gz.month || m) },
      { key: "day", label: "日", gz: String(gz.day || d) },
      { key: "time", label: "时", gz: String(gz.time || t) },
      ...(pan?.keGanZhi ? [{ key: "ke", label: "刻", gz: String(pan.keGanZhi) }] : []),
    ];

    return items.map((item) => {
      const gan = item.gz.slice(0, 1) || "—";
      const zhi = item.gz.slice(1, 2) || "—";
      return {
        key: item.key,
        label: item.label,
        gan,
        zhi,
        ganColor: GAN_COLOR_MAP[gan] || "var(--xy-text-muted)",
        zhiColor: ZHI_COLOR_MAP[zhi] || "var(--xy-text-muted)",
      };
    });
  };

  const pillars = parseGanzhi();

  // 6. 旬空字符串
  const kongEntries = Object.entries(object(pan?.allKong ?? xunKong)).filter(([, value]) => literal(value));
  const kongStr =
    kongEntries.length > 0
      ? kongEntries.map(([k, v]) => `${k}-${literal(v)}`).join(" · ")
      : "空亡-—";

  return (
    <div
      className="horosa-dunjia-board-summary"
      role="region"
      aria-label="奇门核心指标与表头"
    >
      {/* 第一行：日期、直接时间、真太阳时、盘式标识 */}
      <div className="dunjia-summary-row1">
        <div className="dunjia-time-line">
          <span className="dunjia-date-title">{dateTitle}</span>
          <span className="dunjia-clock-time">
            直接时间: {clockHm} 真太阳时: {solarHm}
          </span>
        </div>
        {boardTag && <div className="dunjia-board-tag-box">
          <span className="dunjia-board-tag" title={boardTagTitle}>{boardTag}</span>
        </div>}
      </div>

      {/* 第二行：四柱（及刻家五柱）彩色大字 */}
      <div className="dunjia-pillars-row">
        {pillars.map((p) => (
          <div key={`pillar_${p.key}`} className="dunjia-pillar-item">
            <div className="dunjia-pillar-chars">
              <span style={{ color: p.ganColor }} className="pillar-gan">
                {p.gan}
              </span>
              <span style={{ color: p.zhiColor }} className="pillar-zhi">
                {p.zhi}
              </span>
            </div>
            <span className="pillar-label">{p.label}</span>
          </div>
        ))}
      </div>

      {/* 第三行：局数、节气、值符、值使 / 金函喜神大吉 */}
      <div className="dunjia-ju-duty-row">
        <span className="dunjia-ju-text">{juText}</span>
        {jieqiText && (
          <span className="dunjia-jieqi-text" style={{ marginLeft: 8 }}>
            {jieqiText}
          </span>
        )}
        {pan?.isJinhan ? (
          <span className="dunjia-duty-text" style={{ marginLeft: 8 }}>
            喜神:{pan.jinhan?.xiShen || ""} · 吉时:{pan.jinhan?.jiShi || ""} · 大吉:{pan.jinhan?.daJiFang || ""}
          </span>
        ) : (
          <span className="dunjia-duty-text">
            值符:{zhiFuStar} 值使:{zhiShiDoor}
          </span>
        )}
      </div>

      {/* E7 结论字段：后端 selected.排盤方式 / 盤式 / 局日 / 天乙（此前前端 0 命中，未显示） */}
      {(() => {
        const facts = [
          ["排盤方式", selected["排盤方式"]],
          ["盤式", selected["盤式"]],
          ["局日", selected["局日"]],
          ["天乙", selected["天乙"]],
        ].filter(([, v]) => v !== null && v !== undefined && String(v) !== "") as Array<[string, unknown]>;
        if (!facts.length) return null;
        return (
          <div className="dunjia-backend-facts" role="note" data-testid="qimen-backend-facts">
            {facts.map(([label, value]) => <span key={label}>{label}：{literal(value)}　</span>)}
          </div>
        );
      })()}
      {/* 第四行：空亡、旬首 */}
      {!pan?.isJinhan && (
        <div className="dunjia-kong-xun-row">
          <span>{pan?.allKong ? `四柱空亡 · ${kongStr}` : kongStr}</span>
          <span className="dunjia-sep"> </span>
          <span>旬首-</span>
          <span className="dunjia-xunshou-val">{xunShou}</span>
        </div>
      )}
    </div>
  );
}
