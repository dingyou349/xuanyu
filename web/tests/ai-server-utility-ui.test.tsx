import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {act,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {AIPanel} from '../src/AIPanel';
import {setSession} from '../src/api';
import {streamChatCompletion,type ChatSession} from '../src/aiModelService';
import type {Session} from '../src/types';

vi.mock('../src/aiModelService',async original=>({...await original<typeof import('../src/aiModelService')>(),
  streamChatCompletion:vi.fn(async()=>'服务端草稿')}));

const account:Session={accessToken:'token',refreshToken:'refresh',expiresIn:900,
  user:{id:'owner',email:'owner@example.test',displayName:'owner',role:'USER',status:'ACTIVE'}};
const history:ChatSession={id:'utility-history',title:'原对话',createdAt:1,updatedAt:2,
  messages:Array.from({length:4},(_,index)=>({id:`m${index}`,role:index%2?'assistant':'user',content:`旧对话${index}`,createdAt:index+1}))};

beforeEach(()=>{localStorage.clear();sessionStorage.clear();vi.mocked(streamChatCompletion).mockReset().mockResolvedValue('服务端草稿');});
afterEach(()=>{setSession(null);vi.unstubAllGlobals();});

it('登录且服务端模型可用时，口径草稿和压缩使用服务端并保留原对话',async()=>{
  let remote={revision:1,session:history};
  localStorage.setItem('horosa.ai.mode','server');setSession(account);
  vi.stubGlobal('fetch',vi.fn(async(url:string,init:RequestInit)=>{
    if(url.includes('/ai/status?includeModels=1'))return Response.json({configured:true,model:'server-model',models:['server-model']});
    if(url.endsWith('/ai/status'))return Response.json({configured:true,model:'server-model'});
    if(url.endsWith('/ai/mode'))return Response.json({mode:'legacy',paused:false});
    if(url.endsWith('/ai/conversations'))return Response.json([remote]);
    if(url.includes('/ai/conversations/')){const body=JSON.parse(String(init.body));remote={revision:body.expectedRevision+1,session:body.session};return Response.json(remote);}
    return Response.json([]);
  }));
  render(<AIPanel session={account} currentChart={null}/>);
  fireEvent.click(screen.getByRole('button',{name:'打开对话历史'}));
  fireEvent.click(await screen.findByRole('button',{name:'原对话'}));
  await screen.findByText('旧对话3');
  const send=async(value:string)=>{
    fireEvent.change(screen.getByRole('textbox',{name:'输入研判问题'}),{target:{value}});
    await waitFor(()=>expect(screen.getByRole('button',{name:'发送消息'})).not.toBeDisabled());
    await act(async()=>fireEvent.click(screen.getByRole('button',{name:'发送消息'})));
  };
  await send('/init');
  expect(await screen.findByText('服务端草稿')).toBeVisible();
  expect(streamChatCompletion).toHaveBeenCalledWith(expect.objectContaining({mode:'server',task:'utility'}));
  expect(vi.mocked(streamChatCompletion).mock.calls[0][0].customConfig).toBeUndefined();
  expect(screen.getByText(/短调用使用服务端配置的当前模型/)).toBeVisible();
  expect(screen.queryByLabelText('辅助模型')).toBeNull();
  fireEvent.click(screen.getByRole('button',{name:'丢弃草稿'}));
  fireEvent.click(within(screen.getByRole('dialog',{name:'AI 设置'})).getByRole('button',{name:'关闭'}));
  vi.mocked(streamChatCompletion).mockResolvedValueOnce('服务端摘要');
  await send('/compact');
  await screen.findByText('服务端摘要');
  expect(vi.mocked(streamChatCompletion).mock.calls[1][0]).toMatchObject({mode:'server',task:'utility'});
  await waitFor(()=>expect(remote.session.compact).toMatchObject({summary:'服务端摘要',model:'server-model'}));
  expect(remote.session.messages).toEqual(history.messages);
});
