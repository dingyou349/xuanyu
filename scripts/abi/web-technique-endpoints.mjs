import { runInNewContext } from 'node:vm';

// These are the production Web bridge's two allowlists, including their computed aliases.
export function webTechniqueEndpoints(source) {
  const endpoints = new Set();
  for (const name of ['WEB_REFERENCE_TECHNIQUE_ENDPOINTS', 'WEB_PREDICTIVE_ENDPOINTS']) {
    const expression = source.split(`const ${name} = new Set([`)[1]?.split(']);')[0];
    if (!expression) throw Error('Missing browser endpoint catalogue ' + name);
    for (const entry of runInNewContext(`Array.from(new Set([${expression}]))`, {}, { timeout: 500 })) {
      endpoints.add(entry.replace(/^\/+/, ''));
    }
  }
  return endpoints;
}
