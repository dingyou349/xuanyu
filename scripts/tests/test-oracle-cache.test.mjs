import assert from 'node:assert/strict';
import test from 'node:test';
import { memoizeOracle } from '../../web/tests/helpers/memoizedOracle.ts';

test('相同 JSON 输入只计算一次，不同完整输入仍各自计算', () => {
  let computations = 0;
  const calculate = memoizeOracle(input => { computations++; return { squared: input.values.map(n => n * n) }; });
  const first = calculate({ values: [2, 3] });
  assert.deepEqual(first, { squared: [4, 9] });
  assert.equal(calculate({ values: [2, 3] }), first);
  assert.deepEqual(calculate({ values: [2, 4] }), { squared: [4, 16] });
  assert.equal(computations, 2);
});

test('共享结果只读，复制后冻结不会冻结算法或夹具自己的对象', () => {
  const input = { values: [2, 3] };
  const calculate = memoizeOracle(params => ({ values: params.values }));
  const result = calculate(input);
  assert.throws(() => { result.values[0] = 99; }, TypeError);
  input.values[0] = 4;
  assert.deepEqual(result.values, [2, 3]);
  assert.deepEqual(calculate(input).values, [4, 3]);
});

test('计算失败不会进入缓存，后续运行继续暴露错误', () => {
  let failures = 0;
  const calculate = memoizeOracle(() => { failures++; throw new Error('oracle unavailable'); });
  assert.throws(() => calculate({ id: 'a' }), /oracle unavailable/);
  assert.throws(() => calculate({ id: 'a' }), /oracle unavailable/);
  assert.equal(failures, 2);
});
