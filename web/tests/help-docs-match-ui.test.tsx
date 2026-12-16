import React from 'react';
import {describe,expect,it,vi} from 'vitest';
import {fireEvent,render,screen,within} from '@testing-library/react';
import {helpTextOf} from '../src/renderers/help/helpText';
import {LiuYaoNativeBoard} from '../src/renderers/liuyao/LiuYaoNativeBoard';
import {TaiYiNativeBoard} from '../src/renderers/taiyi/TaiYiNativeBoard';
import {writeStudioViewMode} from '../src/hooks/useStudioPreferences';

describe('六爻手册与当前工作台',()=>{
  it('保留全部真实页签、三栏工作台及手机操作入口',async()=>{
    writeStudioViewMode('liuyao','pro');
    vi.stubGlobal('matchMedia',(query:string)=>({matches:query.includes('min-width: 1024px'),media:query,onchange:null,addListener:vi.fn(),removeListener:vi.fn(),addEventListener:vi.fn(),removeEventListener:vi.fn(),dispatchEvent:vi.fn()}));
    try{
      render(<LiuYaoNativeBoard chart={{kind:'guazhan',params:{date:'2026-10-17',time:'12:00:00',castMode:'manual',lines:'1,1,1,0,0,0'}}}/>);
      const tabs=await screen.findByRole('tablist',{name:'六爻页签'});
      const actual=Array.from(tabs.querySelectorAll('[role="tab"]')).map(el=>el.textContent||'');
      expect(actual).toEqual(['概览','装卦','断诀','占类','参考','卦辞']);
      const text=helpTextOf('guazhan');
      for(const name of actual)expect(text).toContain(name);
      for(const name of ['时间卦','摇卦（三钱）','蓍草','数字卦','自定义经卦','直接输入六爻','流派与设置','更多起卦方式','仅显变爻'])expect(text).toContain(name);
      expect(text).toContain('手机');
      expect(text).not.toContain('单列长卷');
    }finally{vi.unstubAllGlobals();}
  });
  it('说明实际随包经文与顶栏保存入口，不宣称不存在的六爻快捷条',()=>{
    const text=helpTextOf('guazhan');
    for(const phrase of ['内置卦库','经文暂未载入','顶栏','保存为案例'])expect(text).toContain(phrase);
    expect(text).not.toContain('取过一次即本地留存');
    expect(text).not.toContain('底部快捷功能条八个按钮');
    expect(text).not.toContain('底部快捷条「AI助手」一键跳转');
  });
});

describe('太乙手册与当前工作台',()=>{
  it('对应真实分区、盘式与已接入的快捷操作',async()=>{
    const {container}=render(<TaiYiNativeBoard chart={{kind:'taiyi',params:{date:'2026-10-17',time:'12:00:00',style:3,tn:0}}}/>);
    await screen.findByLabelText('太乙概览');
    fireEvent.click(screen.getByRole('tab',{name:'断法'}));
    const labels=Array.from(container.querySelectorAll('[aria-label]')).map(el=>el.getAttribute('aria-label')||'');
    for(const name of ['太乙概览','太乙断法','太乙数理格局','太乙十六宫','太乙纳音、数理与格局详解'])expect(labels).toContain(name);
    const text=helpTextOf('taiyi');
    for(const phrase of ['概览','断法','数理 / 格局 / 纳音','十六宫','太乙核源码对验','时间基准','换日','博弈','盘面标注','十二宫方格盘','五条流派轴'])expect(text).toContain(phrase);
    expect(text).toContain('底部快捷栏可起盘、以此刻起局、保存、载入和打开 AI 助手');
    const tabs=within(screen.getByRole('tablist',{name:'太乙面板页签'})).getAllByRole('tab');
    expect(tabs.map(element=>element.textContent)).toEqual(['概览','十六宫','神煞','八门','断法']);
  });
  it('说明时间确定操作和性别选项的盘式限制',()=>{
    const text=helpTextOf('taiyi');
    expect(text).toContain('确定');
    expect(text).not.toContain('任一格改毕即按新时刻重排');
    expect(text).toContain('常规盘支持「未知」，命法盘只提供男、女');
  });
});

describe('AI 手册与当前设置弹窗',()=>{
  it('说明已接入的资料、模版、进阶与实际只读边界',()=>{
    const text=helpTextOf('ai');
    for(const phrase of ['云端模型（需登录）','自定义 API','AI 设置','资料','模版','进阶','发送前预览','只读计划'])expect(text).toContain(phrase);
    expect(text).not.toContain('平台内置引擎');
    expect(text).not.toContain('进阶（本版未接入）');
    expect(text).not.toContain('页签在页面右侧竖排,点一下即切换');
    expect(text).not.toContain('会先撤销这之后 AI 做过的写入');
  });
});
