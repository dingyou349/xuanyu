import React from 'react';
import {describe,expect,it} from 'vitest';
import {buildRadixParamsFromProfile} from '../src/direction/directionRadixParams';
import {DEFAULT_PROFILES} from '../src/profile/profileManager';

describe('星运当前档案基准参数',()=>{
 const profile=DEFAULT_PROFILES[0];
 it('使用选中档案日期和分钟时间并补齐秒数',()=>{
  const p=buildRadixParamsFromProfile({...profile,date:'1990/01/01',time:'12:05'});
  expect(p.date).toBe('1990-01-01');
  expect(p.time).toBe('12:05:00');
  expect(p.birth).toBe('1990-01-01 12:05:00');
 });
 it('采用档案经纬度、时区和性别，包括零经纬度',()=>{
  const p=buildRadixParamsFromProfile({...profile,latitude:0,longitude:0,zone:'+00:00',gender:'female'});
  expect(p).toMatchObject({latitude:0,longitude:0,lat:'0',lon:'0',zone:'+00:00',gender:'female'});
 });
 it('options 与顶层参数共用当前档案及古典设置',()=>{
  const p=buildRadixParamsFromProfile(profile,{hsys:3,zodiacal:1,triplicity:'Ptolemaic'});
  expect(p.options).toMatchObject({date:p.date,time:p.time,zone:p.zone,lat:p.lat,lon:p.lon,
   hsys:3,zodiacal:1,triplicity:'Ptolemaic'});
 });
 it('历史年份使用自然年格式',()=>{
  const p=buildRadixParamsFromProfile({...profile,date:'-0300-07-05'});
  expect(p.date).toBe('-300-07-05');
 });
});
