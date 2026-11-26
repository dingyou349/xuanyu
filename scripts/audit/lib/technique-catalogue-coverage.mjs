// These leaves open tools or content rather than producing one technique result.
const nonCalculatingEntries = {
  aianalysis: '问策按用户配置调用模型，覆盖本机快照与请求编排，模型文本无固定盘面金标。',
  xuanshi: '玄学史是专题与史料检索入口，资料读取与筛选使用各自的能力回归。',
  astrodata: '数据库加载名人资料，选中资料后由目标技法出盘。',
  smalltools: '小工具汇集多种独立操作，使用各工具的输入和能力回归。',
};

export function classifyTechniqueCatalogue(catalogue, scenarios, summary, widths, repetitions, requireRuns) {
  const claimed = new Set();
  const errors = [];
  let resultEntries = 0;
  let toolEntries = 0;

  function classify(id, label, family) {
    const matches = Object.entries(scenarios).filter(([, item]) => item.label === label && item.family === family);
    const scenario = matches.length === 1 ? matches[0][0] : null;
    const reason = family === undefined ? nonCalculatingEntries[id] : undefined;
    const completed = (width, phase) => summary.some(row =>
      row.kind === scenario && row.width === width && row.phase === phase && row.succeeded === repetitions);
    const firstResultWidths = widths.filter(width => completed(width, 'first'));
    if (scenario && !reason) {
      resultEntries++;
      if (claimed.has(scenario)) errors.push(`入口重复覆盖：${label}`);
      claimed.add(scenario);
      if (requireRuns) {
        const phases = scenarios[scenario].independentInput ? ['first', 'revisit'] : ['first', 'revisit', 'profile-change'];
        for (const width of widths) for (const phase of phases) {
          if (!completed(width, phase)) errors.push(`结果回归缺少 ${label} / ${width}px / ${phase}`);
        }
      }
    } else if (!matches.length && reason) {
      toolEntries++;
    } else {
      errors.push(`技法入口需要唯一分类：${label}`);
    }
    return { label, scenario, firstResultWidths, ...(reason ? { reason } : {}) };
  }

  const entries = catalogue.map(({ id, label, children }) => children.length
    ? { id, label, scenario: null, firstResultWidths: [], children: children.map(child => classify(id, child, id)) }
    : { id, ...classify(id, label), children: [] });
  for (const kind of Object.keys(scenarios)) {
    if (!claimed.has(kind)) errors.push(`计时场景没有对应入口：${kind}`);
  }
  return { entries, resultEntries, toolEntries, errors };
}

export function compareCatalogueOracles(entries, oracleKinds) {
  const leaves = entries.flatMap(entry => entry.children.length ? entry.children : [entry])
    .flatMap(({ scenario, label }) => scenario ? [{ scenario, label }] : []);
  const knownKinds = new Set(leaves.map(leaf => leaf.scenario));
  const registered = new Set(oracleKinds);
  const missing = leaves.filter(leaf => !registered.has(leaf.scenario));
  return {
    registered: leaves.length - missing.length,
    missing,
    unknown: [...registered].filter(kind => !knownKinds.has(kind)),
  };
}
