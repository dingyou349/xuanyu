import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {act,cleanup,renderHook} from '@testing-library/react';
import {afterEach,expect,it,vi} from 'vitest';
import {artsBirthParams} from '../src/platform/eastasia/input';
import {eastAsiaClockBucket,nextArtsClockBoundary} from '../src/platform/eastasia/artsClock';
import {useArtsClock} from '../src/renderers/arts/useArtsClock';
import {validateZhufangResult} from '../src/renderers/arts/artsCalculation';
import {getHelpDoc,getHelpTitle} from '../src/renderers/help/helpRegistry';
import {DONGYA_CHAPTERS} from '../src/renderers/help/DongyaHelpDoc';
import {ZHUFANG_CHAPTERS} from '../src/renderers/help/ZhufangHelpDoc';
import {renderToStaticMarkup} from 'react-dom/server';

const params={date:'1990/01/01',time:'12:00:00',zone:'+08:00',lat:30,lon:120,gender:'female'};
afterEach(()=>{cleanup();vi.useRealTimers();});
it('normalizes the project gender aliases and preserves numeric zero',()=>{
  for(const gender of [0,'0',false,'female','Female','女','坤造'])expect(artsBirthParams({...params,gender})?.gender).toBe(0);
  for(const gender of [1,'1',true,'male','Male','男','乾造'])expect(artsBirthParams({...params,gender})?.gender).toBe(1);
});
it('updates on the local civil new year, longitude-based Tibetan 5am and full birth-day progression boundary',()=>{
  for(const [iso,bucket] of [['2026-12-31T15:59:59.995Z','civilYear'],['2026-11-14T20:59:59.995Z','tibetanDay'],['2026-11-14T03:59:59.995Z','progressionDay']] as const){
    const now=Date.parse(iso),next=nextArtsClockBoundary(params,now);
    expect(next-now).toBeCloseTo(10,0);
    expect(eastAsiaClockBucket(params,next)![bucket]).toBe(eastAsiaClockBucket(params,now)![bucket]+1);
  }
  vi.useFakeTimers();vi.setSystemTime(new Date('2026-11-14T20:59:59.995Z'));
  const {result,rerender,unmount}=renderHook(({active})=>useArtsClock(params,active),{initialProps:{active:true}});
  const previous=result.current;act(()=>vi.advanceTimersByTime(10));expect(result.current).toBeGreaterThan(previous);
  rerender({active:false});expect(vi.getTimerCount()).toBe(0);unmount();expect(vi.getTimerCount()).toBe(0);
});
it('accepts all sixty independent native payloads and rejects malformed channel, point and letter data before drawing',()=>{
  const samples=JSON.parse(readFileSync('../rust/horosa-western/test-data/zhufang-v314.json','utf8')).cases;
  for(const sample of samples)expect(()=>validateZhufangResult(sample.result),sample.name).not.toThrow();
  for(const mutate of [
    (v:any)=>v.humanDesign.channels=[null],
    (v:any)=>v.humanDesign.channels[0]={gates:[9],centers:['root','sacral']},
    (v:any)=>v.humanDesign.design[0].lon=NaN,
    (v:any)=>v.spiritNames.ibnEzra[0].letter={index:23,name:'invalid',glyph:'?'},
  ]){const value=structuredClone(samples[0].result);mutate(value);expect(()=>validateZhufangResult(value)).toThrow(/不完整/);}
});
it('retains every original diagram and help chapter through reversible, hashed adaptations',()=>{
  const sha=(value:string|Buffer)=>createHash('sha256').update(value).digest('hex');
  for(const [fixture,marker] of [['arts-boards-v314-source.json','// v314-board-body-begin\n'],['arts-help-v314-source.json','// v314-help-body-begin\n']]){
    const metadata=JSON.parse(readFileSync(`tests/fixtures/${fixture}`,'utf8'));
    for(const [path,item] of Object.entries(metadata.files) as [string,any][]){
      const raw=readFileSync('../'+path),text=raw.toString('utf8');expect(sha(raw)).toBe(item.portedSha256);
      let restored=text.split(marker)[1];expect(restored).toBeTruthy();
      for(const op of [...item.operations].reverse()){
        expect(restored.split(op.to).length-1).toBe(op.count);restored=restored.split(op.to).join(op.from);
      }
      expect(sha(restored)).toBe(item.originalSha256);
    }
  }
  expect(DONGYA_CHAPTERS).toHaveLength(7);expect(ZHUFANG_CHAPTERS).toHaveLength(5);
  for(const [kind,chapters] of [['dongya',DONGYA_CHAPTERS],['zhufang',ZHUFANG_CHAPTERS]] as const){
    expect(getHelpDoc(kind)).toBeTruthy();expect(getHelpTitle(kind)).toMatch(/[\u4e00-\u9fff]/);
    for(const chapter of chapters){const text=renderToStaticMarkup(chapter.render());expect(text.length).toBeGreaterThan(1800);expect(text).toContain('AI 分析与导出');}
  }
});
