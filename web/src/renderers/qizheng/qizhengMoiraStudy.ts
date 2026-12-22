import { useEffect, useState } from 'react';
import { canonicalSourceValue } from '../../ai/sourceIdentity';
import {
  getPersistentChart,
  getPersistentChartSync,
  setPersistentChart,
} from '../../platform/chartPersistentCache';
import { invokeUniversalBackendRpc } from '../../platform/tauriBridge';
import { DIZHI, TEN_GOD_ALT, TEN_GOD_ORG } from './qizhengConstants';

interface MoiraStudyRequest {
  chartObj: object;
  params: object;
  transitChartObj?: object;
  transitParams?: object;
}

interface MoiraGodHit {
  zi: string;
  gods?: string[];
  goodGods?: string[];
  neutralGods?: string[];
  badGods?: string[];
  taisuiGods?: string[];
}

export interface MoiraYearContext {
  yearPole?: string;
  yearStar?: string;
  groups?: Array<{
    main: string;
    mainStar?: string;
    items: Array<{ name: string; star?: string }>;
  }>;
}

interface MoiraStudyResult {
  godHits?: MoiraGodHit[];
  transitGodHits?: MoiraGodHit[];
  yearStars?: { birth?: MoiraYearContext; transit?: MoiraYearContext };
}

export function useQizhengMoiraStudy(request: MoiraStudyRequest | null) {
  const cacheKey = request
    ? canonicalSourceValue([request.params, request.transitParams ?? null])
    : null;
  const syncHit = cacheKey ? getPersistentChartSync<MoiraStudyResult>('qizheng-moira', cacheKey) : null;
  const [resolved, setResolved] = useState<{ request: MoiraStudyRequest; value: MoiraStudyResult | null }>();
  useEffect(() => {
    if (!request || !cacheKey) return;
    const immediate = getPersistentChartSync<MoiraStudyResult>('qizheng-moira', cacheKey);
    if (immediate) {
      setResolved({ request, value: immediate });
      return;
    }
    let current = true;
    void (async () => {
      let value: MoiraStudyResult | null = await getPersistentChart<MoiraStudyResult>('qizheng-moira', cacheKey);
      if (!current) return;
      if (!value) {
        try {
          const response = await invokeUniversalBackendRpc<{ ResultCode: number; Result?: MoiraStudyResult }>('qizheng/moira', request);
          if (response?.ResultCode === 0) {
            value = response.Result ?? null;
            if (value) setPersistentChart('qizheng-moira', cacheKey, value);
          }
        } catch { /* 规则服务未取数时，神煞沿用盘面已有数据。 */ }
      }
      if (current) setResolved({ request, value });
    })();
    return () => { current = false; };
  }, [request, cacheKey]);
  if (syncHit) return syncHit;
  return resolved?.request === request ? resolved.value : undefined;
}

export function moiraGodBranches(hits: MoiraGodHit[] | undefined): Record<string, string[]> {
  const branches = new Map<string, Set<string>>();
  for (const hit of hits ?? []) {
    if (!DIZHI.includes(hit.zi)) continue;
    const gods = branches.get(hit.zi) ?? new Set<string>();
    for (const items of [hit.gods, hit.goodGods, hit.neutralGods, hit.badGods, hit.taisuiGods]) {
      for (const name of items ?? []) {
        if (name) gods.add(name);
      }
    }
    if (gods.size) branches.set(hit.zi, gods);
  }
  return Object.fromEntries([...branches].map(([branch, gods]) => [branch, [...gods]]));
}

// Moira 的替代年曜表在天贵对应位留空，其余主项按原序取名。
const ALT_GOD_NAMES = new Map(TEN_GOD_ORG.filter(name => name !== '天贵').map((name, index) => [name, TEN_GOD_ALT[index]]));

export function moiraTenGodName(name: string, sequence: unknown) {
  return sequence === 'alt' ? ALT_GOD_NAMES.get(name) ?? name : name;
}
