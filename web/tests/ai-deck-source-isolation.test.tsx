import { afterEach, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { useLayoutEffect } from 'react';
import { DeckInterpretTab } from '../src/renderers/astro/AstroInfoDeck';
import { __resetAiSnapshots, registerAiSnapshot } from '../src/ai/snapshotRegistry';
import { __resetTechniqueSnapshots, saveTechniqueSnapshot } from '../src/ai/techniqueSnapshots';
import { sourceSignature } from '../src/ai/sourceIdentity';

const first = { kind: 'guazhan', params: { date: '2026-10-17' } };
const other = { kind: 'astrology', params: { date: '2001-02-03' } };
afterEach(() => { __resetAiSnapshots(); __resetTechniqueSnapshots(); });

it('盘内解读只展示属于当前盘的已标注六爻素材', () => {
  const signature = sourceSignature(first);
  saveTechniqueSnapshot('sixyao', '甲事盘六爻素材', { sourceSignature: signature });
  registerAiSnapshot('liuyao.hexagram', () => ({ id: 'liuyao.hexagram', title: '六爻', text: '甲事盘六爻素材', sourceSignature: signature }));
  const view = render(<DeckInterpretTab chartData={other} />);
  expect(screen.queryByText('甲事盘六爻素材')).toBeNull();
  view.rerender(<DeckInterpretTab chartData={first} />);
  expect(screen.getByText('甲事盘六爻素材')).toBeTruthy();
});

it('盘内解读不展示没有来源的旧六爻素材', () => {
  saveTechniqueSnapshot('sixyao', '来源不明的旧六爻');
  registerAiSnapshot('liuyao.hexagram', () => ({ id: 'liuyao.hexagram', title: '六爻', text: '来源不明的挂载结果' }));
  render(<DeckInterpretTab chartData={first} />);
  expect(screen.queryByText('来源不明的旧六爻')).toBeNull();
  expect(screen.queryByText('来源不明的挂载结果')).toBeNull();
});

it('订阅前刚生成的当前盘素材也会显示', () => {
  function RegisterOnCommit() {
    useLayoutEffect(() => registerAiSnapshot('liuyao.hexagram', () => ({
      id: 'liuyao.hexagram', title: '六爻', text: '刚生成的素材', sourceSignature: sourceSignature(first),
    })), []);
    return null;
  }
  render(<><DeckInterpretTab chartData={first} /><RegisterOnCommit /></>);
  expect(screen.getByText('刚生成的素材')).toBeTruthy();
});
