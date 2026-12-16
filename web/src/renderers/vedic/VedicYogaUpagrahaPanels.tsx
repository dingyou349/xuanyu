import React from "react";
import { Table as SharedTable } from "@/components/ui/table";
import { VedicInfoCard as InfoCard } from "./vedicChartShared";
import {
  SCROLL_REGION_PROPS,
  Unavailable,
  isObject,
  lonLabel,
  signDegreeLabel,
  signLabel,
  valueLabel,
} from "./vedicExtraPanelHelpers";
import { asRecord, asRecordArray, type VedicRecord } from "./vedicTypes";

/* ── Yoga ─────────────────────────────────────────────────────────────── */

export function VedicYogaPanel({ jyotish, ruleTable }: { jyotish: unknown; ruleTable?: React.ReactNode }) {
  const root = asRecord(jyotish);
  const data = asRecord(root?.yogas);
  if (!data || data.available !== true) {
    return (
      <>
        <Unavailable>
          {data?.error ? `瑜伽格局暂未生成：${valueLabel(data.error)}` : "当前盘面暂未生成瑜伽格局（Yoga）数据。"}
        </Unavailable>
        {ruleTable}
      </>
    );
  }
  const items = asRecordArray(data.items);
  const summary = asRecord(data.summary) ?? {};
  const categories: Record<string, string> = {
    Raja: "王瑜伽",
    Dhana: "财富瑜伽",
    Solar: "太阳瑜伽",
    Lunar: "月亮瑜伽",
    Parivartana: "交换瑜伽",
    Nabhasa: "形态瑜伽",
    Aakriti: "形态瑜伽",
    Association: "星体关联",
    Challenge: "挑战 / 煞",
  };
  const groups = items.reduce((result: Map<string, VedicRecord[]>, item) => {
    const category = String(item.category || "其他组合");
    const group = result.get(category) || [];
    group.push(item);
    result.set(category, group);
    return result;
  }, new Map<string, VedicRecord[]>());

  const kartari = asRecord(root?.kartari);
  const kartariYogas = asRecordArray(kartari?.yogas);
  const sudarshana = asRecord(root?.sudarshana);
  const sudarshanaRows = asRecordArray(sudarshana?.rows);

  return (
    <div className="xuanyu-india-stack">
      <InfoCard title="Yoga 瑜伽格局">
        <div className="xuanyu-india-row-pills">
          <span className="xuanyu-india-stat-pill">共 {valueLabel(summary.total)}</span>
          <span className="xuanyu-india-stat-pill">强 {valueLabel(summary.strong)}</span>
          <span className="xuanyu-india-stat-pill">中 {valueLabel(summary.medium)}</span>
          <span className="xuanyu-india-stat-pill">弱 {valueLabel(summary.weak)}</span>
        </div>
        {items.length === 0 && <Unavailable>本盘未检出符合条件的主要瑜伽格局。</Unavailable>}
      </InfoCard>
      {Array.from(groups.entries()).map(([category, group]) => (
        <InfoCard key={category} title={categories[category] || category}>
          <ul className="xuanyu-india-yoga-list">
            {group.map((item, index) => (
              <li key={`${String(item.id ?? item.name ?? "yoga")}-${index}`} className="xuanyu-india-yoga-row">
                <div className="xuanyu-india-yoga-head">
                  <strong>{valueLabel(item.zhName ?? item.name)}</strong>
                  <span className={`xuanyu-india-yoga-level is-${valueLabel(item.level)}`}>
                    {valueLabel(item.levelLabel)} · {valueLabel(item.score)}
                  </span>
                </div>
                <div className="xuanyu-india-yoga-meta">
                  {Boolean(item.name) ? <span>{valueLabel(item.name)}</span> : null}
                  {Array.isArray(item.planetLabels) && item.planetLabels.length ? (
                    <span>{item.planetLabels.map(String).join("、")}</span>
                  ) : null}
                  {Array.isArray(item.houses) && item.houses.length ? (
                    <span>第 {item.houses.map(String).join("、")} 宫</span>
                  ) : null}
                </div>
                {Boolean(item.result || item.description) ? (
                  <p className="xuanyu-india-card-note">
                    {valueLabel(item.result ?? item.description)}
                  </p>
                ) : null}
                {Array.isArray(item.evidence) && item.evidence.length ? (
                  <details>
                    <summary>判据（{item.evidence.length}）</summary>
                    <ul>
                      {item.evidence.map((line: unknown, i: number) => (
                        <li key={i}>{valueLabel(line)}</li>
                      ))}
                    </ul>
                  </details>
                ) : null}
              </li>
            ))}
          </ul>
        </InfoCard>
      ))}
      {kartari?.available === true && kartariYogas.length > 0 && (
        <InfoCard title="Kartari 夹击格局">
          <SharedTable density="compact" containerProps={SCROLL_REGION_PROPS} className="xuanyu-india-shad-table">
            <thead><tr><th>对象</th><th>格局</th><th>两侧星曜</th></tr></thead>
            <tbody>
              {kartariYogas.map((row, index) => (
                <tr key={index}>
                  <td>{valueLabel(row.targetLabel)}</td>
                  <td>{valueLabel(row.typeLabel)}</td>
                  <td>
                    {Array.isArray(row.prevLabels) ? row.prevLabels.map(String).join("、") : "—"} 夹{" "}
                    {Array.isArray(row.nextLabels) ? row.nextLabels.map(String).join("、") : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </SharedTable>
        </InfoCard>
      )}
      {ruleTable}
      {sudarshana?.available === true && sudarshanaRows.length > 0 && (
        <InfoCard
          title={`Sudarshana 三盘合参 · 命 ${signLabel(sudarshana.lagnaSign)} / 日 ${signLabel(sudarshana.sunSign)} / 月 ${signLabel(sudarshana.moonSign)}`}
        >
          <SharedTable density="compact" containerProps={SCROLL_REGION_PROPS} className="xuanyu-india-shad-table">
            <thead><tr><th>星曜</th><th>命宫起</th><th>太阳起</th><th>月亮起</th></tr></thead>
            <tbody>
              {sudarshanaRows.map((row, idx) => (
                <tr key={String(row.planet ?? idx)}>
                  <td>{valueLabel(row.planetLabel ?? row.planet)}</td>
                  <td>第 {valueLabel(row.houseFromLagna)} 宫</td>
                  <td>第 {valueLabel(row.houseFromSun)} 宫</td>
                  <td>第 {valueLabel(row.houseFromMoon)} 宫</td>
                </tr>
              ))}
            </tbody>
          </SharedTable>
          {Boolean(sudarshana.note) && <p className="xuanyu-india-card-note">{valueLabel(sudarshana.note)}</p>}
        </InfoCard>
      )}
      {Array.isArray(data.notes) && data.notes.length > 0 && (
        <InfoCard title="Yoga 规则说明">
          <ul>{data.notes.map((note: unknown, index: number) => <li key={index}>{valueLabel(note)}</li>)}</ul>
        </InfoCard>
      )}
    </div>
  );
}

/* ── Upagraha / 特殊上升 ──────────────────────────────────────────────── */

function UpagrahaRows({ rows }: { rows: VedicRecord[] }) {
  return (
    <div className="xuanyu-india-data-list">
      {rows.map((row, index) => (
        <div className="xuanyu-india-reference-row" key={`${String(row.key ?? row.planet ?? index)}-${index}`}>
          <span>
            <strong>{valueLabel(row.key ?? row.planet ?? row.label)}</strong>
            {Boolean(row.label) && row.label !== row.key && (
              <small className="xuanyu-india-cell-detail">{valueLabel(row.label)}</small>
            )}
          </span>
          <span className="xuanyu-india-reference-value">
            <strong>{lonLabel(row.lon)}</strong>
            {Boolean(row.note) && <small>{valueLabel(row.note)}</small>}
          </span>
        </div>
      ))}
    </div>
  );
}

export function VedicUpagrahaPanel({ jyotish }: { jyotish: unknown }) {
  const root = asRecord(jyotish);
  const data = asRecord(root?.upagraha);
  if (!data || data.available !== true) {
    return <Unavailable>当前盘面暂未生成副星（Upagraha）数据。</Unavailable>;
  }
  const sunBased = asRecordArray(data.sunBased);
  const timeBased = asRecordArray(data.timeBased);
  const specialLagnas = asRecord(data.specialLagnas);
  const special: VedicRecord[] = specialLagnas
    ? Object.entries(specialLagnas)
        .filter((entry): entry is [string, VedicRecord] => isObject(entry[1]))
        .map(([key, value]) => ({ key, ...value }))
    : [];
  const supplementary = asRecord(root?.supplementaryLagnas);
  const supplementaryRows: VedicRecord[] = supplementary
    ? Object.entries(supplementary)
        .filter((entry): entry is [string, VedicRecord] =>
          isObject(entry[1]) && entry[1].available !== false && typeof entry[1].sign === "string",
        )
        .map(([key, value]) => ({ key, ...value }))
    : [];
  const grahaLagnas = asRecordArray(supplementary?.grahaLagnas);
  const pranapada = asRecord(specialLagnas?.pranapada) ?? {};
  const sensitive = asRecord(root?.sensitivePoints) ?? {};
  const fertility = asRecord(sensitive.beejaKshetra) ?? {};
  const gandanta = asRecord(sensitive.gandanta);
  const boundaries = asRecordArray(gandanta?.hits);
  const nadi = asRecord(root?.nadi);
  const bhrigu = nadi?.available ? asRecord(nadi.bhriguBindu) : null;
  const bhriguNak = asRecord(bhrigu?.nakshatra);
  const outerPlanets = asRecord(root?.outerPlanets);
  const outerPlanetRows = asRecordArray(outerPlanets?.planets);

  return (
    <div className="xuanyu-india-stack">
      {Boolean(outerPlanets?.available) && outerPlanetRows.length > 0 && (
        <InfoCard title="外行星 Ur / Ne / Pl">
          <div className="xuanyu-india-data-list">
            {outerPlanetRows.map((row, idx) => (
              <div className="xuanyu-india-reference-row" key={String(row.id ?? idx)}>
                <strong>{valueLabel(row.label ?? row.id)}</strong>
                <span className="xuanyu-india-reference-value">
                  <strong>{signDegreeLabel(row.signLabel ?? row.sign, row.signlon)} · 宫 {valueLabel(row.house)}</strong>
                  <small>{valueLabel(row.nakshatra)} · {valueLabel(row.pada)}</small>
                </span>
              </div>
            ))}
          </div>
        </InfoCard>
      )}
      <InfoCard title="特殊上升 · Special Lagnas">
        {special.length ? (
          <UpagrahaRows rows={special} />
        ) : (
          <Unavailable>{valueLabel(data.note || "未返回特殊上升。")}</Unavailable>
        )}
        {typeof pranapada.variantSunrise === "number" && (
          <div className="xuanyu-info-row"><span>PP · 日出太阳</span><strong>{lonLabel(pranapada.variantSunrise)}</strong></div>
        )}
        {typeof pranapada.variantBirth === "number" && (
          <div className="xuanyu-info-row"><span>PP · 出生太阳</span><strong>{lonLabel(pranapada.variantBirth)}</strong></div>
        )}
      </InfoCard>
      <InfoCard title="日基副星 · Sun-based Upagraha">
        {sunBased.length ? <UpagrahaRows rows={sunBased} /> : <Unavailable>未返回日基副星。</Unavailable>}
      </InfoCard>
      <InfoCard title="时基副星 · Time-based Upagraha">
        {timeBased.length ? <UpagrahaRows rows={timeBased} /> : <Unavailable>未返回时基副星（可能因日出/日落不可定）。</Unavailable>}
      </InfoCard>
      <InfoCard title="补充上升 · Supplementary Lagnas">
        {supplementaryRows.length || grahaLagnas.length ? (
          <div className="xuanyu-india-data-list">
            {supplementaryRows.map((row, index) => (
              <div className="xuanyu-india-reference-row" key={`${String(row.key ?? "")}-${index}`}>
                <strong>{valueLabel(row.label ?? row.key)}</strong>
                <span className="xuanyu-india-reference-value">
                  <strong>{signLabel(row.signLabel ?? row.sign)}</strong>
                  {Boolean(row.note) && <small>{valueLabel(row.note)}</small>}
                </span>
              </div>
            ))}
            {grahaLagnas.map((row, index) => (
              <div className="xuanyu-india-reference-row" key={`graha-${String(row.planet ?? "")}-${index}`}>
                <strong>{valueLabel(row.label ?? row.planet)}</strong>
                <span className="xuanyu-india-reference-value">
                  <strong>{signLabel(row.signLabel ?? row.sign)}</strong>
                  <small>Graha Lagna</small>
                </span>
              </div>
            ))}
          </div>
        ) : (
          <Unavailable>未返回补充上升段。</Unavailable>
        )}
      </InfoCard>
      {bhrigu && (
        <InfoCard title="Bhrigu Bindu 福点 · Rahu / Moon 中点">
          <div className="xuanyu-info-row"><span>位置</span><strong>{lonLabel(bhrigu.lon)}</strong></div>
          <div className="xuanyu-info-row">
            <span>月宿</span>
            <strong>{valueLabel(bhriguNak?.name)}{bhriguNak?.pada ? ` P${String(bhriguNak.pada)}` : ""}</strong>
          </div>
        </InfoCard>
      )}
      {sensitive.available === true && (
        <InfoCard title="敏感点 Sphuta · 生育点与界位">
          <SharedTable density="compact" containerProps={SCROLL_REGION_PROPS} className="xuanyu-india-shad-table">
            <thead><tr><th>敏感点</th><th>位置</th><th>D9</th><th>判定</th></tr></thead>
            <tbody>
              {(["beeja", "kshetra"] as const).map((key) => {
                const point = asRecord(fertility[key]);
                if (!point) return null;
                const navamsa = asRecord(point.navamsa);
                return (
                  <tr key={key}>
                    <td>{key === "beeja" ? "Beeja（日+金+木）" : "Kshetra（月+火+木）"}</td>
                    {point.available === false ? (
                      <td colSpan={3}>星曜经度暂缺</td>
                    ) : (
                      <>
                        <td>{lonLabel(point.lon)}</td>
                        <td>{signLabel(navamsa?.signLabel ?? navamsa?.sign)}</td>
                        <td>{valueLabel(point.verdictLabel)}</td>
                      </>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </SharedTable>
          {Boolean(fertility.note) && <p className="xuanyu-india-card-note">{valueLabel(fertility.note)}</p>}
          {boundaries.length > 0 && (
            <div>
              <strong>Gandanta / Sandhi 界位</strong>
              <ul>
                {boundaries.map((hit, index) => {
                  const hitGandanta = asRecord(hit.gandanta);
                  const hitSandhi = asRecord(hit.rasiSandhi);
                  return (
                    <li key={`${String(hit.body ?? "")}-${index}`}>
                      {valueLabel(hit.bodyLabel ?? hit.body)}
                      {hitGandanta && ` · Gandanta ${valueLabel(hitGandanta.junctionLabel)}（${valueLabel(hitGandanta.nakshatraPair)}）距界 ${valueLabel(hitGandanta.arcminToBoundary)}′`}
                      {hitSandhi && ` · Sandhi ${hitSandhi.position === "sign_end" ? "座末" : "座初"} ${valueLabel(hitSandhi.arcminToBoundary)}′`}
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </InfoCard>
      )}
    </div>
  );
}
