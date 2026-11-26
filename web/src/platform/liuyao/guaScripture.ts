import { resolveAssetUrl } from '../../utils/assetPath';

export type GuaScripture = {
  ord?: number;
  name?: string;
  guaname?: string;
  abrname?: string;
  desc?: string;
  卦辞?: string;
  爻辞?: string[];
  爻象?: string[];
  彖?: string;
  象?: string;
  url?: string;
};

const cache = new Map<string, Promise<GuaScripture>>();

export function guaScriptureKey(yao?: number[] | null): string {
  if (!Array.isArray(yao) || yao.length !== 6) return '';
  return yao.map(value => (Number(value) ? 1 : 0)).join('');
}

/** Read one immutable entry from the original packaged hexagram library. */
export async function loadGuaScripture(key: string): Promise<GuaScripture> {
  if (!/^[01]{6}$/.test(key)) throw Error(`非法的六爻串「${key}」`);
  const existing = cache.get(key);
  if (existing) return existing;
  const path = `data/auxiliary/gua/${key}.json`;
  const request = fetch(resolveAssetUrl(path)).then(async response => {
    if (!response.ok) throw Error(`随包卦库 ${path} HTTP ${response.status}`);
    const data = await response.json();
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw Error('随包卦库条目为空');
    return data as GuaScripture;
  });
  cache.set(key, request);
  try {
    return await request;
  } catch (error) {
    if (cache.get(key) === request) cache.delete(key);
    throw error;
  }
}

export function resetGuaScriptureCache(): void {
  cache.clear();
}

/** Initial, mutual and changed hexagram scriptures, in snapshot order. */
export function loadLiuyaoCastScriptures(lines: number[], moving: number[]): Promise<(GuaScripture | undefined)[]> {
  const keys = [
    guaScriptureKey(lines),
    guaScriptureKey([lines[1], lines[2], lines[3], lines[2], lines[3], lines[4]]),
    guaScriptureKey(lines.map((value, index) => moving.includes(index + 1) ? 1 - value : value)),
  ];
  return Promise.all(keys.map(key => loadGuaScripture(key).catch(() => undefined)));
}
