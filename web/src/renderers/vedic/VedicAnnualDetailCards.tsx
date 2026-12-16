import React from "react";
import { VedicInfoCard as InfoCard } from "./vedicChartShared";
import {
  IndiaShadTable,
  TAJAKA_YEAR_LORD_VIA,
  fixedLabel,
  isObject,
  planetLabel,
  signDegreeLabel,
  signLabel,
  valueLabel,
} from "./vedicExtraPanelHelpers";
import { asRecord, asRecordArray, type VedicRecord } from "./vedicTypes";

export function VedicAnnualOverviewCard({ data }: { data: VedicRecord }) {
  const yearLordObj = asRecord(data.yearLord);
  const muntha = asRecord(data.muntha);
  const yogasObj = asRecord(data.yogas);
  const yogaCatalog = Array.isArray(yogasObj?.catalog) ? asRecordArray(yogasObj.catalog) : null;

  return (
    <InfoCard title="年度 Tajaka · Varshaphala">
      <div className="xuanyu-india-row-pills">
        <span className="xuanyu-india-stat-pill">年序 {valueLabel(data.tajakaYear)}</span>
        <span className="xuanyu-india-stat-pill">年型 {valueLabel(data.annualType)}</span>
        <span className="xuanyu-india-stat-pill">年主 {planetLabel(yearLordObj?.planet ?? data.yearLord)}</span>
        <span className="xuanyu-india-stat-pill">年盘上升 {signLabel(data.annualLagnaSign)}</span>
      </div>
      <div className="xuanyu-info-row">
        <span>年龄 / 年盘昼生</span>
        <strong>
          {valueLabel(data.ageCompleted)} / {data.dayBirth === true ? "昼生" : data.dayBirth === false ? "夜生" : "暂无数据"}
        </strong>
      </div>
      {muntha ? (
        <div className="xuanyu-info-row">
          <span>Muntha</span>
          <strong>
            {signLabel(muntha.sign)} · 主 {planetLabel(muntha.lord)} · 距本命上升第 {valueLabel(muntha.houseFromNatalLagna)} 宫 · 年盘第 {valueLabel(muntha.houseInAnnual)} 宫
          </strong>
        </div>
      ) : null}
      {Boolean(data.praveshMoment) ? (
        <div className="xuanyu-info-row"><span>入年时刻</span><strong>{valueLabel(data.praveshMoment)}</strong></div>
      ) : null}
      {Boolean(data.annualTypeNote) && <p className="xuanyu-india-card-note">{valueLabel(data.annualTypeNote)}</p>}
      {yearLordObj && (
        <div className="xuanyu-info-row">
          <span>年主依据</span>
          <strong>
            {planetLabel(yearLordObj.planet)} · {TAJAKA_YEAR_LORD_VIA[String(yearLordObj.via ?? "")] ?? valueLabel(yearLordObj.via)} · 五分力 {fixedLabel(yearLordObj.panchaBala, 2)}
          </strong>
        </div>
      )}
      <div className="xuanyu-info-row">
        <span>Sahams / Yogas / Dasas</span>
        <strong>
          {isObject(data.sahams) ? Object.keys(data.sahams).length : "暂无数据"} /{" "}
          {isObject(data.yogas) ? Object.keys(data.yogas).length : "暂无数据"} /{" "}
          {isObject(data.dasas) ? Object.keys(data.dasas).length : "暂无数据"}
        </strong>
      </div>
      {yogaCatalog ? (
        <details>
          <summary>Tajaka 瑜伽目录（{yogaCatalog.length}）</summary>
          <ul>
            {yogaCatalog.map((row) => (
              <li key={String(row.key ?? "")}>
                <strong>{valueLabel(row.label)}</strong>：{valueLabel(row.note)}
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </InfoCard>
  );
}

export function VedicAnnualDetailCards({ data }: { data: VedicRecord }) {
  const yogas = asRecord(data.yogas) ?? {};
  const pairwise = Array.isArray(yogas.pairwise) ? asRecordArray(yogas.pairwise) : null;
  const position = asRecord(yogas.position) ?? {};
  const higher = asRecord(yogas.higher) ?? {};
  const sahams = isObject(data.sahams) ? Object.entries(data.sahams) : [];
  const harsha = isObject(data.harshaBala) ? Object.entries(data.harshaBala) : [];
  const pancha = isObject(data.panchaVargeeyaBala) ? Object.entries(data.panchaVargeeyaBala) : [];
  const tripataki = asRecord(data.tripatakiNak) ?? {};
  const dasas = asRecord(data.dasas) ?? {};
  const mudda = asRecord(dasas.mudda);
  const annualYogini = asRecord(dasas.annualYogini);
  const patyayini = asRecord(dasas.patyayini);

  return (
    <>
      {pairwise && (
        <InfoCard title="年度两曜相位 · Tajaka Yogas">
          <div className="xuanyu-india-data-list">
            {pairwise.map((pair) => (
              <div
                className="xuanyu-india-reference-row"
                key={`${String(pair.a ?? "")}-${String(pair.b ?? "")}`}
                data-testid={`tajaka-pair-${String(pair.a ?? "")}-${String(pair.b ?? "")}`}
              >
                <strong>{planetLabel(pair.a)} – {planetLabel(pair.b)}</strong>
                <span className="xuanyu-india-reference-value">
                  <strong>{valueLabel(pair.aspect)}</strong>
                  <small>
                    {pair.applying === true ? "趋近" : pair.applying === false ? "背离" : "方向待定"} ·{" "}
                    {pair.withinOrb === true ? "容许度内" : pair.withinOrb === false ? "未入容许度" : "容许度待定"} ·{" "}
                    {valueLabel(pair.type)}
                  </small>
                </span>
              </div>
            ))}
          </div>
          <p className="xuanyu-india-card-note">趋近与背离按年盘实际逆行状态判定。</p>
        </InfoCard>
      )}
      {(typeof position.ishkavala === "boolean" ||
        typeof position.induvara === "boolean" ||
        ["nakta", "yamaya", "kamboola"].some((key) => Array.isArray(higher[key]) && (higher[key] as unknown[]).length > 0)) && (
        <InfoCard title="年度格局 · Tajaka Yogas">
          <IndiaShadTable headers={["格局", "结果"]}>
            {typeof position.ishkavala === "boolean" && <tr><td>Ishkavala</td><td>财福格 · {position.ishkavala ? "成立" : "未成立"}</td></tr>}
            {typeof position.induvara === "boolean" && <tr><td>Induvara</td><td>失意格 · {position.induvara ? "成立" : "未成立"}</td></tr>}
            {(["nakta", "yamaya"] as const).flatMap((key) =>
              asRecordArray(higher[key]).map((row, index) => (
                <tr key={`${key}-${index}`}>
                  <td>{key === "nakta" ? "Nakta 传光" : "Yamaya 集光"}</td>
                  <td>{planetLabel(row.a)}–{planetLabel(row.b)} · 经 {planetLabel(row.via)} 居间助成</td>
                </tr>
              )),
            )}
            {asRecordArray(higher.kamboola).map((row, index) => (
              <tr key={`kamboola-${index}`}>
                <td>Kamboola 月助</td>
                <td>{Array.isArray(row.pair) ? row.pair.map(planetLabel).join("–") : "暂无数据"} · 月与 {planetLabel(row.moonWith)} 成 Ithasala</td>
              </tr>
            ))}
          </IndiaShadTable>
        </InfoCard>
      )}
      {sahams.length > 0 && (
        <InfoCard title={`Sahams 敏感点（${sahams.length}）`}>
          <IndiaShadTable headers={["敏感点", "位置"]}>
            {sahams.map(([key, entry]) => {
              const row = asRecord(entry) ?? {};
              return <tr key={key}><td>{valueLabel(row.label ?? key)}</td><td>{signDegreeLabel(row.sign, row.signLon)}</td></tr>;
            })}
          </IndiaShadTable>
        </InfoCard>
      )}
      {harsha.length > 0 && (
        <InfoCard title="Harsha Bala · 年盘喜悦力（满 20）">
          <IndiaShadTable headers={["星曜", "总分", "来源"]}>
            {harsha.map(([planet, entry]) => {
              const row = asRecord(entry) ?? {};
              return (
                <tr key={planet}>
                  <td>{planetLabel(planet)}</td>
                  <td>{fixedLabel(row.total, 1)}</td>
                  <td>{Array.isArray(row.sources) ? row.sources.map((source: unknown) => fixedLabel(source, 0)).join(" / ") : "—"}</td>
                </tr>
              );
            })}
          </IndiaShadTable>
        </InfoCard>
      )}
      {pancha.length > 0 && (
        <InfoCard title="Pancha-Vargeeya Bala · 五分量力">
          <IndiaShadTable autoScroll headers={["星曜", "总分", "界", "旺", "宫", "旬", "九"]}>
            {pancha.map(([planet, entry]) => {
              const row = asRecord(entry) ?? {};
              return (
                <tr key={planet}>
                  <td>{planetLabel(planet)}</td>
                  <td>{fixedLabel(row.total, 2)}</td>
                  {["hadda", "uchcha", "kshetra", "drekkana", "navamsa"].map((key) => <td key={key}>{fixedLabel(row[key], 1)}</td>)}
                </tr>
              );
            })}
          </IndiaShadTable>
        </InfoCard>
      )}
      {tripataki.available === true && Array.isArray(tripataki.rows) && (
        <InfoCard title={`Tripataki 宿距三旗 · 年盘月宿 ${valueLabel(tripataki.baseNakIndex)}. ${valueLabel(tripataki.baseNak)}`}>
          <IndiaShadTable autoScroll headers={["星曜", "所在宿", "宿距", "旗", "Tārā", "断"]}>
            {asRecordArray(tripataki.rows).map((row, index) => (
              <tr key={`${String(row.planet ?? "")}-${index}`}>
                <td>{planetLabel(row.planet)}</td>
                <td>{valueLabel(row.transitNakIndex)}. <span>{valueLabel(row.transitNak)}</span></td>
                <td>{valueLabel(row.distance)}</td>
                <td>{({ 1: "内旗", 2: "中旗", 3: "外旗" } as Record<number, string>)[Number(row.flag)] ?? valueLabel(row.flag)}</td>
                <td>{valueLabel(row.taraLabel)}</td>
                <td>{valueLabel(row.verdict)}</td>
              </tr>
            ))}
          </IndiaShadTable>
          {Boolean(tripataki.note) && <p className="xuanyu-india-card-note">{valueLabel(tripataki.note)}</p>}
        </InfoCard>
      )}
      {Array.isArray(mudda?.sequence) && (
        <InfoCard title="Mudda 年运">
          <IndiaShadTable headers={["运主", "天数", "出生余额"]}>
            {asRecordArray(mudda.sequence).map((row, i) => (
              <tr key={`${String(row.key ?? "")}-${i}`}>
                <td>{planetLabel(row.key)}</td>
                <td>{valueLabel(row.days)}</td>
                <td>{row.balance == null ? "—" : valueLabel(row.balance)}</td>
              </tr>
            ))}
          </IndiaShadTable>
        </InfoCard>
      )}
      {Array.isArray(annualYogini?.sequence) && (
        <InfoCard title="Yoginī 年运">
          <p className="xuanyu-india-card-note">起 {valueLabel(annualYogini.startYogini)} · 年基 {valueLabel(annualYogini.yearBasisDays)} 日</p>
          <IndiaShadTable headers={["Yoginī", "运主", "天数", "余额"]}>
            {asRecordArray(annualYogini.sequence).map((row, i) => (
              <tr key={`${String(row.yogini ?? "")}-${i}`}>
                <td>{valueLabel(row.yogini)}</td>
                <td>{valueLabel(row.lordCN ?? row.lordKey)}</td>
                <td>{valueLabel(row.days)}</td>
                <td>{row.balance == null ? "—" : valueLabel(row.balance)}</td>
              </tr>
            ))}
          </IndiaShadTable>
        </InfoCard>
      )}
      {Array.isArray(patyayini?.order) && (
        <InfoCard title="Patyāyinī 年运">
          <IndiaShadTable headers={["运主", "天数", "Patyāṁśa"]}>
            {asRecordArray(patyayini.order).map((row, i) => (
              <tr key={`${String(row.ref ?? "")}-${i}`}>
                <td>{row.ref === "lagna" ? "年命" : planetLabel(row.ref)}</td>
                <td>{valueLabel(row.days)}</td>
                <td>{valueLabel(row.patyamsa)}</td>
              </tr>
            ))}
          </IndiaShadTable>
        </InfoCard>
      )}
    </>
  );
}
