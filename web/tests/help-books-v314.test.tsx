import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import reference from './fixtures/help-books-v314.json';
import DirectionHelpDoc from '../src/renderers/help/DirectionHelpDoc';
import {HelpSheet} from '../src/renderers/help/HelpSheet';
import {BUILTIN_COMMANDS as runtimeCommands} from '../src/ai/commands';
import {BUILTIN_COMMANDS as manualCommands,SKILL_MAX_TEMPLATE} from '../src/renderers/help/helpLocalSources';
import {SKILL_MAX_TEMPLATE as actualSkillLimit} from '../src/ai/skillLimits';
import AIAnalysisHelpDoc from '../src/renderers/help/AIAnalysisHelpDoc';
import {getHelpDoc} from '../src/renderers/help/helpRegistry';
import {resolveHelpKey} from '../src/renderers/help/helpKeys';
import {resolveChapterKey} from '../src/renderers/help/HelpBook';
import {TECHNIQUE_MENU} from '../src/design/techniqueMenu';
import artsSource from './fixtures/arts-help-v314-source.json';
import indiaSource from './fixtures/india-help-v314-source.json';
import localAdaptations from './fixtures/help-local-adaptations-v314.json';
import acgSource from './fixtures/acg-help-v314-source.json';
import mundaneSource from './fixtures/mundane-babylon-help-v314-source.json';
const manuals=import.meta.glob('../src/renderers/help/*HelpDoc.tsx',{eager:true,import:'default'}) as Record<string,any>;

function textOf(node:React.ReactNode){
  const host=document.createElement('div');
  host.innerHTML=renderToStaticMarkup(node);
  return (host.textContent??'').replace(/\s+/g,' ').trim();
}

function expectProse(node:React.ReactNode,referenceText:string,label:string){
  const clean=(value:string)=>value.replace(/\s|\u26a0|\ufe0f/g,'');
  const [docName,chapterKey]=label.split('/');
  const operations:Array<{from:string;to:string}>=[...Object.entries(artsSource.files),...Object.entries(indiaSource.files)]
    .filter(([file])=>file.endsWith(`/${docName}.tsx`)||docName==='MingOtherHelpDoc'&&((chapterKey?.startsWith('dongya')&&file.endsWith('/DongyaHelpDoc.tsx'))||(chapterKey?.startsWith('zhufang')&&file.endsWith('/ZhufangHelpDoc.tsx'))))
    .flatMap(([,file])=>file.operations);
  const declared=Object.entries(localAdaptations.files).filter(([name])=>name===docName||docName==='DirectionHelpDoc'&&name.startsWith('direction/')).flatMap(([,file])=>file.operations);
  const prose=(value:string)=>value.replace(/<Section title="([^"]*)">/g,'$1').replace(/<[^>]*>/g,'');
  if(docName==='AuxchartHelpDoc'&&['locastro','mundane','babylon'].includes(chapterKey)){
    const replacements=chapterKey==='locastro'?acgSource.replacements:mundaneSource.replacements;
    operations.push(...replacements.map(([from,to])=>({from:prose(from),to:prose(to)})));
  }
  operations.push(...declared.map(change=>({from:change.proseFrom,to:change.proseTo})));
  let expected=clean(referenceText);
  for(const change of operations){const from=clean(change.from);if(from&&expected.includes(from))expected=expected.split(from).join(clean(change.to));}
  const actual=clean(textOf(node));
  const expectedLetters=[...expected];
  const difference=[...actual].findIndex((letter,index)=>letter!==expectedLetters[index]);
  const start=Math.max(0,difference-20);
  expect(actual===expected,`${label}: prose differs near ${difference}\nlocal: ${actual.slice(start,start+100)}\nreference: ${expected.slice(start,start+100)}`).toBe(true);
}

describe('v3.14 chapter books',()=>{
  it('opens one complete book for each multi-technique page and locates its actual menu key',()=>{
    const grouped=['auxchart','relativechart','mingother','cnyibu','shusuan','cntradition','zeri'];
    for(const menu of TECHNIQUE_MENU.filter(menu=>grouped.includes(menu.id))){
      for(const tab of menu.subtabs!){
        const key=resolveHelpKey('chart',tab.kind,{menu:menu.id,subtab:tab.id});
        expect(key,`${menu.id}/${tab.id}`).toBe(menu.id);
        const doc=getHelpDoc(key) as any;
        expect(doc?.book,menu.id).toBeDefined();
        const chapter=resolveChapterKey(doc.book,{currentTab:menu.id,currentSubTab:tab.id,hostTechnique:tab.id,innerTab:tab.id==='dongya'?'tibetan':tab.id==='zhufang'?'spirit':undefined});
        const expected=menu.id==='relativechart'?({Comp:'comp',Composite:'composite',Synastry:'synastry',TimeSpace:'timespace',Marks:'marksscore',Score:'marksscore',Ashtakoota:'marksscore'} as Record<string,string>)[tab.id]:tab.id==='dongya'?'dongya.tibetan':tab.id==='zhufang'?'zhufang.spirit':tab.id;
        expect(chapter,`${menu.id}/${tab.id}`).toBe(expected);
      }
    }
  });
  it('shares the actual command catalog and skill-pack limit instead of stale manual copies',()=>{
    expect(manualCommands).toBe(runtimeCommands);
    expect(SKILL_MAX_TEMPLATE).toBe(actualSkillLimit);
  });
  it('describes the implemented AI modes, preview and guarded read-only workflow',()=>{
    const book=(AIAnalysisHelpDoc as any).book;
    const text=book.groups.flatMap((group:any)=>group.chapters).map((chapter:any)=>textOf(chapter.render())).join('\n');
    for(const phrase of ['云端模型（需登录）','自定义 API','人机验证','只读计划','发送前预览'])expect(text).toContain(phrase);
    expect(text).not.toContain('平台内置引擎');
    for(const command of runtimeCommands)expect(text,command.name).toContain(`/${command.name}`);
    expect(text).not.toContain('会先撤销这之后 AI 做过的写入');
    expect(text).not.toContain('开着行动能力、AI 正在一轮轮调用工具');
  });
  it.each(reference.documents)('$name retains the reference chapter structure',expected=>{
    const localName=expected.name==='LiurengHelpDoc'?'LiuRenHelpDoc':expected.name;
    const doc=manuals[`../src/renderers/help/${localName}.tsx`];
    expect(doc?.book,`${expected.name} has no chapter book`).toBeDefined();
    const summary=doc.book.groups.map((group:any)=>({key:group.key,label:group.label,chapters:group.chapters.map((chapter:any)=>({key:chapter.key,label:chapter.label}))}));
    const adaptedLabel=(docName:string,key:string,label:string)=>docName==='AIAnalysisHelpDoc'?(key==='provider'?'模型与接入':key==='context'?'关联盘面与参考资料':key==='mount'?'技法选用设置':label):label;
    expect(summary).toEqual(expected.groups.map(group=>({...group,chapters:group.chapters.map(({key,label})=>({key,label:adaptedLabel(expected.name,key,label)}))})));
    for(const chapter of doc.book.groups.flatMap((group:any)=>group.chapters)){
      const oracle=expected.groups.flatMap(group=>group.chapters).find(item=>item.key===chapter.key)!;
      // This app has a smaller, explicit action runtime and distinct server/trial modes.
      // Its complete guide is checked against those real controls above, rather than
      // claiming the reference application's native Agent/MCP powers are available.
      if(expected.name!=='AIAnalysisHelpDoc')expectProse(chapter.render(),oracle.text,`${expected.name}/${chapter.key}`);
    }
  });

  it('includes every reference direction chapter and its complete prose',()=>{
    const expected=reference.documents.find(doc=>doc.name==='DirectionHelpDoc')!;
    const book=(DirectionHelpDoc as any).book;
    expect(book,'direction needs the chapter book, not the former summary tabs').toBeDefined();
    expect(book.groups.map((group:any)=>({key:group.key,label:group.label,chapters:group.chapters.map((chapter:any)=>({key:chapter.key,label:chapter.label}))})))
      .toEqual(expected.groups.map(group=>({...group,chapters:group.chapters.map(({key,label})=>({key,label}))})));
    for(const chapter of book.groups.flatMap((group:any)=>group.chapters)){
      const oracle=expected.groups.flatMap(group=>group.chapters).find(item=>item.key===chapter.key)!;
      expectProse(chapter.render(),oracle.text,`DirectionHelpDoc/${chapter.key}`);
    }
  });

  it('opens the selected timelord chapter and keeps navigation within the book',()=>{
    render(<HelpSheet open kind="direction" ctx={{currentSubTab:'timelords'}} onClose={()=>{}}/>);
    expect(screen.getByRole('heading',{level:2,name:'时主轮转'})).toBeInTheDocument();
    expect(screen.getByRole('button',{name:'时主轮转（当前）'})).toHaveAttribute('aria-current','page');
    const nav=screen.getByRole('navigation',{name:'手册章节'});
    fireEvent.click(within(nav).getByRole('button',{name:'主限法'}));
    expect(screen.getByRole('heading',{level:2,name:'主限法'})).toBeInTheDocument();
    expect(screen.getByRole('button',{name:'时主轮转（当前）'})).not.toHaveAttribute('aria-current');
  });

  it('resolves legacy aliases and updates when help is opened for a different technique',()=>{
    const view=render(<HelpSheet open kind="direction" ctx={{currentSubTab:'secondary'}} onClose={()=>{}}/>);
    expect(screen.getByRole('heading',{level:2,name:'推运'})).toBeInTheDocument();
    view.rerender(<HelpSheet open kind="direction" ctx={{currentSubTab:'solarreturn'}} onClose={()=>{}}/>);
    expect(screen.getByRole('heading',{level:2,name:'太阳返照'})).toBeInTheDocument();
  });
});
