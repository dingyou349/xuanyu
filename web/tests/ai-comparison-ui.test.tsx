import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { AIPanel } from '../src/AIPanel';
import { streamChatCompletion } from '../src/aiModelService';

vi.mock('../src/aiModelService', async original => ({ ...await original<typeof import('../src/aiModelService')>(), streamChatCompletion:vi.fn() }));
beforeEach(() => {
  localStorage.clear(); sessionStorage.clear();
  localStorage.setItem('horosa.ai.mode','custom');
  localStorage.setItem('horosa.ai.custom_config',JSON.stringify({ endpoint:'https://model.example.test/v1', model:'main-model', apiKey:'', temperature:0.7, maxTokens:1024 }));
  vi.mocked(streamChatCompletion).mockReset();
});
afterEach(() => vi.restoreAllMocks());
async function enter(text:string) {
  fireEvent.change(screen.getByRole('textbox',{name:'输入研判问题'}),{target:{value:text}});
  await act(async()=>fireEvent.click(screen.getByRole('button',{name:'发送消息'})));
}
function fakeAnswers() {
  vi.mocked(streamChatCompletion).mockImplementation(async options=>{
    const system=options.messages[0].content;
    const answer=system.includes('经典派')?'经典候选答案':system.includes('审慎派')?'审慎候选答案':'后续答案';
    options.onChunk(answer); return answer;
  });
}

it('多视角需要用户确认后才发两次，采用的回答进入后续历史并可恢复', async () => {
  fakeAnswers(); render(<AIPanel currentChart={null}/>);
  await enter('/多模型 比较一个普通问题');
  expect(vi.mocked(streamChatCompletion)).not.toHaveBeenCalled();
  expect(screen.getByText(/将发起 2 次模型请求/)).toBeVisible();
  expect(screen.getByRole('textbox',{name:'输入研判问题'})).toHaveValue('比较一个普通问题');
  await act(async()=>fireEvent.click(screen.getByRole('button',{name:'发送消息'})));
  await screen.findByText('经典候选答案'); await screen.findByText('审慎候选答案');
  expect(vi.mocked(streamChatCompletion)).toHaveBeenCalledTimes(2);
  const card=screen.getByRole('region',{name:'多模型对比'});
  fireEvent.click(within(card).getByRole('button',{name:'采用 审慎派'}));
  await enter('继续解释');
  const history=vi.mocked(streamChatCompletion).mock.calls[2][0].messages.map(message=>message.content).join('\n');
  expect(history).toContain('审慎候选答案'); expect(history).not.toContain('经典候选答案');
  const stored=JSON.parse(localStorage.getItem('horosa.ai.sessions.v2')!);
  expect(stored[0].messages.find((message:any)=>message.comparison)?.comparison.candidates).toHaveLength(2);
});

it('评审与合并只在用户点击后调用，并保留候选', async () => {
  fakeAnswers(); render(<AIPanel currentChart={null}/>);
  await enter('/多模型 一道问题');
  await act(async()=>fireEvent.click(screen.getByRole('button',{name:'发送消息'})));
  const card=await screen.findByRole('region',{name:'多模型对比'});
  await screen.findByText('审慎候选答案');
  vi.mocked(streamChatCompletion).mockResolvedValueOnce('{"best":"c2","ranking":["c2","c1"],"reasons":[{"id":"c2","score":9,"reason":"依据清晰"}]}');
  await act(async()=>fireEvent.click(within(card).getByRole('button',{name:'判官打分'})));
  expect(await within(card).findByText(/依据清晰/)).toBeVisible();
  expect(vi.mocked(streamChatCompletion).mock.calls[2][0].task).toBe('judge');
  vi.mocked(streamChatCompletion).mockResolvedValueOnce('合并后的稿件');
  await act(async()=>fireEvent.click(within(card).getByRole('button',{name:'合并为一稿'})));
  expect(await within(card).findByText('合并后的稿件')).toBeVisible();
  expect(vi.mocked(streamChatCompletion).mock.calls[3][0].task).toBe('final');
  expect(vi.mocked(streamChatCompletion)).toHaveBeenCalledTimes(4);
});

it('停止比较会保留已返回的部分结果，旧请求结束后不污染新对话', async () => {
  const late:Array<() => void>=[];
  vi.mocked(streamChatCompletion).mockImplementation(options=>new Promise(resolve=>{
    options.onChunk(options.messages[0].content.includes('经典派')?'经典部分':'审慎部分');
    late.push(()=>{options.onChunk('迟到的内容');resolve('迟到的内容');});
  }));
  render(<AIPanel currentChart={null}/>); await enter('/多模型 可以停止的问题');
  fireEvent.click(screen.getByRole('button',{name:'发送消息'}));
  await screen.findByText('经典部分');
  fireEvent.click(screen.getByRole('button',{name:'停止生成'}));
  expect((await screen.findAllByText('已停止')).length).toBe(2);
  const stored=JSON.parse(localStorage.getItem('horosa.ai.sessions.v2')!);
  expect(stored[0].messages.some((message:any)=>message.comparison?.candidates.some((candidate:any)=>candidate.text==='经典部分'))).toBe(true);
  fireEvent.click(screen.getAllByRole('button',{name:'新对话'})[0]);
  await act(async()=>late.forEach(done=>done()));
  expect(screen.queryByText('迟到的内容')).not.toBeInTheDocument();
});

it('一个候选失败时保留可用答案，并阻止不足两份时调用判官', async () => {
  vi.mocked(streamChatCompletion).mockImplementation(async options=>{
    if(options.messages[0].content.includes('审慎派'))throw Error('provider error');
    return '可用的经典答案';
  });
  render(<AIPanel currentChart={null}/>); await enter('/多模型 部分失败测试');
  await act(async()=>fireEvent.click(screen.getByRole('button',{name:'发送消息'})));
  const card=await screen.findByRole('region',{name:'多模型对比'});
  expect(await within(card).findByText('可用的经典答案')).toBeVisible();
  expect(await within(card).findByText(/该候选请求失败/)).toBeVisible();
  expect(within(card).getByRole('button',{name:'判官打分'})).toBeDisabled();
  expect(vi.mocked(streamChatCompletion)).toHaveBeenCalledTimes(2);
});
