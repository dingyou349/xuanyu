import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { prepareSingleTechniqueResults } from '../src/ai/pairComputation';
import oracle from './fixtures/ai-shusuan-mount-reference-expanded.json';

// These fixtures execute the installed reference's actual mount wrappers and
// Bazi / Shusuan algorithms. Each Heluo option case was selected because the
// reference output changes for that birth when that option is changed.
const previousTimezone = process.env.TZ;
beforeAll(() => { process.env.TZ = 'Asia/Shanghai'; });
afterAll(() => {
  if (previousTimezone === undefined) delete process.env.TZ;
  else process.env.TZ = previousTimezone;
});

describe('邵子参评数自动挂载：参考端全文', () => {
  it.each(oracle.canping)('$id', async item => {
    const source = { id: item.id, params: item.params, settings: { canping: item.opts }, result: {} };
    const result = await prepareSingleTechniqueResults(source, ['canping']);
    expect(result.self.canping?.status).toBe('ready');
    expect(result.self.canping?.content).toBe(item.expected);
  });
});

describe('河洛理数自动挂载：参考端全文与各法门', () => {
  it.each(oracle.heluo)('$id', async item => {
    const source = { id: item.id, params: item.params, settings: { heluo: item.opts }, result: {} };
    const result = await prepareSingleTechniqueResults(source, ['heluo']);
    expect(result.self.heluo?.status).toBe('ready');
    expect(result.self.heluo?.content).toBe(item.expected);
    if (Object.keys(item.opts).length) {
      const baseline = await prepareSingleTechniqueResults({ ...source, settings: { heluo: {} } }, ['heluo']);
      expect(baseline.self.heluo?.status).toBe('ready');
      expect(baseline.self.heluo?.content).not.toBe(item.expected);
    }
  });
});
