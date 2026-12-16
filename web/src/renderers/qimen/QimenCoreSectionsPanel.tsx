/**
 * 奇门核心 `sections`（起盘/值符值使/九宫/马星/长生运/金函玉镜/刻家奇门/年家）面板（task-27）。
 *
 * 数据来自固定核心 result 的 `sections`（经 `platform/qimen/corePan.ts` 归一），**逐行如实呈现**：
 * 核心给了什么就显示什么；缺失段不渲染（不生成占位段）。
 */
import type { QimenCoreSection } from "../../platform/qimen/corePan";

export interface QimenCoreSectionsPanelProps {
  sections: QimenCoreSection[];
  /** 覆盖默认标题（例如金函页签里只显示金函相关段） */
  title?: string;
}

export function QimenCoreSectionsPanel({ sections, title = "核心分段（起盘 / 值符值使 / 九宫 / 马星 / 长生运）" }: QimenCoreSectionsPanelProps) {
  if (!Array.isArray(sections) || sections.length === 0) return null;
  return (
    <section aria-label="奇门核心分段" className="qimen-core-sections" style={{ padding: "10px 12px", display: "flex", flexDirection: "column", gap: 10 }}>
      <h4 style={{ margin: 0 }}>{title}</h4>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))", gap: 10 }}>
        {sections.map((section) => (
          <article
            key={section.title}
            aria-label={`核心分段·${section.title}`}
            style={{ border: "1px solid var(--xy-border-strong)", borderRadius: 8, padding: "8px 10px" }}
          >
            <h5 style={{ margin: "0 0 6px" }}>{section.title}</h5>
            <dl style={{ margin: 0, display: "grid", gridTemplateColumns: "auto 1fr", gap: "2px 8px", fontSize: 13 }}>
              {section.rows.map((row, i) => (
                <div key={`${row.label}-${i}`} style={{ display: "contents" }}>
                  <dt style={{ opacity: 0.75 }}>{row.label || "—"}</dt>
                  <dd style={{ margin: 0, wordBreak: "break-word" }}>{row.value || "暂无数据"}</dd>
                </div>
              ))}
            </dl>
          </article>
        ))}
      </div>
    </section>
  );
}
