import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import {openAiTechniqueDetails,openAiTechniqueTab,closeAiTechniqueDetails} from './helpers/aiWorkspaceNavigation';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { AIPanel } from '../src/AIPanel';
import * as api from '../src/api';
import { getDefaultCustomConfig, saveStoredCustomConfig, setStoredAiMode, streamChatCompletion } from '../src/aiModelService';
import { __resetTechniqueSnapshots } from '../src/ai/techniqueSnapshots';
import { saveKeypointsMode } from '../src/direction/keypointsSettings';
import { classicalGlobalValue, setClassicalChartGlobal } from '../src/renderers/astroClassical/classicalChartGlobals.js';
import oracle from './fixtures/ai-pure-predictive-automatic-v3132-oracle.json';

vi.mock('../src/archive/repository', () => ({ archiveRepository: { listLocal: vi.fn(async () => []), getLocal: vi.fn() } }));
vi.mock('../src/aiModelService', async original => ({ ...await original<typeof import('../src/aiModelService')>(), streamChatCompletion: vi.fn(async () => '已回答') }));

const fixture = oracle.cases.find(item => item.key === 'keypoints' && item.name === 'soul')!;
const source = { ...fixture.source, name: '测试命盘', kind: 'astrology', calculationId: 'settings-ui', result: fixture.chart };
const preview = () => screen.getByRole('region', { name: '本轮参考资料预览' }).textContent || '';
const previousSystem = classicalGlobalValue('triplicity');

beforeEach(() => {
  localStorage.clear(); sessionStorage.clear(); __resetTechniqueSnapshots();
  setStoredAiMode('custom');
  saveStoredCustomConfig(getDefaultCustomConfig());
  vi.mocked(streamChatCompletion).mockClear();
  vi.stubGlobal('fetch', vi.fn(async () => Response.json([])));
});
afterEach(() => {
  __resetTechniqueSnapshots();
  setClassicalChartGlobal('triplicity', previousSystem);
  vi.restoreAllMocks(); vi.unstubAllGlobals();
});

it('已选择的纯本命技法随页面设置和全局三分体系更新，发送使用更新后的正文', async () => {
  setClassicalChartGlobal('triplicity', 'Dorothean');
  const operation = vi.spyOn(api, 'pcOperation').mockResolvedValue({
    response: { ResultCode: 0, Result: structuredClone(fixture.chart) },
    coreVersion: 'fixture', receivedAt: '2026-04-01T12:00:00Z',
  } as any);
  render(<AIPanel session={null} currentChart={source as any}/>);
  const dialog = await openAiTechniqueDetails();
  fireEvent.click(screen.getByRole('checkbox', { name: '星运-数字相位' }));
  fireEvent.click(screen.getByRole('checkbox', { name: '星运-三分主星' }));
  openAiTechniqueTab(dialog, 'preview');
  await waitFor(() => {
    expect(preview()).toContain('释放点=身');
    expect(preview()).toContain('三分体系＝多罗特三主');
  });
  const before = operation.mock.calls.length;
  act(() => saveKeypointsMode('body'));
  await waitFor(() => expect(preview()).toContain('释放点=命'));
  expect(preview()).not.toContain('释放点=身');
  expect(operation.mock.calls.length).toBeGreaterThan(before);
  act(() => setClassicalChartGlobal('triplicity', 'Ptolemaic'));
  await waitFor(() => expect(preview()).toContain('三分体系＝托勒密二主'));
  expect(preview()).not.toContain('三分体系＝多罗特三主');
  await closeAiTechniqueDetails();
  fireEvent.change(screen.getByRole('textbox', { name: '输入研判问题' }), { target: { value: '分析星运' } });
  await waitFor(() => expect(screen.getByRole('button', { name: '发送消息' })).not.toBeDisabled());
  fireEvent.click(screen.getByRole('button', { name: '发送消息' }));
  await waitFor(() => expect(streamChatCompletion).toHaveBeenCalled());
  const messages = JSON.stringify(vi.mocked(streamChatCompletion).mock.calls.at(-1)![0].messages);
  expect(messages).toContain('释放点=命');
  expect(messages).toContain('三分体系＝托勒密二主');
  expect(messages).not.toContain('释放点=身');
  expect(messages).not.toContain('三分体系＝多罗特三主');
});
