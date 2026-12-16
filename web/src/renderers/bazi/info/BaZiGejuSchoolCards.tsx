import React from "react";
import type { GejuYongShenResult, YongShenSchool } from "../baziGejuYongShen";
import {
  getFourPillar,
  type BaZiFourColumns,
  type BaZiPillarKey,
  type BaZiPillarNode,
  type BaZiResultData,
} from "../baziTypes";
import { nayinColor, nayinElOf, nayinRelate } from "./baziInfoRelations";

const SCHOOL_NAME_MAP: Record<string, string> = {
  fuyi: "扶抑派",
  geju: "格局派",
  tiaohou: "调候派",
  bingyao: "病药派",
  tongguan: "通关派",
  mangpai: "盲派",
  nayin: "纳音古法",
};

const NAYIN_COL_SPECS: ReadonlyArray<readonly [BaZiPillarKey, string]> = [
  ["year", "年柱·命主纲"],
  ["month", "月柱"],
  ["day", "日柱"],
  ["time", "时柱"],
  ["tai", "胎元"],
];

export interface BaZiGejuSchoolCardsProps {
  baziResult: BaZiResultData;
  four: BaZiFourColumns;
  gejuYongShen: GejuYongShenResult | null;
  school: string;
}

export function BaZiGejuSchoolCards({
  baziResult,
  four,
  gejuYongShen,
  school,
}: BaZiGejuSchoolCardsProps) {
  const gy = gejuYongShen;
  const ge = gy?.geju;
  const cb = gy?.chengBai;
  const schools: YongShenSchool[] = gy?.schools || [];
  const curLabel = SCHOOL_NAME_MAP[school];
  const sortedSchools: YongShenSchool[] = curLabel
    ? schools.toSorted(
        (a, b) => (b.school === curLabel ? 1 : 0) - (a.school === curLabel ? 1 : 0),
      )
    : schools;

  const nayinCols = school === "nayin"
    ? NAYIN_COL_SPECS
        .map(([k, label]) => ({ k, label, p: getFourPillar(four, k) }))
        .filter((c): c is { k: BaZiPillarKey; label: string; p: BaZiPillarNode & { naying: string } } =>
          Boolean(c.p && c.p.naying),
        )
    : [];

  return (
    <>
      {gy && (ge || schools.length > 0) && (
        <section id="bazi-card-geju" className="xuanyu-bazi-info-card xuanyu-bazi-geju-card">
          <div className="card-header-line">
            <h3>格局 · 用神</h3>
          </div>

          {ge && (
            <div className="xuanyu-bazi-geju-row">
              <span className="geju-title">月令正格</span>
              <strong className="geju-name">{ge.name}</strong>
              <em className="geju-via">{ge.via} ({ge.gan})</em>
            </div>
          )}

          {cb && (
            <div className={`xuanyu-bazi-chengbai is-${cb.verdict === "成格" ? "cheng" : cb.verdict === "破格" ? "bai" : cb.verdict === "败中复成" ? "jiu" : "hold"}`}>
              <div className="chengbai-badge">{cb.verdict}</div>
              <span className="chengbai-reason">{cb.reason}</span>
            </div>
          )}

          {schools.length > 0 && (
            <div className="xuanyu-bazi-yong-table-wrap">
              <div className="xuanyu-bazi-yong-thead">
                <span>流派</span>
                <span>喜用神</span>
                <span>忌神</span>
              </div>
              {sortedSchools.map((s, idx) => {
                const isActive = curLabel ? s.school === curLabel : false;
                return (
                  <div
                    key={idx}
                    className={`xuanyu-bazi-yong-trow ${isActive ? "is-active" : ""}`}
                    title={s.note}
                  >
                    <div className="yong-school-cell">
                      <strong>
                        {isActive && <em className="yong-school-cur-tag">主用 </em>}
                        {s.school}
                      </strong>
                      {s.verdict && <small>({s.verdict})</small>}
                    </div>
                    <div className="yong-xi-cell">
                      {s.xi.length ? s.xi.join(" · ") : "—"}
                    </div>
                    <div className="yong-ji-cell">
                      {s.ji.length ? s.ji.join(" · ") : "—"}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {gy && ((Array.isArray(gy.bianGe) && gy.bianGe.length > 0) ||
              (Array.isArray(gy.zaGe) && gy.zaGe.length > 0)) && (
        <section className="xuanyu-bazi-info-card xuanyu-bazi-bian-zage-card">
          {Array.isArray(gy.bianGe) && gy.bianGe.length > 0 && (
            <div className="xuanyu-bazi-bge">
              <div className="xuanyu-bazi-bge-head">疑似变格（需复核成立条件）</div>
              {gy.bianGe.map((b, i) => (
                <div className="xuanyu-bazi-bge-item" key={"bian-" + i}>
                  <span className="xuanyu-bazi-bge-name">{b.type}·{b.name}</span>
                  <em>{b.cond}</em>
                  <div className="xuanyu-bazi-bge-yong">若成立：用{b.yong}、忌{b.bei}</div>
                  <div className="xuanyu-bazi-bge-note">{b.note}</div>
                </div>
              ))}
            </div>
          )}
          {Array.isArray(gy.zaGe) && gy.zaGe.length > 0 && (
            <div className="xuanyu-bazi-bge">
              <div className="xuanyu-bazi-bge-head">杂格（正格优先，需复核填实刑冲；虚邀暗冲类附真/假）</div>
              {gy.zaGe.map((b, i) => (
                <div className="xuanyu-bazi-bge-item" key={"za-" + i}>
                  <span className="xuanyu-bazi-bge-name">
                    {b.name}
                    {b.quality && (
                      <em
                        className={"xuanyu-bazi-zage-q is-" +
                          (({ 真: "zhen", 假: "jia", 待复核: "hold" } as Record<string, string>)[b.quality] || "hold")}
                        title={Array.isArray(b.broken) && b.broken.length ? "破局：" + b.broken.join("、") : ""}
                      >
                        {b.quality}
                      </em>
                    )}
                  </span>
                  <em>
                    {b.cond}
                    {Array.isArray(b.broken) && b.broken.length ? "｜破：" + b.broken.join("、") : ""}
                  </em>
                  <div className="xuanyu-bazi-bge-note">{b.note}</div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {school === "mangpai" && Array.isArray(baziResult.mangpai?.cells) && (
        <section className="xuanyu-bazi-info-card xuanyu-bazi-mangpai-card" aria-label="八字盲派结构">
          <h3>盲派结构 <em className="xuanyu-bazi-mp-tag">象法·参考</em></h3>
          <div className="xuanyu-bazi-mp-cells">
            {baziResult.mangpai.cells.map((c, i) => (
              <div className={"xuanyu-bazi-mp-cell " + (c.role === "主" ? "is-zhu" : "")} key={i}>
                <span className="xuanyu-bazi-mp-role">{c.label}·{c.role}</span>
                <strong>{c.gan}{c.zhi}</strong>
                <em>{c.ganGod || "—"}/{c.zhiGod || "—"}</em>
              </div>
            ))}
          </div>
          {Array.isArray(baziResult.mangpai.zuogong) && baziResult.mangpai.zuogong.length > 0 ? (
            <div className="xuanyu-bazi-mp-block">
              <div className="xuanyu-bazi-mp-head">做功路线</div>
              {baziResult.mangpai.zuogong.map((z, i) => (
                <div className="xuanyu-bazi-mp-gong" key={i} title={z.text}>
                  <b>{z.from}</b><i className={"rel-" + z.kind}>{z.kind}</i><b>{z.to}</b>
                </div>
              ))}
            </div>
          ) : (
            <div className="xuanyu-bazi-mp-empty">
              主位之体未直接取宾位之用（做功不显，多看刑冲合害引动）。
            </div>
          )}
          {Array.isArray(baziResult.mangpai.feishen) && baziResult.mangpai.feishen.length > 0 && (
            <div className="xuanyu-bazi-mp-fei">
              废神：{baziResult.mangpai.feishen.join("、")}
            </div>
          )}
          <div className="xuanyu-bazi-mp-note">{baziResult.mangpai.note}</div>
        </section>
      )}

      {school === "nayin" && nayinCols.length >= 2 && (
        <section className="xuanyu-bazi-info-card xuanyu-bazi-nayin-card" aria-label="八字纳音古法">
          <h3>纳音古法 <em className="xuanyu-bazi-mp-tag">禄命·纳音派</em></h3>
          <div className="xuanyu-bazi-nayin-zhu">
            <span>以年柱为纲</span>
            <strong style={{ color: nayinColor(nayinElOf(nayinCols[0].p.naying)) }}>
              {nayinCols[0].p.naying || "—"}
            </strong>
            <em>命主纳音（不以日干为我）</em>
          </div>
          <div className="xuanyu-bazi-nayin-rows">
            {nayinCols.map((c) => (
              <div className="xuanyu-bazi-nayin-row" key={c.k}>
                <span className="xuanyu-bazi-nayin-label">{c.label}</span>
                <strong style={{ color: nayinColor(nayinElOf(c.p.naying)) }}>{c.p.naying}</strong>
                <em>纳音长生 {c.p.nayingPhase || "—"}</em>
              </div>
            ))}
          </div>
          <div className="xuanyu-bazi-nayin-chain">
            <span className="xuanyu-bazi-nayin-chain-label">纳音五行生克</span>
            {nayinCols.map((c, i) => {
              const el = nayinElOf(c.p.naying);
              const nextRel = i < nayinCols.length - 1 ? nayinRelate(el, nayinElOf(nayinCols[i + 1].p.naying)) : "";
              return (
                <span className="xuanyu-bazi-nayin-chain-seg" key={c.k}>
                  <b style={{ color: nayinColor(el) }}>{el || "—"}</b>
                  {nextRel && <i className={"rel-" + nextRel}>{nextRel}</i>}
                </span>
              );
            })}
          </div>
        </section>
      )}
    </>
  );
}
