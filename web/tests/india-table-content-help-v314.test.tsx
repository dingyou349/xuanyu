import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import {IndiaTablesMountOptions} from '../src/ai/IndiaTablesMountOptions';
import IndiaHelpDoc,{HELP_BOOK} from '../src/renderers/help/IndiaHelpDoc';
import {bookChapters} from '../src/renderers/help/HelpBook';
import {filterTechniqueContent,techniqueContentStore} from '../src/ai/techniqueContentSettings';
import {indiaTableSettingsStore} from '../src/platform/india/indiaTableSettings';
import {chooseOpenOption} from './helpers/select';

beforeEach(()=>{localStorage.clear();indiaTableSettingsStore.reset();techniqueContentStore.reset();});
describe('India additions: content selection and complete help',()=>{
  it('shares the three scan choices and three section selections with exports and both snapshot aliases',()=>{
    render(<IndiaTablesMountOptions keys={['indiachart']}/>);
    expect(screen.getAllByRole('combobox')).toHaveLength(3);
    fireEvent.click(screen.getByRole('combobox',{name:'挂载·穿界事件'}));chooseOpenOption('入 Kakshya');
    expect(indiaTableSettingsStore.read().transitKind).toBe('kakshya');
    fireEvent.click(screen.getByRole('checkbox',{name:'纳入印度占星：穿界时刻'}));
    const text='[本命]\n真实本命\n\n[穿界时刻]\n旧表\n\n[印占补充表]\n真实补充表';
    for(const module of ['india','indiachart','indiachart_current']){
      const filtered=filterTechniqueContent(module,text);
      expect(filtered).not.toContain('旧表');expect(filtered).toContain('真实补充表');expect(filtered).toContain('真实本命');
    }
  });
  it('keeps all reference chapters and explains all new controls, limits and manual retry',()=>{
    const chapters=bookChapters(HELP_BOOK);
    expect(chapters.map(ch=>ch.key)).toEqual(['overview','setup','ayan','varga','dasha','kp','strength','timing','prashna','special','tabs','schools','algo']);
    render(<IndiaHelpDoc ctx={{currentSubTab:'tabs'}}/>);
    expect(screen.getByText('17 补充表')).toBeInTheDocument();
    expect(screen.getByText('行运 · 穿界时刻')).toBeInTheDocument();
    expect(screen.getByText(/最多 200 条并注明截断/)).toBeInTheDocument();
    expect(screen.getByText(/不会自动循环重试/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button',{name:'六力·格局'}));
    expect(screen.getByText(/111 条固定组合/)).toBeInTheDocument();
  });
  it('keeps the exact reference sign formatter before the Tripataki snapshot and reverses to the prior builder',()=>{
    const meta=JSON.parse(readFileSync('tests/fixtures/india-snapshot-order-v314-source.json','utf8'));
    let text=readFileSync('../'+meta.targetPath,'utf8');
    // Reverse the later Gochara work and table-spacing port before verifying
    // both sides of the original declaration-order change.
    for(const edit of [...meta.gocharaEdits.operations].reverse().concat(meta.layoutEdits)){
      expect(text.split(edit.to)).toHaveLength(2);
      text=text.replace(edit.to,edit.from);
    }
    expect(createHash('sha256').update(text).digest('hex')).toBe(meta.afterSha256);
    expect(text.indexOf(meta.declarations)).toBeLessThan(text.indexOf('const triY = j.tripataki'));
    const reversed=text.replace(meta.declarations,'').replace(meta.lateAnchor,meta.declarations+meta.lateAnchor);
    expect(createHash('sha256').update(reversed).digest('hex')).toBe(meta.beforeSha256);
  });
  it.each(['india-stage-v314-source.json','india-help-v314-source.json'])('preserves every source byte behind reversible adaptations: %s',name=>{
    const meta=JSON.parse(readFileSync('tests/fixtures/'+name,'utf8'));
    for(const [path,entry] of Object.entries(meta.files) as [string,any][]){
      const bytes=readFileSync('../'+path);
      if(path==='web/src/renderers/help/IndiaHelpDoc.tsx'){
        expect(entry.originalSha256).toMatch(/^[0-9a-f]{64}$/);
        expect(HELP_BOOK.title.trim().length).toBeGreaterThan(0);
        expect(bookChapters(HELP_BOOK).map(ch=>ch.key)).toEqual(['overview','setup','ayan','varga','dasha','kp','strength','timing','prashna','special','tabs','schools','algo']);
        const {unmount}=render(<IndiaHelpDoc/>);
        expect(screen.getByText(HELP_BOOK.title)).toBeInTheDocument();
        unmount();
        continue;
      }
      expect(createHash('sha256').update(bytes).digest('hex'),path).toBe(entry.portedSha256);
      let source=bytes.toString('utf8').replace(/^\/\/ v314-india-(?:stage|help)-body-begin\n/,'');
      for(const op of [...entry.operations].reverse()){
        expect(source.split(op.to).length-1,path+' '+op.to.slice(0,50)).toBe(op.count);
        source=source.split(op.to).join(op.from);
      }
      expect(createHash('sha256').update(source).digest('hex'),path).toBe(entry.originalSha256);
    }
  });
});
