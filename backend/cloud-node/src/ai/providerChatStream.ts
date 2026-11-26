import { apiErrors } from '../errors.js';
import { isChatRecord } from './chatToolProtocol.js';
import type { AiConfig } from './config.js';

const MAX_STREAM_BYTES = 1_048_576;
const MAX_LINE_LENGTH = 65_536;
const PROBE_MAX_MS = 15_000;
const probeStatuses = ['ok', 'rejected', 'invalid_response', 'unavailable', 'timeout'] as const;
export type ProviderChatProbeResult = {
  status: typeof probeStatuses[number];
  elapsedMs: number;
  upstreamStatus?: number;
};
export type ProviderChatProbe = (config: AiConfig) => Promise<ProviderChatProbeResult>;

export function parseProviderChatProbe(value: unknown): ProviderChatProbeResult {
  if (!isChatRecord(value)) throw apiErrors.aiUnavailable();
  const { status, elapsedMs, upstreamStatus } = value;
  const known = probeStatuses.find(item => item === status);
  if (!known || typeof elapsedMs !== 'number' || !Number.isSafeInteger(elapsedMs) || elapsedMs < 0 ||
    (upstreamStatus !== undefined && (typeof upstreamStatus !== 'number' || !Number.isInteger(upstreamStatus) || upstreamStatus < 100 || upstreamStatus > 599))) {
    throw apiErrors.aiUnavailable();
  }
  return { status: known, elapsedMs, ...(upstreamStatus === undefined ? {} : { upstreamStatus }) };
}

export function requestProviderChatStream(fetcher: typeof fetch, config: AiConfig, signal: AbortSignal, body: Record<string, unknown>) {
  return fetcher(config.endpoint, {
    method: 'POST', redirect: 'manual', signal,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${config.apiKey}` },
    body: JSON.stringify({ ...body, stream: true }),
  });
}

export function isProviderChatStream(response: Response): response is Response & { body: ReadableStream<Uint8Array> } {
  return response.ok && !response.redirected && !!response.body &&
    (response.headers.get('content-type') ?? '').split(';', 1)[0]!.trim().toLowerCase() === 'text/event-stream';
}

function dataLine(line: string): string | undefined {
  if (line.length > MAX_LINE_LENGTH) throw apiErrors.aiUnavailable();
  const value = line.trim();
  return value.startsWith('data:') ? value.slice(5).trim() : undefined;
}

/** Consume the bounded Chat Completions wire format shared by 问策 and the admin probe. */
export async function* providerChatData(body: ReadableStream<Uint8Array>): AsyncGenerator<string> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '', bytes = 0;
  try {
    for (;;) {
      const next = await reader.read();
      if (next.done) break;
      bytes += next.value.byteLength;
      if (bytes > MAX_STREAM_BYTES) throw apiErrors.aiUnavailable();
      buffer += decoder.decode(next.value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';
      if (buffer.length > MAX_LINE_LENGTH || lines.some(line => line.length > MAX_LINE_LENGTH)) throw apiErrors.aiUnavailable();
      for (const line of lines) {
        const payload = dataLine(line);
        if (payload !== undefined) yield payload;
      }
    }
    const payload = dataLine(buffer + decoder.decode());
    if (payload !== undefined) yield payload;
  } finally {
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
}

/** A fixed message tests the actual streaming endpoint without user data or tools. */
export function createProviderChatProbe(fetcher: typeof fetch): ProviderChatProbe {
  return async config => {
    const started = performance.now();
    const signal = AbortSignal.timeout(Math.min(config.timeoutMs, PROBE_MAX_MS));
    let upstream: Response | undefined;
    const result = (status: ProviderChatProbeResult['status']): ProviderChatProbeResult => ({
      status, elapsedMs: Math.round(performance.now() - started), ...(upstream ? { upstreamStatus: upstream.status } : {}),
    });
    try {
      upstream = await requestProviderChatStream(fetcher, config, signal, {
        model: config.model, [config.tokenField]: 256, messages: [{ role: 'user', content: 'Reply with OK.' }],
      });
      if (!upstream.ok) return result('rejected');
      if (!isProviderChatStream(upstream)) return result('invalid_response');
      let answered = false;
      for await (const payload of providerChatData(upstream.body)) {
        signal.throwIfAborted();
        if (payload === '[DONE]') return result(answered ? 'ok' : 'invalid_response');
        const event: unknown = JSON.parse(payload);
        if (!isChatRecord(event) || event.error || !Array.isArray(event.choices) || event.choices.length > 1) return result('invalid_response');
        if (!event.choices.length) continue;
        const choice: unknown = event.choices[0];
        if (!isChatRecord(choice) || (choice.index != null && choice.index !== 0)) return result('invalid_response');
        if (isChatRecord(choice.delta) && typeof choice.delta.content === 'string' && choice.delta.content.trim()) answered = true;
      }
      return result(signal.aborted ? 'timeout' : 'invalid_response');
    } catch {
      return result(signal.aborted ? 'timeout' : upstream ? 'invalid_response' : 'unavailable');
    } finally {
      if (upstream?.body && !upstream.bodyUsed) void upstream.body.cancel().catch(() => undefined);
    }
  };
}
