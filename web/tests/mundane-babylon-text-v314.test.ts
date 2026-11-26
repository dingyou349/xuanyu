import {describe,expect,it} from 'vitest';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {buildMundaneCycleText} from '../src/platform/mundane/mundaneCycleText';
import {buildBabylonSkySection,babylonStampMinute,babylonMonthDayMinute,babylonVisibilityNote} from '../src/platform/babylon/babylonSkyText';
const read=(p:string)=>JSON.parse(readFileSync(resolve(process.cwd(),p),'utf8'));
const fixture=read('tests/fixtures/mundane-babylon-text-v314.json');
const mundane=read('../rust/horosa-western/test-data/mundane-cycles-v314.json');
const babylon=read('../rust/horosa-western/test-data/babylon-tables-v314.json');
describe('v3.14 mundane and Babylon text from independently executed original builders',()=>{
  it('matches all fourteen tables, options, BCE arithmetic and the bounded direction window',()=>{
    for(const expected of fixture.cases){const c=mundane.cases.find((c:any)=>c.name===expected.name);expect(buildMundaneCycleText(c.result,c.params),c.name).toBe(expected.text);}
  });
  it('matches the four sky blocks, polar uncertainty and delayed heliacal visibility',()=>{
    for(const expected of fixture.skies){const c=babylon.cases.find((c:any)=>c.name===expected.name);expect(buildBabylonSkySection(c.result),c.name).toEqual(expected.lines);}
    for(const c of fixture.visibility)expect(babylonVisibilityNote(c.value)).toBe(c.text);
    for(const c of fixture.stamps){expect(babylonStampMinute(c.value)).toBe(c.minute);expect(babylonMonthDayMinute(c.value)).toBe(c.monthDay);}
  });
  it('does not fabricate available text on empty or failed results',()=>{
    for(const v of [null,undefined,{}, {err:'unavailable'}, {rows:[]}]){expect(buildMundaneCycleText(v,{})).toBe('');expect(buildBabylonSkySection(v)).toEqual([]);}
  });
  it('retains reversible source fragments for the text and Chinese star dictionary',()=>{
    const hash=(s:string)=>createHash('sha256').update(s).digest('hex');
    for(const e of read('tests/fixtures/mundane-babylon-text-v314-source.json')){
      const text=readFileSync(resolve(process.cwd(),e.file),'utf8');expect(hash(text),e.file).toBe(e.vendoredSha256);
      let offset=e.prelude.length;expect(text.startsWith(e.prelude)).toBe(true);
      for(const f of e.fragments){expect(hash(text.slice(offset,offset+f.length))).toBe(f.sha256);offset+=f.length+1;}
      expect(text.endsWith(e.suffix)).toBe(true);
    }
  });
});
