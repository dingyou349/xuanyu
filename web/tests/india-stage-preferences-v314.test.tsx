import {readFileSync} from 'node:fs';
import {fireEvent,render,screen,cleanup} from '@testing-library/react';
import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {VedicStudio} from '../src/renderers/vedic/VedicStudio';
import {buildAiExportDocument} from '../src/platform/aiExport';
import {__resetTechniqueSnapshots} from '../src/ai/techniqueSnapshots';
import modules from './fixtures/module-results.json';
import {VedicStageCharts} from '../src/renderers/vedic/VedicStageCharts';
import {indiaTableSettingsStore} from '../src/platform/india/indiaTableSettings';
import {chooseSelectOption,chooseOpenOption} from './helpers/select';
import live from '../../rust/horosa-india/test-data/india-v312-kp-varga.json';

const annual=JSON.parse(readFileSync('../rust/horosa-india/test-data/india-annual-oracle.json','utf8')).cases[0];
beforeEach(()=>{localStorage.clear();indiaTableSettingsStore.reset();__resetTechniqueSnapshots();});
afterEach(()=>cleanup());
describe('India saved stage preferences',()=>{
  it('publishes source-matched export text again after a Tripataki recalculation settles',()=>{
    const params={date:'1990-01-01',time:'12:00:00',zone:'+08:00',latitude:30,longitude:120,hsys:1,gender:'male'};
    const chart={kind:'india',params,result:(modules as any).india,coreVersion:'test'};
    const recalculate=vi.fn();
    const {rerender}=render(<VedicStudio chart={chart} onRecalculate={recalculate}/>);
    expect(buildAiExportDocument({kind:'india',chart:chart as any}).hasSnapshot).toBe(true);
    chooseSelectOption('中栏盘面','三旗盘 Tri-patākī');
    expect(screen.getByLabelText('当前印占盘面')).toHaveTextContent('当前显示：D1');
    expect(screen.getByRole('status')).toHaveTextContent('正在计算三旗盘');
    expect(screen.queryByText(/暂无三旗盘数据/)).not.toBeInTheDocument();
    rerender(<VedicStudio chart={chart} loading onRecalculate={recalculate}/>);
    expect(buildAiExportDocument({kind:'india',chart:chart as any}).hasSnapshot).toBe(false);
    const finished={...chart,params:{...params,...recalculate.mock.calls[0][0]},result:{...(modules as any).india,jyotish:{...(modules as any).india.jyotish,tripataki:annual.tripataki}}};
    rerender(<VedicStudio chart={finished} loading={false} onRecalculate={recalculate}/>);
    expect(screen.getByRole('group',{name:'三旗盘 Tri-patākī'})).toBeVisible();
    expect(buildAiExportDocument({kind:'india',chart:finished as any}).hasSnapshot).toBe(true);
    expect(buildAiExportDocument({kind:'india',chart:finished as any}).text).not.toMatch(/\bundefined\b|\bNaN\b/);
    expect(buildAiExportDocument({kind:'india',chart:finished as any}).text).toContain('1:'+annual.tripataki.byCenter.moon.months[0].score.net);
    expect(annual.tripataki.byCenter.moon.months[0].index).toBeUndefined();
  });

  it('shows the native SBC layout and clearly identifies placeholder geometry without manufacturing Vedha',()=>{
    render(<VedicStageCharts mode="sbc" jyotish={live.expected}/>);
    expect(screen.getByRole('group',{name:'全吉盘 SBC'})).toBeInTheDocument();
    expect(screen.getByText(/宿位排列为示意/)).toBeInTheDocument();
    expect(screen.getAllByTitle(/第\d+宿/)).toHaveLength(28);
    expect(screen.getByRole('table',{name:'全吉盘宿位'})).toBeInTheDocument();
  });
  it('uses the complete native twelve-month flag data and updates month and center without calculation',()=>{
    render(<VedicStageCharts mode="tripataki" jyotish={{tripataki:annual.tripataki}}/>);
    expect(screen.getByRole('group',{name:'三旗盘 Tri-patākī'})).toBeInTheDocument();
    expect(screen.getAllByRole('button',{name:/^第\d+月/})).toHaveLength(12);
    fireEvent.click(screen.getByRole('button',{name:/^第2月/}));
    expect(screen.getByRole('button',{name:/^第2月/})).toHaveAttribute('aria-pressed','true');
    fireEvent.click(screen.getByRole('button',{name:'土星心'}));
    expect(screen.getByText(/中心 年盘土星/)).toBeInTheDocument();
    expect(screen.getByRole('table',{name:'三旗盘当月星位'})).toBeInTheDocument();
  });
  it('restores stage, nakshatra count and BB overlay; only entering an uncalculated Tripataki requests native work',()=>{
    indiaTableSettingsStore.save({indiaStageMode:'sbc',indiaNakshatraCount:28,indiaOverlayBB:true});
    const recalculate=vi.fn();
    const chart={kind:'india',params:{...annual.params,date:'1990/01/01',time:'12:00:00',zone:'+08:00',lat:30,lon:120},result:{...live.display,jyotish:live.expected}};
    render(<VedicStudio chart={chart} onRecalculate={recalculate}/>);
    expect(screen.getByRole('combobox',{name:'中栏盘面'})).toHaveTextContent('全吉盘 SBC');
    expect(screen.getByRole('combobox',{name:'盘面叠加'})).toHaveTextContent('Bhrigu Bindu');
    expect(screen.getByRole('group',{name:'全吉盘 SBC'})).toBeInTheDocument();
    chooseSelectOption('中栏盘面','三旗盘 Tri-patākī');
    expect(recalculate).toHaveBeenCalledTimes(1);
    expect(recalculate).toHaveBeenLastCalledWith(expect.objectContaining({tripataki:1}));
    expect(indiaTableSettingsStore.read().indiaStageMode).toBe('tripataki');
    chooseSelectOption('中栏盘面','本命盘(北/南/东)');
    expect(recalculate).toHaveBeenCalledTimes(1);
  });
});
