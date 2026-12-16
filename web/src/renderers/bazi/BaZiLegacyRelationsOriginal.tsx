import React from "react";
import { isRecord, type BaZiFourColumns, type BaZiRelationItemNode } from "./baziTypes";

/** PC GanHeCong.js and ZiHeCong.js grouping and display rules. */
const GAN_GROUPS = [
  ["ganHe","合","join"], ["ganCong","冲","clash"],
] as const;
const ZHI_GROUPS = [
  ["ziHe6","合","join"],["ziHe3","拱","join"],["ziHui","会","join"],
  ["ziXing","刑","plain"],["ziCong","冲","clash"],
  ["ziCuan","穿","plain"],["ziPo","破","plain"],
] as const;

type RelationMode="join"|"clash"|"plain";
function itemText(item:unknown) {
  if (!isRecord(item)) return "";
  const node = item as BaZiRelationItemNode;
  return String(node.cell || "")+"（"+String(node.zhu || "")+"）";
}
export function legacyOriginalRelationItems(
  data:unknown, mode: RelationMode
):string[] {
  if (!isRecord(data)) return [];
  return Object.entries(data).flatMap(([key,unknownVal])=>{
    if (!Array.isArray(unknownVal)) return [];
    const items: unknown[] = unknownVal;
    if (!items.length || (mode==="clash" && items.length<2)) return [];
    if (mode==="join") return [items.map(itemText).join("　")+"　→　"+key];
    if (mode==="clash") return [itemText(items[0])+"　冲　"+itemText(items[1])];
    return [items.map(itemText).join("　")];
  });
}
export function BaZiLegacyRelationsPanel({
  four, dimension,
}: {four:BaZiFourColumns|null|undefined;dimension:"gan"|"zhi"}) {
  const groups=dimension==="gan"?GAN_GROUPS:ZHI_GROUPS;
  return <div className="xuanyu-bazi-legacy-card-list xuanyu-bazi-legacy-relations"
    aria-label={dimension==="gan"?"天干合冲":"地支合拱会刑冲穿破"}>
    {groups.map(([key,title,mode])=>{
      const items=legacyOriginalRelationItems(four?.[key],mode);
      return <section key={key}>
        <h3>{title}</h3>
        {items.length?items.map((line,i)=><p key={i}>{line}</p>)
          :<p className="xuanyu-bazi-legacy-empty">暂无资料</p>}
      </section>;
    })}
  </div>;
}
