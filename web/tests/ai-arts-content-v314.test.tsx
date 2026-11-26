import {act,cleanup,fireEvent,render,screen} from '@testing-library/react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {techniqueContentStore,filterTechniqueContent} from '../src/ai/techniqueContentSettings';
import {ArtsMountOptions} from '../src/ai/ArtsMountOptions';
import {buildSingleTechniqueContext,buildPairTechniqueContext,pairComputationSignature} from '../src/ai/pairContext';
import {eastAsiaSettingsStore,zhufangSettingsStore,setArtsFlowYear,readArtsFlowYear} from '../src/platform/eastasia/settings';
import {sourceSignature} from '../src/ai/sourceIdentity';
import {saveArtsSnapshot} from '../src/renderers/arts/artsSnapshot';
import {__resetTechniqueSnapshots,loadTechniqueSnapshot,resolveTechniqueSnapshotForChart} from '../src/ai/techniqueSnapshots';
import {buildAiExportDocument} from '../src/platform/aiExport';

const source:any={kind:'dongya',name:'内容选择验证',calculationId:'content-arts',params:{date:'1990/01/01',time:'12:00:00',zone:'+08:00',lat:30,lon:120,gender:1},result:{}};
const full='[藏历]\n日期事实\n[藏占]\n八卦事实\n[蒙古 Zurkhai]\n相位事实\n[算命学]\n三柱事实\n[九星气学]\n九星事实\n[洛书流年]\n流年事实\n[易卦星盘]\n星卦事实';
beforeEach(()=>{vi.spyOn(Date,'now').mockReturnValue(Date.parse('2026-11-14T10:30:00Z'));localStorage.clear();eastAsiaSettingsStore.reset();zhufangSettingsStore.reset();techniqueContentStore.reset();__resetTechniqueSnapshots();});
afterEach(()=>{cleanup();vi.restoreAllMocks();});

it('changes page export and cached single/pair mount text immediately while retaining full source results',()=>{
  saveArtsSnapshot('dongya',source,full);
  const partner={...source,name:'对方',calculationId:'content-partner'};
  const computed:any={signature:pairComputationSignature(source,null,['dongya']),self:{dongya:{status:'ready',content:full}},partner:{},relationships:[]};
  const pair:any={...computed,signature:pairComputationSignature(source,partner,['dongya']),partner:{dongya:{status:'ready',content:full}}};
  techniqueContentStore.save({'dongya:藏占':false,'dongya:易卦星盘':false});
  expect(pairComputationSignature(source,null,['dongya'])).toBe(computed.signature);
  const exported=buildAiExportDocument({kind:'dongya',chart:source,requireMatchingChart:true});
  for(const text of [exported.text,buildSingleTechniqueContext(source,['dongya'],{computed}).fullText,buildPairTechniqueContext(source,partner,['dongya'],{computed:pair}).fullText]){
    expect(text).toContain('日期事实');expect(text).not.toContain('八卦事实');expect(text).not.toContain('星卦事实');
  }
  expect(loadTechniqueSnapshot('dongya')!.content).toBe(full);
  techniqueContentStore.save({'dongya:藏占':true});
  expect(resolveTechniqueSnapshotForChart('dongya',source)!.content).toContain('八卦事实');
  expect(resolveTechniqueSnapshotForChart('dongya',{...source,calculationId:'other'})).toBeNull();
});
it('exposes all five calculation choices and eleven inclusion switches without storing birth or temporary flow year',()=>{
  render(<ArtsMountOptions keys={['dongya','zhufang']} source={source}/>);
  expect(screen.getAllByRole('checkbox')).toHaveLength(11);
  fireEvent.click(screen.getByRole('checkbox',{name:'纳入东亚诸术：藏占'}));
  expect(filterTechniqueContent('dongya',full)).not.toContain('八卦事实');
  act(()=>{eastAsiaSettingsStore.save({fenyeVersion:'fajue'});zhufangSettingsStore.save({hdTrueNode:false,spiritQuadrant:3});});
  expect(screen.getByRole('combobox',{name:'挂载·算命学藏干表'})).toHaveTextContent('法诀版');
  expect(screen.getByRole('combobox',{name:'挂载·人类图交点'})).toHaveTextContent('平交点');
  const partner={...source,calculationId:'flow-partner'};
  setArtsFlowYear(sourceSignature(source),2027);setArtsFlowYear(sourceSignature(partner),2028);
  expect(readArtsFlowYear(sourceSignature(source))).toBe(2027);expect(readArtsFlowYear(sourceSignature(partner))).toBe(2028);
  const persisted=localStorage.getItem(techniqueContentStore.key)!;
  expect(persisted).not.toContain('1990');expect(persisted).not.toContain('flowYear');expect(persisted).not.toContain(sourceSignature(source));
});
it('can exclude every section explicitly, keeps unknown modules unchanged and never resurrects omitted text',()=>{
  techniqueContentStore.save(Object.fromEntries(Object.keys(techniqueContentStore.read()).filter(k=>k.startsWith('dongya:')).map(k=>[k,false])));
  expect(filterTechniqueContent('dongya',full)).toMatch(/未选择.*内容/);
  expect(filterTechniqueContent('dongya',full)).not.toContain('日期事实');
  expect(filterTechniqueContent('astrology',full)).toBe(full);
});
