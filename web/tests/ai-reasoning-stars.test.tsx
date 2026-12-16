import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useState } from 'react';
import { AiReasoningStarSlider, REASONING_LEVELS } from '../src/ai/AiReasoningStarSlider';
import type { ThinkingLevel } from '../src/aiModelService';

const measureElement = HTMLElement.prototype.getBoundingClientRect;
// Base UI 按实测几何对齐拇指；jsdom 没有布局，mock 必须在每次渲染前生效
// （thumbAlignment=edge 的坐标计算发生在首次 layout effect 里）。
function mockSliderGeometry() {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    if (this.dataset.slot === 'slider-control') return new DOMRect(0, 0, 240, 32);
    if (this.dataset.slot === 'slider-thumb') return new DOMRect(0, 0, 26, 26);
    return measureElement.call(this);
  });
}
afterEach(() => vi.restoreAllMocks());

function Harness({ initial }: { initial: ThinkingLevel }) {
  const [level, setLevel] = useState<ThinkingLevel>(initial);
  return <>
    <AiReasoningStarSlider thinkingLevel={level} reasoningAvailable disabled={false} onChange={setLevel} />
    <output data-testid="committed">{level}</output>
  </>;
}

function litStarCount(container: HTMLElement): number {
  return container.querySelectorAll('.xy-rs-star.is-lit').length;
}
function starCount(container: HTMLElement): number {
  return container.querySelectorAll('.xy-rs-star').length;
}

it('六档逐档点亮固定的一批星，档位越高点亮越多', () => {
  mockSliderGeometry();
  // 同一批 8 颗星位置固定；逐档点亮的数量序列为 默认8 / 低2 / 中3 / 高5 / 极高7 / 最大8。
  const expected: Array<[ThinkingLevel, number]> = [
    ['default', 8], ['low', 2], ['medium', 3], ['high', 5], ['xhigh', 7], ['max', 8],
  ];
  for (const [level, lit] of expected) {
    const { container, unmount } = render(
      <AiReasoningStarSlider thinkingLevel={level} reasoningAvailable disabled={false} onChange={() => {}} />,
    );
    expect(starCount(container), `${level} 星位数`).toBe(8);
    expect(litStarCount(container), `${level} 点亮数`).toBe(lit);
    unmount();
  }
});

it('档位档位名与无障碍值：滑块读作「<档位>档，共 6 档」', async () => {
  mockSliderGeometry();
  render(<AiReasoningStarSlider thinkingLevel="medium" reasoningAvailable disabled={false} onChange={() => {}} />);
  // jsdom 里 Base UI 的拇指定位在微任务后完成，隐藏输入随之可见。
  const slider = await screen.findByRole('slider', { name: '推理等级' });
  expect(slider).toHaveAttribute('aria-valuetext', '中档，共 6 档');
  expect(slider).toHaveAttribute('aria-valuenow', '2');
  expect(slider).toHaveAttribute('min', '0');
  expect(slider).toHaveAttribute('max', String(REASONING_LEVELS.length - 1));
});

it('键盘逐档调整并提交，Home/End 到达两端', async () => {
  mockSliderGeometry();
  render(<Harness initial="low" />);
  const slider = await screen.findByRole('slider', { name: '推理等级' });
  fireEvent.keyDown(slider, { key: 'ArrowRight' });
  expect(screen.getByTestId('committed')).toHaveTextContent('medium');
  expect(slider).toHaveAttribute('aria-valuetext', '中档，共 6 档');
  fireEvent.keyDown(slider, { key: 'End' });
  expect(screen.getByTestId('committed')).toHaveTextContent('max');
  fireEvent.keyDown(slider, { key: 'Home' });
  expect(screen.getByTestId('committed')).toHaveTextContent('default');
  expect(slider).toHaveAttribute('aria-valuetext', '默认档，共 6 档');
});

it('不可用时整条置灰且不点亮星辰', async () => {
  mockSliderGeometry();
  const { container } = render(
    <AiReasoningStarSlider thinkingLevel="high" reasoningAvailable={false} disabled={false} onChange={() => {}} />,
  );
  expect(await screen.findByRole('slider', { name: '推理等级' })).toBeDisabled();
  expect(container.querySelector('.xy-rs')).toHaveClass('is-inactive');
  expect(litStarCount(container)).toBe(0);
});

it('Auto（默认）档位是独立的液态金属形态', () => {
  mockSliderGeometry();
  const { container, unmount } = render(
    <AiReasoningStarSlider thinkingLevel="default" reasoningAvailable disabled={false} onChange={() => {}} />,
  );
  expect(container.querySelector('.xy-rs')).toHaveAttribute('data-mode', 'auto');
  expect(container.querySelector('.xy-rs-metal')).not.toBeNull();
  expect(container.querySelector('.xy-rs-fill')).toBeNull();
  unmount();
  const levels = render(
    <AiReasoningStarSlider thinkingLevel="high" reasoningAvailable disabled={false} onChange={() => {}} />,
  );
  expect(levels.container.querySelector('.xy-rs')).not.toHaveAttribute('data-mode');
  expect(levels.container.querySelector('.xy-rs-fill')).not.toBeNull();
  expect(levels.container.querySelector('.xy-rs-metal')).toBeNull();
  levels.unmount();
});

// 拖动中的实时预览与松开提交在浏览器夹具（ai-reasoning-stars-browser）里验证：
// jsdom 的 PointerEvent 缺 buttons/pointer capture，Base UI 的拖动路径走不通。
// 这里覆盖隐藏输入的变更路径（与点击轨道同源，都按 step 吸附）。
it('隐藏输入变更按档位吸附并提交 onChange', async () => {
  mockSliderGeometry();
  const committed: ThinkingLevel[] = [];
  render(<AiReasoningStarSlider thinkingLevel="default" reasoningAvailable disabled={false}
    onChange={next => committed.push(next)} />);
  const slider = await screen.findByRole('slider', { name: '推理等级' });
  fireEvent.change(slider, { target: { value: '4' } });
  expect(committed).toEqual(['xhigh']);
  expect(slider).toHaveAttribute('aria-valuetext', '极高档，共 6 档');
});

it('手机问策「深度思考」chip 打开推理等级浮层并可调档', async () => {
  const { AIPanel } = await import('../src/AIPanel');
  const { getDefaultCustomConfig, getStoredCustomConfig, loadCustomApiProfiles, saveCustomApiProfiles } = await import('../src/aiModelService');
  const { readModelRouting } = await import('../src/ai/modelRouting');
  mockSliderGeometry();
  localStorage.setItem('xuanyu.ai.mode', 'custom');
  const read = loadCustomApiProfiles();
  saveCustomApiProfiles({ ...read.state, profiles: [{ id: 'test', name: '示例供应商', models: ['o3'],
    config: { ...getDefaultCustomConfig(), providerPreset: 'openai', model: 'o3' } }],
    selection: { providerId: 'test', modelId: 'o3' } }, read.snapshot);
  const view = render(<AIPanel currentChart={null} />);
  const chip = await screen.findByRole('button', { name: /深度思考/ });
  fireEvent.click(chip);
  const slider = await screen.findByRole('slider', { name: '推理等级' });
  expect(slider).toHaveAttribute('aria-valuetext', '默认档，共 4 档');
  fireEvent.keyDown(slider, { key: 'ArrowRight' });
  expect(slider).toHaveAttribute('aria-valuetext', '低档，共 4 档');
  fireEvent.keyDown(slider, { key: 'ArrowRight' });
  fireEvent.keyDown(slider, { key: 'ArrowRight' });
  expect(slider).toHaveAttribute('aria-valuetext', '高档，共 4 档');
  await waitFor(() => expect(readModelRouting().state.routes.final?.thinkingLevel).toBe('high'));
  // chip 上同步显示当前档位名
  expect(screen.getByRole('button', { name: /深度思考/ })).toHaveTextContent('高');
  view.unmount();
});
