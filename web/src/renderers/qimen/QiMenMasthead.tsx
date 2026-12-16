import React from "react";
import { literal, object } from "../../utils/resultValue";
import { GAN_COLOR_MAP, ZHI_COLOR_MAP } from "./qimenConstants";
import { asQimenPan, asRecord, readPanGanZhi, readPanYiMa, type QiMenChartParamsInput } from "./qimenTypes";

export interface QiMenMastheadProps {
  selected: Record<string, unknown>;
  zhiFuStarGong: unknown[];
  zhiShiMenGong: unknown[];
  xunKong: Record<string, unknown>;
  maXing: Record<string, unknown>;
  chartParams?: QiMenChartParamsInput;
  chartResult?: Record<string, unknown>;
  boardTagTitle?: string;
  wuxingTint?: boolean;
}

interface PillarItem {
  key: string;
  label: string;
  gan: string;
  zhi: string;
  ganColor: string;
  zhiColor: string;
}

function formatDisplayDate(dStr: string): string {
  const match = dStr.match(/^(-?)(\d+)[/-](\d{1,2})[/-](\d{1,2})$/);
  if (match) {
    const year = match[1] ? `公元前${Number(match[2])}` : match[2];
    return `${year}年${match[3].padStart(2, "0")}月${match[4].padStart(2, "0")}日`;
  }
  return dStr || "日期暂无数据";
}

function formatDisplayHm(tStr: string): string {
  const match = tStr.match(/(\d{1,2}):(\d{2})/);
  if (match) return `${match[1].padStart(2, "0")}:${match[2]}`;
  return tStr.slice(0, 5) || "--:--";
}

export const QiMenMasthead: React.FC<QiMenMastheadProps> = ({
  selected,
  zhiFuStarGong,
  zhiShiMenGong,
  xunKong,
  maXing,
  chartParams,
  chartResult,
  boardTagTitle,
  wuxingTint = false,
}) => {
  const r = chartResult || {};
  const p = asRecord(chartParams);
  const opts = object(p.options);
  const pan = asQimenPan(r.pan ?? selected.pan);
  const panGz = readPanGanZhi(pan);
  const panYiMa = readPanYiMa(pan);

  const juText = String(pan?.juText || selected["排局"] || r.ju || pan?.jinhan?.ju || "—");
  const jieqiText = String(pan?.jieqiText || selected["節氣"] || selected["节气"] || "");
  const xunShou = String(pan?.xunShou || selected["旬首"] || "—");
  const zhiFuStar = String(pan?.zhiFu || zhiFuStarGong[0] || "—");
  const zhiShiDoor = String(pan?.zhiShi || zhiShiMenGong[0] || "—");
  const boardTag =
    String(pan?.options?.boardTag || r.modeLabel || opts.boardTag || "") ||
    [opts.qimenMode, opts.school].filter(Boolean).join(" · ");

  const dateRaw = String(p.date || r.dateStr || "");
  const timeRaw = String(p.time || r.timeStr || "");
  const solarRaw = String(r.realSunTime || pan?.realSunTime || "");
  const dateTitle = formatDisplayDate(dateRaw);
  const clockHm = formatDisplayHm(timeRaw);
  const solarHm = solarRaw ? formatDisplayHm(solarRaw) : "—";

  const pillars: PillarItem[] = (() => {
    const gz = object(panGz || r.ganzhi || selected.ganzhi);
    const rawGz = String(selected["干支"] || r.ganzhiStr || "");
    let y = "", m = "", d = "", t = "";
    const gzMatch = rawGz.match(
      /([甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥])年?\s*([甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥])月?\s*([甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥])日?\s*([甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥])时?/,
    );
    if (gzMatch) {
      [, y, m, d, t] = gzMatch;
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
        ganColor: GAN_COLOR_MAP[gan] || "var(--xy-text)",
        zhiColor: ZHI_COLOR_MAP[zhi] || "var(--xy-text-secondary)",
      };
    });
  })();

  const kongEntries = Object.entries(object(pan?.allKong ?? xunKong)).filter(([, value]) => literal(value));
  const kongStr =
    kongEntries.length > 0
      ? kongEntries.map(([k, v]) => `${k}-${literal(v)}`).join(" · ")
      : "空亡-—";

  const maVal =
    String(panYiMa?.yimaZhi || "") ||
    String(maXing["时马"] || maXing["時馬"] || maXing["日马"] || Object.values(maXing)[0] || "");

  const backendFacts = [
    ["排盤方式", selected["排盤方式"]],
    ["盤式", selected["盤式"]],
    ["局日", selected["局日"]],
    ["天乙", selected["天乙"]],
  ].filter(([, v]) => v !== null && v !== undefined && String(v) !== "") as Array<[string, unknown]>;

  return (
    <header
      className={`qimen-masthead${wuxingTint ? " is-wuxing" : ""}`}
      role="region"
      aria-label="奇门核心指标与表头"
    >
      <div className="qimen-masthead-main">
        {/* 左段：四柱（及刻家五柱）紧凑碑刻 */}
        <div className="qimen-pillars" aria-label="四柱干支">
          {pillars.map((pillar) => (
            <div key={pillar.key} className={`qimen-pillar${pillar.key === "day" || pillar.key === "time" ? " is-anchor" : ""}`}>
              <span className="qimen-pillar-lbl">{pillar.label}</span>
              <span className="qimen-pillar-gz">
                <span className="qimen-pillar-gan" style={wuxingTint ? { color: pillar.ganColor } : undefined}>
                  {pillar.gan}
                </span>
                <span className="qimen-pillar-zhi" style={wuxingTint ? { color: pillar.zhiColor } : undefined}>
                  {pillar.zhi}
                </span>
              </span>
            </div>
          ))}
        </div>

        <span className="qimen-masthead-sep" aria-hidden="true" />

        {/* 中段：局数印章 + 节气 + 值符值使 / 金函吉方 */}
        <div className="qimen-masthead-core">
          <div className="qimen-masthead-row">
            <span className="qimen-ju-seal">{juText}</span>
            {jieqiText ? <span className="qimen-jieqi-chip">{jieqiText}</span> : null}
            {pan?.isJinhan ? (
              <span className="qimen-duty-meta">
                喜神 {pan.jinhan?.xiShen || "—"} · 吉时 {pan.jinhan?.jiShi || "—"} · 大吉 {pan.jinhan?.daJiFang || "—"}
              </span>
            ) : (
              <span className="qimen-duty-meta">
                <span>值符 <strong>{zhiFuStar}</strong></span>
                <span className="qimen-dot" aria-hidden="true">·</span>
                <span>值使 <strong>{zhiShiDoor}</strong></span>
              </span>
            )}
            {boardTag ? (
              <span className="qimen-board-tag" title={boardTagTitle}>
                {boardTag}
              </span>
            ) : null}
          </div>
          <div className="qimen-masthead-sub">
            <span className="qimen-time-telemetry">
              {dateTitle} · 直接时间: {clockHm} · 真太阳时: {solarHm}
            </span>
            {!pan?.isJinhan && (
              <span className="qimen-kong-xun">
                <span>{pan?.allKong ? `四柱空亡 · ${kongStr}` : kongStr}</span>
                <span className="qimen-dot" aria-hidden="true">·</span>
                <span>
                  旬首-<strong className="qimen-xunshou-val">{xunShou}</strong>
                </span>
                {maVal ? (
                  <>
                    <span className="qimen-dot" aria-hidden="true">·</span>
                    <span>马星 <strong>{maVal}</strong></span>
                  </>
                ) : null}
              </span>
            )}
          </div>
        </div>
      </div>

      {backendFacts.length > 0 && (
        <div className="qimen-backend-facts" role="note" data-testid="qimen-backend-facts">
          {backendFacts.map(([label, value]) => (
            <span key={label}>{label}：{literal(value)}</span>
          ))}
        </div>
      )}
    </header>
  );
};
