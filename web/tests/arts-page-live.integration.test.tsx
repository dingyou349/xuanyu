import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { chooseOpenOption } from './helpers/select';

type Step = {
  id: string;
  change?: { label: string; option: string };
  settings: { hdTrueNode: boolean; spiritQuadrant: number; mayanCorrelation: number };
  request: boolean;
};
const planFile = process.env.XUANYU_ZHUFANG_PAGE_PLAN;
const hash = (value: Buffer) => createHash('sha256').update(value).digest('hex');

afterEach(() => {
  vi.restoreAllMocks();
});

test.skipIf(!planFile)('Zhufang normal page selects settings, consumes live native results and saves its snapshot', async () => {
  const plan = JSON.parse(readFileSync(planFile!, 'utf8'));
  const steps = plan.steps as Step[];
  const expectedUrl = plan.candidateOrigin + '/api/v1/predict/native';
  window.XUANYU_API_BASE_URL = plan.candidateOrigin;
  const { ZhufangPanel } = await import('../src/renderers/zhufang/ZhufangPanel');
  const { zhufangSettingsStore } = await import('../src/platform/eastasia/settings');
  const { localZhufangModel } = await import('../src/platform/zhufang/model');
  const { resolveTechniqueSnapshotForChart } = await import('../src/ai/techniqueSnapshots');
  localStorage.clear();
  zhufangSettingsStore.reset();

  const chart = { kind: 'zhufang', name: '诸方验收', params: plan.birth, result: {},
    coreVersion: 'page-models', calculatedAt: plan.clock };
  const trace: Array<Record<string, any>> = [];
  const fetchLive = window.fetch.bind(window);
  vi.spyOn(window, 'fetch').mockImplementation(async (input, init) => {
    expect(String(input)).toBe(expectedUrl);
    expect(init?.method).toBe('POST');
    const request = Buffer.from(String(init?.body));
    const response = await fetchLive(input, init);
    const reply = Buffer.from(await response.clone().arrayBuffer());
    trace.push({ url: String(input), method: init?.method, status: response.status,
      requestBase64: request.toString('base64'), requestSha256: hash(request),
      responseBase64: reply.toString('base64'), responseSha256: hash(reply) });
    return response;
  });

  render(<ZhufangPanel chart={chart as any} />);
  const observations = [];
  for (const step of steps) {
    const previousCount = trace.length;
    const previousDocument = observations.at(-1)?.snapshot;
    if (step.change) {
      fireEvent.click(screen.getByRole('combobox', { name: step.change.label }));
      chooseOpenOption(step.change.option);
    }
    await waitFor(() => {
      expect(zhufangSettingsStore.read()).toMatchObject(step.settings);
      expect(trace).toHaveLength(previousCount + Number(step.request));
      const wire = trace.at(-1)!;
      const request = JSON.parse(Buffer.from(wire.requestBase64, 'base64').toString());
      const envelope = JSON.parse(Buffer.from(wire.responseBase64, 'base64').toString());
      expect(wire.status).toBe(200);
      expect(request).toMatchObject({ endpoint: 'astro_predictive_native', method: 'zhufang',
        params: { hdTrueNode: Number(step.settings.hdTrueNode), spiritQuadrant: step.settings.spiritQuadrant } });
      expect(envelope).toMatchObject({ ResultCode: 0, Result: { humanDesign: { trueNode: step.settings.hdTrueNode },
        spiritNames: { quadrant: step.settings.spiritQuadrant } } });
      const snapshot = resolveTechniqueSnapshotForChart('zhufang', chart as any)?.content;
      expect(snapshot).toContain('[人类图]');
      expect(snapshot).toContain('[灵名字母]');
      expect(snapshot).not.toContain('未算出');
      expect(snapshot).not.toBe(previousDocument);
    }, { timeout: 80_000 });
    fireEvent.click(screen.getByRole('tab', { name: '人类图' }));
    const hdRows = within(screen.getByRole('table', { name: '个人与设计' })).getAllByRole('row');
    expect(hdRows).toHaveLength(14);
    fireEvent.click(screen.getByRole('tab', { name: '灵名字母' }));
    expect(screen.getByRole('table', { name: '灵名宫主评分' })).toBeVisible();
    expect(trace).toHaveLength(previousCount + Number(step.request));
    observations.push({ id: step.id, settings: step.settings, requests: trace.slice(previousCount),
      local: localZhufangModel(chart.params, zhufangSettingsStore.read()),
      snapshot: resolveTechniqueSnapshotForChart('zhufang', chart as any)!.content,
      tableRows: { humanDesign: hdRows.length, spiritNames: within(screen.getByRole('table', { name: '灵名宫主评分' })).getAllByRole('row').length } });
  }
  writeFileSync(plan.candidateOutput, JSON.stringify({ runId: plan.runId, steps: observations }), { flag: 'wx' });
}, 800_000);
