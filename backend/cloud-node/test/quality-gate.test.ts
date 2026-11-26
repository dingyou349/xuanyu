import { describe, expect, it } from 'vitest';
import { calculateGate } from '../src/quality/gate.js';

describe('quality gate', () => {
  it('requires planned cases and complete raw evidence for a pass', () => {
    expect(calculateGate(0, [])).toBe('INCOMPLETE');
    expect(calculateGate(1, [{ status: 'MATCH', evidenceComplete: false }])).toBe('INCOMPLETE');
    expect(calculateGate(1, [{ status: 'SKIPPED', evidenceComplete: true }])).toBe('INCOMPLETE');
    expect(calculateGate(2, [{ status: 'MATCH', evidenceComplete: true }])).toBe('INCOMPLETE');
    expect(calculateGate(1, [{ status: 'MATCH', evidenceComplete: true }])).toBe('PASS');
    expect(calculateGate(1, [{ status: 'MISMATCH', evidenceComplete: true }])).toBe('FAIL');
    expect(calculateGate(1, [{ status: 'CANCELLED', evidenceComplete: false }])).toBe('INCOMPLETE');
  });
});
