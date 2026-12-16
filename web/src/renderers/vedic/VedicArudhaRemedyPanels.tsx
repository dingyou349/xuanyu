import React from "react";
import { Table as SharedTable } from "@/components/ui/table";
import { VedicInfoCard as InfoCard } from "./vedicChartShared";
import {
  IndiaShadTable,
  SCROLL_REGION_PROPS,
  Unavailable,
  isObject,
  planetLabel,
  signLabel,
  valueLabel,
} from "./vedicExtraPanelHelpers";
import { asRecord, asRecordArray } from "./vedicTypes";

/* ── Arudha / Jaimini 映象 ────────────────────────────────────────────── */

function ArgalaCell({ value }: { value: unknown }) {
  if (!isObject(value)) return <span>—</span>;
  const describe = (entries: unknown) =>
    Array.isArray(entries)
      ? asRecordArray(entries)
          .map(
            (row) =>
              `${valueLabel(row.dist)}宫 ${signLabel(row.sign)}${
                Array.isArray(row.planets) && row.planets.length
                  ? `（${row.planets.map(planetLabel).join("、")}）`
                  : ""
              }`,
          )
          .join("；")
      : "—";
  const argala = describe(value.argala);
  const virodha = describe(value.virodha);
  return (
    <span>
      <em>Argala</em> {argala}
      <br />
      <em>Virodha</em> {virodha}
      {typeof value.argalaCount === "number" && typeof value.virodhaCount === "number" && (
        <>
          <br />
          干涉 {value.argalaCount} / 反制 {value.virodhaCount}
        </>
      )}
    </span>
  );
}

export function VedicArudhaPanel({ jyotish }: { jyotish: unknown }) {
  const root = asRecord(jyotish);
  const data = asRecord(root?.arudha);
  const jaimini = asRecord(root?.jaimini);
  if (!data || data.available !== true) {
    return <Unavailable>当前盘面暂未生成映象（Arudha）数据。</Unavailable>;
  }
  const houses = asRecordArray(data.houseArudhas);
  const grahaPadasMap = asRecord(data.grahaPadas);
  const grahaPadas = grahaPadasMap ? Object.values(grahaPadasMap).filter(isObject) : [];
  const argalaMap = asRecord(data.argala);
  const charaKarakas = asRecordArray(jaimini?.charaKarakas);

  return (
    <div className="xuanyu-india-stack">
      <InfoCard title="Arudha Lagna / Upapada">
        <div className="xuanyu-india-row-pills">
          <span className="xuanyu-india-stat-pill">Lagna {signLabel(data.lagnaSign)}</span>
          <span className="xuanyu-india-stat-pill">AL {signLabel(data.arudhaLagna)}</span>
          <span className="xuanyu-india-stat-pill">UL {signLabel(data.upapadaLagna)}</span>
        </div>
        {houses.length ? (
          <>
            <div className="xuanyu-info-card-title">12 宫 Arudha Pada</div>
            <div className="xuanyu-india-pada-grid">
              {houses.map((row) => {
                const target = houses.find((candidate) => candidate.refSign === row.sign);
                return (
                  <div className="xuanyu-india-pada-cell" key={String(row.house ?? "")}>
                    <span>{valueLabel(row.label)}</span>
                    <strong>{signLabel(row.sign)}</strong>
                    <small>{target ? `第 ${String(target.house ?? "")} 宫` : "宫位暂无数据"}</small>
                  </div>
                );
              })}
            </div>
            {argalaMap && (
              <>
                <div className="xuanyu-info-card-title">12 宫 Argala · 干涉 / 反制</div>
                <div className="xuanyu-india-data-list">
                  {houses.map((row) => {
                    const entry = asRecord(argalaMap[String(row.house ?? "")]);
                    if (!entry) return null;
                    const verdict =
                      ({ argala: "干涉占优", virodha: "反制占优", equal: "势均" } as Record<string, string>)[
                        String(entry.netStronger ?? "")
                      ] || "暂无数据";
                    return (
                      <div className="xuanyu-india-reference-row" key={String(row.house ?? "")}>
                        <strong>第 {valueLabel(row.house)} 宫</strong>
                        <span className="xuanyu-india-reference-value">
                          <strong>{verdict}</strong>
                          <small>干涉 {valueLabel(entry.argalaCount)} / 反制 {valueLabel(entry.virodhaCount)}</small>
                        </span>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
            <details>
              <summary>查看宫位与干涉来源明细</summary>
              <SharedTable density="compact" containerProps={{ className: "xuanyu-india-table-scroll" }} className="xuanyu-india-shad-table">
                <thead>
                  <tr><th>宫</th><th>参考宫</th><th>Arudha</th><th>Argala / Virodha</th></tr>
                </thead>
                <tbody>
                  {houses.map((row) => (
                    <tr key={String(row.house ?? "")}>
                      <td><strong>{valueLabel(row.label)}</strong></td>
                      <td>{signLabel(row.refSign)}</td>
                      <td>{signLabel(row.sign)}</td>
                      <td><ArgalaCell value={argalaMap?.[String(row.house ?? "")]} /></td>
                    </tr>
                  ))}
                </tbody>
              </SharedTable>
            </details>
          </>
        ) : (
          <Unavailable>未返回十二宫 Arudha。</Unavailable>
        )}
      </InfoCard>
      <InfoCard title="Graha Pada · 行星映象">
        {grahaPadas.length ? (
          <IndiaShadTable headers={["行星", "所在星座", "Graha Pada"]}>
            {grahaPadas.map((row, idx) => (
              <tr key={String(row.planet ?? idx)}>
                <td><strong>{valueLabel(row.planet)}</strong></td>
                <td>{signLabel(row.refSign)}</td>
                <td>{signLabel(row.sign)}</td>
              </tr>
            ))}
          </IndiaShadTable>
        ) : (
          <Unavailable>未返回行星映象。</Unavailable>
        )}
      </InfoCard>
      <InfoCard title="Jaimini Chara Karaka">
        {Array.isArray(jaimini?.charaKarakas) ? (
          <IndiaShadTable headers={["Karaka", "行星", "星座", "Karaka 度数"]}>
            {charaKarakas.map((row) => (
              <tr key={`${String(row.karaka ?? "")}-${String(row.planet ?? "")}`}>
                <td><strong>{valueLabel(row.karakaLabel ?? row.karaka)}</strong></td>
                <td>{valueLabel(row.label ?? row.planet)}</td>
                <td>{signLabel(row.sign)}</td>
                <td>{typeof row.karakaDegree === "number" ? `${row.karakaDegree.toFixed(4)}°` : "—"}</td>
              </tr>
            ))}
          </IndiaShadTable>
        ) : (
          <Unavailable>未返回 Jaimini Chara Karaka 段。</Unavailable>
        )}
      </InfoCard>
    </div>
  );
}

/* ── 化解 ─────────────────────────────────────────────────────────────── */

export function VedicRemediesPanel({ jyotish }: { jyotish: unknown }) {
  const data = asRecord(asRecord(jyotish)?.remedies);
  if (!data) {
    return <Unavailable>当前盘面暂未生成化解建议（Remedies）数据。</Unavailable>;
  }
  const recommendations = asRecordArray(data.recommendations);
  const table = asRecordArray(data.table);
  return (
    <div className="xuanyu-india-stack">
      <InfoCard title="Remedies · 弱曜化解">
        {recommendations.length === 0 ? (
          <Unavailable>本命无落陷或燃烧星曜，未生成宝石/真言建议。</Unavailable>
        ) : (
          <div className="xuanyu-india-data-list">
            {recommendations.map((row, index) => (
              <div className="xuanyu-india-reference-row" key={`${String(row.planet ?? "")}-${index}`}>
                <strong>{valueLabel(row.planetCn ?? row.planet)}</strong>
                <span className="xuanyu-india-reference-value">
                  <strong>{[row.gem, row.metal, row.finger].filter(Boolean).map(String).join(" · ") || "暂无数据"}</strong>
                  <small>
                    {row.recommend ? "可佩戴" : row.caution ? "避免佩戴" : "—"} · {valueLabel(row.mantraCount)} 遍 · {valueLabel(row.day)}
                  </small>
                  {Boolean(row.note) && <small>{valueLabel(row.note)}</small>}
                </span>
              </div>
            ))}
          </div>
        )}
      </InfoCard>
      {table.length > 0 && (
        <InfoCard title="九曜化解全表 · 仅信息">
          <div className="xuanyu-india-data-list">
            {table.map((row, i) => (
              <div className="xuanyu-india-reference-row" key={`${String(row.planet ?? "")}-${i}`}>
                <strong>{valueLabel(row.planetCn ?? row.planet)}</strong>
                <span className="xuanyu-india-reference-value">
                  <strong>
                    <span>{valueLabel(row.gem)}</span>
                    {row.gemEn ? `（${String(row.gemEn)}）` : ""}
                    {row.finger ? ` · ${String(row.finger)}` : ""}
                  </strong>
                  <small>
                    {[
                      row.metal ? String(row.metal) : null,
                      row.day ? String(row.day) : null,
                      row.mantraCount != null ? `诵 ${String(row.mantraCount)}` : null,
                      Array.isArray(row.deity) && row.deity.length ? `守护 ${row.deity.map(String).join(" / ")}` : null,
                      row.grain ? `谷 ${String(row.grain)}` : null,
                      row.goodDeed ? `善行：${String(row.goodDeed)}` : null,
                    ].filter(Boolean).join(" · ") || "暂无数据"}
                  </small>
                </span>
              </div>
            ))}
          </div>
        </InfoCard>
      )}
    </div>
  );
}

/* ── 敌友 ─────────────────────────────────────────────────────────────── */

export function VedicFriendshipPanel({ jyotish }: { jyotish: unknown }) {
  const data = asRecord(asRecord(jyotish)?.grahaMaitri);
  if (!data || data.available !== true) {
    return <Unavailable>当前盘面暂未生成星曜敌友（Graha Maitri）数据。</Unavailable>;
  }
  const matrix = asRecordArray(data.matrix);
  const rasiDrishti = asRecordArray(data.rasiDrishti);
  return (
    <div className="xuanyu-india-stack">
      <InfoCard title="Graha Maitri · 自然 / 临时 / 复合关系">
        {matrix.length ? (
          <SharedTable density="compact" containerProps={SCROLL_REGION_PROPS} className="xuanyu-india-shad-table">
            <thead>
              <tr>
                <th>行星</th>
                {matrix.map((row) => <th key={String(row.planet ?? "")}>{valueLabel(row.planetLabel)}</th>)}
              </tr>
            </thead>
            <tbody>
              {matrix.map((row) => (
                <tr key={String(row.planet ?? "")}>
                  <td><strong>{valueLabel(row.planetLabel)}</strong></td>
                  {asRecordArray(row.cells).map((cell) => (
                    <td
                      key={`${String(row.planet ?? "")}-${String(cell.planet ?? "")}`}
                      title={cell.self ? undefined : `自然 ${valueLabel(cell.naturalCn)} · 临时 ${valueLabel(cell.temporalCn)} · 复合 ${valueLabel(cell.compoundCn)}`}
                    >
                      {cell.self ? "—" : valueLabel(cell.compoundCn)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </SharedTable>
        ) : (
          <Unavailable>未返回敌友矩阵。</Unavailable>
        )}
      </InfoCard>
      {rasiDrishti.length > 0 && (
        <InfoCard title="Jaimini 座相 · Rāśi Dṛṣṭi">
          <div className="xuanyu-india-data-list">
            {rasiDrishti.map((row) => (
              <div className="xuanyu-india-reference-row" key={String(row.sign ?? "")}>
                <strong>{signLabel(row.signLabel ?? row.sign)}</strong>
                <span className="xuanyu-india-reference-value">
                  {Array.isArray(row.aspectLabels) && row.aspectLabels.length
                    ? row.aspectLabels.map(String).join("、")
                    : Array.isArray(row.aspects)
                      ? row.aspects.map(signLabel).join("、")
                      : "—"}
                </span>
              </div>
            ))}
          </div>
          {rasiDrishti.length === 12 && (
            <details open>
              <summary>星座相位矩阵</summary>
              <SharedTable density="compact" containerProps={SCROLL_REGION_PROPS} className="xuanyu-india-shad-table">
                <thead>
                  <tr>
                    <th>看方 / 被看</th>
                    {rasiDrishti.map((row) => <th key={String(row.sign ?? "")}>{signLabel(row.signLabel ?? row.sign)}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {rasiDrishti.map((row) => (
                    <tr key={String(row.sign ?? "")}>
                      <th>{signLabel(row.signLabel ?? row.sign)}</th>
                      {rasiDrishti.map((target) => (
                        <td key={String(target.sign ?? "")}>
                          {Array.isArray(row.aspects) && row.aspects.includes(target.sign) ? "●" : "—"}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </SharedTable>
            </details>
          )}
        </InfoCard>
      )}
      <InfoCard title="双人合婚 · Compatibility">
        <Unavailable>请在「合盘 → 八重合」选择两张星盘查看合婚评分。</Unavailable>
      </InfoCard>
    </div>
  );
}
