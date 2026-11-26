import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {describe,expect,it} from 'vitest';
import {helpBookToText,helpElementToText,helpTextOf,listHelpTabs,helpTitleOf} from '../src/renderers/help/helpText';
import {OptionTable,Steps,kv} from '../src/renderers/help/helpBookParts';
import {HELP_DOC_BY_KEY} from '../src/renderers/help/helpRegistry';

const manuals=import.meta.glob('../src/renderers/help/*HelpDoc.tsx',{eager:true,import:'default'}) as Record<string,any>;
function visibleLetters(node:React.ReactNode){const host=document.createElement('div');host.innerHTML=renderToStaticMarkup(node);return letters(host.textContent??'');}
function letters(text:string){return text.replace(/^\s*\d+\. /gm,'').replace(/[^\p{L}\p{N}]/gu,'');}

describe('DOM-free complete help text',()=>{
  it('keeps table cells, values and ordered steps readable',()=>{
    const text=helpElementToText(<>{kv('年长','129 年')}<OptionTable rows={[{name:'方法',values:'全部十二法',def:'轮主',effect:'切换算法'}]}/><Steps items={['90 天内查询','选择第二步']}/></>);
    expect(text).toContain('年长:129 年');
    expect(text).toContain('方法 | 全部十二法 | 轮主 | 切换算法');
    expect(text).toContain('1. 90 天内查询');
    expect(text).not.toContain('190 天');
  });
  it.each(Object.entries(manuals))('%s contains the text of every chapter, including nested pure parts',(name,Doc)=>{
    for(const group of Doc.book.groups){for(const chapter of group.chapters){
      const node=chapter.render();
      expect(letters(helpElementToText(node)),`${name}/${chapter.key}`).toBe(visibleLetters(node));
    }}
    const whole=helpBookToText(Doc.book);
    for(const chapter of Doc.book.groups.flatMap((group:any)=>group.chapters))expect(whole).toContain(`### ${chapter.label}`);
  });
  it('does not invoke unknown function components or their hooks',()=>{
    let called=false;
    function NotPure({children}:{children:React.ReactNode}){called=true;return <>{children}</>;}
    expect(helpElementToText(<NotPure>visible child</NotPure>)).toBe('visible child');
    expect(called).toBe(false);
  });
  it('offers all canonical manuals and safe aliases without accepting inherited object keys',()=>{
    expect(listHelpTabs()).toContain('direction');
    expect(listHelpTabs()).toContain('mingother');
    expect(helpTextOf('direction')).toContain('### 时主轮转');
    expect(helpTextOf('astrochart')).toBe(helpTextOf('astrology'));
    expect(helpTitleOf('direction')).toContain('星运');
    expect(helpTextOf('__proto__')).toBe('');
    expect(helpTextOf('unknown')).toBe('');
  });
  it('can read every registered alias, including standalone map and historical-astronomy guides',()=>{
    for(const key of Object.keys(HELP_DOC_BY_KEY))expect(helpTextOf(key).length,key).toBeGreaterThan(400);
  });
});
