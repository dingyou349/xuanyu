import type { ReactNode } from "react";
import { Table as SharedTable } from "@/components/ui/table";
import { KeyValueRow as SharedKeyValueRow } from "@/components/shared/KeyValueRow";
import { InspectorSection } from "../../components/workbench/InspectorSection";
import type { JinKouBranchRelation, JinKouRow } from "./jinKouTypes";

export interface JinKouNoteEntry {
  title?: string;
  text?: string;
}

export interface JinKouGridColumn {
  key: string;
  label: string;
}

export const text = (value: unknown): string => {
  if (Array.isArray(value)) return value.map(text).filter(Boolean).join("、");
  return typeof value === "string" || typeof value === "number" ? String(value) : "";
};

export const list = <T,>(value: readonly T[] | undefined | null): readonly T[] =>
  Array.isArray(value) ? value : [];

export const valueOrDash = (value: unknown) => text(value) || "—";

export function mapRows(value: unknown): Array<[string, unknown]> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return [];
  return Object.entries(value as Record<string, unknown>).filter(
    ([, item]) => typeof item === "string" || typeof item === "number" || Array.isArray(item),
  );
}

export function Card({ title, children }: { title: string; children: ReactNode }) {
  return <InspectorSection title={title} className="jinkou-info-card">{children}</InspectorSection>;
}

export function Rows({ rows, empty = "暂无数据" }: { rows: Array<[string, unknown]>; empty?: string }) {
  return rows.length ? (
    <dl className="jinkou-info-rows">
      {rows.map(([key, value], index) => (
        <SharedKeyValueRow as="div" key={`${key}-${index}`} label={<>{key}</>} value={<>{valueOrDash(value)}</>} />
      ))}
    </dl>
  ) : (
    <p className="jinkou-empty">{empty}</p>
  );
}

export function Notes({ entries, empty }: { entries: readonly JinKouNoteEntry[]; empty?: string }) {
  return entries.length ? (
    <div className="jinkou-notes">
      {entries.map((entry, index) => (
        <div className="jinkou-note" key={`${entry.title || "note"}-${index}`}>
          {entry.title && <strong>{entry.title}</strong>}
          {entry.text && <p>{entry.text}</p>}
        </div>
      ))}
    </div>
  ) : empty ? (
    <p className="jinkou-empty">{empty}</p>
  ) : null;
}

export function Grid({
  rows,
  columns,
}: {
  rows: ReadonlyArray<Record<string, unknown>>;
  columns: readonly JinKouGridColumn[];
}) {
  return (
    <SharedTable density="compact" containerProps={{ className: "jinkou-table-wrap" }} className="jinkou-table">
      <thead>
        <tr>
          {columns.map((col) => (
            <th key={col.key} scope="col">{col.label}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, index) => (
          <tr key={`${text(row.label) || text(row.fang) || "row"}-${index}`}>
            {columns.map((col) => (
              <td key={col.key}>{valueOrDash(row[col.key])}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </SharedTable>
  );
}

const ZHI = Array.from("子丑寅卯辰巳午未申酉戌亥");

export function RelationDiagram({
  rows,
  relations,
}: {
  rows: readonly JinKouRow[];
  relations: readonly JinKouBranchRelation[];
}) {
  if (!rows.length) return null;
  const position = (index: number) => {
    const angle = ((-90 + index * 30) * Math.PI) / 180;
    return { x: 130 + 104 * Math.cos(angle), y: 130 + 104 * Math.sin(angle) };
  };
  const labels = new Map<string, string>();
  rows.forEach((row) => {
    if (row?.branch && ZHI.includes(row.branch)) labels.set(row.branch, text(row.label));
  });
  return (
    <svg viewBox="0 -24 260 288" className="jinkou-relation-diagram" role="img" aria-label="地支刑冲合害破关系图">
      <circle cx="130" cy="130" r="104" className="jinkou-relation-ring" />
      {relations.map((relation, index) => {
        const a = ZHI.indexOf(relation.a);
        const b = ZHI.indexOf(relation.b);
        if (a < 0 || b < 0) return null;
        const pa = position(a);
        const pb = position(b);
        const type = text(relation.type);
        const tone = type === "合" || type === "三合" ? "he" : type === "冲" ? "chong" : "other";
        return (
          <line
            key={index}
            x1={pa.x}
            y1={pa.y}
            x2={pb.x}
            y2={pb.y}
            className={`jinkou-relation-${tone}`}
            strokeDasharray={["刑", "害", "破"].includes(type) ? "5 4" : undefined}
          >
            <title>{`${relation.a}${type}${relation.b}`}</title>
          </line>
        );
      })}
      {ZHI.map((branch, index) => {
        const point = position(index);
        const label = labels.get(branch);
        return (
          <g key={branch}>
            <circle cx={point.x} cy={point.y} r={label ? 16 : 12} className={label ? "jinkou-relation-node is-selected" : "jinkou-relation-node"} />
            <text x={point.x} y={point.y + 5} textAnchor="middle" className="jinkou-relation-branch">{branch}</text>
            {label && <text x={point.x} y={point.y - 21} textAnchor="middle" className="jinkou-relation-label">{label}</text>}
          </g>
        );
      })}
    </svg>
  );
}
