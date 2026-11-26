/**
 * Read a trusted, completed OpenAI-compatible chat-completions receipt and,
 * only when every required pricing fact is available, estimate its cost.
 *
 * This module does not authenticate a response, finish a stream, select a
 * price, or certify pricing coverage. The future server integration must
 * obtain evidence from its controlled transport and the immutable bound
 * price version, and must obtain coverage from a trusted server-side pricing
 * authority. The binding and coverage must independently identify the actual
 * upstream model exactly; even a different alias remains unpriced. For SSE, a
 * controlled transport must observe every chunk and terminator, and bind its
 * whole-stream consistency proof to the unique call and attempt, response ID,
 * mapping, price version and model. The proof belongs to this invocation, not
 * a reusable upstream claim. None of these facts may come from an API caller
 * or the upstream's self-attestation. This module does not authenticate the
 * adapter or implement such a transport. Without those facts the cost is unknown.
 */

import { validServerModel } from './modelCatalog.js';

export interface CommerceUsageMeasurement {
  usage: {
    inputTokens: number | null;
    outputTokens: number | null;
    cachedInputTokens: number | null;
    source: 'openai-chat-completions' | null;
  };
  cost: {
    amount: string;
    currency: string;
    priceVersionId: string;
    source: string;
  } | null;
}

type ObjectValue = Record<string, unknown>;

const RATE_SCALE = 1_000_000_000_000n;
const TOKENS_PER_MILLION = 1_000_000n;
// numeric(30,12) has at most 30 digits in its scaled integer.
const COST_SCALED_LIMIT = 10n ** 30n;
const USAGE_SOURCE = 'openai-chat-completions' as const;

function object(value: unknown): ObjectValue | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as ObjectValue : null;
}

function own(record: ObjectValue, key: string): unknown {
  return Object.prototype.hasOwnProperty.call(record, key) ? record[key] : undefined;
}

function count(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) return null;
  return value === 0 ? 0 : value;
}

function text(value: unknown, maxLength: number): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= maxLength &&
    value.trim() === value && !/[\x00-\x1f\x7f]/.test(value);
}

function emptyMeasurement(): CommerceUsageMeasurement {
  return { usage: { inputTokens: null, outputTokens: null, cachedInputTokens: null, source: null }, cost: null };
}

function hasExtraUsage(usage: ObjectValue, promptDetails: ObjectValue | null): boolean {
  const known = new Set(['prompt_tokens', 'completion_tokens', 'total_tokens',
    'prompt_tokens_details', 'completion_tokens_details']);
  if (Object.keys(usage).some(key => !known.has(key))) return true;

  // OpenAI prompt cached tokens are a subset of prompt_tokens. No cached rate
  // exists in migration 005, so any positive cached count is handled as
  // unknown separately. Unknown optional categories are never silently priced.
  if (promptDetails) {
    for (const key of Object.keys(promptDetails)) {
      if (key === 'cached_tokens') continue;
      if (key === 'audio_tokens' && count(own(promptDetails, key)) === 0) continue;
      return true;
    }
  }

  const rawCompletionDetails = own(usage, 'completion_tokens_details');
  if (rawCompletionDetails !== undefined) {
    const details = object(rawCompletionDetails);
    if (!details) return true;
    const knownZeroOnly = new Set(['audio_tokens', 'reasoning_tokens',
      'accepted_prediction_tokens', 'rejected_prediction_tokens']);
    for (const key of Object.keys(details)) {
      if (!knownZeroOnly.has(key) || count(own(details, key)) !== 0) return true;
    }
  }
  return false;
}

function validEnvelope(response: ObjectValue, transport: string): { extraOutput: boolean } | null {
  if (!text(own(response, 'id'), 255) || !text(own(response, 'model'), 255) ||
      count(own(response, 'created')) === null) return null;
  const choices = own(response, 'choices');
  if (!Array.isArray(choices) || choices.length > 100) return null;

  if (transport === 'sse') {
    // The controlled transport must have observed the final usage chunk and
    // the complete stream, including its terminator, before calling us.
    return own(response, 'object') === 'chat.completion.chunk' && choices.length === 0
      ? { extraOutput: false } : null;
  }
  if (own(response, 'object') !== 'chat.completion' || choices.length === 0) return null;

  let extraOutput = false;
  const finishReasons = new Set(['stop', 'length', 'content_filter', 'tool_calls', 'function_call']);
  for (const rawChoice of choices) {
    const choice = object(rawChoice);
    if (!choice || count(own(choice, 'index')) === null) return null;
    const message = object(own(choice, 'message'));
    const finishReason = own(choice, 'finish_reason');
    if (!message || own(message, 'role') !== 'assistant' ||
        (typeof own(message, 'content') !== 'string' && own(message, 'content') !== null) ||
        typeof finishReason !== 'string' || !finishReasons.has(finishReason)) return null;
    if (own(message, 'content') === null || own(message, 'tool_calls') != null ||
        own(message, 'function_call') != null || own(message, 'audio') != null ||
        finishReason === 'tool_calls' || finishReason === 'function_call') extraOutput = true;
  }
  return { extraOutput };
}

function rate(value: unknown): bigint | null {
  // Matches the accepted admin price format and PostgreSQL numeric(24,12).
  if (typeof value !== 'string' || !/^(?:0|[1-9][0-9]{0,11})(?:\.[0-9]{1,12})?$/.test(value)) return null;
  const [whole, fraction = ''] = value.split('.');
  return BigInt(whole!) * RATE_SCALE + BigInt(fraction.padEnd(12, '0'));
}

function priceCost(
  raw: ObjectValue, evidence: ObjectValue, response: ObjectValue, inputTokens: number, outputTokens: number,
): CommerceUsageMeasurement['cost'] {
  const binding = object(own(raw, 'binding'));
  const price = object(own(raw, 'priceVersion'));
  const coverage = object(own(raw, 'coverage'));
  if (!binding || !price || !coverage) return null;

  const mappingId = own(binding, 'mappingId');
  const priceId = own(binding, 'priceVersionId');
  const upstreamModelId = own(binding, 'upstreamModelId');
  if (!text(mappingId, 255) || !text(priceId, 255) ||
      !validServerModel(upstreamModelId) || upstreamModelId !== own(response, 'model') ||
      own(price, 'mappingId') !== mappingId || own(price, 'id') !== priceId ||
      own(coverage, 'mappingId') !== mappingId || own(coverage, 'priceVersionId') !== priceId ||
      own(coverage, 'upstreamModelId') !== upstreamModelId ||
      own(coverage, 'authority') !== 'trusted-price-adapter' || own(coverage, 'allOtherChargesCovered') !== true) return null;

  if (own(evidence, 'transport') === 'sse') {
    const proof = object(own(evidence, 'streamModelProof'));
    const callId = own(binding, 'callId');
    const attemptId = own(binding, 'attemptId');
    if (!proof || !text(callId, 255) || !text(attemptId, 255) ||
        own(proof, 'authority') !== 'trusted-stream-adapter' ||
        own(proof, 'completeAndConsistent') !== true ||
        own(proof, 'callId') !== callId || own(proof, 'attemptId') !== attemptId ||
        own(proof, 'mappingId') !== mappingId || own(proof, 'priceVersionId') !== priceId ||
        own(proof, 'upstreamModelId') !== upstreamModelId || own(proof, 'responseId') !== own(response, 'id')) return null;
  }

  const currency = own(price, 'currency');
  const source = own(price, 'source');
  const cacheInclusion = own(price, 'cachedInputIncluded');
  if (typeof currency !== 'string' || !/^[A-Z]{3}$/.test(currency) || !text(source, 500) ||
      (cacheInclusion !== null && typeof cacheInclusion !== 'boolean')) return null;
  const inputRate = rate(own(price, 'inputPerMillion'));
  const outputRate = rate(own(price, 'outputPerMillion'));
  if (inputRate === null || outputRate === null) return null;

  // Rates have 12 fractional places and are per million tokens. Sum the exact
  // components first; round the final nonnegative result once, half away from
  // zero, which matches PostgreSQL numeric's tie rule.
  const numerator = BigInt(inputTokens) * inputRate + BigInt(outputTokens) * outputRate;
  const scaled = (numerator + TOKENS_PER_MILLION / 2n) / TOKENS_PER_MILLION;
  if (scaled >= COST_SCALED_LIMIT) return null;
  const digits = scaled.toString().padStart(13, '0');
  return { amount: digits.slice(0, -12) + '.' + digits.slice(-12), currency, priceVersionId: priceId, source };
}

export function measureCommerceUsage(value: unknown): CommerceUsageMeasurement {
  // Inputs originate from parsed JSON and internal server objects. If an
  // unexpected object throws during inspection, fail closed without emitting
  // its contents or turning it into zero.
  try {
    const raw = object(value);
    const evidence = raw && object(own(raw, 'evidence'));
    if (!raw || !evidence || own(evidence, 'protocol') !== USAGE_SOURCE ||
        own(evidence, 'trusted') !== true || own(evidence, 'complete') !== true) return emptyMeasurement();

    const transport = own(evidence, 'transport');
    if (transport !== 'json' && transport !== 'sse') return emptyMeasurement();
    if (transport === 'sse' && own(evidence, 'streamUsageSupported') !== true) return emptyMeasurement();
    const response = object(own(evidence, 'response'));
    const envelope = response && validEnvelope(response, transport);
    const usage = response && object(own(response, 'usage'));
    if (!response || !envelope || !usage) return emptyMeasurement();

    const inputTokens = count(own(usage, 'prompt_tokens'));
    const outputTokens = count(own(usage, 'completion_tokens'));
    const totalTokens = count(own(usage, 'total_tokens'));
    if (inputTokens !== null && outputTokens !== null && totalTokens !== null &&
        BigInt(inputTokens) + BigInt(outputTokens) !== BigInt(totalTokens)) return emptyMeasurement();

    const promptDetails = object(own(usage, 'prompt_tokens_details'));
    const reportedCached = promptDetails && count(own(promptDetails, 'cached_tokens'));
    const cachedInputTokens = inputTokens !== null && reportedCached !== null &&
      reportedCached <= inputTokens ? reportedCached : null;
    const result: CommerceUsageMeasurement = {
      usage: { inputTokens, outputTokens, cachedInputTokens,
        source: inputTokens === null && outputTokens === null ? null : USAGE_SOURCE },
      cost: null,
    };

    const totalVerified = inputTokens !== null && outputTokens !== null && totalTokens !== null &&
      BigInt(inputTokens) + BigInt(outputTokens) === BigInt(totalTokens);
    if (!totalVerified || inputTokens === null || outputTokens === null || cachedInputTokens !== 0 ||
        own(evidence, 'textOnly') !== true || envelope.extraOutput || hasExtraUsage(usage, promptDetails)) return result;

    result.cost = priceCost(raw, evidence, response, inputTokens, outputTokens);
    return result;
  } catch {
    return emptyMeasurement();
  }
}
