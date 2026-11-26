import React from "react";
import { collectBaZiPillarGods } from "./baziPillarGodsSource";
import { filterBaziShenShaByGroups, type BaZiShenShaGroups } from "./baziShenShaGroupsSource";

/** Consistent source-only ShenSha filtering for the four-pillars simple cards. */
export function BaZiSimpleGods({pillar, groups}: {pillar:any; groups?:BaZiShenShaGroups}) {
  const gods=filterBaziShenShaByGroups(collectBaZiPillarGods(pillar),groups);
  if(!gods.length) return null;
  return <div className="pillar-shensha-box">{gods.map(g=>
    <span key={g} className="shensha-chip">{g}</span>
  )}</div>;
}
