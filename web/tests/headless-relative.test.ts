import { createHash } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { computeRelativeMount } from '../src/ai/relativeMountComputation';
import { castRelative } from '../src/headless/relative';

vi.mock('../src/ai/relativeMountComputation', () => ({ computeRelativeMount: vi.fn() }));

const a = { kind: 'natal', birth: '1990-05-17 08:30:00', zone: '+08:00', gpsLat: 30, gpsLon: 120, gender: 'male', name: '合成 甲' };
const b = { kind: 'natal', birth: '1991-02-03 04:05:06', zone: '+08:00', gpsLat: 30, gpsLon: 120, gender: 'female', name: '合成乙' };
const westernTitle = '西洋合盘(比较盘 / 组合盘 / 影响盘 / 契合度)';
const head = '【合盘】本人「合成甲」× 对方「合成乙」';

function context(readRecord = vi.fn()) {
  return { signal: new AbortController().signal, now: () => new Date('2026-11-15T00:00:10Z'),
    readRecord, core: vi.fn(), requestCore: vi.fn(), progress: vi.fn() };
}

function western(content: string) {
  vi.mocked(computeRelativeMount).mockResolvedValueOnce({ content, missing: [],
    sections: [{ name: '关系量化', content, status: 'ready' }] });
}

describe('headless relationship tool', () => {
  it('defaults to Western, projects sections, and invokes shared computation with both source inputs', async () => {
    const body = '[关系起盘信息]\n两盘\n\n[关系量化]\n契合分数：44.7\n\n[八重合]\n合计 24 / 36';
    western(body);
    const runtime = context();
    expect(await castRelative({ a, b, sections: ['八重合'], westernExtras: ['marks'] }, runtime)).toEqual({
      ok: true, summary: '合盘 合成甲 × 合成乙(western)', assumptions: [],
      data: { sections: [{ mode: 'western', title: westernTitle, chars: body.length }], truncated: false,
        content: `${head}\n\n[八重合]\n合计 24 / 36`,
        totalChars: `${head}\n\n【${westernTitle}】\n${body}`.length,
        sectionTitles: [westernTitle, '关系起盘信息', '关系量化', '八重合'], pickedSections: ['八重合'] },
    });
    expect(computeRelativeMount).toHaveBeenLastCalledWith(
      expect.objectContaining({ date: '1990-05-17', name: '合成 甲', lat: '30n00', lon: '120e00', gender: 'male' }),
      expect.objectContaining({ date: '1991-02-03', name: '合成乙', gender: 'female' }),
      'relative', expect.objectContaining({ extras: ['marks'], signal: runtime.signal }));
  });

  it('aligns truncation on named sections and reports the entire uncut length', async () => {
    const body = '[起盘]\n正常\n\n[长段]\n' + '数'.repeat(600) + '\n\n[后段]\n尾';
    western(body);
    const result = await castRelative({ a, b, maxChars: 500 }, context());
    if (!result.ok) throw Error(result.message);
    expect(result.data).toMatchObject({
      truncated: true, omittedSections: ['长段', '后段'],
      totalChars: `${head}\n\n【${westernTitle}】\n${body}`.length,
    });
    expect(result.data.content).toContain('略去2段(长段、后段)');
    expect(result.data.content).toContain('超出 maxChars;用 sections 按段取');
    expect(result.data.content).not.toContain('数'.repeat(20));
    expect(result.data.content.length).toBeLessThanOrEqual(500);
  });

  it('matches the recorded reference Chinese pair and supports one archived person', async () => {
    const input = { a, b, modes: ['bazi', 'ziwei'], maxChars: 60000 };
    const result = await castRelative(input, context());
    if (!result.ok) throw Error(result.message);
    expect(result.data.totalChars).toBe(1027);
    expect(createHash('sha256').update(result.data.content).digest('hex'))
      .toBe('e6e0d26ea4aadcfd5c23028da9f2590a2d640dc28dd78369b78be5456adb6f1b');
    const archived = { recordType: 'chart', name: b.name, birth: b.birth, zone: b.zone, lat: '30n00', lon: '120e00', gender: 0, sihuaSchool: 'beipai' };
    expect(await castRelative({ ...input, b: { kind: 'record', cid: 'local-b' } },
      context(vi.fn(id => id === 'local-b' ? archived : undefined)))).toEqual(result);
  });

  it('rejects case sources, reports invalid section names, and carries successful modes when others fail', async () => {
    const event = { recordType: 'case', name: b.name, divTime: b.birth, zone: b.zone, lat: '30n00', lon: '120e00' };
    const archived = { kind: 'record', cid: 'local-b' };
    await expect(castRelative({ a, b: archived }, context(vi.fn(() => event))))
      .resolves.toMatchObject({ ok: false, code: 'E_TECHNIQUE_NOT_ALLOWED' });
    await expect(castRelative({ a, b: archived }, context()))
      .resolves.toMatchObject({ ok: false, code: 'E_RECORD_NOT_FOUND' });
    await expect(castRelative({ a, b, modes: ['bazi'], sections: ['不存在'] }, context()))
      .resolves.toMatchObject({ ok: false, code: 'E_SECTION_NOT_FOUND', data: { availableSections: expect.arrayContaining(['年命']) } });
    vi.mocked(computeRelativeMount).mockRejectedValueOnce(Error('未取得西洋盘'));
    await expect(castRelative({ a, b, modes: ['western', 'bazi'] }, context()))
      .resolves.toMatchObject({ ok: true, data: { missing: ['western'], sections: [{ mode: 'bazi', title: '八字合婚对照' }] } });
  });
});
