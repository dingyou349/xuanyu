import { fireEvent, screen } from "@testing-library/react";

type End = "起始" | "结束";

export function readZeriScanMoment(end: End): { date: string; time: string } {
  const text = screen.getByRole("button", { name: `找局${end}` }).textContent || "";
  const match = /(\d{4}-\d{2}-\d{2})(?:\s+(\d{2}:\d{2}))?/.exec(text);
  if (!match) throw new Error(`未显示找局${end}时间：${text}`);
  return { date: match[1], time: match[2] || "00:00" };
}

/** Drive the same double-click digit entry used by the reference workbench. */
export function setZeriScanMoment(end: End, patch: { date?: string; time?: string }) {
  const before = readZeriScanMoment(end);
  const date = patch.date || before.date;
  const time = patch.time || before.time;
  fireEvent.doubleClick(screen.getByRole("button", { name: `找局${end}` }));
  fireEvent.change(screen.getByLabelText(`找局${end}快捷时间`), {
    target: { value: `${date.replaceAll("-", "")}${time.replaceAll(":", "")}00` },
  });
}
