import React, { useEffect, useId, useRef, useState } from "react";
import { Info, X } from "lucide-react";

export interface QizhengMetaRow {
  label: string;
  value: string;
}

export interface QiZhengStageMetaChipProps {
  summary: string;
  title?: string;
  rows: QizhengMetaRow[];
}

/**
 * 盘面精密注记浮层入口：将原先挤在星盘四角的蝇头小字（真太阳时、农历、
 * 经纬度、宿度制、大限算法、日出日落等）收敛为盘底可一键展开的清爽信息卡。
 */
export const QiZhengStageMetaChip: React.FC<QiZhengStageMetaChipProps> = ({
  summary,
  title = "盘面天文与口径注记",
  rows,
}) => {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const visibleRows = rows.filter((item) => item.value.trim().length > 0);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  if (!visibleRows.length) return null;

  return (
    <div ref={wrapRef} className="qizheng-meta-chip-wrap">
      <button
        ref={triggerRef}
        type="button"
        className="qizheng-meta-chip-btn"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label="查看盘面详情"
        title={summary ? `盘面详情 · ${summary}` : "查看盘面天文与口径详情"}
        onClick={() => setOpen((prev) => !prev)}
      >
        <Info size={12} aria-hidden="true" />
        <span className="qizheng-meta-chip-label">盘面详情</span>
      </button>

      {open && (
        <section
          id={panelId}
          role="dialog"
          aria-label={title}
          className="qizheng-meta-popover"
        >
          <header className="qizheng-meta-popover-head">
            <strong>{title}</strong>
            <button
              type="button"
              className="qizheng-meta-popover-close"
              aria-label="关闭盘面详情"
              onClick={() => {
                setOpen(false);
                triggerRef.current?.focus();
              }}
            >
              <X size={13} aria-hidden="true" />
            </button>
          </header>
          <dl className="qizheng-meta-popover-grid">
            {visibleRows.map((row) => (
              <div key={row.label} className="qizheng-meta-popover-row">
                <dt>{row.label}</dt>
                <dd>{row.value}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}
    </div>
  );
};
