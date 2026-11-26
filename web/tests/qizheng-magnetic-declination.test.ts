import { describe, expect, it } from 'vitest';
import { getQizhengMagneticDeclination, parseQizhengMagneticOffset } from '../src/renderers/qizheng/qizhengMagneticDeclination';

describe('天星择日磁偏', () => {
  it('手动磁偏接受参考端的东／西偏度分秒和十进制度数', () => {
    expect(parseQizhengMagneticOffset('5W30′00')).toBe(-5.5);
    expect(parseQizhengMagneticOffset("1 E 15'36")).toBeCloseTo(1.26);
    expect(parseQizhengMagneticOffset('−4.5')).toBe(-4.5);
    expect(parseQizhengMagneticOffset('')).toBeNull();
  });

  it.each([
    ['2000-01-15', 116.4, 39.9, -5.617462743816324, 2005, true],
    ['2004-04-22', -74, 40.7, -13.252256560619097, 2005, true],
    ['2009-01-01', 120, 30, -4.974912361323744, 2005, false],
    ['2010-01-01', 116.4, 39.9, -6.392608430052591, 2010, false],
    ['2015-07-01', 116.4, 39.9, -6.684412642778392, 2010, true],
    ['2018-01-01', 0, 90, -4.692030209733004, 2010, true],
    ['2018-01-01', 0, -90, -30.201275446007124, 2010, true],
  ])('复现参考年月和地点 %s / %s / %s', (date, longitude, latitude, expected, epoch, extrapolated) => {
    const result = getQizhengMagneticDeclination({ date, longitude, latitude });
    expect(result?.declination).toBeCloseTo(expected, 10);
    expect(result?.modelEpoch).toBe(epoch);
    expect(result?.extrapolated).toBe(extrapolated);
    expect(result?.outOfRange).toBe(false);
  });

  it('超出参考端范围时夹断，保留超期提示', () => {
    const result = getQizhengMagneticDeclination({ date: '2026-11-20', longitude: '116e24', latitude: '39n54' });
    expect(result?.declination).toBeCloseTo(-6.925149542764447, 10);
    expect(result?.clampedYear).toBe(2020);
    expect(result?.outOfRange).toBe(true);
    expect(result?.extrapolated).toBe(true);
    const ancient = getQizhengMagneticDeclination({ date: '-0500-01-01', longitude: 116.4, latitude: 39.9 });
    expect(ancient?.clampedYear).toBe(2000);
    expect(ancient?.outOfRange).toBe(true);
  });

  it('同月不同日使用相同模型，并拒绝缺失或越界的输入', () => {
    const input = { date: '2010/02/01', longitude: 0, latitude: 0 };
    expect(getQizhengMagneticDeclination(input)?.declination).toBe(
      getQizhengMagneticDeclination({ ...input, date: '2010-02-28' })?.declination);
    expect(getQizhengMagneticDeclination({ ...input, date: '2010-13-01' })).toBeNull();
    expect(getQizhengMagneticDeclination({ ...input, longitude: '' })).toBeNull();
    expect(getQizhengMagneticDeclination({ ...input, latitude: 91 })).toBeNull();
  });
});
