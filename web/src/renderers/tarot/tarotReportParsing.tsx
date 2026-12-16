import React from "react";
import { Table as SharedTable } from "@/components/ui/table";
import type { TarotReadingSummary } from "./tarotTypes";

export function parseReportSections(report: string | undefined | null) {
  if (!report) return { sections: {} as Record<string, string>, tail: "" };
  const sections: Record<string, string> = {};
  const regex = /\[([^\]]+)\]\n?([\s\S]*?)(?=(?:\n\[[^\]]+\])|$)/g;
  let match: RegExpExecArray | null;
  let lastIndex = 0;
  while ((match = regex.exec(report)) !== null) {
    const key = match[1].trim();
    const content = match[2].trim();
    sections[key] = content;
    lastIndex = regex.lastIndex;
  }
  let tail = "";
  if (lastIndex < report.length) {
    tail = report.slice(lastIndex).trim();
  }
  return { sections, tail };
}

export function renderMarkdownTable(tableText: string) {
  const lines = tableText.split("\n").map((l) => l.trim()).filter(Boolean);
  const tableLines = lines.filter((l) => l.startsWith("|") && l.endsWith("|"));
  if (tableLines.length >= 2) {
    const parseCells = (line: string) => line.split("|").slice(1, -1).map((c) => c.trim());
    const headers = parseCells(tableLines[0]);
    const isDivider = (line: string) => /^\|(\s*:?-+:?\s*\|)+$/.test(line);
    const rows = tableLines.slice(1).filter((l) => !isDivider(l)).map(parseCells);
    return (
      <SharedTable
        density="compact"
        containerProps={{ className: "tarot-integrated-table-wrapper" }}
        className="tarot-integrated-table"
      >
        <thead>
          <tr>
            {headers.map((h, i) => (
              <th key={i}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, rIdx) => (
            <tr key={rIdx}>
              {row.map((cell, cIdx) => (
                <td key={cIdx} className={cell.includes("逆位") ? "tarot-cell-reversed" : ""}>
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </SharedTable>
    );
  }
  return (
    <div className="tarot-integrated-box">
      {lines.map((line, idx) => (
        <p key={idx} className="tarot-integrated-line">{line}</p>
      ))}
    </div>
  );
}

export function summaryOverview(summary: TarotReadingSummary | null | undefined) {
  if (!summary) return "暂无数据";
  const parts: string[] = [];
  if (typeof summary.total === "number") parts.push(`共 ${summary.total} 张`);
  if (typeof summary.majors === "number") parts.push(`大牌 ${summary.majors}`);
  if (typeof summary.courts === "number") parts.push(`宫廷 ${summary.courts}`);
  if (typeof summary.reversed === "number") parts.push(`逆位 ${summary.reversed}`);
  if (summary.domElementCn || summary.domElement) {
    parts.push(`主导 ${summary.domElementCn || summary.domElement}`);
  }
  if (typeof summary.total === "number" && summary.total > 0 && typeof summary.majors === "number") {
    parts.push(`大牌占比 ${Math.round((100 * summary.majors) / summary.total)}%`);
  }
  return parts.join(" · ") || "暂无数据";
}
