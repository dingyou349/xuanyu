import React from "react";
import { filterBaziShenShaByGroups, type BaZiShenShaGroups } from "./baziShenShaGroupsSource";
import { collectBaZiPillarGods } from "./baziPillarGodsSource";
import {
  asBaZiResult,
  getBranchCell,
  getFourPillar,
  getStemCell,
  getStemNode,
  type BaZiPillarKey,
  type BaZiPillarNode,
  type BaZiResultInput,
} from "./baziTypes";

// ==========================================
// 国学八字古法盘 (对齐 PC BaZiAncientChart.js)
// ==========================================

const STEM_ELEMENT: Record<string, string> = {
  甲: "wood",
  乙: "wood",
  丙: "fire",
  丁: "fire",
  戊: "earth",
  己: "earth",
  庚: "metal",
  辛: "metal",
  壬: "water",
  癸: "water",
};

const BRANCH_ELEMENT: Record<string, string> = {
  寅: "wood",
  卯: "wood",
  巳: "fire",
  午: "fire",
  辰: "earth",
  戌: "earth",
  丑: "earth",
  未: "earth",
  申: "metal",
  酉: "metal",
  亥: "water",
  子: "water",
};

const EL_TOKEN: Record<string, string> = {
  木: "wood",
  火: "fire",
  土: "earth",
  金: "metal",
  水: "water",
};

const NAYIN_GEN: Record<string, string> = {
  木: "火",
  火: "土",
  土: "金",
  金: "水",
  水: "木",
};

const NAYIN_KE: Record<string, string> = {
  木: "土",
  火: "金",
  土: "水",
  金: "木",
  水: "火",
};

const REL_ARROW: Record<string, string> = {
  生: "→ 生 →",
  克: "→ 克 →",
  被生: "← 生 ←",
  被克: "← 克 ←",
  比和: "· 比和 ·",
};

function nayinEl(n?: string): string {
  return n ? n.charAt(n.length - 1) : "";
}

function relate(a: string, b: string): string {
  if (!a || !b) return "";
  if (a === b) return "比和";
  if (NAYIN_GEN[a] === b) return "生";
  if (NAYIN_KE[a] === b) return "克";
  if (NAYIN_GEN[b] === a) return "被生";
  if (NAYIN_KE[b] === a) return "被克";
  return "";
}

interface BaZiAncientBoardProps {
  baziResult: BaZiResultInput;
  showShenSha?: boolean;
  shenshaGroups?: BaZiShenShaGroups;
  school?: string;
  showSchoolMarks?: boolean;
}

export const BaZiAncientBoard: React.FC<BaZiAncientBoardProps> = ({
  baziResult, showShenSha = true, shenshaGroups, school="zonghe", showSchoolMarks=true,
}) => {
  const bazi = asBaZiResult(baziResult);
  const four = bazi.fourColumns || {};

  const specs: Array<{ key: BaZiPillarKey; label: string; tag?: string; primary?: boolean; fifth?: boolean }> = [
    { key: "year", label: "年柱", tag: "命主·纲", primary: true },
    { key: "month", label: "月柱" },
    { key: "day", label: "日柱" },
    { key: "time", label: "时柱" },
    { key: "tai", label: "胎元", tag: "第五柱", fifth: true },
  ];
  const cols = specs
    .map((c) => ({ ...c, p: getFourPillar(four, c.key) }))
    .filter((c): c is typeof c & { p: BaZiPillarNode } => Boolean(c.p));

  if (!cols.length) return null;

  const chain = cols
    .slice(0, -1)
    .map((c, i) => relate(nayinEl(c.p.naying), nayinEl(cols[i + 1].p.naying)));

  const glyph = (char?: string, token?: string) => (
    <span
      className="xuanyu-bazi-anc-glyph"
      data-element={token || undefined}
      style={{
        color: token ? `var(--horosa-bazi-${token}, inherit)` : "inherit",
      }}
    >
      {char || ""}
    </span>
  );

  // Windows BaZiAncientChart.js lines 55-83: show the selected non-nayin
  // school's decision separately from the ancient NaYin-oriented columns.
  const schoolLabel: Record<string, string> = {
    fuyi: "扶抑派", geju: "格局派", tiaohou: "调候派", bingyao: "病药派", tongguan: "通关取用",
  };
  const schoolAliases: Record<string, string[]> = {
    fuyi: ["扶抑派", "扶抑定用"],
    geju: ["格局派", "月令格局"],
    tiaohou: ["调候派", "寒暖调候"],
    bingyao: ["病药派", "病药取用"],
    tongguan: ["通关派", "通关取用"],
  };
  const schoolDecision = schoolLabel[school]
    ? (Array.isArray(bazi.gejuYongShen?.schools)
      ? bazi.gejuYongShen.schools.find((s) => (schoolAliases[school] || []).includes(s?.school))
      : null) || (school === "tongguan" ? bazi.gejuYongShen?.tongguan : null)
    : null;
  const mangpai=(school==="mangpai"&&Array.isArray(bazi.mangpai?.cells)&&bazi.mangpai.cells.length)
    ?bazi.mangpai.cells:null;
  const showSchoolBar=showSchoolMarks!==false&&school!=="nayin"&&school!=="zonghe";
  const mainRoles=mangpai?.filter((c)=>c.role==="主").map((c)=>c.label).join("·");
  const guestRoles=mangpai?.filter((c)=>c.role==="宾").map((c)=>c.label).join("·");
  return (
    <div className="xuanyu-bazi-ancient">
      {showSchoolBar&&mangpai&&(
        <div className="xuanyu-bazi-fine-school-bar">
          <span className="xuanyu-bazi-fine-school-name">盲派</span>
          <span className="xuanyu-bazi-fine-school-role">主位 {mainRoles||"—"} ｜ 宾位 {guestRoles||"—"}（此盘为纳音视图）</span>
        </div>
      )}
      {showSchoolBar&&!mangpai&&schoolDecision&&(
        <div className="xuanyu-bazi-fine-school-bar" title={schoolDecision.note||""}>
          <span className="xuanyu-bazi-fine-school-name">
            {school === "tongguan" ? schoolLabel.tongguan : schoolDecision.school}
            {schoolDecision.verdict ? `·${schoolDecision.verdict}` : ""}
          </span>
          {schoolDecision.xi?.length>0&&<span className="xuanyu-bazi-fine-school-xi">喜 {schoolDecision.xi.join("·")}</span>}
          {schoolDecision.ji?.length>0&&<span className="xuanyu-bazi-fine-school-ji">忌 {schoolDecision.ji.join("·")}</span>}
          <span className="xuanyu-bazi-fine-school-role">（此盘为纳音视图）</span>
        </div>
      )}
      {/* Ancient Methodology Notice */}
      <div className="xuanyu-bazi-ancient-note">
        古法（禄命·纳音派）：以年柱为纲，重纳音五行生克 · 纳音长生 · 神煞，胎元列为第五柱，不以日干为我。
      </div>

      <div className="xuanyu-bazi-anc-table xy-song-double-frame">
        {/* Head Row */}
        <div className="xuanyu-bazi-anc-tr xuanyu-bazi-anc-headrow">
          <div className="xuanyu-bazi-anc-th" />
          {cols.map((c) => (
            <div
              key={c.key}
              className={`xuanyu-bazi-anc-td ${c.primary ? "is-primary" : ""} ${c.fifth ? "is-fifth" : ""}`}
            >
              <span className="xuanyu-bazi-anc-head">
                {c.label}
                {c.tag ? <em>{c.tag}</em> : null}
              </span>
            </div>
          ))}
        </div>

        {/* Main Star Row */}
        <div className="xuanyu-bazi-anc-tr">
          <div className="xuanyu-bazi-anc-th">主星</div>
          {cols.map((c) => (
            <div
              key={c.key}
              className={`xuanyu-bazi-anc-td ${c.primary ? "is-primary" : ""} ${c.fifth ? "is-fifth" : ""}`}
            >
              {c.key === "day" ? (
                <strong className="xuanyu-bazi-anc-self">日元</strong>
              ) : (
                <strong>{getStemNode(c.p)?.relative || "—"}</strong>
              )}
            </div>
          ))}
        </div>

        {/* Heavenly Stem */}
        <div className="xuanyu-bazi-anc-tr">
          <div className="xuanyu-bazi-anc-th">天干</div>
          {cols.map((c) => {
            const cell = getStemCell(c.p);
            return (
              <div
                key={c.key}
                className={`xuanyu-bazi-anc-td ${c.primary ? "is-primary" : ""} ${c.fifth ? "is-fifth" : ""}`}
              >
                {glyph(cell, STEM_ELEMENT[cell])}
              </div>
            );
          })}
        </div>

        {/* Earthly Branch */}
        <div className="xuanyu-bazi-anc-tr">
          <div className="xuanyu-bazi-anc-th">地支</div>
          {cols.map((c) => {
            const cell = getBranchCell(c.p);
            return (
              <div
                key={c.key}
                className={`xuanyu-bazi-anc-td ${c.primary ? "is-primary" : ""} ${c.fifth ? "is-fifth" : ""}`}
              >
                {glyph(cell, BRANCH_ELEMENT[cell])}
              </div>
            );
          })}
        </div>

        {/* Hidden Stems */}
        <div className="xuanyu-bazi-anc-tr">
          <div className="xuanyu-bazi-anc-th">藏干</div>
          {cols.map((c) => (
            <div
              key={c.key}
              className={`xuanyu-bazi-anc-td ${c.primary ? "is-primary" : ""} ${c.fifth ? "is-fifth" : ""}`}
            >
              <div className="xuanyu-bazi-anc-hide">
                {Array.isArray(c.p.stemInBranch) && c.p.stemInBranch.length > 0 ? (
                  c.p.stemInBranch.map((s, idx) => (
                    <span key={idx}>
                      {s.cell || ""}{s.relative || ""}
                    </span>
                  ))
                ) : (
                  <span>—</span>
                )}
              </div>
            </div>
          ))}
        </div>

        {/* NaYin */}
        <div className="xuanyu-bazi-anc-tr">
          <div className="xuanyu-bazi-anc-th">纳音</div>
          {cols.map((c) => {
            const el = nayinEl(c.p.naying);
            const token = EL_TOKEN[el];
            return (
              <div
                key={c.key}
                className={`xuanyu-bazi-anc-td ${c.primary ? "is-primary" : ""} ${c.fifth ? "is-fifth" : ""}`}
              >
                <span
                  className="xuanyu-bazi-anc-nayin"
                  style={{
                    color: token ? `var(--horosa-bazi-${token}, inherit)` : "inherit",
                  }}
                >
                  {c.p.naying || "—"}
                </span>
              </div>
            );
          })}
        </div>

        {/* NaYin Phase (纳音长生) */}
        <div className="xuanyu-bazi-anc-tr">
          <div className="xuanyu-bazi-anc-th">纳音长生</div>
          {cols.map((c) => (
            <div
              key={c.key}
              className={`xuanyu-bazi-anc-td ${c.primary ? "is-primary" : ""} ${c.fifth ? "is-fifth" : ""}`}
            >
              <span>{c.p.nayingPhase || "—"}</span>
            </div>
          ))}
        </div>

        {/* PC ancient board: shensha visibility and group filters are both active. */}
        {showShenSha && <div className="xuanyu-bazi-anc-tr">
          <div className="xuanyu-bazi-anc-th">神煞</div>
          {cols.map((c) => {
            const g = filterBaziShenShaByGroups(collectBaZiPillarGods(c.p), shenshaGroups);
            return (
              <div
                key={c.key}
                className={`xuanyu-bazi-anc-td ${c.primary ? "is-primary" : ""} ${c.fifth ? "is-fifth" : ""}`}
              >
                <span className="xuanyu-bazi-anc-gods">
                  {g.length > 0 ? g.slice(0, 6).join("、") : "—"}
                </span>
              </div>
            );
          })}
        </div>}
      </div>

      {/* NaYin Elemental Interaction Chain */}
      {chain.length > 0 && (
        <div className="xuanyu-bazi-ancient-chain">
          <span className="xuanyu-bazi-ancient-chain-label">纳音五行生克传递</span>
          {cols.map((c, i) => {
            const el = nayinEl(c.p.naying);
            const token = EL_TOKEN[el];
            return (
              <span className="xuanyu-bazi-ancient-chain-seg" key={c.key}>
                <b
                  style={{
                    color: token ? `var(--horosa-bazi-${token}, inherit)` : "inherit",
                  }}
                >
                  {el || "—"}
                </b>
                {chain[i] ? (
                  <em className={`rel-${chain[i]}`}>{REL_ARROW[chain[i]] || "·"}</em>
                ) : null}
              </span>
            );
          })}
        </div>
      )}
    </div>
  );
};
