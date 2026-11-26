import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { AIPanel } from '../src/AIPanel';
import { streamChatCompletion } from '../src/aiModelService';
import { updateModelRoute } from '../src/ai/modelRouting';
import { pairComputationSignature } from '../src/ai/pairContext';

vi.mock('../src/archive/repository', () => ({ archiveRepository: { listLocal: vi.fn(async () => []), getLocal: vi.fn() } }));
vi.mock('../src/aiModelService', async original => ({ ...await original<typeof import('../src/aiModelService')>(), streamChatCompletion:vi.fn() }));
// Isolate orchestration from the independently tested asynchronous calculators.
vi.mock('../src/ai/pairComputation', async original => ({
  ...await original<typeof import('../src/ai/pairComputation')>(),
  prepareSingleTechniqueResults: async (source: any, keys: string[]) => ({
    signature: pairComputationSignature(source, null, keys),
    self: Object.fromEntries(keys.map(key => [key, key === 'natal'
      ? { status: 'ready', content: '合成本命结果：白羊座' }
      : key === 'bazi' ? { status: 'ready', content: '合成八字结果：庚辰' }
      : { status: 'missing', content: '未提供：合成测试' }])),
    partner: {}, relationships: [],
  }),
}));

const chart:any = { id:'fixture', name:'示例命盘', kind:'astrology', params:{date:'2000-01-01',time:'12:00'},
  result:{ objects:{ Sun:{sign:'Aries',signLon:1} }, fourColumns:{ year:{ganzi:'庚辰'}, month:{ganzi:'己卯'} } } };
beforeEach(()=>{
  localStorage.clear();sessionStorage.clear();vi.clearAllMocks();
  localStorage.setItem('horosa.ai.mode','custom');
  localStorage.setItem('horosa.ai.custom_config',JSON.stringify({ endpoint:'https://example.test/v1',model:'test-model',apiKey:'',temperature:0.7,maxTokens:1024 }));
});
async function enter(value:string){
  fireEvent.change(screen.getByRole('textbox',{name:'输入研判问题'}),{target:{value}});
  await waitFor(()=>expect(screen.getByRole('button',{name:'发送消息'})).toBeEnabled());
  await act(async()=>fireEvent.click(screen.getByRole('button',{name:'发送消息'})));
}
function fakeModel(){
  vi.mocked(streamChatCompletion).mockImplementation(async options=>{
    if(options.task==='planner')return JSON.stringify({subtasks:[{technique:'natal',question:'本命问题',why:'依据'},{technique:'bazi',question:'八字问题',why:'依据'}],note:'拆分'});
    if(options.task==='subagent')return options.messages[0].content.includes('庚辰')?'八字分析':'本命分析';
    return JSON.stringify({answer:'综合分析',confidence:'medium',disagreements:[]});
  });
}

it('确认后按技法分开发送并保存综合，后续对话只携带综合稿', async()=>{
  fakeModel();render(<AIPanel currentChart={chart}/>);
  await enter('/编排 请分析');
  expect(streamChatCompletion).not.toHaveBeenCalled();
  expect(screen.getByText(/最多 4 次模型请求/)).toBeVisible();
  expect(screen.getByText(/不发送资料、历史和个人口径/)).toBeVisible();
  await act(async()=>fireEvent.click(screen.getByRole('button',{name:'发送消息'})));
  const region=await screen.findByRole('region',{name:'多技法分工'});
  expect(await within(region).findByText('八字分析')).toBeVisible();
  expect(await screen.findByText('综合分析')).toBeVisible();
  const requests=vi.mocked(streamChatCompletion).mock.calls.map(call=>call[0]);
  expect(requests.map(item=>item.task)).toEqual(['planner','subagent','subagent','final']);
  const natal=requests[1].messages[0].content,bazi=requests[2].messages[0].content;
  expect(natal).toContain('白羊座');expect(natal).not.toContain('庚辰');
  expect(bazi).toContain('庚辰');expect(bazi).not.toContain('白羊座');
  expect(requests[0].messages.map(item=>item.content).join('')).not.toContain('庚辰');
  const stored=JSON.parse(localStorage.getItem('horosa.ai.sessions.v2')!);
  expect(stored[0].messages.find((message:any)=>message.orchestration)?.content).toBe('综合分析');
  vi.mocked(streamChatCompletion).mockResolvedValueOnce('后续回答');
  await enter('继续');
  const next=vi.mocked(streamChatCompletion).mock.calls[4][0].messages.map(item=>item.content).join('\n');
  expect(next).toContain('综合分析');expect(next).not.toContain('八字分析');
});

it('停止时保存部分内容，迟到的结果不进入新会话',async()=>{
  const late:Array<()=>void>=[];
  vi.mocked(streamChatCompletion).mockImplementation(options=>{
    if(options.task==='planner')return Promise.resolve(JSON.stringify({subtasks:[{technique:'natal',question:'问题'}]}));
    return new Promise(resolve=>{options.onChunk('部分分析');late.push(()=>resolve('迟到的结果'));});
  });
  render(<AIPanel currentChart={chart}/>);await enter('/编排 问题');
  fireEvent.click(screen.getByRole('button',{name:'发送消息'}));
  await screen.findByText('部分分析');
  fireEvent.click(screen.getByRole('button',{name:'停止生成'}));
  expect(await screen.findByText('已停止')).toBeVisible();
  const stored=JSON.parse(localStorage.getItem('horosa.ai.sessions.v2')!);
  expect(stored[0].messages.find((message:any)=>message.orchestration).orchestration.subtasks[0].text).toBe('部分分析');
  fireEvent.click(screen.getAllByRole('button',{name:'新对话'})[0]);
  await act(async()=>late.forEach(done=>done()));
  expect(screen.queryByText('迟到的结果')).not.toBeInTheDocument();
});

it('确认前模型方案变化时停止发送并保留问题',async()=>{
  fakeModel();render(<AIPanel currentChart={chart}/>);
  await enter('/编排 检查路由变更');
  act(()=>updateModelRoute('planner',{model:'other-model'}));
  await act(async()=>fireEvent.click(screen.getByRole('button',{name:'发送消息'})));
  expect(await screen.findByText(/命盘、技法或模型配置已变化/)).toBeVisible();
  expect(screen.getByRole('textbox',{name:'输入研判问题'})).toHaveValue('检查路由变更');
  expect(streamChatCompletion).not.toHaveBeenCalled();
});

it('预览后把问题改得过长时不会发生截断后继续发送',async()=>{
  fakeModel();render(<AIPanel currentChart={chart}/>);
  await enter('/编排 准备问题');
  await enter('甲'.repeat(2001));
  expect(await screen.findByText(/编排问题超过 2000 字/)).toBeVisible();
  expect(streamChatCompletion).not.toHaveBeenCalled();
});
