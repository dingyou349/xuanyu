import version from '../fixtures/ai-india-germany-v315-snapshot-delta.json';

export function referenceGermanyMountSnapshot(id: string, historical: string, capture: 'germany' | 'germanyLive' = 'germany'): string {
  const cases: Record<string, Record<string, string>> = version[capture];
  const changes = cases[id];
  if (!changes) throw new Error(`Missing v3.15 Germany reference for ${id}`);
  const applied = new Set<string>();
  const updated = historical.split(/\n\n(?=\[[^\n]+\]\n)/).map(section => {
    const title = /^\[([^\n]+)\]/.exec(section)?.[1];
    if (!title || !Object.hasOwn(changes, title)) return section;
    applied.add(title);
    return changes[title];
  });
  if (applied.size !== Object.keys(changes).length) throw new Error(`Versioned Germany sections differ for ${id}`);
  return updated.join('\n\n');
}
