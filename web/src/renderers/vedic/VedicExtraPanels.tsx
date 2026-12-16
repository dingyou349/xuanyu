import { Table as SharedTable } from "@/components/ui/table";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Input as ShadcnInput } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import React, { useEffect, useState } from "react";
import { IsoDateTimeField } from "../../components/time/IsoDateTimeField";
import { VedicInfoCard as InfoCard } from "./vedicChartShared";
import {
  IndiaShadTable,
  SCROLL_REGION_PROPS,
  TransitTable,
  Unavailable,
  gocharaVerdictLabel,
  lonLabel,
  planetLabel,
  signLabel,
  valueLabel,
  withinSignDegreeLabel,
} from "./vedicExtraPanelHelpers";
import { VedicAnnualDetailCards, VedicAnnualOverviewCard } from "./VedicAnnualDetailCards";
import {
  VedicArudhaPanel,
  VedicFriendshipPanel,
  VedicRemediesPanel,
} from "./VedicArudhaRemedyPanels";
import { VedicUpagrahaPanel, VedicYogaPanel } from "./VedicYogaUpagrahaPanels";
import {
  asRecord,
  asRecordArray,
  asString,
  type VedicFields,
  type VedicRecalculateHandler,
} from "./vedicTypes";

export {
  VedicArudhaPanel,
  VedicFriendshipPanel,
  VedicRemediesPanel,
  VedicUpagrahaPanel,
  VedicYogaPanel,
};

/* ── Gochara / 行运 ───────────────────────────────────────────────────── */

export function VedicTransitPanel({
  jyotish,
  chartParams,
  onRecalculate,
}: {
  jyotish: unknown;
  chartParams?: VedicFields;
  onRecalculate?: VedicRecalculateHandler;
}) {
  const root = asRecord(jyotish);
  const data = asRecord(root?.gochara);
  if (!data || data.available !== true) {
    return (
      <Unavailable>
        当前盘面暂未生成行运（Gochara）数据，请选择日期后重新推算。
      </Unavailable>
    );
  }
  const saturn = asRecord(data.saturnAfflictions);
  const sadeSati = asRecord(saturn?.sadeSati);
  const kantaka = asRecord(saturn?.kantaka);
  const ashtamaSani = asRecord(saturn?.ashtamaSani);
  const reference = asRecord(data.reference);
  const date = String(chartParams?.transitDate || data.transitDate || "").replace(/\//g, "-");
  const link = asRecord(data.dashaLink);
  const linkTransit = (raw: unknown) => {
    const row = asRecord(raw);
    return row ? `（从月第 ${valueLabel(row.house)} 宫 · ${gocharaVerdictLabel(row, "暂无数据")}）` : "";
  };
  return (
    <div className="xuanyu-india-stack">
      <InfoCard title={`Gochara 行运 · ${valueLabel(data.transitDate)}`}>
        <div className="xuanyu-india-transit-row">
          <span>过运日期</span>
          <IsoDateTimeField
            label="过运日期"
            date={date}
            zone={asString(chartParams?.zone)}
            showTime={false}
            showStep={false}
            onChange={(next) => onRecalculate?.({ transitDate: next.date })}
          />
          {Boolean(chartParams?.transitDate) ? (
            <ShadcnButton type="button" variant="outline" size="sm" onClick={() => onRecalculate?.({ transitDate: null })}>
              回今日
            </ShadcnButton>
          ) : (
            <small>默认今日</small>
          )}
        </div>
        <p className="xuanyu-india-card-note">选择日期后重算行运与大运联动。</p>
        <div className="xuanyu-india-row-pills">
          <span className="xuanyu-india-stat-pill">月宿 {valueLabel(reference?.moonNak)}</span>
          <span className="xuanyu-india-stat-pill">月座 {signLabel(reference?.moonSign)}</span>
          <span className="xuanyu-india-stat-pill">命宫 {signLabel(reference?.lagnaSign)}</span>
        </div>
      </InfoCard>
      {saturn ? (
        <InfoCard title="土星特殊行运 · Sade Sati / Kantaka / Ashtama">
          {saturn.available === false ? (
            <Unavailable>缺少本命月亮或行运星座位置，暂无法推算土星行运。</Unavailable>
          ) : (
            <>
              <div className="xuanyu-india-row-pills">
                <span className="xuanyu-india-stat-pill">
                  Sade Sati {sadeSati?.active ? `活跃 · ${valueLabel(sadeSati.phaseLabel)}` : "未触发"}
                </span>
                <span className="xuanyu-india-stat-pill">Kantaka {kantaka?.active ? "活跃" : "未触发"}</span>
                <span className="xuanyu-india-stat-pill">Ashtama {ashtamaSani?.active ? "活跃" : "未触发"}</span>
              </div>
              <div className="xuanyu-info-row">
                <span>土星过运</span>
                <strong>{signLabel(saturn.saturnSignLabel ?? saturn.saturnSign)} · 从月第 {valueLabel(saturn.saturnHouseFromMoon)} 宫</strong>
              </div>
              <p className="xuanyu-india-card-note">{valueLabel(saturn.disclaimer ?? saturn.sourceLabel)}</p>
            </>
          )}
        </InfoCard>
      ) : null}
      <InfoCard title="从月亮起 · 行运吉凶">
        <TransitTable rows={asRecordArray(data.fromMoon)} caption="从月亮" />
      </InfoCard>
      <InfoCard title="从命宫起 · 行运吉凶">
        <TransitTable rows={asRecordArray(data.fromLagna)} caption="从命宫" />
      </InfoCard>
      <InfoCard title="从太阳起 · 行运吉凶">
        <TransitTable rows={asRecordArray(data.fromSun)} caption="从太阳" />
      </InfoCard>
      {link && Boolean(link.mahaLord) && (
        <InfoCard title={`过运 × 大运联动 · ${valueLabel(link.systemLabel ?? "Vimshottari")}`}>
          <div className="xuanyu-info-row">
            <span>过运日 {valueLabel(link.atDate)} · 大运主</span>
            <strong>{valueLabel(link.mahaLord)}{linkTransit(link.transitFromMoon)}</strong>
          </div>
          {Boolean(link.antarLord) && (
            <div className="xuanyu-info-row">
              <span>中运主</span>
              <strong>{valueLabel(link.antarLord)}{linkTransit(link.antarTransitFromMoon)}</strong>
            </div>
          )}
          {Boolean(link.note) && <p className="xuanyu-india-card-note">{valueLabel(link.note)}</p>}
        </InfoCard>
      )}
      <VedicSarvatobhadraPanel data={root?.sarvatobhadra} />
    </div>
  );
}

function VedicSarvatobhadraPanel({ data: rawData }: { data: unknown }) {
  const data = asRecord(rawData);
  const layout = asRecord(data?.layout);
  const rows = asRecordArray(layout?.rows);
  const transits = asRecordArray(data?.transits);
  const natalRefs = asRecord(data?.natalRefs);
  if (data?.available !== true || !rows.length) return <Unavailable>本次排盘未返回全吉盘。</Unavailable>;
  const names: Record<string, string> = {
    Sun: "日", Moon: "月", Mars: "火", Mercury: "水", Jupiter: "木",
    Venus: "金", Saturn: "土", "North Node": "罗", "South Node": "计",
  };
  const label = (nak: unknown) => {
    const found = rows.find((row) => row.nak28 === nak);
    return valueLabel(found?.labelCn ?? nak);
  };
  const placeholder = layout?.source !== "classical";
  return (
    <InfoCard title={`Sarvatobhadra 全吉盘 · ${valueLabel(data.transitDate)}`}>
      <p className="xuanyu-india-card-note" data-testid="sbc-layout-note">
        {placeholder ? "环序占位 · 非经典格位；Vedha 冲照暂不判断。" : "经典格位 · 按盘面实际冲照显示。"}
      </p>
      <div
        style={{ display: "grid", gridTemplateColumns: "repeat(9,minmax(0,1fr))", gridTemplateRows: "repeat(9,minmax(32px,1fr))", aspectRatio: "1" }}
        aria-label="全吉盘二十八宿"
      >
        {rows.map((row) => {
          const col = Number(row.col ?? 0);
          const gridRow = Number(row.row ?? 0);
          const nak28 = row.nak28;
          return (
            <div
              key={String(row.ringIndex ?? nak28 ?? "")}
              data-testid={`sbc-nak28-${String(nak28 ?? "")}`}
              title={`${String(row.sanskrit ?? "")} · 第${String(nak28 ?? "")}宿`}
              style={{
                gridColumn: col + 1,
                gridRow: gridRow + 1,
                border: "1px solid var(--xy-border)",
                textAlign: "center",
                fontSize: 12,
                background: nak28 === natalRefs?.moon || nak28 === natalRefs?.lagna ? "var(--xy-surface-raised)" : undefined,
              }}
            >
              <strong>{String(row.labelCn ?? "")}</strong>
              <small style={{ display: "block" }}>{String(nak28 ?? "")}</small>
              {transits
                .filter((transit) => transit.nak28 === nak28)
                .map((transit) => {
                  const planet = String(transit.planet ?? "");
                  return (
                    <span key={planet} data-testid={`sbc-transit-${planet}`} title={planet}>
                      {names[planet] ?? planet}
                    </span>
                  );
                })}
            </div>
          );
        })}
        <div style={{ gridColumn: "2 / 9", gridRow: "2 / 9", display: "grid", placeContent: "center", textAlign: "center", padding: 8 }}>
          <strong>全吉盘</strong>
          <span>本命月宿 {label(natalRefs?.moon)} · 升宿 {label(natalRefs?.lagna)}</span>
          <small>{placeholder ? "二十八宿过运叠加" : `冲照命中 ${Array.isArray(data.hits) ? data.hits.length : 0}`}</small>
        </div>
      </div>
    </InfoCard>
  );
}

/* ── 年度 Tajaka ──────────────────────────────────────────────────────── */

export function VedicAnnualPanel({
  jyotish,
  chartParams,
  onRecalculate,
}: {
  jyotish: unknown;
  chartParams?: VedicFields;
  onRecalculate?: VedicRecalculateHandler;
}) {
  const root = asRecord(jyotish);
  const data = asRecord(root?.tajaka);
  const error = root?.tajakaError;
  const selectedYear = chartParams?.tajakaYear ?? data?.tajakaYear ?? new Date().getFullYear();
  const selectedType = chartParams?.annualChartType ?? data?.annualType ?? "varsha";
  const [year, setYear] = useState(String(selectedYear));
  useEffect(() => {
    setYear(String(selectedYear));
  }, [selectedYear]);
  const parsedYear = Number(year);
  const validYear = Number.isInteger(parsedYear) && parsedYear >= 1 && parsedYear <= 4999;
  const controls = (
    <InfoCard title="年度盘设置">
      <RadioGroup<string>
        aria-label="年盘口径"
        className="xuanyu-india-annual-options"
        value={selectedType === "tithi" ? "tithi" : "varsha"}
        onValueChange={(value) => onRecalculate?.({ annualChartType: value, ...(validYear ? { tajakaYear: parsedYear } : {}) })}
      >
        <RadioGroupItem variant="segment" nativeButton render={<button type="button" />} value="varsha" className={`xuanyu-india-split-button${selectedType !== "tithi" ? " is-active" : ""}`}>
          太阳返照 Varṣa
        </RadioGroupItem>
        <RadioGroupItem variant="segment" nativeButton render={<button type="button" />} value="tithi" className={`xuanyu-india-split-button${selectedType === "tithi" ? " is-active" : ""}`}>
          阴历返照 Tithi Praveśa
        </RadioGroupItem>
      </RadioGroup>
      <div className="xuanyu-india-annual-year">
        <label>
          年度盘年份{" "}
          <ShadcnInput
            aria-label="年度盘年份"
            type="number"
            min={1}
            max={4999}
            value={year}
            onChange={(event) => setYear(event.target.value)}
            onKeyDown={(event) => {
              if (event.nativeEvent.isComposing || event.keyCode === 229) return;
              if (event.key === "Enter" && validYear) onRecalculate?.({ tajakaYear: parsedYear });
            }}
          />
        </label>
        <ShadcnButton unstyled type="button" className="xuanyu-india-split-button" disabled={!validYear} onClick={() => onRecalculate?.({ tajakaYear: parsedYear })}>
          计算年度盘
        </ShadcnButton>
        <ShadcnButton
          unstyled
          type="button"
          className="xuanyu-india-split-button"
          onClick={() => {
            const current = new Date().getFullYear();
            setYear(String(current));
            onRecalculate?.({ tajakaYear: current });
          }}
        >
          当年
        </ShadcnButton>
      </div>
    </InfoCard>
  );
  if (!data || data.available === false) {
    return (
      <div className="xuanyu-india-stack">
        {controls}
        <Unavailable>{valueLabel(error || "当前盘面暂未生成年度（Tajaka）数据。")}</Unavailable>
      </div>
    );
  }
  return (
    <div className="xuanyu-india-stack">
      {controls}
      <VedicAnnualOverviewCard data={data} />
      <VedicAnnualDetailCards data={data} />
    </div>
  );
}

/* ── 纳迪 ─────────────────────────────────────────────────────────────── */

export function VedicNadiPanel({ jyotish }: { jyotish: unknown }) {
  const data = asRecord(asRecord(jyotish)?.nadi);
  if (!data || data.available !== true) {
    return <Unavailable>{valueLabel(data?.reason || "当前盘面暂未生成纳迪（Nadi）数据。")}</Unavailable>;
  }
  const rows = asRecordArray(data.d150);
  const bhriguBindu = asRecord(data.bhriguBindu);
  const bhriguNak = asRecord(bhriguBindu?.nakshatra);
  const combinations = asRecordArray(data.combinations);
  const exchanges = asRecordArray(data.exchanges);
  const jupiterProgression = asRecord(data.jupiterProgression);
  const jupiterSegments = Array.isArray(jupiterProgression?.segments) ? asRecordArray(jupiterProgression.segments) : null;
  const karakas = Array.isArray(data.karakas) ? asRecordArray(data.karakas) : null;
  return (
    <div className="xuanyu-india-stack">
      <InfoCard title="Bhrigu Bindu · 业力焦点">
        <div className="xuanyu-india-row-pills">
          <span className="xuanyu-india-stat-pill">{lonLabel(bhriguBindu?.lon)}</span>
          <span className="xuanyu-india-stat-pill">{signLabel(bhriguBindu?.sign)}</span>
          <span className="xuanyu-india-stat-pill">宿 {valueLabel(bhriguNak?.name ?? bhriguBindu?.nakshatra)}</span>
        </div>
        {Boolean(data.note) && <p className="xuanyu-india-card-note">{valueLabel(data.note)}</p>}
      </InfoCard>
      <InfoCard title="D150 Nadi Amsa · 纳地盘">
        {rows.length ? (
          <IndiaShadTable headers={["行星", "Nadi 号", "星座", "宫内度", "区间", "专名"]}>
            {rows.map((row) => (
              <tr key={String(row.planet ?? "")}>
                <td><strong>{planetLabel(row.planet)}</strong></td>
                <td>{valueLabel(row.nadiamsa)}</td>
                <td>{signLabel(row.sign)}</td>
                <td>{typeof row.withinSignDeg === "number" ? `${row.withinSignDeg.toFixed(3)}°` : "—"}</td>
                <td>{withinSignDegreeLabel(row.startLon)} ~ {withinSignDegreeLabel(row.endLon)}</td>
                <td>{row.name ? valueLabel(row.name) : "暂无数据"}</td>
              </tr>
            ))}
          </IndiaShadTable>
        ) : (
          <Unavailable>未返回 D150 纳地盘。</Unavailable>
        )}
        {data.d150Note ? <p className="xuanyu-india-card-note">{valueLabel(data.d150Note)}</p> : null}
      </InfoCard>
      <InfoCard title="同座组合 · 互换">
        {combinations.length ? (
          <ul>
            {combinations.map((row) => (
              <li key={String(row.sign ?? "")}>
                {signLabel(row.sign)}：{Array.isArray(row.planets) ? row.planets.map(planetLabel).join("、") : "—"}
              </li>
            ))}
          </ul>
        ) : (
          <Unavailable>无同座组合。</Unavailable>
        )}
        {exchanges.length ? (
          <ul>
            {exchanges.map((row, index) => (
              <li key={index}>
                {planetLabel(row.a)} ⇄ {planetLabel(row.b)}（{signLabel(row.aSign)} / {signLabel(row.bSign)}）
              </li>
            ))}
          </ul>
        ) : null}
        {Boolean(data.combinationNote) && <p className="xuanyu-india-card-note">{valueLabel(data.combinationNote)}</p>}
      </InfoCard>
      {jupiterSegments && (
        <InfoCard title="木星推进时间轴 · Bhrigu 应期">
          <div className="xuanyu-india-data-list">
            {jupiterSegments.map((segment, index) => (
              <div className="xuanyu-india-reference-row" key={`${String(segment.index ?? "")}-${index}`}>
                <strong>{signLabel(segment.signLabel ?? segment.sign)}</strong>
                <span className="xuanyu-india-reference-value">
                  <strong>{valueLabel(segment.startAge)}–{valueLabel(segment.endAge)} 岁</strong>
                  <small>
                    <span>{segment.startDate && segment.endDate ? `${String(segment.startDate)} ~ ${String(segment.endDate)}` : "—"}</span> ·{" "}
                    {Array.isArray(segment.natalPlanets) && segment.natalPlanets.length
                      ? segment.natalPlanets.map(planetLabel).join("、")
                      : "—"}
                  </small>
                </span>
              </div>
            ))}
          </div>
          {Boolean(jupiterProgression?.ruleLabel) && <p className="xuanyu-india-card-note">{valueLabel(jupiterProgression?.ruleLabel)}</p>}
        </InfoCard>
      )}
      {karakas && (
        <InfoCard title="Nadi Karaka 体系">
          <SharedTable density="compact" containerProps={SCROLL_REGION_PROPS} className="xuanyu-india-shad-table">
            <thead><tr><th>星曜</th><th>象征</th></tr></thead>
            <tbody>
              {karakas.map((row, index) => (
                <tr key={`${String(row.planet ?? "")}-${index}`}>
                  <td>{valueLabel(row.label ?? row.planet)}{row.primary ? " · 首要" : ""}</td>
                  <td>{Array.isArray(row.significations) ? row.significations.map(String).join(" · ") : "—"}</td>
                </tr>
              ))}
            </tbody>
          </SharedTable>
        </InfoCard>
      )}
    </div>
  );
}
