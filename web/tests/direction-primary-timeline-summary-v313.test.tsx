import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import {AstroPrimaryEventTimeline} from '../src/direction/AstroPrimaryEventTimeline';
import {primaryTimelinePointSegments} from '../src/direction/astroPrimaryTimelineLayout';
import type {PdEventRow,PdQueryParams} from '../src/direction/primaryDirectionEngine';

const params:PdQueryParams={date:'1990/01/01',time:'12:00:00',birth:'1990/01/01 12:00:00',lat:30,lon:120,zone:'+08:00'};
const row=(seq:number,degree:number,date:string,promittorId:string,significatorId:string)=>({
 seq,degree,date,promittorId,significatorId,isConverse:degree<0
} as PdEventRow);

describe('真实天球事件章与摘要',()=>{
 it('扩展点优先采用参考字体槽位，只有无短字形时才使用中文或原名',()=>{
  expect(primaryTimelinePointSegments('N_Pars Faith_0')).toEqual([{t:'{',astro:true}]);
  expect(primaryTimelinePointSegments('N_Eris_0')).toEqual([{t:'9',astro:true}]);
  expect(primaryTimelinePointSegments('N_Vertex_0')).toEqual([{t:'宿命点',astro:false}]);
  expect(primaryTimelinePointSegments('N_NoSuchPoint_0')).toEqual([{t:'NoSuchPoint',astro:false}]);
 });
 it('章使用参考版简写，标题和无障碍名称保留方向、弧与平行轴',()=>{
  localStorage.setItem('horosa.pdsphere.tlZoom','4000');
  const rows=[
   row(1,1.0498620104509087,'1991-01-19 08:47:27','RP_Saturn_MER','N_Uranus_0'),
   row(2,-2.0102278532393143,'1992-01-04 21:50:29','RP_Moon_HOR','N_Pars Fortuna_0'),
   row(3,5.999,'1994-01-04 21:50:29','MP_Sun_90','N_MC_0')
  ];
  const select=vi.fn();
  render(<AstroPrimaryEventTimeline rows={rows} params={params} axisYears={20} onSelect={select}/>);
  const svg=screen.getByRole('img',{name:'主限顺逆双泳道三车道'});
  // The application-wide SVG max-width rule otherwise clips the expanded
  // track and leaves the viewport with no horizontal scroll range.
  expect(svg.style.maxWidth).toBe('none');
  expect(svg.style.touchAction).toBe('pan-x pan-y');
  const first=svg.querySelector('[data-seq="1"]')!;
  const second=svg.querySelector('[data-seq="2"]')!;
  const third=svg.querySelector('[data-seq="3"]')!;
  expect(first.querySelector('[data-planet-id="Saturn"]')).toBeTruthy();
  expect(first.querySelector('[data-planet-id="Uranus"]')).toBeTruthy();
  expect(Array.from(first.querySelectorAll('text')).map(n=>n.textContent).join('')).toBe('急动→');
  expect(second.querySelector('[data-planet-id="Moon"]')).toBeTruthy();
  expect(second.querySelector('[data-planet-id="Pars Fortuna"]')).toBeTruthy();
  expect(Array.from(second.querySelectorAll('text')).map(n=>n.textContent).join('')).toBe('急动→');
  expect(third.querySelector('[data-planet-id="Sun"]')).toBeTruthy();
  expect(third.querySelector('[data-planet-id="MC"]')).toBeTruthy();
  expect(Array.from(third.querySelectorAll('text')).map(n=>n.textContent).join('')).toBe('世平ASC→');
  expect(first.querySelector('title')?.textContent).toBe('顺向 1°03′ 土急平行·MER → 天 · 1991-01-19 08:47:27');
  expect(second.querySelector('title')?.textContent).toBe('逆向 2°01′ 月急平行·HOR → 福点 · 1992-01-04 21:50:29');
  expect(third.querySelector('title')?.textContent).toBe('顺向 6°00′ 日世平行·ASC → 中天 · 1994-01-04 21:50:29');
  expect(first.getAttribute('aria-label')).toBe('主限事件 1 顺向 1°03′ 土急平行·MER → 天 · 1991-01-19 08:47:27');
  fireEvent.click(second);
  expect(select).toHaveBeenCalledWith(rows[1],true);
 });
 it('触摸横向滚动取消指针时恢复原年龄，不改所选事件',()=>{
  const rows=[row(1,1.049862,'1991-01-19 08:47:27','RP_Saturn_MER','N_Uranus_0')];
  const select=vi.fn();
  render(<AstroPrimaryEventTimeline rows={rows} params={params} axisYears={20} selectedSeq={1} onSelect={select}/>);
  const input=screen.getByLabelText('主限真实事件年龄定位') as HTMLInputElement;
  const before=input.value;
  const svg=screen.getByRole('img',{name:'主限顺逆双泳道三车道'});
  fireEvent.pointerDown(svg,{pointerId:7,pointerType:'touch',clientX:140});
  fireEvent.pointerMove(svg,{pointerId:7,pointerType:'touch',clientX:80});
  fireEvent.pointerCancel(svg,{pointerId:7,pointerType:'touch'});
  expect(input.value).toBe(before);
  expect(select).not.toHaveBeenCalled();
 });
});
