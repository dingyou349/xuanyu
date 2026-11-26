import { describe, expect, it } from 'vitest';
import { annualMentionCompletion, parseAnnualCommandArgs } from '../src/ai/annualCommand';

describe('流年命令来源与补全', () => {
  it('保留年份并提取完整的单一来源', () => {
    expect(parseAnnualCommandArgs('2027 @[命盘:甲#local:one]')).toEqual({ yearText: '2027', mention: '@[命盘:甲#local:one]' });
    expect(parseAnnualCommandArgs('@[命盤:甲#cloud:one] 明年')).toEqual({ yearText: '明年', mention: '@[命盤:甲#cloud:one]' });
  });
  it('拒绝多个来源或残缺引用', () => {
    expect(() => parseAnnualCommandArgs('@[命盘:甲] @[命盘:乙] 2027')).toThrow(/只能引用一张/);
    expect(() => parseAnnualCommandArgs('2027 @甲')).toThrow(/格式无效/);
  });
  it('在补全来源时保留已经输入的年份', () => {
    expect(annualMentionCompletion('2027 @甲')).toEqual({ prefix: '2027', query: '甲' });
    expect(annualMentionCompletion('明年 @[命盘:甲')).toEqual({ prefix: '明年', query: '甲' });
    expect(annualMentionCompletion('2027 @[命盘:甲]')).toBeNull();
  });
});
