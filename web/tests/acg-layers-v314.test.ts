import {describe,it,expect} from 'vitest';
import oracle from './fixtures/acg-layers-v314.json';
import provenance from './fixtures/acg-v314-layers-source.json';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';
import * as layers from '../src/platform/acg/acgLayers.js';
import {clampChipTranslate} from '../src/platform/acg/acgLabelClamp.js';
import {labelMomentOfCivilDateStr,addLabelMonths} from '../src/platform/acg/acgCivilMoment.js';
import { restoreV314AcgSource } from './support/acgV315Source';

describe('v3.14 ACG independent pure-function reference',()=>{
  it('restores every changed reference file byte for byte using only declared adaptations',async()=>{
    const hash=(text:string)=>createHash('sha256').update(text).digest('hex');
    for(const [name,entry] of Object.entries(provenance.files)){
      const raw=await readFile(path.resolve('src/platform/acg',name),'utf8');
      const text=restoreV314AcgSource(name,raw);
      expect(hash(text),name).toBe(entry.vendoredSha256);
      let body=text.split('// ── vendored-body-begin ──\r\n')[1];
      expect(body,name).toBeTruthy();
      for(const op of [...entry.normalizations].reverse()){
        expect(body.split(op.to).length-1,`${name}: ${op.to.slice(0,50)}`).toBe(op.count);
        body=body.split(op.to).join(op.from);
      }
      expect(hash(body),name).toBe(entry.originalSha256);
    }
  });
  it('matches the complete climate geometry, summaries, constants and polar circles',()=>{
    for(const [key,value] of Object.entries(oracle.constants))expect((layers as any)[key],key).toEqual(value);
    expect(layers.longestDaySteps()).toEqual(oracle.steps);
    expect(oracle.steps).toHaveLength(32);
    for(const c of oracle.latitude)expect(layers.latitudeForLongestDay(c.hours,c.obliquity),JSON.stringify(c)).toEqual(c.expected);
    for(const c of oracle.climes){
      expect(layers.climesLines(c.mode,c.obliquityMode,c.obliquity)).toEqual(c.lines);
      expect(layers.climesSummaryLines(c.mode,c.obliquityMode,c.obliquity)).toEqual(c.summary);
    }
    expect(layers.climesLines('parallels','date',23.44)).toHaveLength(64);
    expect(layers.climesLines('klimata','ptolemy',23.44)).toHaveLength(21);
  });
  it('reports ground envelope width and exact text for all independently captured eclipses',()=>{
    for(const c of oracle.eclipses){
      expect(layers.eclipseSummaryLines(c.value),c.name).toEqual(c.summary);
      expect(layers.eclipseBandWidthKm(c.value),c.name).toEqual(c.width);
    }
  });
  it('keeps map chips within the viewport using the reference clamp',()=>{
    for(const c of oracle.clamps)expect(clampChipTranslate(c.x,c.y,c.box,c.pad,c.w,c.h)).toEqual(c.expected);
  });
  it('preserves calendar labels across BCE/CE and month end without silently shifting invalid dates',()=>{
    for(const c of oracle.dates){
      const m=labelMomentOfCivilDateStr(c.value);
      expect(m.isValid(),c.value).toBe(c.valid);
      if(c.valid){expect(m.format('YYYY/MM/DD'),c.value).toBe(c.label);expect(addLabelMonths(m,1).format('YYYY/MM/DD'),c.value).toBe(c.next);}
    }
  });
});
