import { useMemo, useState, type ReactNode } from "react";
import { Input as ShadcnInput } from "@/components/ui/input";
import type { LiurenPanels } from "../../platform/liureng/panels";
import { BIFA_XINJUE_NOS, type LiurenBiFaItem } from "./liurenTypes";

export function DeckSection({
  title,
  badge,
  children,
}: {
  title?: string;
  badge?: string;
  children: ReactNode;
}) {
  return (
    <div className="liuren-deck-card">
      {title && (
        <div className="liuren-deck-card-head">
          <h4 className="liuren-deck-card-title">{title}</h4>
          {badge && <span className="liuren-deck-badge">{badge}</span>}
        </div>
      )}
      {children}
    </div>
  );
}

export function BiFaBrowseBlock({ panels }: { panels: LiurenPanels }) {
  const [query, setQuery] = useState("");
  const q = query.trim();
  const bifaAll = panels.bifaAll as LiurenBiFaItem[];
  const filtered = useMemo(
    () =>
      q
        ? bifaAll.filter((b) => `${b.no}${b.name}${b.verse || ""}${b.explain}`.includes(q))
        : bifaAll,
    [bifaAll, q],
  );
  return (
    <details className="liuren-deck-fold" data-testid="liuren-bifa-all-fold">
      <summary>{`全部毕法检索（${bifaAll.length} 条）`}</summary>
      <div className="liuren-deck-fold-body">
        <ShadcnInput
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="检索法名 / 关键词（如：前后引从、魁度天门）"
          aria-label="毕法检索"
          className="liuren-bifa-search"
        />
        <div className="liuren-note-box">
          <strong>异文校勘（百法）：</strong>
          第 8 法「不正/不专」、第 37 法「三等论/三等讼」（以论为正）、第 38 法「卦体/课体」、第 51/52 法正为 51「魁度天门」、52「罡塞鬼户」。
        </div>
        <div role="list" aria-label="全部毕法条目" className="liuren-bifa-list">
          {filtered.map((item) => (
            <div key={item.no} role="listitem" className="liuren-bifa-row">
              <div className="liuren-bifa-row-title">
                <span>{`${item.no}. ${item.name}`}</span>
                {BIFA_XINJUE_NOS.includes(item.no) ? (
                  <span className="liuren-bifa-tier">读法心诀</span>
                ) : item.tier !== "A" ? (
                  <span className="liuren-bifa-tier">须人工核</span>
                ) : null}
              </div>
              <p className="liuren-body-text">{item.explain}</p>
            </div>
          ))}
        </div>
        <p className="liuren-hint-text">断诀烈度须合时令旺衰、年命制化，非定数。</p>
      </div>
    </details>
  );
}
