import { afterEach, describe, expect, it, vi } from 'vitest';
import { createAnalysisExecution } from '../src/ai/analysisExecution.js';

const lease = { callId: 'call-a', owner: 'worker-a', generation: 3, expiresAt: '2999-01-01T00:00:00Z' };
const input = { callId: 'call-a', jobId: 'job-a', owner: 'worker-a' };

function fixture() {
  const events: string[] = [];
  const send = vi.fn(async (_signal: AbortSignal): Promise<unknown> => { events.push('send'); return { output: '合成响应' }; });
  const adapter = {
    claimAnalysis: vi.fn(async () => { events.push('claim'); return lease; }),
    renew: vi.fn(async () => { events.push('renew'); return lease; }),
    dispatchPrepared: vi.fn(async () => { events.push('dispatch'); return { maySend: true as const, send }; }),
    markOutputStarted: vi.fn(async () => { events.push('output'); }),
    settleAnalysis: vi.fn(async () => { events.push('settle'); }),
    failAnalysis: vi.fn(async () => { events.push('fail'); }),
    markAnalysisUnknown: vi.fn(async () => { events.push('unknown'); }),
  };
  return { events, send, adapter };
}

afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

describe('analysis execution boundary', () => {
  it('claims and dispatches before one send, marks real output before atomically settling the job', async () => {
    const { events, send, adapter } = fixture();
    const result = await createAnalysisExecution(adapter).run(input);
    expect(result).toEqual({ status: 'SETTLED' });
    expect(events).toEqual(['claim', 'dispatch', 'send', 'output', 'settle']);
    expect(send).toHaveBeenCalledTimes(1);
    expect(adapter.markOutputStarted).toHaveBeenCalledWith('call-a', 'worker-a', 3);
    expect(adapter.settleAnalysis).toHaveBeenCalledWith('call-a', 'job-a', 'worker-a', 3, '合成响应');
    expect(adapter.failAnalysis).not.toHaveBeenCalled();
    expect(adapter.markAnalysisUnknown).not.toHaveBeenCalled();
  });

  it('never sends when dispatch declines the original route', async () => {
    const { send, adapter } = fixture();
    adapter.dispatchPrepared.mockResolvedValueOnce({ maySend: false } as never);
    expect(await createAnalysisExecution(adapter).run(input)).toEqual({ status: 'NO_SEND_AUTHORITY' });
    expect(send).not.toHaveBeenCalled();
    expect(adapter.settleAnalysis).not.toHaveBeenCalled();
    expect(adapter.failAnalysis).not.toHaveBeenCalled();
  });

  it('does not send or mutate a job when another worker owns the claim', async () => {
    const { send, adapter } = fixture();
    adapter.claimAnalysis.mockRejectedValueOnce(new Error('conflict'));
    expect(await createAnalysisExecution(adapter).run(input)).toEqual({ status: 'UNCONFIRMED' });
    expect(send).not.toHaveBeenCalled();
    expect(adapter.dispatchPrepared).not.toHaveBeenCalled();
    expect(adapter.failAnalysis).not.toHaveBeenCalled();
  });

  it('refuses a lease returned for a different call or executor', async () => {
    const { send, adapter } = fixture();
    adapter.claimAnalysis.mockResolvedValueOnce({ ...lease, owner: 'other-worker' });
    expect(await createAnalysisExecution(adapter).run(input)).toEqual({ status: 'UNCONFIRMED' });
    expect(adapter.dispatchPrepared).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
    expect(adapter.failAnalysis).not.toHaveBeenCalled();
  });

  it('does not start a second attempt for the same call while this worker is sending', async () => {
    const { send, adapter } = fixture();
    let finish!: (value: unknown) => void;
    let started!: () => void;
    const sending = new Promise<void>(resolve => { started = resolve; });
    send.mockImplementationOnce(() => { started(); return new Promise(resolve => { finish = resolve; }); });
    const execution = createAnalysisExecution(adapter);
    const first = execution.run(input);
    await sending;
    expect(await execution.run(input)).toEqual({ status: 'NO_SEND_AUTHORITY' });
    expect(adapter.claimAnalysis).toHaveBeenCalledTimes(1);
    finish({ output: '合成响应' });
    expect(await first).toEqual({ status: 'SETTLED' });
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('marks a sent-but-interrupted request unknown, never releases or retries it', async () => {
    const { send, adapter } = fixture();
    send.mockRejectedValueOnce(new Error('provider secret must not be returned'));
    const result = await createAnalysisExecution(adapter).run(input);
    expect(result).toEqual({ status: 'UNCONFIRMED' });
    expect(send).toHaveBeenCalledTimes(1);
    expect(adapter.markAnalysisUnknown).toHaveBeenCalledWith('call-a', 'job-a', 'worker-a', 3);
    expect(adapter.failAnalysis).not.toHaveBeenCalled();
    expect(adapter.settleAnalysis).not.toHaveBeenCalled();
    expect(JSON.stringify(result)).not.toContain('secret');
  });

  it('keeps a malformed or empty upstream result unknown instead of inventing output', async () => {
    const { send, adapter } = fixture();
    send.mockResolvedValueOnce({ output: '   ' });
    expect(await createAnalysisExecution(adapter).run(input)).toEqual({ status: 'UNCONFIRMED' });
    expect(adapter.markAnalysisUnknown).toHaveBeenCalledTimes(1);
    expect(adapter.markOutputStarted).not.toHaveBeenCalled();
    expect(adapter.settleAnalysis).not.toHaveBeenCalled();
  });

  it('does not settle a late result when cancellation occurs after sending', async () => {
    const { send, adapter } = fixture();
    let finish!: (value: unknown) => void;
    let started!: () => void;
    const sending = new Promise<void>(resolve => { started = resolve; });
    send.mockImplementationOnce(() => { started(); return new Promise(resolve => { finish = resolve; }); });
    const controller = new AbortController();
    const result = createAnalysisExecution(adapter).run(input, controller.signal);
    await sending;
    controller.abort();
    expect(await result).toEqual({ status: 'UNCONFIRMED' });
    finish({ output: '迟到的响应' });
    await Promise.resolve();
    expect(adapter.markAnalysisUnknown).toHaveBeenCalledTimes(1);
    expect(adapter.settleAnalysis).not.toHaveBeenCalled();
    expect(adapter.failAnalysis).not.toHaveBeenCalled();
  });

  it('does not release if the dispatch transaction may have committed before its response was lost', async () => {
    const { send, adapter } = fixture();
    adapter.dispatchPrepared.mockRejectedValueOnce(new Error('connection lost after commit'));
    expect(await createAnalysisExecution(adapter).run(input)).toEqual({ status: 'UNCONFIRMED' });
    expect(send).not.toHaveBeenCalled();
    expect(adapter.failAnalysis).not.toHaveBeenCalled();
    expect(adapter.markAnalysisUnknown).toHaveBeenCalledTimes(1);
  });

  it('does not send after an interrupted dispatch later returns a sender', async () => {
    const { send, adapter } = fixture();
    let finish!: (value: { maySend: true; send: typeof send }) => void;
    let started!: () => void;
    const dispatching = new Promise<void>(resolve => { started = resolve; });
    adapter.dispatchPrepared.mockImplementationOnce(() => { started(); return new Promise(resolve => { finish = resolve; }); });
    const controller = new AbortController();
    const result = createAnalysisExecution(adapter).run(input, controller.signal);
    await dispatching;
    controller.abort();
    expect(await result).toEqual({ status: 'UNCONFIRMED' });
    finish({ maySend: true, send });
    await Promise.resolve();
    expect(send).not.toHaveBeenCalled();
    expect(adapter.failAnalysis).not.toHaveBeenCalled();
  });

  it('releases only when cancellation is observed before dispatch begins', async () => {
    const { send, adapter } = fixture();
    const controller = new AbortController();
    adapter.claimAnalysis.mockImplementationOnce(async () => { controller.abort(); return lease; });
    expect(await createAnalysisExecution(adapter).run(input, controller.signal)).toEqual({ status: 'STOPPED_BEFORE_SEND' });
    expect(adapter.failAnalysis).toHaveBeenCalledWith('call-a', 'job-a', 'worker-a', 3, 'AI_INTERRUPTED');
    expect(adapter.dispatchPrepared).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
  });

  it('keeps an uncertain result when output marking or settlement fails', async () => {
    const { adapter } = fixture();
    adapter.settleAnalysis.mockRejectedValueOnce(new Error('lost acknowledgement'));
    expect(await createAnalysisExecution(adapter).run(input)).toEqual({ status: 'UNCONFIRMED' });
    expect(adapter.markOutputStarted).toHaveBeenCalledTimes(1);
    expect(adapter.markAnalysisUnknown).toHaveBeenCalledTimes(1);
    expect(adapter.failAnalysis).not.toHaveBeenCalled();
  });

  it('renews a live lease while waiting for upstream and stops the heartbeat after completion', async () => {
    vi.useFakeTimers();
    const { adapter, send } = fixture();
    let finish!: (value: unknown) => void;
    send.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    const execution = createAnalysisExecution(adapter, { leaseMs: 90000, heartbeatMs: 20000 });
    const result = execution.run(input);
    await vi.advanceTimersByTimeAsync(20000);
    expect(adapter.renew).toHaveBeenCalledWith('call-a', 'worker-a', 3, 90000);
    finish({ output: '响应' });
    expect(await result).toEqual({ status: 'SETTLED' });
    const renewals = adapter.renew.mock.calls.length;
    await vi.advanceTimersByTimeAsync(60000);
    expect(adapter.renew).toHaveBeenCalledTimes(renewals);
  });

  it('aborts delivery when lease renewal fails and never settles stale output', async () => {
    vi.useFakeTimers();
    const { adapter, send } = fixture();
    adapter.renew.mockRejectedValueOnce(new Error('lease expired'));
    send.mockImplementationOnce(signal => new Promise((_resolve, reject) => signal.addEventListener('abort', () => reject(new Error('aborted')), { once: true })));
    const result = createAnalysisExecution(adapter, { leaseMs: 90000, heartbeatMs: 20000 }).run(input);
    await vi.advanceTimersByTimeAsync(20000);
    expect(await result).toEqual({ status: 'UNCONFIRMED' });
    expect(adapter.settleAnalysis).not.toHaveBeenCalled();
    expect(adapter.failAnalysis).not.toHaveBeenCalled();
  });
});
