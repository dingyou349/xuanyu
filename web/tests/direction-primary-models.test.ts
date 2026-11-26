/** Capability suite; original regression sections are tracked in scripts/test-maintenance/suite-migrations.json. */
import { describe, expect, it, beforeEach } from "vitest";
import { parsePromittor } from "../src/direction/primaryDirectionEngine";
import { primaryColumnMatch, primarySourceText } from "../src/direction/pdOriginalTable";
import { primaryTimelinePointSegments } from "../src/direction/astroPrimaryTimelineLayout";
import { buildPrimaryDirectSnapshotText } from "../src/ai/original/astro/primaryDirectSnapshot";
import { readOriginalPdSettings } from "../src/direction/pdOriginalSettings";
import { parsePdCustomTerms, readSavedPdCustomTerms, savePdCustomTerms, PD_CUSTOM_TERMS_STORAGE } from "../src/direction/pdOriginalCustomTerms";

describe("direction-primary-fixed-star-v313", () => {
describe('3.13 恒星迫星的相位',()=>{
 it('卡片、表格和时间轴保留星名、相位及方向',()=>{
  expect(parsePromittor('FSD_Deneb Algedi_60')).toMatchObject({
   text:'恒星 Deneb Algedi的60度右相位处',aspectGlyph:'✶',hand:'dexter'});
  expect(parsePromittor('FSS_Sirius_90')).toMatchObject({
   text:'恒星 Sirius的90度左相位处',aspectGlyph:'□',hand:'sinister'});
  expect(parsePromittor('FS_Sirius_180')).toMatchObject({
   text:'恒星 Sirius的180度相位处',aspectGlyph:'☍',hand:'exact'});
  expect(primarySourceText('FS_Sirius_180')).toBe('恒星·Sirius 的180度相位处');
  expect(primarySourceText('FS_Sirius')).toBe('恒星·Sirius');
  expect(parsePromittor('FS_Sirius').text).toBe('恒星 Sirius');
  expect(primarySourceText('FSD_Deneb Algedi_60')).toBe('恒星·Deneb Algedi 的60度右相位处');
  expect(primaryTimelinePointSegments('FSD_Deneb Algedi_60')).toEqual([
   {t:'★Deneb Algedi',astro:false},{t:'P',astro:true}]);
 });
 it('恒星合冲、左右相位和类型都参与表格筛选',()=>{
  for(const [filter,id] of [
   ['TYPE:star','FSD_Sirius_60'],['TYPE:star','FSS_Sirius_90'],
   ['ASP:60','FSD_Sirius_60'],['ASP:90','FSS_Sirius_90'],
   ['ASP:0','FS_Sirius_0'],['ASP:180','FS_Sirius_180'],
   ['TYPE:star','FS_Sirius'],
   ['HAND:dexter','FSD_Sirius_60'],['HAND:sinister','FSS_Sirius_90'],
  ])expect(primaryColumnMatch(filter,id)).toBe(true);
  expect(primaryColumnMatch('ASP:0','FS_Sirius_180')).toBe(false);
  expect(primaryColumnMatch('TYPE:star','D_Sun_60')).toBe(false);
 });
 it('AI 快照包含完整恒星相位而不是遗漏或输出内部编号',()=>{
  const text=buildPrimaryDirectSnapshotText({params:{pdMethod:'core_alchabitius'},
   predictives:{primaryDirection:[
    [1,'FSD_Sirius_60','N_Sun_0','M','1991-01-01 00:00:00'],
    [2,'FSS_Deneb Algedi_90','N_Moon_0','M','1992-01-01 00:00:00'],
    [3,'FS_Sirius_180','N_Sun_0','M','1993-01-01 00:00:00']
   ]}});
  expect(text).toContain('恒星 天狼星的60度右相位处');
  expect(text).toContain('恒星 垒壁阵四的90度左相位处');
  expect(text).toContain('恒星 天狼星的180度相位处');
  expect(text).not.toMatch(/FS[DS]?_/);
 });
 it('旧版投影在 AI 快照按原方法保留行并使用赤经列',()=>{
  const text=buildPrimaryDirectSnapshotText({params:{pdMethod:'core_alchabitius',pdProjection:'horosa_legacy'},
   predictives:{primaryDirection:[[1,'N_Sun_0','N_Antivertex_0','M','1991-01-01 00:00:00']]}});
  expect(text).toContain('| 赤经 |');
  expect(text).toContain('Antivertex');
 });
 it('已实现的 Ptolemy 和 Alcabitius 世俗计算不误标为回退',()=>{
  const text=buildPrimaryDirectSnapshotText({params:{pdtype:1,pdProjection:'ptolemy',pdFrame:'alcabitius'},
   predictives:{primaryDirection:[[1,'N_Sun_0','N_Moon_0','M','1991-01-01 00:00:00']]}});
  expect(text).not.toContain('世界主限下走核内基线');
 });
 it.each(['meridian','equal_hour_circle','porphyry','equal'])('已实现的 %s 世俗计算不误标为回退',frame=>{
  const text=buildPrimaryDirectSnapshotText({params:{pdtype:1,pdProjection:'ptolemy',pdFrame:frame},
   predictives:{primaryDirection:[[1,'N_Sun_0','N_Moon_0','M','1991-01-01 00:00:00']]}});
  expect(text).not.toContain('世界主限下走核内基线');
 });
});
});

describe("direction-primary-original-config", () => {
const row=[['jupiter',6],['venus',6],['mercury',6],['mars',6],['saturn',6]];
const day=Array.from({length:12},()=>row.map(x=>[...x]));
const night=Array.from({length:12},()=>[
 ['saturn',8],['jupiter',7],['mercury',6],['venus',5],['mars',4],
]);
beforeEach(()=>localStorage.removeItem(PD_CUSTOM_TERMS_STORAGE));

describe('星阙主限随盘配置及 WP-7 自定义界表',()=>{
 it('默认配置与 Windows Horosa 主限原版相符',()=>{
  const p=readOriginalPdSettings({},undefined);
  expect(p).toMatchObject({pdProjection:'ptolemy',pdFrame:'alcabitius',
   pdFramework:'aspect',pdTimeKey:'Ptolemy',pdDirect:true,pdConverse:true,pdYears:100,
   pdTerms:false,termsVariant:0});
 });
 it('存盘参数优先于 UI 草稿，还原完整时钥、投影、拓展和界表',()=>{
  const chart={params:{pdProjection:'campanus',pdFrame:'regiomontanus',pdFramework:'bounds',
   pdTimeKey:'User',pdTimeKeyCustom:2.5,pdtype:1,pdDirect:0,pdConverse:1,
   pdYears:300,pdParallel:1,pdRaptParallel:1,
   pdTerms:1,termsVariant:4,pdAntiscia:1,
   pdSignificators:['Spirit','Desc'],pdPromissorTypes:['cusps','lots']}};
  const p=readOriginalPdSettings(chart,{pdProjection:'ptolemy',pdYears:100});
  expect(p).toMatchObject({pdProjection:'campanus',pdFrame:'regiomontanus',pdFramework:'bounds',
   pdTimeKey:'User',pdTimeKeyCustom:2.5,pdtype:1,pdDirect:false,
   pdConverse:true,pdYears:300,pdTerms:true,termsVariant:4,
   pdParallel:true,pdRaptParallel:true,
   pdSignificators:['Spirit','Desc'],pdPromissorTypes:['cusps','lots']});
 });
 it('原生计算 result.params 同样可恢复，非法保存项不注入计算',()=>{
  const p=readOriginalPdSettings({result:{params:{
   pdProjection:'zodiacal',pdYears:-5,pdSignificators:['Unknown','IC'],
   pdPromissorTypes:['fake'],termsVariant:999
  }}},{});
  expect(p.pdProjection).toBe('zodiacal');
  expect(p.pdYears).toBe(1);
  expect(p.pdSignificators).toEqual(['IC']);
  expect(p.pdPromissorTypes).toEqual([]);
  expect(p.termsVariant).toBe(0);
 });
 it('存盘年数和原版一样取整并限制在 1 至 3000 年',()=>{
  expect(readOriginalPdSettings({params:{pdYears:12.4}},{}).pdYears).toBe(12);
  expect(readOriginalPdSettings({params:{pdYears:12.5}},{}).pdYears).toBe(13);
  expect(readOriginalPdSettings({params:{pdYears:0}},{}).pdYears).toBe(1);
  expect(readOriginalPdSettings({params:{pdYears:3001}},{}).pdYears).toBe(3000);
 });
 it('未提供或清空的自定义时钥使用默认速率，保留其缺省状态',()=>{
  expect(readOriginalPdSettings({params:{pdTimeKey:'User'}},{}).pdTimeKeyCustom).toBeNull();
  expect(readOriginalPdSettings({params:{pdTimeKey:'User',pdTimeKeyCustom:0}},{}).pdTimeKeyCustom).toBeNull();
 });
 it('原版界限顺逆向运 pdtype=2/3 随盘恢复，不被普通黄道/世俗二元枚举覆盖',()=>{
  expect(readOriginalPdSettings({params:{pdtype:2}},{}).pdtype).toBe(2);
  expect(readOriginalPdSettings({params:{pdtype:3}},{}).pdtype).toBe(3);
  expect(readOriginalPdSettings({params:{pdtype:5}},{}).pdtype).toBe(0);
 });
 it('Windows 释放主限完整计算框架可从存盘参数恢复',()=>{
  const v=readOriginalPdSettings({params:{pdFramework:'release',pdtype:1,
    pdProjection:'regiomontanus',pdFrame:'campanus',pdYears:120}},{});
  expect(v).toMatchObject({pdFramework:'release',pdtype:1,
    pdProjection:'regiomontanus',pdFrame:'campanus',pdYears:120});
 });
 it('12宫各5界、昼夜双表按原版格式逐字段传输',()=>{
  const x=parsePdCustomTerms(JSON.stringify({day,night}));
  expect(x.day).toEqual(day);
  expect(x.night).toEqual(night);
  expect(x.day).toHaveLength(12);
 });
 it('夜表为空时可与昼表共享；原版本机存表可恢复',()=>{
  const single=parsePdCustomTerms(JSON.stringify({day}));
  expect(single.night).toBeNull();
  savePdCustomTerms(single);
  expect(parsePdCustomTerms(readSavedPdCustomTerms(null))).toEqual(single);
 });
 it('随盘表体优先于本机另存的表，切盘不偷换既有表',()=>{
  savePdCustomTerms({day:night,night:null});
  const loaded=parsePdCustomTerms(readSavedPdCustomTerms({
   params:{customTermsDay:day,customTermsNight:night}
  }));
  expect(loaded.day).toEqual(day);
  expect(loaded.night).toEqual(night);
 });
 it('非法结构、总宽度、非有限宽度及未知主星均拒绝',()=>{
  expect(()=>parsePdCustomTerms('{x')).toThrow('JSON');
  expect(()=>parsePdCustomTerms(JSON.stringify({day:day.slice(1)}))).toThrow('12星座');
  const tooWide=day.map(x=>x.map(y=>[...y]));tooWide[0][0][1]=999;
  expect(()=>parsePdCustomTerms(JSON.stringify({day:tooWide}))).toThrow('30度');
  const unknown=day.map(x=>x.map(y=>[...y]));unknown[0][0][0]='unknown' as never;
  expect(()=>parsePdCustomTerms(JSON.stringify({day:unknown}))).toThrow('12星座');
  const nullWidth=day.map(x=>x.map(y=>[...y]));nullWidth[0][0][1]=null as never;
  expect(()=>parsePdCustomTerms(JSON.stringify({day:nullWidth}))).toThrow('12星座');
  expect(()=>parsePdCustomTerms(JSON.stringify({day,night:night.slice(1)}))).toThrow('夜表');
 });
});
});

describe("direction-primary-term-symbols-v313", () => {
describe('主限界分界的星座显示',()=>{
 it.each([
  ['Aries','♈'],['Taurus','♉'],['Gemini','♊'],['Cancer','♋'],
  ['Leo','♌'],['Virgo','♍'],['Libra','♎'],['Scorpio','♏'],
  ['Sagittarius','♐'],['Capricorn','♑'],['Aquarius','♒'],['Pisces','♓'],
 ])('%s 的界在表格和事件信息中使用原版星座符号',(sign,glyph)=>{
  const id=`T_Mars_${sign}`;
  expect(primarySourceText(id)).toBe(`${glyph} 的 ♂ 界`);
  expect(parsePromittor(id).text).toBe(`${glyph} 的 ♂ 界`);
 });
});
});
