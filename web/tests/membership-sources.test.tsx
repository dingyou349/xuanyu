import { afterEach, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Membership } from '../src/Membership';
import { setSession } from '../src/api';
const session={accessToken:'synthetic-access',refreshToken:'synthetic-refresh',expiresIn:900,user:{id:'synthetic-user',email:'user@example.test',displayName:'测试',role:'USER' as const,status:'ACTIVE' as const}};
afterEach(()=>{setSession(null);vi.unstubAllGlobals();});
it('shows manually granted membership with its actual source and interval',async()=>{
  setSession(session);
  vi.stubGlobal('fetch',async(input:string)=>String(input).endsWith('/me/memberships')?Response.json([{id:'manual:test',productId:'plan',productName:'测试会员',source:'MANUAL',orderId:null,startsAt:'2026-11-12T06:00:00Z',expiresAt:'2026-12-12T06:00:00Z',status:'ACTIVE'}]):Response.json([]));
  render(<Membership session={session} onLogin={()=>{}} notice={()=>{}}/>);
  expect(await screen.findByText('测试会员')).toBeVisible();
  expect(screen.getByText('人工授予')).toBeVisible();
  expect(screen.getByText('有效')).toBeVisible();
});
it('reports incomplete shared membership data without silently switching to legacy purchase rights',async()=>{
  setSession(session);const notice=vi.fn();let legacyReads=0;
  vi.stubGlobal('fetch',async(input:string)=>{
    if(String(input).endsWith('/me/memberships'))return Response.json({code:'INCOMPLETE_DATA',message:'历史权益信息不完整'},{status:503});
    if(String(input).endsWith('/me/entitlements'))legacyReads++;
    return Response.json([]);
  });
  render(<Membership session={session} onLogin={()=>{}} notice={notice}/>);
  expect(await screen.findByText('权益读取失败')).toBeVisible();
  expect(legacyReads).toBe(0);
  expect(screen.queryByText('暂无已生效权益。渠道返回成功后仍需后台确认。')).toBeNull();
});
it('labels purchased-only compatibility when an older backend does not expose shared memberships',async()=>{
  setSession(session);
  vi.stubGlobal('fetch',async(input:string)=>String(input).endsWith('/me/memberships')?Response.json({code:'NOT_FOUND',message:'记录不存在'},{status:404}):Response.json([]));
  render(<Membership session={session} onLogin={()=>{}} notice={()=>{}}/>);
  expect(await screen.findByText(/当前服务仅提供购买权益/)).toBeVisible();
});
