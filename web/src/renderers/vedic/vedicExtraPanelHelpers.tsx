import React from "react";
import { ResultFeedback } from "@/components/ui/feedback";
import { Table as SharedTable } from "@/components/ui/table";
import { SIGN_EN_NAMES, SIGN_NAMES } from "./vedicConstants";
import { formatDms, formatSignLonDms, splitLongitudeDms } from "../shared/angleFormat";
import { INDIA_GRAHA_CN_NAMES } from "../../platform/india/indiaPlanetNames";
import { gocharaAvText, gocharaGood, gocharaVedhaBlocker } from "../../platform/india/indiaGochara";
import { asRecord, isVedicRecord, type VedicRecord } from "./vedicTypes";

export const EN_TO_CN: Record<string, string> = Object.fromEntries(
  Object.entries(SIGN_EN_NAMES).map(([index, en]) => [en, SIGN_NAMES[Number(index)]]),
);

export const TAJAKA_YEAR_LORD_VIA: Record<string, string> = {
  benefic_aspect: "吉相照年上升",
  malefic_aspect: "凶相照年上升",
  strong_no_aspect: "无相照·取力极强者",
  first_candidate_fallback: "无相照无强者·取首候选",
};

export const SCROLL_REGION_PROPS = {
  role: "region",
  tabIndex: 0,
  "aria-label": "数据表，可横向滚动",
} as const;

export function isObject(value: unknown): value is VedicRecord {
  return isVedicRecord(value);
}

export function planetLabel(value: unknown): string {
  if (typeof value === "string") return INDIA_GRAHA_CN_NAMES[value] ?? value;
  return valueLabel(value);
}

export function signLabel(sign: unknown): string {
  if (typeof sign !== "string" || !sign) return "—";
  return EN_TO_CN[sign] ?? sign;
}

export function lonLabel(value: unknown): string {
  if (typeof value !== "number" || !Number.isFinite(value)) return "—";
  const dms = splitLongitudeDms(value);
  return `${SIGN_NAMES[dms.signIndex + 1]} ${dms.deg}°${String(dms.min).padStart(2, "0")}′${String(dms.sec).padStart(2, "0")}″`;
}

export function signDegreeLabel(sign: unknown, value: unknown): string {
  if (typeof value !== "number" || !Number.isFinite(value)) return signLabel(sign);
  return `${signLabel(sign)} ${formatDms(value)}`;
}

export function withinSignDegreeLabel(value: unknown): string {
  if (typeof value !== "number" || !Number.isFinite(value)) return "—";
  return formatSignLonDms(value);
}

export function fixedLabel(value: unknown, digits: number): string {
  return typeof value === "number" && Number.isFinite(value) ? value.toFixed(digits) : "—";
}

export function valueLabel(value: unknown): string {
  if (typeof value === "string") return value || "—";
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  if (typeof value === "boolean") return value ? "是" : "否";
  if (isObject(value)) {
    for (const key of ["label", "planet", "key", "name", "signLabel"] as const) {
      const candidate = value[key];
      if (typeof candidate === "string" && candidate) return candidate;
    }
  }
  return "暂无数据";
}

export function Unavailable({ children }: { children: React.ReactNode }) {
  return <ResultFeedback compact empty={children} />;
}

export function IndiaShadTable({
  headers,
  autoScroll = false,
  children,
}: {
  headers: readonly string[];
  autoScroll?: boolean;
  children: React.ReactNode;
}) {
  return (
    <SharedTable
      density="compact"
      containerProps={autoScroll ? { style: { overflowX: "auto" } } : SCROLL_REGION_PROPS}
      className="xuanyu-india-shad-table"
    >
      <thead><tr>{headers.map((h) => <th key={h}>{h}</th>)}</tr></thead>
      <tbody>{children}</tbody>
    </SharedTable>
  );
}

export function gocharaVerdictLabel(row: VedicRecord, missing = "吉凶待定"): string {
  const verdictInput = {
    good: typeof row.good === "boolean" ? row.good : null,
    auspicious: typeof row.auspicious === "boolean" ? row.auspicious : null,
    vedhaBy: typeof row.vedhaBy === "string" ? row.vedhaBy : null,
  };
  const good = gocharaGood(verdictInput);
  const verdict = good === true ? "吉位" : good === false ? "凶位" : missing;
  const blocker = gocharaVedhaBlocker(verdictInput);
  return blocker ? `${verdict} · 被遮 Vedha（${blocker}）` : verdict;
}

export function TransitTable({ rows, caption }: { rows: VedicRecord[]; caption: string }) {
  if (!rows.length) return <Unavailable>{caption}暂无行运数据。</Unavailable>;
  return (
    <ul className="xuanyu-india-data-list xuanyu-india-reference-list">
      {rows.map((row) => {
        const avRec = asRecord(row.av);
        const bindus = gocharaAvText(
          avRec
            ? {
                savBindu: typeof avRec.savBindu === "number" || typeof avRec.savBindu === "string" ? avRec.savBindu : null,
                bavBindu: typeof avRec.bavBindu === "number" || typeof avRec.bavBindu === "string" ? avRec.bavBindu : null,
              }
            : null,
          "display",
        );
        return (
          <li className="xuanyu-india-reference-row" key={`${caption}-${String(row.planet ?? "")}`}>
            <strong>{valueLabel(row.planetLabel ?? row.planet)}</strong>
            <span className="xuanyu-india-reference-value">
              <strong>
                {typeof row.house === "number" ? `第 ${row.house} 宫` : "宫位暂无数据"} · {signLabel(row.signLabel ?? row.sign)}
              </strong>
              <small>{gocharaVerdictLabel(row)}{bindus ? ` · ${bindus}` : ""}</small>
            </span>
          </li>
        );
      })}
    </ul>
  );
}
