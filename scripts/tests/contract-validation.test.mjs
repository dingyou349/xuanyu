import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { validateContract } from '../contract/validate-contract.mjs';

const spec = JSON.parse(readFileSync(new URL('../../docs/contract/openapi.v1.json', import.meta.url), 'utf8'));
const ledger = JSON.parse(readFileSync(new URL('../../docs/contract/endpoint-ledger.v1.json', import.meta.url), 'utf8'));

test('the maintained contract is internally consistent', () => {
  assert.deepEqual(validateContract(spec, ledger), []);
});

test('detects duplicate operation IDs and missing required path parameters', () => {
  const changed = structuredClone(spec);
  changed.paths['/api/v1/charts/{id}'].get.operationId = changed.paths['/api/v1/charts/{id}'].delete.operationId;
  changed.paths['/api/v1/charts/{id}'].get.parameters = [];
  const errors = validateContract(changed, ledger).join('\n');
  assert.match(errors, /operationId.*重复/);
  assert.match(errors, /path.*id/);
});

test('detects counts, missing success responses, and ledger drift', () => {
  const changed = structuredClone(spec);
  changed['x-contract'].counts.operations++;
  delete changed.paths['/api/v1/charts/{id}'].get.responses['200'];
  changed['x-pc-source-surface'].entries[0].status = 'CHANGED';
  const errors = validateContract(changed, ledger).join('\n');
  assert.match(errors, /operations.*不一致/);
  assert.match(errors, /2xx/);
  assert.match(errors, /台账/);
});
