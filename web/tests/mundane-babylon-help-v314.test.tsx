import {describe,expect,it} from 'vitest';
import {render,screen} from '@testing-library/react';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {getHelpDoc,getHelpTitle} from '../src/renderers/help/helpRegistry';
import {resolveHelpKey} from '../src/renderers/help/helpKeys';
import {HelpSheet} from '../src/renderers/help/HelpSheet';

describe('3.14 mundane and Babylon manuals',()=>{
  it('retains independently sourced chapters and every explicit implementation adaptation',()=>{
    const source=JSON.parse(readFileSync(resolve('tests/fixtures/mundane-babylon-help-v314-source.json'),'utf8'));
    let body=source.fragments.join('\n\n');
    for(const [from,to] of source.replacements)body=body.replace(from,to);
    const text=readFileSync(resolve('src/renderers/help/MundaneBabylonHelpV314.tsx'),'utf8');
    expect(text).toBe(source.prelude+body+source.suffix);
    expect(createHash('sha256').update(text).digest('hex')).toBe(source.vendoredSha256);
  });
  it.each(['mundane','babylon'])('opens %s directly from the shared auxiliary host',subtab=>{
    expect(resolveHelpKey('chart','germany',{menu:'auxchart',subtab})).toBe('auxchart');
    expect(resolveHelpKey('ai','germany',{menu:'auxchart',subtab})).toBe('ai');
    render(<HelpSheet open kind="auxchart" ctx={{currentSubTab:subtab}} onClose={()=>{}}/>);
    expect(screen.getByRole('heading',{level:2,name:subtab==='mundane'?'世俗盘':'巴比伦'})).toBeInTheDocument();
  });
  it('opens the complete mundane manual with fourteen tables, case restoration and pending-result behavior',()=>{
    const Doc=getHelpDoc('mundane');expect(Doc).not.toBeNull();if(!Doc)return;
    render(<Doc/>);
    expect(getHelpTitle('mundane')).toBe('世俗盘');
    for(const text of ['世界年表','世俗主限','默冬月相族','近最大距角'])expect(screen.getAllByText(new RegExp(text)).length).toBeGreaterThan(0);
    expect(screen.getByText(/保存时的周期表选项与年份/)).toBeInTheDocument();
    expect(screen.getByText(/旧表隐藏/)).toBeInTheDocument();
    expect(screen.getByText(/按案例的时间、地点和选项重算/)).toBeInTheDocument();
  });
  it('opens Babylon with all eight genres and the four computed sky cards',()=>{
    const Doc=getHelpDoc('babylon');expect(Doc).not.toBeNull();if(!Doc)return;
    render(<Doc/>);expect(getHelpTitle('babylon')).toBe('巴比伦占星');
    for(const text of ['26 颗','65°','目标年','高纬推迟','偕日','纪元显示'])expect(screen.getAllByText(new RegExp(text)).length).toBeGreaterThan(0);
    expect(screen.getByText(/自动挂载按当前页面偏好重算/)).toBeInTheDocument();
  });
});
