import { openAiSettingsTab, closeAiSettings } from "./helpers/aiWorkspaceNavigation";
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { AIPanel } from '../src/AIPanel';
import { getDefaultCustomConfig, saveStoredCustomConfig, setStoredAiMode, streamChatCompletion } from '../src/aiModelService';
import { exportSkillPack, type SkillPack } from '../src/ai/skillPacks';

vi.mock('../src/aiModelService', async original => ({ ...await original<typeof import('../src/aiModelService')>(), streamChatCompletion: vi.fn(async () => '模拟回答') }));
vi.mock('../src/ai/pairComputation', async original => {
  const actual = await original<typeof import('../src/ai/pairComputation')>();
  const { pairComputationSignature } = await import('../src/ai/pairContext');
  return { ...actual, prepareSingleTechniqueResults: vi.fn(async (source: Record<string, unknown>, keys: string[]) => ({
    signature: pairComputationSignature(source, null, keys), self: {}, partner: {}, relationships: [],
  })) };
});
const chart = { id: 'skill-chart', name: '示例命盘', kind: 'astrology', params: { date: '2000-01-01', time: '12:00:00', zone: '+08:00', latitude: 30, longitude: 120 }, result: {}, coreVersion: 'test', calculatedAt: '' } as any;
beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  setStoredAiMode('custom');
  saveStoredCustomConfig(getDefaultCustomConfig());
  vi.mocked(streamChatCompletion).mockClear();
});
afterEach(() => vi.restoreAllMocks());
async function openSkills() { await openAiSettingsTab(/进阶/); }
function saveSkill(trigger = '职业') {
  fireEvent.click(screen.getByRole('button', { name: '新建技能' }));
  fireEvent.change(screen.getByRole('textbox', { name: '技能名称' }), { target: { value: '职业研判' } });
  fireEvent.change(screen.getByRole('textbox', { name: '技能触发词' }), { target: { value: trigger } });
  fireEvent.change(screen.getByRole('textbox', { name: '技能提示词模板' }), { target: { value: '请分析{{source}}的{{args}}' } });
  fireEvent.change(screen.getByRole('textbox', { name: '技能口径' }), { target: { value: '专门口径' } });
  fireEvent.change(screen.getByRole('textbox', { name: '技能输出格式' }), { target: { value: '只列三点' } });
  fireEvent.click(screen.getByRole('button', { name: '保存技能' }));
}
async function submit(text: string) {
  fireEvent.change(screen.getByRole('textbox', { name: '输入研判问题' }), { target: { value: text } });
  await waitFor(() => expect(screen.getByRole('button', { name: '发送消息' })).toBeEnabled());
  fireEvent.click(screen.getByRole('button', { name: '发送消息' }));
}

it('技能可保存恢复，触发后先展示生成的问题和口径，确认发送且仅用于本轮', async () => {
  const view = render(<AIPanel currentChart={chart} />); await openSkills(); saveSkill();
  expect(screen.getByText('职业研判')).toBeVisible();
  view.unmount(); render(<AIPanel currentChart={chart} />);
  await submit('/职业 事业方向');
  expect(vi.mocked(streamChatCompletion)).not.toHaveBeenCalled();
  expect(screen.getByRole('textbox', { name: '输入研判问题' })).toHaveValue('请分析示例命盘的事业方向');
  expect(screen.getByText(/已准备技能：职业研判/)).toBeVisible();
  fireEvent.click(within(screen.getByTestId('ai-send-context-preview')).getByRole('button', { name: '详情' }));
  expect(screen.getByTestId('ai-send-system-preview')).toHaveTextContent('专门口径');
  expect(screen.getByTestId('ai-send-system-preview')).toHaveTextContent('只列三点');
  await act(async () => fireEvent.click(screen.getByRole('button', { name: '发送消息' })));
  const first = vi.mocked(streamChatCompletion).mock.calls[0][0].messages;
  expect(first[0].content).toContain('专门口径'); expect(first.at(-1)?.content).toBe('请分析示例命盘的事业方向');
  await submit('接着说');
  await waitFor(() => expect(streamChatCompletion).toHaveBeenCalledTimes(2));
  expect(vi.mocked(streamChatCompletion).mock.calls[1][0].messages[0].content).not.toContain('专门口径');
});

it('技能触发词不能覆盖内置命令或已有技能', async () => {
  render(<AIPanel currentChart={chart} />); await openSkills(); saveSkill('help');
  expect(screen.getByRole('alert')).toHaveTextContent(/内置命令/);
  fireEvent.change(screen.getByRole('textbox', { name: '技能触发词' }), { target: { value: '职业' } });
  fireEvent.click(screen.getByRole('button', { name: '保存技能' }));
  saveSkill('职业');
  expect(screen.getByRole('alert')).toHaveTextContent(/触发词.*已被使用/);
});

it('需要两盘的技能不会在只挂一盘时执行，并提示原因', async () => {
  localStorage.setItem('xuanyu.ai.skills.v1', JSON.stringify([{ id:'pair-skill', name:'关系', history:[], skill:{ version:1, triggers:['关系'], requires:'two-charts', techniqueKeys:[], promptTemplate:'分析两人的关系', argsSpec:[], schoolNote:'', outputFormat:'', description:'' } }]));
  render(<AIPanel currentChart={chart} />);
  await submit('/关系');
  expect(await screen.findByRole('alert')).toHaveTextContent('请先挂载本人和对方命盘');
  expect(vi.mocked(streamChatCompletion)).not.toHaveBeenCalled();
});

it('准备技能后切换命盘会要求重新触发，避免把旧盘名发送给新盘', async () => {
  localStorage.setItem('xuanyu.ai.skills.v1', JSON.stringify([{ id:'career', name:'职业', history:[], skill:{ version:1, triggers:['职业'], requires:'chart', techniqueKeys:[], promptTemplate:'分析{{source}}', argsSpec:[], schoolNote:'', outputFormat:'', description:'' } }]));
  const view = render(<AIPanel currentChart={chart} />);
  await submit('/职业');
  expect(screen.getByRole('textbox', { name:'输入研判问题' })).toHaveValue('分析示例命盘');
  view.rerender(<AIPanel currentChart={{ ...chart, id:'another', name:'另一个命盘' }} />);
  await waitFor(() => expect(screen.getByRole('button', { name: '切换或编辑命主档案' })).toHaveTextContent('另一个命盘'));
  await act(async () => fireEvent.click(screen.getByRole('button', { name:'发送消息' })));
  expect(await screen.findByText(/命盘已变化/)).toBeVisible();
  expect(vi.mocked(streamChatCompletion)).not.toHaveBeenCalled();
});

it('技能选择技法时仍遵守关闭命盘上下文的设置，预览与发送一致', async () => {
  localStorage.setItem('xuanyu.ai.skills.v1', JSON.stringify([{ id:'safe-skill', name:'不发送命盘', history:[], skill:{ version:1, triggers:['安全示例'], requires:'any', techniqueKeys:['bazi'], promptTemplate:'回答一个通用问题', argsSpec:[], schoolNote:'示例口径', outputFormat:'', description:'' } }]));
  render(<AIPanel currentChart={chart} />); await openSkills();
  fireEvent.click(screen.getByRole('checkbox', { name: '自动附带命盘与技法结果' }));
  await closeAiSettings();
  await submit('/安全示例');
  expect(screen.getByRole('button', { name: /固定 1 项/ })).toBeVisible();
  fireEvent.click(within(screen.getByTestId('ai-send-context-preview')).getByRole('button', { name:'详情' }));
  const preview = screen.getByTestId('ai-send-system-preview').textContent || '';
  expect(preview).toContain('示例口径'); expect(preview).not.toContain('2000-01-01');
  await act(async () => fireEvent.click(screen.getByRole('button', { name:'发送消息' })));
  const sent = vi.mocked(streamChatCompletion).mock.calls[0][0].messages[0].content;
  expect(sent).toContain(preview); expect(sent).not.toContain('2000-01-01');
});

it('导入真实文件形状的技能并保留默认指令；保存失败时保留正在编辑的内容', async () => {
  const pack: SkillPack = { id:'file-skill', name:'文件示例', history:[], systemPrompt:'文件指令', skill:{ version:1, triggers:['文件示例'], requires:'any', techniqueKeys:[], promptTemplate:'请分析{{args}}', argsSpec:[], schoolNote:'', outputFormat:'', description:'' } };
  render(<AIPanel currentChart={chart} />); await openSkills();
  const file = new File([exportSkillPack(pack)], 'example.horosa-skill.json', { type:'application/json' });
  Object.defineProperty(file, 'text', { value: async () => exportSkillPack(pack) });
  fireEvent.change(screen.getByLabelText('导入技能文件'), { target:{ files:[file] } });
  expect(await screen.findByText('文件示例')).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name:'新建技能' }));
  fireEvent.change(screen.getByRole('textbox', { name:'技能名称' }), { target:{ value:'尚未保存的技能' } });
  fireEvent.change(screen.getByRole('textbox', { name:'技能触发词' }), { target:{ value:'保存失败示例' } });
  fireEvent.change(screen.getByRole('textbox', { name:'技能提示词模板' }), { target:{ value:'请分析问题' } });
  const realSet = Storage.prototype.setItem;
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this:Storage, key, value) {
    if (key === 'xuanyu.ai.skills.v1') throw new Error('quota');
    return realSet.call(this, key, value);
  });
  fireEvent.click(screen.getByRole('button', { name:'保存技能' }));
  expect(screen.getByRole('alert')).toBeVisible();
  expect(screen.getByRole('textbox', { name:'技能名称' })).toHaveValue('尚未保存的技能');
  expect(JSON.parse(localStorage.getItem('xuanyu.ai.skills.v1')!)[0].systemPrompt).toBe('文件指令');
});
