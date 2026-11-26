import {describe,it,expect} from 'vitest';
import {render,screen} from '@testing-library/react';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {getHelpDoc,getHelpTitle} from '../src/renderers/help/helpRegistry';
import {resolveHelpKey} from '../src/renderers/help/helpKeys';
import {HelpSheet} from '../src/renderers/help/HelpSheet';

describe('v3.14 map manual',()=>{
  it('retains the entire independent reference chapter with declared local adaptations',()=>{
    const source=JSON.parse(readFileSync('tests/fixtures/acg-help-v314-source.json','utf8'));
    let body=source.fragment;
    for(const [from,to] of source.replacements)body=body.replace(from,to);
    const text=readFileSync('src/renderers/help/AcgHelpV314.tsx','utf8');
    expect(text).toBe(source.prelude+body+source.suffix);
    expect(createHash('sha256').update(text).digest('hex')).toBe(source.vendoredSha256);
  });
  it('opens the map chapter from the auxiliary route and explains all layers, limits and export',()=>{
    expect(resolveHelpKey('chart','germany',{menu:'auxchart',subtab:'acg'})).toBe('auxchart');
    expect(resolveHelpKey('chart','germany',{menu:'auxchart',subtab:'locastro'})).toBe('auxchart');
    expect(getHelpDoc('acg')).not.toBeNull();
    render(<HelpSheet open kind="auxchart" ctx={{currentSubTab:'acg'}} onClose={()=>{}}/>);
    expect(screen.getByRole('heading',{level:2,name:'占星地图'})).toBeInTheDocument();
    expect(getHelpTitle('acg')).toBe('占星地图');
    for(const label of ['食带边界','日食路径','气候带','黄赤交角','只找中心食','出生地时区','托勒密','查看日食与气候带数据','重试日食路径']){
      expect(screen.getAllByText(new RegExp(label)).length,label).toBeGreaterThan(0);
    }
    expect(screen.getByText(/不能挂载到 AI 分析/)).toBeInTheDocument();
  });
});
