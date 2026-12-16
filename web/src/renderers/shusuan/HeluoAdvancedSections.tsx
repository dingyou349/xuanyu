import { Button as ShadcnButton } from "@/components/ui/button";
import { Input as ShadcnInput } from "@/components/ui/input";
import { FieldSelect } from "../../components/shared";
import {
  heluoBoxStyle,
  heluoControlStyle,
  heluoGridStyle,
  heluoRecord,
  type HeluoResult,
} from "./heluoNativeModel";

export type HeluoTextLevel = "segment" | "year" | "month" | "day";

export interface HeluoAdvancedSectionsProps {
  sourceMode: "birth" | "manual";
  native: HeluoResult | null;
  busy: boolean;
  segmentIndex: number;
  yearIndex: number;
  month: number;
  day: number;
  inspectionDate: string;
  textLevel: HeluoTextLevel;
  onSegmentChange: (n: number) => void;
  onYearChange: (n: number) => void;
  onMonthChange: (n: number) => void;
  onDayChange: (n: number) => void;
  onInspectionDateChange: (value: string) => void;
  onTextLevelChange: (level: HeluoTextLevel) => void;
  onCopyExcerpt: () => void;
  onCopyFullSnapshot: () => void;
}

export function HeluoAdvancedSections({
  sourceMode,
  native,
  busy,
  segmentIndex,
  yearIndex,
  month,
  day,
  inspectionDate,
  textLevel,
  onSegmentChange,
  onYearChange,
  onMonthChange,
  onDayChange,
  onInspectionDateChange,
  onTextLevelChange,
  onCopyExcerpt,
  onCopyFullSnapshot,
}: HeluoAdvancedSectionsProps) {
  const all = native?.daYun.all || [];
  const chosenSegment = all[segmentIndex];
  const yearCount = typeof chosenSegment?.years === "number" ? chosenSegment.years : 9;
  const chosen = native?.selected;
  const text = native?.texts[textLevel];
  const original = text?.source || {};
  const yao = text?.yao || {};

  const hasAnalysis = native?.analysisStatus === "verified";
  const term = hasAnalysis ? native?.solarTerm : null;
  const jdg = hasAnalysis ? native?.judgement : null;
  const jf = heluoRecord(jdg?.judge);
  const xf = heluoRecord(jdg?.extras);
  const ge = heluoRecord(jdg?.mingGe);
  const shiji = heluoRecord(jdg?.shiJi);

  const choose = (
    label: string,
    value: string,
    onChange: (v: string) => void,
    options: Array<{ value: string; label: string }>,
  ) => <FieldSelect label={label} value={value} onChange={onChange} options={options} />;

  return (
    <>
      <section style={heluoBoxStyle} aria-label="动态大限流年月日">
        <strong>大限 → 流年 → 流月 → 流日</strong>
        <div style={heluoGridStyle}>
          {choose("十二大限", String(segmentIndex), (v) => onSegmentChange(Number(v)),
            Array.from({ length: 12 }, (_, i) => ({
              value: String(i),
              label: all[i]
                ? `${i < 6 ? "先天" : "后天"} · ${String(all[i].ageStart ?? "")}–${String(all[i].ageEnd ?? "")}岁 · ${String(all[i].gua ?? "")}`
                : `${i < 6 ? "先天" : "后天"} 第${(i % 6) + 1}限`,
            })))}
          {choose("流年", String(yearIndex), (v) => onYearChange(Number(v)),
            Array.from({ length: yearCount }, (_, i) => ({
              value: String(i),
              label: chosenSegment
                ? `${Number(chosenSegment.ageStart ?? 0) + i}虚岁 · ${Number(chosenSegment.yearStart ?? 0) + i}年`
                : `第${i + 1}年`,
            })))}
          {choose("流月", String(month), (v) => onMonthChange(Number(v)),
            Array.from({ length: 12 }, (_, i) => ({
              value: String(i + 1),
              label: `${i + 1}月${chosen?.months[i] ? ` · ${String(chosen.months[i].gua ?? "")}` : ""}`,
            })))}
          {choose("流日", String(day), (v) => onDayChange(Number(v)),
            Array.from({ length: 30 }, (_, i) => ({
              value: String(i + 1),
              label: `第${i + 1}日${chosen?.days[i] ? ` · ${String(chosen.days[i].gua ?? "")}` : ""}`,
            })))}
        </div>
        <p role="note">河洛流日固定为五卦各六日，共30个拟制流日；这里的第1–30日不是现实农历月份日期，也不代表已经完成29/30天的日期映射。</p>
        {native && chosen && (
          <div className="xuanyu-kinastro-meta-grid">
            <div><span>先天卦</span><strong>{native.reading.xian?.name}</strong></div>
            <div><span>后天卦</span><strong>{native.reading.hou?.name}</strong></div>
            <div><span>天数 / 地数</span><strong>{String(native.reading.tian ?? "")} / {String(native.reading.di ?? "")}</strong></div>
            <div><span>当前大限</span><strong>{String(chosen.segment.gua ?? "")}</strong></div>
            <div><span>当前流年</span><strong>{String(chosen.year.gua ?? "")} · {String(chosen.year.year ?? "")}年</strong></div>
            <div><span>当前流月</span><strong>{String(chosen.month.gua ?? "")}</strong></div>
            <div><span>当前流日</span><strong>{String(chosen.day.gua ?? "")} · 第{day}日</strong></div>
          </div>
        )}
        {!native && !busy && <p role="status">尚无本次参数对应的选运结果。</p>}
      </section>

      {sourceMode === "birth" && (
        <section style={heluoBoxStyle} aria-label="独立真实农历日期查询">
          <h3>公历与真实农历 · 独立日历</h3>
          <label style={heluoControlStyle}>
            <span>查询公历日期</span>
            <ShadcnInput
              unstyled
              aria-label="查询公历日期"
              className="xy-input"
              type="date"
              value={inspectionDate}
              onChange={(e) => onInspectionDateChange(e.target.value)}
            />
          </label>
          <p>本查询只显示源农历历法的日期、闰月和大小月，不会自动修改河洛的十二地支流月或30个拟制流日卦。</p>
          {native?.lunarInspection && (
            <div aria-label="农历日期校核" className="xuanyu-kinastro-meta-grid">
              <div><span>公历</span><strong>{native.lunarInspection.gregorianDate}</strong></div>
              <div><span>农历年</span><strong>{native.lunarInspection.lunarYearText}</strong></div>
              <div><span>农历月</span><strong>{native.lunarInspection.lunarMonthText}</strong></div>
              <div><span>农历日</span><strong>{native.lunarInspection.lunarDayText}（第{native.lunarInspection.lunarDay}日）</strong></div>
              <div><span>大小月</span><strong>{native.lunarInspection.isSmallMonth ? "小月（29日）" : "大月（30日）"}</strong></div>
              <div><span>闰月</span><strong>{native.lunarInspection.isLeap ? "是" : "否"}</strong></div>
            </div>
          )}
          {!native?.lunarInspection && <p role="status">暂未生成此日期对应的农历数据。</p>}
        </section>
      )}

      {hasAnalysis && term && jdg && (
        <section style={heluoBoxStyle} aria-label="节气化工与河洛命运判断">
          <h3>出生节气 · 化工 · 河洛命运判断</h3>
          <div className="xuanyu-kinastro-meta-grid">
            <div><span>当前节气</span><strong>{term.term}</strong></div>
            <div><span>三候</span><strong>{term.houLabel}</strong></div>
            <div><span>四立前土用</span><strong>{term.tuyong ? "是" : "否"}</strong></div>
            <div><span>化工</span><strong>{term.hg.join("、") || "无"}</strong></div>
            <div><span>反化工</span><strong>{term.fh.join("、") || "无"}</strong></div>
            <div><span>命格</span><strong>{String(ge.jiGe || ge.xiongGe || "未命名")}</strong></div>
            <div><span>命局季节</span><strong>{String(xf.season || "—")}</strong></div>
            <div><span>数理</span><strong>{String(heluoRecord(jdg.classify).primary || "—")}</strong></div>
          </div>
          <p><strong>年纳音居本位：</strong>{((xf.benWei as string[]) || []).join("、") || "未命中"}</p>
          <p><strong>简断：</strong>{String(xf.jianDuan || "")}</p>
          <p><strong>顺反数：</strong>{String(heluoRecord(jdg.shun).label || "")}</p>
          <p>
            <strong>元气：</strong>
            {String(heluoRecord(heluoRecord(jf.yuan).tian).gua || "—")}（{heluoRecord(heluoRecord(jf.yuan).tian).present ? "得" : "未得"}）、
            {String(heluoRecord(heluoRecord(jf.yuan).di).gua || "—")}（{heluoRecord(heluoRecord(jf.yuan).di).present ? "得" : "未得"}）
          </p>
          <p>
            <strong>实际应化：</strong>{(heluoRecord(jf.huagong).present as string[] || []).join("、") || "无"}
            <strong>；反化：</strong>{(heluoRecord(jf.fanhua).present as string[] || []).join("、") || "无"}
          </p>
          <p><strong>吉格命中 {String(ge.jiCount ?? 0)}：</strong>{(ge.jiHit as string[] || []).join("、") || "无"}</p>
          <p><strong>凶格命中 {String(ge.xiongCount ?? 0)}：</strong>{(ge.xiongHit as string[] || []).join("、") || "无"}</p>
          <details>
            <summary>十吉判据 · {String(shiji.hitCount ?? 0)}项命中</summary>
            <ul>
              {((shiji.items as Array<{ name: string; ok: boolean }>) || []).map((item, i) => (
                <li key={i}>{item.name}：{item.ok ? "符合" : "未符合"}</li>
              ))}
            </ul>
          </details>
          <details>
            <summary>大限命运片段</summary>
            {((jdg.segments as Array<Record<string, unknown>>) || []).map((part, i) => (
              <div key={i}>
                <strong>第{i + 1}段：</strong>
                {((heluoRecord(part.energy).tags as string[]) || []).join("、") || "未命中"}
                {((part.liShu as Array<{ text: string }>) || []).map((x, j) => <span key={j}> · {x.text}</span>)}
              </div>
            ))}
          </details>
        </section>
      )}

      {native?.analysisStatus && native.analysisStatus !== "verified" && (
        <p role="note">
          节气化工及命运判断尚不在可信计算范围内：
          {native.analysisStatus === "unsupported_nonstandard_zone"
            ? "原始时区格式不是可核实的 UTC 数字偏移。"
            : native.analysisStatus === "unsupported_nonstandard_birth_date"
              ? "原始出生日期含非标准字符，请使用 YYYY-MM-DD。"
              : "当前出生年份超出已验收的 1801–2398 年节气范围。"}
          四柱和河洛选运仍按精确算法计算，不以月支近似冒充节气。
        </p>
      )}

      {sourceMode === "birth" && native?.originalFullSnapshot && native.analysisStatus === "verified" && (
        <section style={heluoBoxStyle} aria-label="河洛完整命运报告">
          <div style={{ display: "flex", alignItems: "center", gap: 12, justifyContent: "space-between", flexWrap: "wrap" }}>
            <strong>完整命运报告</strong>
            <ShadcnButton unstyled type="button" className="btn btn-secondary" onClick={onCopyFullSnapshot}>
              复制完整报告
            </ShadcnButton>
          </div>
          <p role="note">包含本命与先后天元堂爻辞、命运篇、起卦详情、十二大限、全生涯逐岁流年、断验。按标准排盘格式生成，与下方选定四级卦爻节录不同。</p>
          <details aria-label="完整报告正文">
            <summary>展开完整报告正文（含逐岁流年表）</summary>
            <pre style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", fontFamily: "inherit", fontSize: "0.84rem" }}>
              {native.originalFullSnapshot}
            </pre>
          </details>
        </section>
      )}

      {native && (
        <section style={heluoBoxStyle} aria-label="卦辞爻辞">
          <div style={heluoGridStyle}>
            {choose("条文层级", textLevel, (v) => onTextLevelChange(v as HeluoTextLevel), [
              { value: "segment", label: "大限" },
              { value: "year", label: "流年" },
              { value: "month", label: "流月" },
              { value: "day", label: "流日" },
            ])}
            <ShadcnButton unstyled type="button" className="btn btn-secondary" onClick={onCopyExcerpt}>
              复制选定四级卦爻节录
            </ShadcnButton>
          </div>
          <p role="note">本按钮仅复制当前大限、流年、流月、流日四级选定卦爻节录，不会以节录冒充完整报告；出生模式的完整报告请使用上方独立复制按钮。</p>
          <h3>{text?.gua} · 第{text?.pos}爻</h3>
          <p><strong>卦辞：</strong>{String(original.guaci || "")}</p>
          <p><strong>卦义：</strong>{String(original.meaning || "")}</p>
          <p><strong>总诀：</strong>{String(original.zongjue || "")}</p>
          <p><strong>爻辞：</strong>{String(yao.yaoci || "")}</p>
          <p><strong>爻象：</strong>{String(yao.shige || "")}</p>
          <p><strong>爻解：</strong>{String(yao.detail || "")}</p>
        </section>
      )}
    </>
  );
}
