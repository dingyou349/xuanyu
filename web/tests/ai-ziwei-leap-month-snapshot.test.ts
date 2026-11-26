import { expect, it } from 'vitest';
import { buildZiWeiSnapshotText } from '../src/ai/original/eastern/ziweiSnapshot';

it('紫微快照对已含闰字的月名不重复添加，并保留未标记闰月的前缀', () => {
  const text = (month: string, leap: boolean) => buildZiWeiSnapshotText({}, {
    chart: { houses: [], nongli: { year: 2023, month, day: '初四', leap } },
  });
  expect(text('闰二月', true)).toContain('农历：2023年 闰二月初四');
  expect(text('二月', true)).toContain('农历：2023年 闰二月初四');
  expect(text('二月', false)).toContain('农历：2023年 二月初四');
  expect(text('闰二月', true)).not.toContain('闰闰');
});
