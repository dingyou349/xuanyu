import { Table as SharedTable, TableCell as Td } from "@/components/ui/table";
import { Card as SharedCard, CardContent } from "@/components/ui/card";
import { SectionHeader } from "@/components/shared/SectionHeader";
import { KeyValueRow } from "@/components/shared/KeyValueRow";
import { Button as ShadcnButton } from "@/components/ui/button";
import { BRANCHES, ZODIAC, STARS, gradeOf, daoOf, starLabel, daoLabel, type YiZhangJingModel } from "../../platform/yizhangjing";
import type { YiZhangJingShenshaHit } from "./yizhangjingTypes";

const gradeClass = (grade: string) => grade === "上品" ? "text-xy-gold" : grade === "下品" ? "text-xy-danger" : "text-xy-text-secondary";
const stripParen = (s: unknown) => `${s || ""}`.replace(/\(.*\)/, "");

export type YiZhangJingPalaceRelation = "selected" | "opposite" | "trine" | "none";

export function yiZhangJingPalaceRelation(index: number, selectedIndex: number | null): YiZhangJingPalaceRelation {
  if (selectedIndex === null) return "none";
  const norm = ((index % 12) + 12) % 12;
  const sel = ((selectedIndex % 12) + 12) % 12;
  if (norm === sel) return "selected";
  if (norm === (sel + 6) % 12) return "opposite";
  if (norm === (sel + 4) % 12 || norm === (sel + 8) % 12) return "trine";
  return "none";
}

export function YiZhangJingPalaceBanner({
  model,
  selectedIdx,
  shenshaByPalace,
  onClear,
}: {
  model: YiZhangJingModel;
  selectedIdx: number;
  shenshaByPalace: Record<string, string[]>;
  onClear: () => void;
}) {
  const naming = model.naming || "A";
  const gradeSet = model.gradeSet === "variant" ? "variant" : undefined;
  const branch = BRANCHES[selectedIdx];
  const zodiac = ZODIAC[selectedIdx];
  const star = STARS[selectedIdx];
  const grade = gradeOf(star, gradeSet);
  const dao = daoLabel(daoOf(selectedIdx), model.daoTerm);
  const renshiItem = (model.renshi || []).find((item) => item.idx === selectedIdx);
  const palaceTitle = renshiItem ? stripParen(renshiItem.palace) : `${branch}宫`;
  const oppIdx = (selectedIdx + 6) % 12;
  const trineA = (selectedIdx + 4) % 12;
  const trineB = (selectedIdx + 8) % 12;
  const hits = renshiItem ? (shenshaByPalace[renshiItem.palace] || []) : [];

  return (
    <SharedCard as="section" size="sm" className="yizhangjing-palace-callout min-w-0 gap-0 py-0 wrap-anywhere" data-testid="yizhangjing-selected-palace">
      <SectionHeader
        title={`已选宫位 · ${branch}${zodiac} · ${palaceTitle}`}
        titleAs="h3"
        action={
          <ShadcnButton type="button" size="sm" variant="ghost" onClick={onClear}>
            清除选中
          </ShadcnButton>
        }
      />
      <CardContent className="yizhangjing-info-section">
        <KeyValueRow label="落宫星曜" value={`${starLabel(star, naming)}（${dao} · ${grade}）`} />
        <KeyValueRow label="三方四正" value={`对宫 ${BRANCHES[oppIdx]}（${starLabel(STARS[oppIdx], naming)}） · 三合 ${BRANCHES[trineA]}、${BRANCHES[trineB]}`} />
        {renshiItem?.meaning ? <KeyValueRow label="宫位寓意" value={renshiItem.meaning} /> : null}
        {hits.length > 0 ? <KeyValueRow label="落宫神煞" value={hits.join("、")} /> : null}
      </CardContent>
    </SharedCard>
  );
}

export function renderYiZhangJingRenshiTab(
  m: YiZhangJingModel,
  selectedPalaceIdx: number | null,
  onClearPalace: () => void,
) {
  const shensha: Record<string, string[]> = {};
  ((m.shenshaHits || []) as YiZhangJingShenshaHit[]).forEach((h) => { shensha[h.palace] = (shensha[h.palace] || []).concat(h.name); });
  return (
    <div className="grid min-w-0 gap-2">
      {selectedPalaceIdx !== null ? (
        <YiZhangJingPalaceBanner model={m} selectedIdx={selectedPalaceIdx} shenshaByPalace={shensha} onClear={onClearPalace} />
      ) : null}
      <SharedCard as="section" size="sm" className="min-w-0 gap-0 py-0 wrap-anywhere">
        <SectionHeader title="人事十二宫（命宫起顺布）" titleAs="h3" />
        <CardContent className="yizhangjing-info-section">
          <SharedTable density="compact" wrap aria-label="人事十二宫">
            <thead><tr><th>宫位</th><th>支·星</th><th>品级</th><th>寓意</th></tr></thead>
            <tbody>
              {(m.renshi || []).map((g, i) => {
                const isSelected = selectedPalaceIdx !== null && g.idx === selectedPalaceIdx;
                const rowClass = [i === 0 ? "yizhangjing-ming-row" : "", isSelected ? "yizhangjing-selected-row" : ""].filter(Boolean).join(" ") || undefined;
                return (
                  <tr key={i} className={rowClass} data-selected-palace={isSelected ? "true" : undefined}>
                    <th scope="row">
                      {stripParen(g.palace)}
                      {shensha[g.palace] ? <span className="ms-0.5 text-xy-gold">·</span> : null}
                    </th>
                    <Td>{g.branch}·<b>{g.label || g.star}</b></Td>
                    <Td><span className={gradeClass(g.grade || "")}>{g.grade}</span></Td>
                    <Td>{g.meaning || "—"}</Td>
                  </tr>
                );
              })}
            </tbody>
          </SharedTable>
          {Object.keys(shensha).length ? <p className="yizhangjing-info-note">带·点的宫位有合参神煞落入（详见「神煞」页）。</p> : null}
        </CardContent>
      </SharedCard>
    </div>
  );
}
