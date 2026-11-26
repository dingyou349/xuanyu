import { afterEach, expect, it, vi } from 'vitest';
import fixture from '../../pc-contract/fixtures/complete-natal.json';
import { createDirectPcOperations } from '../src/pc/directOperations';
import type { PcOperationRequest, PcOperationResult } from '../../pc-contract/types';

const result = fixture.result.primary as unknown as PcOperationResult;
const request = {version:1, operation:result.operation, params:result.input} as PcOperationRequest;
const copy = <T>(value:T):T => JSON.parse(JSON.stringify(value));
afterEach(() => vi.useRealTimers());

it('validates and detaches requests and responses, and rejects mismatched input', async () => {
  const run = vi.fn(async (input:PcOperationRequest):Promise<PcOperationResult> => ({...copy(result), input:copy(input.params)}));
  const adapter = createDirectPcOperations(run);
  const actual = await adapter.execute(copy(request));
  expect(actual).toEqual(result);
  expect(run.mock.calls[0][0]).not.toBe(request);
  actual.input.date = 'modified';
  expect(result.input.date).not.toBe('modified');
  const mismatched = createDirectPcOperations(async () => ({...copy(result), operation:'calendar.jdn-date'} as any));
  await expect(mismatched.execute(copy(request))).rejects.toThrow();
  adapter.dispose(); mismatched.dispose();
});

it('limits parallel work, aborts it on disposal, and ignores late replies', async () => {
  const calls:Array<{resolve:(value:any)=>void; signal:AbortSignal}> = [];
  const adapter = createDirectPcOperations((_input, signal) => new Promise(resolve => calls.push({resolve, signal:signal!})));
  const pending = Array.from({length:8}, () => adapter.execute(copy(request)));
  const settled = Promise.allSettled(pending);
  await expect(adapter.execute(copy(request))).rejects.toThrow('同时计算过多');
  adapter.dispose();
  expect(calls.every(call => call.signal.aborted)).toBe(true);
  calls.forEach(call => call.resolve(copy(result)));
  expect((await settled).every(item => item.status === 'rejected')).toBe(true);
  await expect(adapter.execute(copy(request))).rejects.toMatchObject({failure:'cancelled'});
});

it('enforces timeout and external cancellation even when transport ignores abort', async () => {
  vi.useFakeTimers();
  const signals:AbortSignal[] = [];
  const adapter = createDirectPcOperations((_input, signal) => {signals.push(signal!); return new Promise(() => {});});
  const first = adapter.execute(copy(request));
  const firstRejected = expect(first).rejects.toMatchObject({failure:'timeout'});
  await vi.advanceTimersByTimeAsync(45000);
  await firstRejected;
  expect(signals[0].aborted).toBe(true);
  const controller = new AbortController();
  const second = adapter.execute(copy(request), controller.signal);
  const secondRejected = expect(second).rejects.toMatchObject({failure:'cancelled'});
  controller.abort(); await secondRejected;
  expect(signals[1].aborted).toBe(true);
  adapter.dispose();
});
