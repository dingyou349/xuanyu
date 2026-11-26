export function validateBrowserOracle(suite) {
  if (!suite?.reference?.product || !/^[a-f0-9]{40}$/.test(suite.reference.build) ||
      !suite.profile?.date || !suite.profile?.time || !suite.profile?.zone ||
      ![suite.profile.latitude, suite.profile.longitude].every(Number.isFinite) ||
      !['male', 'female'].includes(suite.profile.gender) || !Object.keys(suite.cases ?? {}).length) {
    throw Error('Expected a reference build, full synthetic profile and browser oracle cases');
  }
  if (suite.clock !== undefined && (typeof suite.clock !== 'string' || !Number.isFinite(Date.parse(suite.clock)) ||
      new Date(suite.clock).toISOString() !== suite.clock)) {
    throw Error('Expected the browser oracle clock as a UTC ISO timestamp');
  }
  for (const [key, item] of Object.entries(suite.cases)) {
    if (typeof item?.root !== 'string' || !item.root || (item.scope !== undefined && item.scope !== 'document') ||
        !Array.isArray(item.fields) || !item.fields.length ||
        item.fields.some(field => typeof field?.expected !== 'string' ||
          (Boolean(field.label) === Boolean(field.selector)) || typeof (field.label ?? field.selector) !== 'string' ||
          (field.read !== undefined && (!['svg-title', 'svg-longitude', 'svg-plotted-longitude', 'svg-map-meridian', 'text-sequence', 'aria-label-sequence'].includes(field.read) || !field.selector)) ||
          (field.read === 'svg-longitude' && !/^\d{1,3}\.\d{2}$/.test(field.expected)) ||
          (field.read === 'svg-plotted-longitude' && !/^\d{1,3}\.\d{6}$/.test(field.expected)) ||
          (field.read === 'svg-map-meridian' && !/^-?\d{1,3}\.\d{2}$/.test(field.expected)) ||
          (field.read?.endsWith('-sequence') && !field.expected))) {
      throw Error(`Invalid browser oracle fields for ${key}`);
    }
    if (new Set(item.fields.map(field => field.label ?? field.selector)).size !== item.fields.length) {
      throw Error(`Duplicate browser oracle fields for ${key}`);
    }
    if (item.setup !== undefined && (!Array.isArray(item.setup) || !item.setup.length ||
        item.setup.some(step => !step || typeof step.selector !== 'string' || !step.selector.trim() ||
          (step.value !== undefined && typeof step.value !== 'string') ||
          (step.text !== undefined && (typeof step.text !== 'string' || !step.text.trim())) ||
          (step.label !== undefined && (typeof step.label !== 'string' || !step.label.trim())) ||
          (step.mobileOnly !== undefined && step.mobileOnly !== true) ||
          Object.keys(step).some(name => !['selector', 'value', 'text', 'label', 'mobileOnly'].includes(name))))) {
      throw Error(`Invalid browser oracle setup for ${key}`);
    }
    if (item.action !== undefined && (!Array.isArray(item.action) || !item.action.length ||
        item.action.some(label => typeof label !== 'string' || !label.trim()))) {
      throw Error(`Invalid browser oracle action for ${key}`);
    }
    if (item.randomDraws !== undefined && (!item.action || !Array.isArray(item.randomDraws) || !item.randomDraws.length ||
        item.randomDraws.some(value => !Number.isFinite(value) || value < 0 || value >= 1))) {
      throw Error(`Invalid browser oracle random draws for ${key}`);
    }
  }
  return suite;
}

// This function runs inside the browser, on currently visible result DOM.
export function readBrowserOracle(workbenchSelector, oracle) {
  const onScreen = node => node.getClientRects().length > 0 && getComputedStyle(node).visibility === 'visible';
  const normalize = value => value.replace(/\s+/gu, ' ').trim();
  // Mobile details can be portaled outside the active workbench.
  const root = oracle.scope === 'document' ? document : document.querySelector(workbenchSelector);
  const boards = Array.from(root?.querySelectorAll(oracle.root) ?? []).filter(onScreen);
  if (boards.length !== 1) throw Error(`Expected one visible reference comparison board, found ${boards.length}`);
  const board = boards[0];
  return oracle.fields.map(field => {
    const elements = Array.from(board.querySelectorAll(field.selector ?? 'dt')).filter(onScreen);
    if (field.read === 'text-sequence') {
      return elements.length ? elements.map(node => normalize(node.textContent)).join('\n') : null;
    }
    if (field.read === 'aria-label-sequence') {
      const labels = elements.map(node => node.getAttribute('aria-label'));
      return labels.length && labels.every(Boolean) ? labels.map(normalize).join('\n') : null;
    }
    const matches = field.label
      ? elements.filter(node => normalize(node.textContent) === field.label).map(node => node.nextElementSibling).filter(node => node?.tagName === 'DD' && onScreen(node))
      : elements;
    if (matches.length !== 1) return null;
    if (field.read === 'svg-plotted-longitude') return matches[0].getAttribute('data-longitude');
    if (field.read === 'svg-map-meridian') {
      const [path] = matches;
      const width = Number(path.ownerSVGElement?.getAttribute('width'));
      const height = Number(path.ownerSVGElement?.getAttribute('height'));
      const mapWidth = Math.min(width, 2 * height);
      const x = Array.from(path.getAttribute('d')?.matchAll(/[ML](-?[\d.]+),/gu) ?? [], pair => Number(pair[1]));
      // The default map fits an equirectangular world to the SVG viewport.
      return mapWidth > 0 && x.length > 1 && x.every(point => point === x[0])
        ? ((x[0] - width / 2) / mapWidth * 360).toFixed(2) : null;
    }
    const readsTitle = field.read === 'svg-title' || field.read === 'svg-longitude';
    const node = readsTitle ? matches[0].querySelector(':scope > title') : matches[0];
    if (!node) return null;
    const text = normalize(node.textContent);
    return field.read === 'svg-longitude' ? text.match(/黄经 (\d{1,3}\.\d{2})°(?:\s|$)/u)?.[1] ?? null : text;
  });
}

export function compareBrowserOracle(fields, actual) {
  if (actual.length !== fields.length) throw Error('Browser oracle returned an unexpected field count');
  return fields.map(({ label, selector, expected }, index) => ({
    field: label ?? selector, expected, actual: actual[index], passed: expected === actual[index],
  }));
}
