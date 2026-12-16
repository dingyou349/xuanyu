import { SUPPORTED_TECHNIQUES } from '../aiTechniqueContext';
import { buildPairTechniqueContext, buildSingleTechniqueContext, pairComputationSignature, type PairComputedResults } from './pairContext';
import { sourceSignature } from './sourceIdentity';
import type { TechniqueSnapshotRecord } from './techniqueSnapshots';
import type { OrchestrationCandidate } from './orchestration';

/** Never attach a snapshot that cannot be attributed to the active chart. */
export function orchestrationCandidates({chart,partner,keys,computed,snapshots,requiredSourceSignature,singleComputed,singleKeys}: {
  chart:object | null | undefined; partner:object | null | undefined; keys:string[]; computed:PairComputedResults|null;
  snapshots?:TechniqueSnapshotRecord[]; requiredSourceSignature?:string; singleComputed?:PairComputedResults|null; singleKeys?:string[];
}): { candidates:OrchestrationCandidate[]; unavailable:string[] } {
  if(!chart || (requiredSourceSignature!==undefined && requiredSourceSignature!==sourceSignature(chart)))
    return {candidates:[],unavailable:[]};
  const candidates:OrchestrationCandidate[]=[], unavailable:string[]=[];
  const single = !partner && singleKeys && singleComputed?.signature === pairComputationSignature(chart, null, singleKeys)
    ? singleComputed : null;
  for(const key of [...new Set(keys)]){
    const label=SUPPORTED_TECHNIQUES.find(item=>item.key===key)?.name||key;
    let context;
    if(partner){
      // Computed results belong to the complete selection. Scope the proven
      // results to one key before asking the pair builder to render it.
      const isolated=computed?.signature===pairComputationSignature(chart,partner,keys)?{...computed,signature:pairComputationSignature(chart,partner,[key]),
        relationships:computed.relationships.filter(layer=>layer.key===`relationship:${key}` || layer.key.startsWith(`relationship:${key}:`))}:null;
      context=buildPairTechniqueContext(chart,partner,[key],{computed:isolated});
    }else {
      const isolated = single ? {...single, signature: pairComputationSignature(chart, null, [key])} : null;
      context=buildSingleTechniqueContext(chart,[key],{
        computed:isolated, snapshots, requiredSourceSignature, includeMountedSnapshots:Boolean(single),
      });
    }
    if(!context.techniquesUsed.length){unavailable.push(label);continue;}
    const marker='\n（本技法数据超过预算，后续内容已截断。）';
    const text=context.fullText.length>24000?context.fullText.slice(0,24000-marker.length)+marker:context.fullText;
    if(candidates.length<4)candidates.push({key,label,context:text});else unavailable.push(`${label}（超出四项上限）`);
  }
  return {candidates,unavailable};
}
