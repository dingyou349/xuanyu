import React from 'react';
import {fireEvent,render,screen} from '@testing-library/react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {AppShell} from '../src/shell/AppShell';
import {isPushStackRoute} from '../src/routes/appRoute';

const viewport=vi.hoisted(()=>({desktop:true}));
vi.mock('../src/shell/useDesktopLayout',()=>({useDesktopLayout:()=>viewport.desktop}));
const navigate=vi.fn(), toggle=vi.fn();
// 与 App.tsx 同一接线：二级沉浸推栈（排盘 / 天文馆）隐藏一级根底栏。
function shell(directionWorkspace:boolean,sidebarCollapsed=false,page='chart'){
 return <AppShell page={page} onNavigate={navigate} onMore={()=>{}} moreOpen={false} onCloseMore={()=>{}}
  sidebarCollapsed={sidebarCollapsed} onToggleSidebar={toggle} hideBottomBar={isPushStackRoute({page,step:'input'})}
  showFooter={false} directionWorkspace={directionWorkspace} header={<div>顶栏</div>}><div>星运内容</div></AppShell>;
}
beforeEach(()=>{viewport.desktop=true;navigate.mockReset();toggle.mockReset();});
afterEach(()=>vi.restoreAllMocks());

it('PC 星运进入后主侧栏常驻，仍可直接导航',()=>{
 const view=render(shell(true));
 expect(screen.getByLabelText('侧栏导航')).toBeVisible();
 expect(view.container.querySelector('.xy-shell-direction')).toBeInTheDocument();
 expect(view.container.querySelector('.xy-direction-tools-slot')).toBeInTheDocument();
 expect(screen.queryByRole('button',{name:'打开主导航'})).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'观象'}));
 expect(navigate).toHaveBeenCalledExactlyOnceWith('home');
 expect(screen.getByLabelText('侧栏导航')).toBeVisible();
});

it.each([false,true])('进出 PC 星运保持已有侧栏收起状态 %s',collapsed=>{
 const view=render(shell(false,collapsed));
 for(const direction of [true,false,true]){
  view.rerender(shell(direction,collapsed));
  expect(screen.getAllByLabelText('侧栏导航')).toHaveLength(1);
  expect(screen.getByLabelText('侧栏导航')).toBeVisible();
  expect(screen.getByLabelText('侧栏导航')).toHaveAttribute('data-collapsed',String(collapsed));
  expect(view.container.querySelector('.xy-shell')?.classList.contains('is-sidebar-collapsed')).toBe(collapsed);
  expect(screen.getByRole('button',{name:collapsed?'展开侧栏':'收起侧栏'})).toHaveAttribute('aria-expanded',String(!collapsed));
 }
});

it('PC 星运沿用侧栏展开与收起操作，收起后图标导航仍可用',()=>{
 const view=render(shell(true));
 fireEvent.click(screen.getByRole('button',{name:'收起侧栏'}));
 expect(toggle).toHaveBeenCalledTimes(1);
 view.rerender(shell(true,true));
 expect(screen.getByLabelText('侧栏导航')).toHaveAttribute('data-collapsed','true');
 expect(screen.getByRole('button',{name:'万象'})).toBeVisible();
 fireEvent.click(screen.getByRole('button',{name:'展开侧栏'}));
 expect(toggle).toHaveBeenCalledTimes(2);
 view.rerender(shell(true));
 expect(screen.getByLabelText('侧栏导航')).toHaveAttribute('data-collapsed','false');
});

it('手机二级推栈隐藏根底栏，恢复一级或桌面后显示对应导航',()=>{
 viewport.desktop=false;
 const view=render(shell(true,true,'chart'));
 expect(screen.queryByLabelText('侧栏导航')).toBeNull();
 expect(view.container.querySelector('.xy-tabbar')).toBeNull();
 expect(view.container.querySelector('.xy-shell')?.classList.contains('is-push-stack')).toBe(true);

 view.rerender(shell(true,true,'home'));
 expect(view.container.querySelector('.xy-tabbar')).toBeInTheDocument();
 expect(view.container.querySelector('.xy-tabbar-item-center')).toBeInTheDocument();
 expect(view.container.querySelector('.xy-shell')?.classList.contains('is-push-stack')).toBe(false);

 viewport.desktop=true;view.rerender(shell(true,true,'chart'));
 expect(screen.getByLabelText('侧栏导航')).toHaveAttribute('data-collapsed','true');
 expect(view.container.querySelector('.xy-tabbar')).toBeNull();
});

it('天象仪的覆盖导航仍可打开、关闭和跳转',()=>{
 render(shell(true,false,'planetarium'));
 expect(screen.queryByLabelText('侧栏导航')).toBeNull();
 const button=screen.getByRole('button',{name:'打开主导航'});
 fireEvent.click(button);
 expect(screen.getByLabelText('侧栏导航')).toBeVisible();
 fireEvent.keyDown(document,{key:'Escape'});
 expect(screen.queryByLabelText('侧栏导航')).toBeNull();
 fireEvent.click(button);
 fireEvent.click(screen.getByRole('button',{name:'观象'}));
 expect(navigate).toHaveBeenCalledExactlyOnceWith('home');
 expect(screen.queryByLabelText('侧栏导航')).toBeNull();
});
