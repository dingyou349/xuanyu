import React from "react";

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
function itemText(item:any) {
  if (!item) return "";
  return String(item.cell || "")+"（"+String(item.zhu || "")+"）";
}
export function legacyOriginalRelationItems(
  data:any, mode: RelationMode
):string[] {
  if (!data || typeof data!=="object") return [];
  return Object.entries(data).flatMap(([key,unknown])=>{
    if (!Array.isArray(unknown)) return [];
    const items=unknown as any[];
    if (!items.length || (mode==="clash" && items.length<2)) return [];
    if (mode==="join") return [items.map(itemText).join("　")+"　→　"+key];
    if (mode==="clash") return [itemText(items[0])+"　冲　"+itemText(items[1])];
    return [items.map(itemText).join("　")];
  });
}
export function BaZiLegacyRelationsPanel({
  four, dimension,
}: {four:any;dimension:"gan"|"zhi"}) {
  const groups=dimension==="gan"?GAN_GROUPS:ZHI_GROUPS;
  return <div className="horosa-bazi-legacy-card-list horosa-bazi-legacy-relations"
    aria-label={dimension==="gan"?"天干合冲":"地支合拱会刑冲穿破"}>
    {groups.map(([key,title,mode])=>{
      const items=legacyOriginalRelationItems(four?.[key],mode);
      return <section key={key}>
        <h3>{title}</h3>
        {items.length?items.map((line,i)=><p key={i}>{line}</p>)
          :<p className="horosa-bazi-legacy-empty">暂无资料</p>}
      </section>;
    })}
  </div>;
}
