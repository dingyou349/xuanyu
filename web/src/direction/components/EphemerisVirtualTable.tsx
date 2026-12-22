import { observeElementRect, useVirtualizer, type Rect } from "@tanstack/react-virtual";
import { useRef, type ReactNode } from "react";
import { Table as SharedTable } from "@/components/ui/table";
import type { UnknownRecord } from "../directionTypes";

export type EphemerisTableColumn = {
  title: ReactNode;
  get: (row: UnknownRecord) => ReactNode;
};

const FALLBACK_RECT: Rect = { width: 800, height: 520 };

function observeTableRect<T extends Element>(
  instance: Parameters<typeof observeElementRect<T>>[0],
  cb: (rect: Rect) => void,
) {
  return observeElementRect(instance, (rect) => {
    cb(rect.height > 0 ? rect : FALLBACK_RECT);
  });
}

export function EphemerisVirtualTable({
  title,
  rows,
  columns,
  hideDesktopTitle = false,
}: {
  title: string;
  rows: UnknownRecord[];
  columns: EphemerisTableColumn[];
  hideDesktopTitle?: boolean;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const useVirtual = rows.length >= 60;
  const virtualizer = useVirtualizer({
    count: useVirtual ? rows.length : 0,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => 34,
    overscan: 10,
    enabled: useVirtual,
    initialRect: FALLBACK_RECT,
    observeElementRect: observeTableRect,
  });

  const virtualRows = useVirtual ? virtualizer.getVirtualItems() : [];
  const paddingTop = virtualRows.length > 0 ? virtualRows[0]!.start : 0;
  const paddingBottom =
    virtualRows.length > 0 ? Math.max(0, virtualizer.getTotalSize() - virtualRows[virtualRows.length - 1]!.end) : 0;

  return (
    <section className="desktop-table-container direction-ephemeris-card">
      <h4 className={hideDesktopTitle ? "direction-ephemeris-mobile-title" : undefined}>{title}</h4>
      <p className="direction-ephemeris-scroll-hint">左右滑动查看完整表格</p>
      <SharedTable
        density="compact"
        stickyHeader={useVirtual}
        containerProps={{
          ref: scrollRef,
          className: "direction-ephemeris-table-scroll",
          style: useVirtual ? { maxHeight: "62vh", overflowY: "auto" } : undefined,
          tabIndex: 0,
          role: "region",
          "aria-label": `${title}表格`,
        }}
        className="xuanyu-pd-pixel-table"
        aria-label={title}
      >
        <thead>
          <tr>
            {columns.map((c, i) => (
              <th key={i}>{c.title}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {useVirtual ? (
            <>
              {paddingTop > 0 && (
                <tr aria-hidden="true">
                  <td colSpan={columns.length} style={{ height: `${paddingTop}px`, padding: 0, border: 0 }} />
                </tr>
              )}
              {virtualRows.map((vRow) => {
                const row = rows[vRow.index]!;
                return (
                  <tr key={vRow.key}>
                    {columns.map((c, j) => (
                      <td key={j}>{c.get(row)}</td>
                    ))}
                  </tr>
                );
              })}
              {paddingBottom > 0 && (
                <tr aria-hidden="true">
                  <td colSpan={columns.length} style={{ height: `${paddingBottom}px`, padding: 0, border: 0 }} />
                </tr>
              )}
            </>
          ) : (
            rows.map((r, i) => (
              <tr key={i}>
                {columns.map((c, j) => (
                  <td key={j}>{c.get(r)}</td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </SharedTable>
    </section>
  );
}
