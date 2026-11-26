import { describe, expect, it } from 'vitest';
import { measureCommerceUsage } from '../src/ai/commerceUsage.js';

// These are synthetic fixtures. A future caller must obtain both transport
// evidence and price coverage from controlled server-side adapters, never from
// the user or the upstream's own assertion.
function response(usage: unknown) {
  return {
    id: 'chatcmpl-fixture',
    object: 'chat.completion',
    created: 1700000000,
    model: 'fixture-model',
    choices: [{ index: 0, message: { role: 'assistant', content: 'fixture text' }, finish_reason: 'stop' }],
    usage,
  };
}

function input(usage: unknown = {
  prompt_tokens: 10, completion_tokens: 4, total_tokens: 14, prompt_tokens_details: { cached_tokens: 0 },
}) {
  return {
    evidence: {
      protocol: 'openai-chat-completions',
      trusted: true,
      complete: true,
      transport: 'json',
      textOnly: true,
      streamUsageSupported: false,
      response: response(usage),
    },
    binding: {
      callId: 'call-a', attemptId: 'attempt-a', mappingId: 'mapping-a', priceVersionId: 'price-a',
      upstreamModelId: 'fixture-model',
    },
    priceVersion: {
      id: 'price-a', mappingId: 'mapping-a', currency: 'USD', source: 'Synthetic USD schedule',
      inputPerMillion: '2.500000000000', outputPerMillion: '10.000000000000',
      cachedInputIncluded: true,
    },
    coverage: {
      mappingId: 'mapping-a', priceVersionId: 'price-a', upstreamModelId: 'fixture-model',
      authority: 'trusted-price-adapter', allOtherChargesCovered: true,
    },
  };
}

function streamInput() {
  const fixture = input();
  return {
    ...fixture,
    evidence: {
      ...fixture.evidence,
      transport: 'sse',
      streamUsageSupported: true,
      response: { ...fixture.evidence.response, object: 'chat.completion.chunk', choices: [] },
      // A real adapter must construct this itself after observing every chunk
      // and the terminator, and bind it to the actual call and attempt.
      streamModelProof: {
        authority: 'trusted-stream-adapter',
        callId: fixture.binding.callId,
        attemptId: fixture.binding.attemptId,
        mappingId: fixture.binding.mappingId,
        priceVersionId: fixture.binding.priceVersionId,
        upstreamModelId: fixture.binding.upstreamModelId,
        responseId: fixture.evidence.response.id,
        completeAndConsistent: true,
      },
    },
  };
}

const unknownUsage = { inputTokens: null, outputTokens: null, cachedInputTokens: null, source: null };

describe('verified OpenAI-compatible usage', () => {
  it('records a complete validated JSON receipt and computes its bound text-only price', () => {
    expect(measureCommerceUsage(input())).toEqual({
      usage: { inputTokens: 10, outputTokens: 4, cachedInputTokens: 0, source: 'openai-chat-completions' },
      cost: { amount: '0.000065000000', currency: 'USD', priceVersionId: 'price-a', source: 'Synthetic USD schedule' },
    });
  });

  it('records a complete confirmed stream usage chunk only after the trusted adapter observed completion', () => {
    const result = measureCommerceUsage(streamInput());
    expect(result).toEqual({
      usage: { inputTokens: 10, outputTokens: 4, cachedInputTokens: 0, source: 'openai-chat-completions' },
      cost: { amount: '0.000065000000', currency: 'USD', priceVersionId: 'price-a', source: 'Synthetic USD schedule' },
    });
  });

  it('does not trust interrupted streams, disabled stream-usage support, untrusted transport or another protocol', () => {
    const fixture = input();
    const chunk = { ...fixture.evidence.response, object: 'chat.completion.chunk', choices: [] };
    for (const evidence of [
      { ...fixture.evidence, complete: false },
      { ...fixture.evidence, trusted: false },
      { ...fixture.evidence, protocol: 'vendor-private' },
      { ...fixture.evidence, transport: 'vendor-stream' },
      { ...fixture.evidence, trusted: 'true' },
      { ...fixture.evidence, complete: 'true' },
      { ...fixture.evidence, transport: 'sse', streamUsageSupported: true, complete: false, response: chunk },
      { ...fixture.evidence, transport: 'sse', streamUsageSupported: false, response: chunk },
      { ...fixture.evidence, transport: 'sse', streamUsageSupported: true, response: fixture.evidence.response },
    ]) {
      expect(measureCommerceUsage({ ...fixture, evidence })).toEqual({ usage: unknownUsage, cost: null });
    }
  });

  it('rejects malformed response envelopes instead of recognizing arbitrary usage-shaped objects', () => {
    const fixture = input();
    for (const malformed of [
      null, [], { usage: fixture.evidence.response.usage },
      { ...fixture.evidence.response, object: 'text_completion' },
      { ...fixture.evidence.response, id: '' },
      { ...fixture.evidence.response, model: '' },
      { ...fixture.evidence.response, created: -1 },
      { ...fixture.evidence.response, choices: [] },
      { ...fixture.evidence.response, choices: [{}] },
      { ...fixture.evidence.response, usage: null },
    ]) {
      expect(measureCommerceUsage({ ...fixture, evidence: { ...fixture.evidence, response: malformed } }))
        .toEqual({ usage: unknownUsage, cost: null });
    }
  });

  it('preserves independently observed valid fields without inventing missing tokens or a total', () => {
    const missingInput = measureCommerceUsage(input({
      completion_tokens: 4, total_tokens: 14, prompt_tokens_details: { cached_tokens: 0 },
    }));
    expect(missingInput).toEqual({
      usage: { inputTokens: null, outputTokens: 4, cachedInputTokens: null, source: 'openai-chat-completions' },
      cost: null,
    });
    const missingOutput = measureCommerceUsage(input({
      prompt_tokens: 10, total_tokens: 14, prompt_tokens_details: { cached_tokens: 0 },
    }));
    expect(missingOutput).toEqual({
      usage: { inputTokens: 10, outputTokens: null, cachedInputTokens: 0, source: 'openai-chat-completions' },
      cost: null,
    });
    const missingTotal = measureCommerceUsage(input({
      prompt_tokens: 10, completion_tokens: 4, prompt_tokens_details: { cached_tokens: 0 },
    }));
    expect(missingTotal).toEqual({
      usage: { inputTokens: 10, outputTokens: 4, cachedInputTokens: 0, source: 'openai-chat-completions' },
      cost: null,
    });
  });

  it('never accepts negative, fractional, nonnumeric or unsafe token counts', () => {
    const invalid = [-1, 0.5, Number.NaN, Infinity, Number.MAX_SAFE_INTEGER + 1, '10', null, 10n];
    for (const bad of invalid) {
      const result = measureCommerceUsage(input({
        prompt_tokens: bad, completion_tokens: 4, total_tokens: 14, prompt_tokens_details: { cached_tokens: 0 },
      }));
      expect(result.usage.inputTokens).toBeNull();
      expect(result.usage.cachedInputTokens).toBeNull();
      expect(result.usage.outputTokens).toBe(4);
      expect(result.cost).toBeNull();
      const output = measureCommerceUsage(input({
        prompt_tokens: 10, completion_tokens: bad, total_tokens: 14, prompt_tokens_details: { cached_tokens: 0 },
      }));
      expect(output.usage.inputTokens).toBe(10);
      expect(output.usage.outputTokens).toBeNull();
      expect(output.cost).toBeNull();
    }
  });

  it('rejects contradictory totals and never fills one token count from the others', () => {
    const mismatch = measureCommerceUsage(input({
      prompt_tokens: 10, completion_tokens: 4, total_tokens: 15, prompt_tokens_details: { cached_tokens: 0 },
    }));
    expect(mismatch).toEqual({ usage: unknownUsage, cost: null });
    for (const total of [-1, 14.5, Number.MAX_SAFE_INTEGER + 1, '14', null]) {
      const result = measureCommerceUsage(input({
        prompt_tokens: 10, completion_tokens: 4, total_tokens: total, prompt_tokens_details: { cached_tokens: 0 },
      }));
      expect(result.cost).toBeNull();
    }
  });

  it('accepts explicit zero and maximum safe integer counts without number rounding', () => {
    const zero = input({ prompt_tokens: 0, completion_tokens: 0, total_tokens: 0, prompt_tokens_details: { cached_tokens: 0 } });
    const pricedZero = measureCommerceUsage(zero);
    expect(pricedZero.usage).toEqual({ inputTokens: 0, outputTokens: 0, cachedInputTokens: 0, source: 'openai-chat-completions' });
    expect(pricedZero.cost?.amount).toBe('0.000000000000');
    const max = input({ prompt_tokens: Number.MAX_SAFE_INTEGER, completion_tokens: 0,
      total_tokens: Number.MAX_SAFE_INTEGER, prompt_tokens_details: { cached_tokens: 0 } });
    const result = measureCommerceUsage({ ...max, priceVersion: { ...max.priceVersion, inputPerMillion: '0', outputPerMillion: '0' } });
    expect(result.usage.inputTokens).toBe(Number.MAX_SAFE_INTEGER);
    expect(result.cost?.amount).toBe('0.000000000000');
  });

  it('does not copy response content or provider-claimed price metadata into the result', () => {
    const fixture = input();
    const result = measureCommerceUsage({
      ...fixture, evidence: { ...fixture.evidence, response: {
        ...fixture.evidence.response, currency: 'EUR', source: 'provider-claim', private_text: 'must-not-escape',
      } },
    });
    expect(result.cost?.currency).toBe('USD');
    expect(result.cost?.source).toBe('Synthetic USD schedule');
    expect(JSON.stringify(result)).not.toContain('must-not-escape');
    expect(JSON.stringify(result)).not.toContain('provider-claim');
    expect(JSON.stringify(result)).not.toContain('fixture text');
  });
});

describe('cache, price coverage and immutable binding', () => {
  it('retains verified usage but does not price a different response model for JSON or a completed stream', () => {
    const fixture = input();
    for (const evidence of [
      { ...fixture.evidence, response: { ...fixture.evidence.response, model: 'other-model' } },
      { ...fixture.evidence, response: { ...fixture.evidence.response, model: 'Fixture-model' } },
      { ...streamInput().evidence, response: { ...streamInput().evidence.response, model: 'other-model' } },
    ]) {
      expect(measureCommerceUsage({ ...fixture, evidence })).toEqual({
        usage: { inputTokens: 10, outputTokens: 4, cachedInputTokens: 0, source: 'openai-chat-completions' },
        cost: null,
      });
    }
  });

  it('prices a stream only with a controlled proof bound to the entire call and its mapping and price', () => {
    const fixture = streamInput();
    const proof = fixture.evidence.streamModelProof;
    for (const streamModelProof of [
      undefined, null,
      { ...proof, completeAndConsistent: false },
      { ...proof, completeAndConsistent: undefined },
      { ...proof, completeAndConsistent: 'true' },
      { ...proof, authority: 'upstream-self-assertion' },
      { ...proof, callId: 'another-call' },
      { ...proof, attemptId: 'another-attempt' },
      { ...proof, mappingId: 'another-mapping' },
      { ...proof, priceVersionId: 'another-price' },
      { ...proof, upstreamModelId: 'another-model' },
      { ...proof, responseId: 'another-response' },
    ]) {
      const result = measureCommerceUsage({ ...fixture, evidence: { ...fixture.evidence, streamModelProof } });
      expect(result.usage).toEqual({
        inputTokens: 10, outputTokens: 4, cachedInputTokens: 0, source: 'openai-chat-completions',
      });
      expect(result.cost).toBeNull();
    }
  });

  it('does not take the upstream stream response as its own consistency proof', () => {
    const fixture = streamInput();
    const result = measureCommerceUsage({ ...fixture, evidence: {
      ...fixture.evidence,
      streamModelProof: null,
      response: { ...fixture.evidence.response, streamModelProof: fixture.evidence.streamModelProof },
    } });
    expect(result.usage).toEqual({
      inputTokens: 10, outputTokens: 4, cachedInputTokens: 0, source: 'openai-chat-completions',
    });
    expect(result.cost).toBeNull();
  });

  it('does not accept a missing call or attempt identity repeated in a stream proof', () => {
    const fixture = streamInput();
    for (const field of ['callId', 'attemptId'] as const) {
      for (const id of [undefined, null, '', 'bad\nidentity']) {
        const result = measureCommerceUsage({
          ...fixture,
          binding: { ...fixture.binding, [field]: id },
          evidence: { ...fixture.evidence, streamModelProof: { ...fixture.evidence.streamModelProof, [field]: id } },
        });
        expect(result.usage).toEqual({
          inputTokens: 10, outputTokens: 4, cachedInputTokens: 0, source: 'openai-chat-completions',
        });
        expect(result.cost).toBeNull();
      }
    }
  });

  it('requires the bound upstream model and trusted coverage to match the actual response model', () => {
    const fixture = input();
    for (const upstreamModelId of [undefined, null, '', 'other-model']) {
      const result = measureCommerceUsage({ ...fixture, binding: { ...fixture.binding, upstreamModelId } });
      expect(result.usage).toEqual({
        inputTokens: 10, outputTokens: 4, cachedInputTokens: 0, source: 'openai-chat-completions',
      });
      expect(result.cost).toBeNull();
    }
    for (const upstreamModelId of [undefined, null, '', 'other-model']) {
      const result = measureCommerceUsage({ ...fixture, coverage: { ...fixture.coverage, upstreamModelId } });
      expect(result.usage).toEqual({
        inputTokens: 10, outputTokens: 4, cachedInputTokens: 0, source: 'openai-chat-completions',
      });
      expect(result.cost).toBeNull();
    }
  });

  it('does not accept the upstream response itself as proof that a different model is covered', () => {
    const fixture = input();
    const result = measureCommerceUsage({
      ...fixture,
      evidence: { ...fixture.evidence, response: {
        ...fixture.evidence.response,
        model: 'other-model',
        coverage: { ...fixture.coverage, upstreamModelId: 'other-model' },
      } },
    });
    expect(result.usage).toEqual({
      inputTokens: 10, outputTokens: 4, cachedInputTokens: 0, source: 'openai-chat-completions',
    });
    expect(result.cost).toBeNull();
  });

  it('does not price an invalid mapping model even when the response and coverage repeat it', () => {
    const fixture = input();
    const invalidModel = 'model with spaces';
    const result = measureCommerceUsage({
      ...fixture,
      binding: { ...fixture.binding, upstreamModelId: invalidModel },
      coverage: { ...fixture.coverage, upstreamModelId: invalidModel },
      evidence: { ...fixture.evidence, response: { ...fixture.evidence.response, model: invalidModel } },
    });
    expect(result.usage).toEqual({
      inputTokens: 10, outputTokens: 4, cachedInputTokens: 0, source: 'openai-chat-completions',
    });
    expect(result.cost).toBeNull();
  });

  it('keeps missing cache detail unknown rather than treating it as zero', () => {
    for (const usage of [
      { prompt_tokens: 10, completion_tokens: 4, total_tokens: 14 },
      { prompt_tokens: 10, completion_tokens: 4, total_tokens: 14, prompt_tokens_details: {} },
      { prompt_tokens: 10, completion_tokens: 4, total_tokens: 14, prompt_tokens_details: null },
    ]) {
      const result = measureCommerceUsage(input(usage));
      expect(result.usage.cachedInputTokens).toBeNull();
      expect(result.cost).toBeNull();
    }
  });

  it('never computes total cost for positive cached usage without a cached-token rate', () => {
    const fixture = input({
      prompt_tokens: 10, completion_tokens: 4, total_tokens: 14, prompt_tokens_details: { cached_tokens: 3 },
    });
    for (const included of [true, false, null]) {
      const result = measureCommerceUsage({ ...fixture, priceVersion: { ...fixture.priceVersion, cachedInputIncluded: included } });
      expect(result.usage.cachedInputTokens).toBe(3);
      expect(result.cost).toBeNull();
    }
  });

  it('treats invalid cache numbers, cache greater than prompt, and unknown extra cost components as unpriced', () => {
    for (const cached of [-1, 0.5, 11, '3', Number.MAX_SAFE_INTEGER + 1]) {
      const result = measureCommerceUsage(input({
        prompt_tokens: 10, completion_tokens: 4, total_tokens: 14, prompt_tokens_details: { cached_tokens: cached },
      }));
      expect(result.usage.cachedInputTokens).toBeNull();
      expect(result.cost).toBeNull();
    }
    const extra = measureCommerceUsage(input({
      prompt_tokens: 10, completion_tokens: 4, total_tokens: 14, prompt_tokens_details: { cached_tokens: 0 },
      provider_extra_charge: 'unknown',
    }));
    expect(extra.usage.inputTokens).toBe(10);
    expect(extra.cost).toBeNull();
    const audio = measureCommerceUsage(input({
      prompt_tokens: 10, completion_tokens: 4, total_tokens: 14,
      prompt_tokens_details: { cached_tokens: 0, audio_tokens: 1 },
    }));
    expect(audio.cost).toBeNull();
    const fixture = input();
    const toolUse = measureCommerceUsage({ ...fixture, evidence: { ...fixture.evidence, response: {
      ...fixture.evidence.response,
      choices: [{ index: 0, message: { role: 'assistant', content: 'fixture', tool_calls: [{ id: 'tool' }] }, finish_reason: 'tool_calls' }],
    } } });
    expect(toolUse.cost).toBeNull();
  });

  it('requires a controlled coverage proof bound to the exact mapping and price version', () => {
    const fixture = input();
    for (const coverage of [
      null,
      { ...fixture.coverage, priceVersionId: 'price-other' },
      { ...fixture.coverage, mappingId: 'mapping-other' },
      { ...fixture.coverage, authority: 'upstream-self-assertion' },
      { ...fixture.coverage, allOtherChargesCovered: false },
    ]) {
      expect(measureCommerceUsage({ ...fixture, coverage }).cost).toBeNull();
    }
    const suppliedByUpstream = {
      ...fixture, coverage: null,
      evidence: { ...fixture.evidence, response: { ...fixture.evidence.response, coverage: fixture.coverage } },
    };
    expect(measureCommerceUsage(suppliedByUpstream).cost).toBeNull();
    expect(measureCommerceUsage({ ...fixture, evidence: { ...fixture.evidence, textOnly: false } }).cost).toBeNull();
    expect(measureCommerceUsage({ ...fixture, evidence: { ...fixture.evidence, textOnly: undefined } }).cost).toBeNull();
  });

  it('does not substitute a different price or mapping for the reservation binding', () => {
    const fixture = input();
    for (const candidate of [
      null,
      { ...fixture.priceVersion, id: 'price-newer' },
      { ...fixture.priceVersion, mappingId: 'mapping-other' },
      { ...fixture.priceVersion, currency: 'usd' },
      { ...fixture.priceVersion, source: '' },
      { ...fixture.priceVersion, cachedInputIncluded: 'yes' },
      { ...fixture.priceVersion, cachedInputIncluded: undefined },
    ]) {
      expect(measureCommerceUsage({ ...fixture, priceVersion: candidate }).cost).toBeNull();
    }
    expect(measureCommerceUsage({ ...fixture, binding: { ...fixture.binding, priceVersionId: null } }).cost).toBeNull();
    expect(measureCommerceUsage({ ...fixture, binding: { ...fixture.binding, mappingId: 'mapping-other' } }).cost).toBeNull();
  });

  it('keeps explicit currency and source from each bound version without cross-currency aggregation', () => {
    const usd = input();
    const cny = {
      ...usd,
      binding: { mappingId: 'mapping-cny', priceVersionId: 'price-cny', upstreamModelId: 'fixture-model' },
      priceVersion: { ...usd.priceVersion, id: 'price-cny', mappingId: 'mapping-cny',
        currency: 'CNY', source: 'Synthetic CNY schedule', inputPerMillion: '3', outputPerMillion: '4' },
      coverage: { ...usd.coverage, mappingId: 'mapping-cny', priceVersionId: 'price-cny' },
    };
    expect(measureCommerceUsage(usd).cost).toEqual({
      amount: '0.000065000000', currency: 'USD', priceVersionId: 'price-a', source: 'Synthetic USD schedule',
    });
    expect(measureCommerceUsage(cny).cost).toEqual({
      amount: '0.000046000000', currency: 'CNY', priceVersionId: 'price-cny', source: 'Synthetic CNY schedule',
    });
  });

  it('keeps cost unknown if either required per-million rate is absent or not a numeric(24,12) string', () => {
    const fixture = input();
    for (const rate of [null, 0, '-1', '+1', '1e3', ' 1', '1.0000000000001',
      '1000000000000', 'Infinity', '', '.5']) {
      expect(measureCommerceUsage({ ...fixture, priceVersion: { ...fixture.priceVersion, inputPerMillion: rate } }).cost).toBeNull();
      expect(measureCommerceUsage({ ...fixture, priceVersion: { ...fixture.priceVersion, outputPerMillion: rate } }).cost).toBeNull();
    }
  });
});

describe('exact numeric(30,12) cost arithmetic', () => {
  it('rounds the final sum once to 12 decimal places, with exact halves away from zero', () => {
    const fixture = input({
      prompt_tokens: 1, completion_tokens: 1, total_tokens: 2, prompt_tokens_details: { cached_tokens: 0 },
    });
    const together = measureCommerceUsage({ ...fixture, priceVersion: { ...fixture.priceVersion,
      inputPerMillion: '0.000000250000', outputPerMillion: '0.000000250000' } });
    expect(together.cost?.amount).toBe('0.000000000001');
    const half = measureCommerceUsage({ ...fixture, priceVersion: { ...fixture.priceVersion,
      inputPerMillion: '0.000000500000', outputPerMillion: '0' } });
    expect(half.cost?.amount).toBe('0.000000000001');
    const below = measureCommerceUsage({ ...fixture, priceVersion: { ...fixture.priceVersion,
      inputPerMillion: '0.000000499999', outputPerMillion: '0' } });
    expect(below.cost?.amount).toBe('0.000000000000');
  });

  it('keeps exact large values within numeric(30,12) and refuses arithmetic overflow', () => {
    const fixture = input({
      prompt_tokens: 1000000000000, completion_tokens: 0, total_tokens: 1000000000000,
      prompt_tokens_details: { cached_tokens: 0 },
    });
    const maxRate = { ...fixture.priceVersion, inputPerMillion: '999999999999.999999999999', outputPerMillion: '0' };
    expect(measureCommerceUsage({ ...fixture, priceVersion: maxRate }).cost?.amount)
      .toBe('999999999999999999.999999000000');

    const tooLarge = input({
      prompt_tokens: 1000000000001, completion_tokens: 0, total_tokens: 1000000000001,
      prompt_tokens_details: { cached_tokens: 0 },
    });
    expect(measureCommerceUsage({ ...tooLarge, priceVersion: maxRate }).cost).toBeNull();

    const roundingOverflow = input({
      prompt_tokens: 1000000000000, completion_tokens: 1, total_tokens: 1000000000001,
      prompt_tokens_details: { cached_tokens: 0 },
    });
    expect(measureCommerceUsage({ ...roundingOverflow, priceVersion: {
      ...maxRate, outputPerMillion: '0.999999500000',
    }}).cost).toBeNull();
  });
});
