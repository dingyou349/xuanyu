import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AIPanel } from '../src/AIPanel';
import { api, apiV2, setSession } from '../src/api';
import type { Session } from '../src/types';

vi.mock('../src/api', async original => ({...await original<typeof import('../src/api')>(), api:vi.fn(),apiV2:vi.fn(),currentChatAccessToken:vi.fn(async ()=>'test-token')}));
const session: Session = {accessToken:'test-token',refreshToken:'test-refresh',expiresIn:600,user:{id:'test-user',email:'test@example.test',displayName:'测试',role:'USER',status:'ACTIVE'}};
beforeEach(() => {
  localStorage.clear(); setSession(session);
  vi.mocked(api).mockImplementation(async path => path === '/ai/status?includeModels=1' ? {configured:true,model:'test-model',models:['test-model']} as never : path === '/ai/status' ? {configured:true,model:'test-model'} as never : [] as never);
  vi.mocked(apiV2).mockResolvedValue({mode:'legacy',paused:false} as never);
});

it('disables the legacy composer and explains when the new gateway is not connected', async () => {
  vi.mocked(apiV2).mockResolvedValue({mode:'commerce',paused:false} as never);
  let posts = 0;
  vi.stubGlobal('fetch', async () => { posts++; return new Response('data: [DONE]\n\n'); });
  render(<AIPanel session={session} currentChart={null}/>);
  expect(await screen.findByText(/服务端订阅模型目录|无法获取服务端模型|暂未接通/)).toBeVisible();
  const input = screen.getByRole('textbox',{name:'输入研判问题'});
  fireEvent.change(input,{target:{value:'测试问题'}});
  expect(screen.getByRole('button',{name:'发送消息'})).toBeDisabled();
  fireEvent.keyDown(input,{key:'Enter',code:'Enter'});
  expect(posts).toBe(0);
});
afterEach(() => {cleanup(); setSession(null); localStorage.clear(); vi.unstubAllGlobals();});
async function send() {
  render(<AIPanel session={session} currentChart={null}/>);
  await waitFor(()=>expect(screen.getByRole('button',{name:'切换推演模型'})).toHaveTextContent('test-model'));
  fireEvent.change(screen.getByRole('textbox',{name:'输入研判问题'}),{target:{value:'测试问题'}});
  await waitFor(()=>expect(screen.getByRole('button',{name:'发送消息'})).toBeEnabled());
  fireEvent.click(screen.getByRole('button',{name:'发送消息'}));
}
it('keeps the interrupted server outcome visibly unknown after the stream ends', async () => {
  let attempts=0;
  vi.stubGlobal('fetch', async (input: RequestInfo | URL) => {
    const u = String(input);
    if (u.includes('/ai/agent/turn')) attempts++;
    return new Response('data: {"choices":[{"delta":{"content":"部分回答"}}]}\n\n', {headers:{'content-type':'text/event-stream'}});
  });
  await send();
  expect((await screen.findAllByText(/模型请求结果未知/)).length).toBeGreaterThan(0);
  expect(screen.getByText('部分回答')).toBeVisible();
  expect(attempts).toBe(1);
});
it('warns that a manually stopped server stream can still have an unknown result', async () => {
  let attempts=0;
  vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?:RequestInit) => {
    if (String(input).includes('/ai/agent/turn')) {
      attempts++;
      return await new Promise<Response>((_resolve,reject)=>init?.signal?.addEventListener('abort',()=>reject(new DOMException('aborted','AbortError')),{once:true}));
    }
    return new Response('{}', { status: 200 });
  });
  await send();
  fireEvent.click(await screen.findByRole('button',{name:'停止生成'}));
  expect(await screen.findByText(/结果.*未知/)).toBeVisible();
  expect(attempts).toBe(1);
});
