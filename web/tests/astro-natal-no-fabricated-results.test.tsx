import React from 'react';
import {describe,it,expect} from 'vitest';
import {render,screen,fireEvent} from '@testing-library/react';
import {DeckInfoTab} from '../src/renderers/deck/DeckInfoTab';
import {DeckPossibilitiesTab} from '../src/renderers/deck/DeckPossibilitiesTab';
import {AstroInfoDeck} from '../src/renderers/astro/AstroInfoDeck';
import {readOriginalPdSettings} from '../src/direction/pdOriginalSettings';
import {SUPPORTED_PD_PROJECTIONS} from '../src/direction/directionConstants';

const elements={火:0,土:0,风:0,水:0};
const modalities={基本:0,固定:0,变动:0};
const basicProps={
 chartData:{result:{}},params:{},zodiacal:'',hsys:'',
 dayerStar:'',timerStar:'',ascLord:'',houses:[],planets:[],
 mutualList:[],receptionList:[],surroundItems:[],
};
/** 基本信息卡的某一行值（原版缺失一律显示 '--'）。 */
const kvValue=(label:string)=>
 (screen.getByText(label).parentElement?.querySelector('.v')?.textContent||'').trim();
/** 主星 pill 的值。 */
const lordValue=(label:string)=>
 (screen.getByText(label).parentElement?.querySelector('.v')?.textContent||'').trim();
describe('占星本命原版数据忠实度：禁止内置案例假结果',()=>{
 it('无真实本命时只提供明确空值，不出现固定时间、互容、围耀、大贵与假时主',()=>{
  render(<DeckInfoTab {...basicProps}/>);
  // 原版 AstroInfo.js:1075-1139 的缺值口径是 '--'（不是中文长句，也不补默认时间/时区）。
  expect(kvValue('名称')).toBe('本命盘');
  expect(kvValue('出生时间')).toBe('--');
  expect(kvValue('时区')).toBe('--');
  expect(lordValue('时主星')).toBe('--');
  expect(
   screen.getByText('命主星 1R').parentElement?.querySelector('.p-val')?.textContent?.trim(),
  ).toBe('--');
  // 无真实本命（objects 为空）→ 不渲染互容/接纳等速览行；三围明确留空。
  expect(screen.getByText('无围攻 / 围荣 / 围耀')).toBeTruthy();
  expect(screen.queryByText('互容')).toBeNull();
  expect(screen.queryByText('接纳')).toBeNull();
  const txt=document.body.textContent||'';
  for(const ghost of ['2026-10-04','八杀朝天大贵','♂被☉','☉与♄无情','田宅宫 · 狮子座'])
   expect(txt).not.toContain(ghost);
 });
 it('实际命主星落六宫，原生围攻与互容皆照实展示',()=>{
  render(<DeckInfoTab {...basicProps}
   chartData={{result:{
    isDiurnal:false,
    mutuals:{normal:[{planetA:{id:'Mars',rulerShip:['ruler']},planetB:{id:'Venus',rulerShip:['exalt']}}]},
    surround:{besiegement:[{target:'Sun',kind:'围攻',severe:true}]},
    chart:{objects:[
     {id:'Mars',lon:11,sign:'Aries',house:'House6',ruleHouses:['House1','House8'],selfDignity:['ruler'],aboveHorizon:false,lonspeed:1},
     {id:'Venus',lon:330,sign:'Pisces',house:'House12',ruleHouses:['House2','House7'],selfDignity:['exalt'],aboveHorizon:true,lonspeed:1}
    ]},
   }}} params={{date:'2001/03/06',time:'08:45:00',zone:'+05:30'}}
   ascLord="Mars" dayerStar="Moon" timerStar=""
   planets={[{id:'Mars',sign:'Aries',house:'House6'}]}
  />);
  expect(screen.getByText('2001/03/06 08:45:00')).toBeTruthy();
  // 时区按原版直接显示 zone 原值（不加 UTC 前缀）。
  expect(screen.getByText('+05:30')).toBeTruthy();
  expect(screen.getByText(/落6宫/)).toBeTruthy();
  // 三围取自真实 surround.besiegement（围攻 + ·凶剧 后缀，太阳以矢量图标渲染）。
  expect(document.body.textContent).toContain('围攻·凶剧');
  expect(document.querySelector('[data-planet-id="Sun"]')).toBeTruthy();
  // 互容取自真实 mutuals（金星以矢量图标渲染）。
  expect(document.body.textContent).toContain('互容');
  expect(document.querySelector('[data-planet-id="Venus"]')).toBeTruthy();
  expect(document.body.textContent).not.toContain('第4宫-田宅宫');
 });
 it('可能性页签缺 predict.PlanetSign 时显式「暂无可能性数据」而非虚构解读',()=>{
  render(<DeckPossibilitiesTab chartData={{result:{}}}/>);
  // 空态文案逐字取原版 AstroPredictPlanetSign.js:44-49。
  expect(screen.getByRole('status').textContent).toContain('暂无可能性数据');
  expect(screen.queryByText(/落座，描绘这样一个人/)).toBeNull();
  // 阿拉伯点（lots）已不属本页签（原版在「行星」页签内呈现）→ 不在此渲染点表。
  expect(screen.queryByText('Pars Spirit')).toBeNull();
 });
 it('可能性页签逐行星原文渲染 predict.PlanetSign（标题＝原版字形槽+中文简称，顺序与回包一致）',()=>{
  render(<DeckPossibilitiesTab chartData={{result:{predict:{PlanetSign:{
   Mars:['火星落在水瓶座，描绘这样一个人，身体匀称。','如果火星与土星的合相，则命主会更凶猛和暴力。'],
   Sun:['太阳落在狮子座，描绘这样一个人，面色红润。']
  }}}}}/>);
  // 正文逐字来自结果对象，未增删改写。
  expect(screen.getByText('火星落在水瓶座，描绘这样一个人，身体匀称。')).toBeTruthy();
  expect(screen.getByText('如果火星与土星的合相，则命主会更凶猛和暴力。')).toBeTruthy();
  expect(screen.getByText('太阳落在狮子座，描绘这样一个人，面色红润。')).toBeTruthy();
  // 标题＝矢量行星图标 + (AstroTxtMsg[id])。
  const cards=screen.getAllByLabelText(/^可能性 /).map((el)=>el.getAttribute('aria-label'));
  expect(cards).toEqual(['可能性 Mars','可能性 Sun']);
  const marsCard=screen.getByLabelText('可能性 Mars');
  const sunCard=screen.getByLabelText('可能性 Sun');
  expect(marsCard.querySelector('[data-planet-id="Mars"]')).toBeTruthy();
  expect(marsCard.textContent).toContain('(火)');
  expect(sunCard.querySelector('[data-planet-id="Sun"]')).toBeTruthy();
  expect(sunCard.textContent).toContain('(日)');
 });
 it('七本命页签中的可能性入口真正贯通 predict.PlanetSign，且不显示固定展示词',()=>{
  const chartData={result:{
   isDiurnal:true,chart:{
    objects:[{id:'Sun',lon:210,sign:'Scorpio',house:'House1'},
      {id:'Pars Fortuna',lon:120.5}],
    houses:[{id:'House1',sign:'Scorpio'}]},
   lots:[{id:'Pars Spirit',lon:19.15,house:'House1'},
     {id:'Pars Courage',lon:222.25}],
   predict:{PlanetSign:{
     Mars:['火星落在水瓶座，描绘这样一个人，身体匀称。'],
     Jupiter:['木星落在双鱼座，描绘这样一个人，中等身材。']}}
  },params:{date:'2000/01/02',time:'03:04:05'}};
  render(<AstroInfoDeck chartData={chartData}/>);
  fireEvent.click(screen.getByRole('tab',{name:'可能性'}));
  expect(screen.getByText('火星落在水瓶座，描绘这样一个人，身体匀称。')).toBeTruthy();
  expect(screen.getByText('木星落在双鱼座，描绘这样一个人，中等身材。')).toBeTruthy();
  const marsCard=screen.getByLabelText('可能性 Mars');
  const jupCard=screen.getByLabelText('可能性 Jupiter');
  expect(marsCard.querySelector('[data-planet-id="Mars"]')).toBeTruthy();
  expect(marsCard.textContent).toContain('(火)');
  expect(jupCard.querySelector('[data-planet-id="Jupiter"]')).toBeTruthy();
  expect(jupCard.textContent).toContain('(木)');
  // 阿拉伯点不在「可能性」页签（归「行星」页签）→ 留空而非虚构。
  expect(screen.queryByText('精神点')).toBeNull();
  const txt=document.body.textContent||'';
  for(const ghost of ['暂无可能性数据','Pars Spirit','19.150000'])
   expect(txt).not.toContain(ghost);
 });
 it('主限 3000 年上限与原版极下半弧投影参数一致且存盘不被 800 年截断',()=>{
  const restored=readOriginalPdSettings({params:{
    pdYears:2999,pdProjection:'placidus_under_pole'}},{});
  expect(restored.pdYears).toBe(2999);
  expect(restored.pdProjection).toBe('placidus_under_pole');
  expect(readOriginalPdSettings({params:{pdYears:9999}},{}).pdYears).toBe(3000);
  expect(SUPPORTED_PD_PROJECTIONS).toContain('placidus_under_pole');
 });
});
