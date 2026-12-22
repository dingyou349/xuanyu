import React from 'react';
import {fireEvent,render,screen,within} from '@testing-library/react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {AppShell} from '../src/shell/AppShell';
import {isPushStackRoute, type AppPageId} from '../src/routes/appRoute';

const viewport=vi.hoisted(()=>({desktop:true}));
vi.mock('../src/hooks/useDesktopLayout',()=>({useDesktopLayout:()=>viewport.desktop}));
const navigate=vi.fn(), toggle=vi.fn();
// 与 App.tsx 同一接线：二级沉浸推栈（排盘 / 天文馆）隐藏一级根底栏。
function shell(directionWorkspace:boolean,sidebarCollapsed=false,page:AppPageId='chart',subtab?:string){
 return <AppShell page={page} onNavigate={navigate} onMore={()=>{}} moreOpen={false} onCloseMore={()=>{}}
  sidebarCollapsed={sidebarCollapsed} onToggleSidebar={toggle} hideBottomBar={isPushStackRoute({page,step:'input',subtab})}
  showFooter={false} directionWorkspace={directionWorkspace} header={<div>顶栏</div>}><div>星运内容</div></AppShell>;
}
beforeEach(()=>{viewport.desktop=true;navigate.mockReset();toggle.mockReset();});
afterEach(()=>vi.restoreAllMocks());

it('PC 星运进入后主顶栏常驻，仍可直接导航',()=>{
 const view=render(shell(true));
 expect(screen.getByLabelText('顶部空间导航')).toBeVisible();
 expect(view.container.querySelector('.xy-shell-direction')).toBeInTheDocument();
 expect(view.container.querySelector('.xy-direction-tools-slot')).toBeInTheDocument();
 expect(screen.queryByRole('button',{name:'打开主导航'})).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'问策'}));
 expect(navigate).toHaveBeenCalledExactlyOnceWith('home');
 expect(screen.getByLabelText('顶部空间导航')).toBeVisible();
});

it.each([false,true])('进出 PC 星运保持顶部空间导航稳定（兼容侧栏收起参数 %s）',collapsed=>{
 const view=render(shell(false,collapsed));
 for(const direction of [true,false,true]){
  view.rerender(shell(direction,collapsed));
  expect(screen.getAllByLabelText('顶部空间导航')).toHaveLength(1);
  expect(screen.getByLabelText('顶部空间导航')).toBeVisible();
  expect(Boolean(view.container.querySelector('.xy-shell-direction'))).toBe(direction);
  expect(Boolean(view.container.querySelector('.xy-direction-tools-slot'))).toBe(direction);
 }
});

it('PC 星运沿用顶部空间主导航，各入口直接可跳转',()=>{
 render(shell(true));
 expect(screen.getByRole('button',{name:'排盘'})).toHaveAttribute('aria-current','page');
 fireEvent.click(screen.getByRole('button',{name:'历典'}));
 expect(navigate).toHaveBeenCalledWith('lidian');
 fireEvent.click(screen.getByRole('button',{name:'档案'}));
 expect(navigate).toHaveBeenCalledWith('profile');
});

it('手机二级推栈隐藏根底栏，恢复一级或桌面后显示对应导航',()=>{
 viewport.desktop=false;
 const view=render(shell(true,true,'chart'));
 expect(screen.queryByLabelText('顶部空间导航')).toBeNull();
 expect(view.container.querySelector('.xy-tabbar')).toBeNull();
 expect(view.container.querySelector('.xy-shell')?.classList.contains('is-push-stack')).toBe(true);

 view.rerender(shell(true,true,'home'));
 expect(view.container.querySelector('.xy-tabbar')).toBeInTheDocument();
 expect(view.container.querySelector('.xy-tabbar-item-center')).toBeInTheDocument();
 expect(view.container.querySelector('.xy-shell')?.classList.contains('is-push-stack')).toBe(false);

 viewport.desktop=true;view.rerender(shell(true,true,'chart'));
 expect(screen.getByLabelText('顶部空间导航')).toBeVisible();
 expect(view.container.querySelector('.xy-shell-direction')).toBeInTheDocument();
 expect(view.container.querySelector('.xy-tabbar')).toBeNull();
});

it('天象仪桌面端保留顶部空间导航与二级标识，并可直接跳转',()=>{
 render(shell(true,false,'lidian','planetarium'));
 expect(screen.getByLabelText('顶部空间导航')).toBeVisible();
 const lidianBtn=within(screen.getByRole('navigation',{name:'主导航'})).getByRole('button',{name:/历典/});
 expect(lidianBtn).toHaveAttribute('aria-current','page');
 expect(lidianBtn).toHaveTextContent('· 天文馆');
 fireEvent.click(screen.getByRole('button',{name:'问策'}));
 expect(navigate).toHaveBeenCalledExactlyOnceWith('home');
});
