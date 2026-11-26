import React from 'react';
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { collectMountedAiSnapshots, __resetAiSnapshots } from '../src/ai/snapshotRegistry';
import { QiZhengMoiraPanel } from '../src/renderers/qizheng/QiZhengMoiraPanel';
import { QiZhengMoiraWheel } from '../src/renderers/qizheng/QiZhengMoiraWheel';
import { QiZhengClassicWheel } from '../src/renderers/qizheng/QiZhengClassicWheel';
import { qizhengLifeFields, qizhengSelfFields } from '../src/renderers/qizheng/qizhengLocalDerived';
import { evaluateQizhengMoiraPatterns } from '../src/platform/qizheng/qizhengMoiraRules';
import syntheticFullChart from './fixtures/ai-guolao-full-chart-synthetic.json';

const stars = Array.from({ length: 28 }, (_, i) => ({ name: `宿${i}`, lon: (i * 360 / 28 + 10) % 360, ra: i * 360 / 28 }));
const chart = (ra: number) => ({ displayCoord: 'equatorial', fixedStarSu28: stars, objects: [
  { id: 'Asc', lon: 10, ra: 100 }, { id: 'LifeMasterDeg74', lon: 130, ra },
  { id: 'Sun', lon: 20, ra: 21 }, { id: 'Moon', lon: 50, ra: 100 },
] });

describe('果老盘各处的黄赤仪口径', () => {
  it('黄仪与赤仪本命及流年星曜提示使用各自真实坐标', () => {
    const wheel = (displayCoord: string) => {
      const birth = { ...chart(200), displayCoord, objects: [
        { id: 'Asc', lon: 10, ra: 100 }, { id: 'Sun', lon: 12, ra: 112 },
      ] };
      const transit = { chart: { displayCoord, objects: [{ id: 'Sun', lon: 45, ra: 170 }] } };
      return <QiZhengMoiraWheel rootValue={{ chart: birth, guolaoSource: 'full-astrology' }}
        chart={birth} params={{ date: '1990-01-01' }} transitValue={transit} />;
    };
    const view = render(wheel('ecliptic'));
    const targets = () => view.container.querySelectorAll('.moira-planet-layers > g > .moira-hover-zone');
    expect(targets()).toHaveLength(3); // 流日、本命日、本命升
    fireEvent.mouseOver(targets()[0], { clientX: 50, clientY: 50 });
    expect(screen.getByRole('tooltip').textContent).toContain('黄经：45.00°');
    fireEvent.mouseOver(targets()[1], { clientX: 50, clientY: 50 });
    expect(screen.getByRole('tooltip').textContent).toContain('黄经：12.00°');
    view.rerender(wheel('equatorial'));
    fireEvent.mouseOver(targets()[0], { clientX: 50, clientY: 50 });
    expect(screen.getByRole('tooltip').textContent).toContain('赤经：170.00°');
    fireEvent.mouseOver(targets()[1], { clientX: 50, clientY: 50 });
    expect(screen.getByRole('tooltip').textContent).toContain('赤经：112.00°');
  });

  it('赤仪研学与快照以赤经分宫并标明坐标，黄仪则采用黄经', () => {
    __resetAiSnapshots();
    const value = { guolaoSource: 'full-astrology', chart: { ...chart(200), objects: [
      { id: 'Asc', lon: 10, ra: 100 }, { id: 'Sun', lon: 0, ra: 140 },
      { id: 'Moon', lon: 30, ra: 200 },
    ] } };
    const view = render(<QiZhengMoiraPanel rootValue={value} value={value} params={{ date: '1990-01-01' }} />);
    const snapshot = () => collectMountedAiSnapshots().find(item => item.id === 'qizheng.chart')?.text || '';
    expect(snapshot()).toMatch(/太阳（日）：赤经 140\.00°；落宫 午宫/);
    expect(snapshot()).toMatch(/太阴（月）：赤经 200\.00°；落宫 辰宫/);
    const ecliptic = { ...value, chart: { ...value.chart, displayCoord: 'ecliptic' } };
    view.rerender(<QiZhengMoiraPanel rootValue={ecliptic} value={ecliptic} params={{ date: '1990-01-01' }} />);
    expect(snapshot()).toMatch(/太阳（日）：黄经 0\.00°；落宫 戌宫/);
    expect(snapshot()).toMatch(/太阴（月）：黄经 30\.00°；落宫 酉宫/);
  });

  it('伏与速度状态采用当前仪制，缺速度时不伪造留行', () => {
    __resetAiSnapshots();
    const value = { guolaoSource: 'full-astrology', chart: { ...chart(200), objects: [
      { id: 'Asc', lon: 10, ra: 100 }, { id: 'Sun', lon: 100, ra: 10, lonspeed: 1 },
      { id: 'Mercury', lon: 200, ra: 12, lonspeed: 1 }, { id: 'Mars', lon: 250, ra: 90, lonspeed: null },
    ] } };
    const view = render(<QiZhengMoiraPanel rootValue={value} value={value} params={{ date: '1990-01-01' }} />);
    const snapshot = () => collectMountedAiSnapshots().find(item => item.id === 'qizheng.chart')?.text || '';
    expect(snapshot()).toMatch(/水星（水）：.*行度 伏·顺/);
    expect(snapshot()).toMatch(/火星（火）：.*行度 未取数/);
    const ecliptic = { ...value, chart: { ...value.chart, displayCoord: 'ecliptic' } };
    view.rerender(<QiZhengMoiraPanel rootValue={ecliptic} value={ecliptic} params={{ date: '1990-01-01' }} />);
    expect(snapshot()).toMatch(/水星（水）：.*行度 顺/);
    expect(snapshot()).not.toMatch(/水星（水）：.*行度 伏/);
  });

  it('赤仪流时保留真实赤经，宿表缺失时不使用固定宿界', () => {
    const value = { guolaoSource: 'full-astrology', chart: chart(200) };
    const transit = { chart: { displayCoord: 'equatorial', objects: [{ id: 'Sun', lon: null, ra: 70 }] } };
    render(<QiZhengMoiraPanel rootValue={value} value={value} params={{ date: '1990-01-01' }} transitValue={transit} />);
    fireEvent.click(screen.getByText('流时'));
    const row = screen.getByText('太阳').closest('tr');
    expect(row?.textContent).toMatch(/太阳70\.0000°（赤经）未取数/);
  });
});

describe('果老盘命度的两个坐标', () => {

  it('经典原盘可在方盘与独立圆盘间切换，圆盘使用真实宿界和仪制坐标', () => {
    const full = {
      displayCoord: 'equatorial',
      fixedStarSu28: Array.from({ length: 28 }, (_, i) => ({ name: `宿${i}`, ra: i * 360 / 28 })),
      signsRA: Array.from({ length: 12 }, (_, i) => ({ id: `Sign${i}`, ra: i * 30 })),
      objects: [
        { id: 'Asc', lon: 10, ra: 40 },
        { id: 'Sun', lon: 205, ra: 20 },
        { id: 'Moon', lon: 50, ra: 100 },
      ],
    };
    const wheel = (classicShape?: string, displayCoord = 'equatorial') => <QiZhengClassicWheel
      chart={{ ...full, displayCoord }} rootValue={{ chart: full }} params={{ classicShape }} />;
    const view = render(wheel());
    expect(screen.getByRole('img', { name: '果老星宗经典原盘方盘' })).toBeTruthy();
    view.rerender(wheel('circle'));
    expect(screen.getByRole('img', { name: '果老星宗经典原盘圆盘' })).toBeTruthy();
    expect(view.container.querySelectorAll('.classic-circle-mansion')).toHaveLength(28);
    expect(view.container.querySelectorAll('.classic-circle-sign')).toHaveLength(12);
    expect(view.container.querySelector('.classic-circle-mansion[data-name="宿1"]')?.getAttribute('data-start'))
      .toBe(String(360 / 28));
    expect(view.container.querySelector('.classic-circle-planet[data-id="Sun"]')?.getAttribute('data-degree')).toBe('20');
    expect(view.container.querySelector('.classic-circle-life-marker')?.getAttribute('data-degree')).toBe('40');
    const sun = view.container.querySelector('.classic-circle-planet[data-id="Sun"]')!;
    fireEvent.click(sun);
    expect(screen.getByRole('tooltip').textContent).toContain('赤经 20.00°');
    fireEvent.mouseLeave(sun);
    view.rerender(wheel('circle', 'ecliptic'));
    expect(view.container.querySelector('.classic-circle-planet[data-id="Sun"]')?.getAttribute('data-degree')).toBe('205');
    expect(view.container.querySelector('.classic-circle-life-marker')?.getAttribute('data-degree')).toBe('10');
    view.rerender(wheel('square'));
    expect(screen.getByRole('img', { name: '果老星宗经典原盘方盘' })).toBeTruthy();
  });

  it('完整盘未提供 signsRA 时从真实整宫边界获取十二次', () => {
    const value = syntheticFullChart.chart;
    const view = render(<QiZhengClassicWheel chart={value} params={{ classicShape: 'circle' }} />);
    expect(view.container.querySelectorAll('.classic-circle-sign')).toHaveLength(12);
    expect(view.container.querySelectorAll('.classic-circle-mansion')).toHaveLength(28);
    const second = value.houses.find(house => house.lon === 30)!;
    expect(view.container.querySelectorAll('.classic-circle-sign')[1].getAttribute('data-start')).toBe(String(second.lon));
    view.rerender(<QiZhengClassicWheel chart={{ ...value, displayCoord: 'equatorial' }} params={{ classicShape: 'circle' }} />);
    expect(view.container.querySelectorAll('.classic-circle-sign')[1].getAttribute('data-start')).toBe(String(second.ra));
  });

  it('经典圆方盘共用星曜显隐，排除盘面未启用的小行星', () => {
    const value = syntheticFullChart.chart;
    const wheel = (shape: string, hiddenPlanets: string[]) => <QiZhengClassicWheel chart={value}
      params={{ classicShape: shape }} display={{ hiddenPlanets }} />;
    const view = render(wheel('circle', []));
    expect(view.container.querySelector('.classic-circle-planet[data-id="Sun"]')).toBeTruthy();
    expect(view.container.querySelector('.classic-circle-planet[data-id="Vesta"]')).toBeNull();
    view.rerender(wheel('circle', ['日']));
    expect(view.container.querySelector('.classic-circle-planet[data-id="Sun"]')).toBeNull();
    view.rerender(wheel('square', []));
    expect(view.container.querySelector('.classic-su28-star[data-id="Sun"]')).toBeTruthy();
    expect(view.container.querySelector('.classic-su28-star[data-id="Vesta"]')).toBeNull();
    view.rerender(wheel('square', ['日']));
    expect(view.container.querySelector('.classic-su28-star[data-id="Sun"]')).toBeNull();
  });

  it('圆盘不将其他坐标系的残缺星位误画到当前仪制的宿界上', () => {
    const partial = { displayCoord: 'ecliptic', objects: [{ id: 'Sun', ra: 20 }] };
    const view = render(<QiZhengClassicWheel chart={partial} params={{ classicShape: 'circle' }} />);
    expect(view.container.querySelectorAll('.classic-circle-planet')).toHaveLength(0);
  });

  it('经典圆盘缺少宿界与星座分界时明确提示，不生成虚构界线', () => {
    const partial = { displayCoord: 'equatorial', objects: [{ id: 'Sun', lon: 205, ra: 20 }] };
    const view = render(<QiZhengClassicWheel chart={partial} params={{ classicShape: 'circle' }} />);
    expect(view.container.querySelectorAll('.classic-circle-mansion')).toHaveLength(0);
    expect(view.container.querySelectorAll('.classic-circle-sign')).toHaveLength(0);
    expect(view.container.textContent).toContain('宿界未取数');
    expect(view.container.textContent).toContain('宫界未取数');
  });

  it('经典方盘依据真实宿界计算宿度，展示同宿全部星曜；缺宿界时不伪造宿度', () => {
    const names = '角亢氐房心尾箕斗牛女虚危室壁奎娄胃昴毕觜参井鬼柳星张翼轸'.split('');
    const value = { displayCoord: 'equatorial',
      fixedStarSu28: names.map((name, i) => ({ name, ra: i * 360 / 28 })),
      objects: [
        { id: 'Sun', lon: 100, ra: 2, su28: '角' },
        { id: 'Mercury', lon: 110, ra: 4, su28: '角' },
        { id: 'Venus', lon: 120, ra: 6, su28: '角' },
      ],
    };
    const view = render(<QiZhengClassicWheel chart={value} params={{ classicShape: 'square' }} />);
    const star = (id: string) => view.container.querySelector(`.classic-su28-star[data-id="${id}"]`)?.textContent;
    expect(star('Sun')).toContain('02°角00');
    expect(star('Mercury')).toContain('04°角00');
    expect(star('Venus')).toContain('06°角00');
    view.rerender(<QiZhengClassicWheel chart={{ ...value, objects: [{ id: 'Sun', lon: 2, su28: '角' }] }} params={{ classicShape: 'square' }} />);
    expect(star('Sun')).toContain('宿度未取数');
    view.rerender(<QiZhengClassicWheel chart={{ ...value, fixedStarSu28: [] }} params={{ classicShape: 'square' }} />);
    expect(star('Sun')).toContain('宿度未取数');
  });

  it('命身与规则使用当前盘面坐标和相应宿界，方盘仍独立按黄经', () => {
    const current = chart(200);
    const params = { date: '1990-01-01', time: '12:00:00', guolaoLifeMode: 'yumao' };
    expect(qizhengLifeFields(current, params)).toMatchObject({ lifeLongitude: 200, mingGongBranchName: '辰', mingDuMansion: '宿15' });
    expect(qizhengSelfFields(current, params)).toMatchObject({ shenLongitude: 100, shenGongBranchName: '未', shenDuMansion: '宿7' });
    const rules = evaluateQizhengMoiraPatterns({ chart: current, planets: current.objects, params });
    expect(rules.lifeSignIndex).toBe(6);
    expect(rules.selfSignIndex).toBe(3);
    const ecliptic = { ...current, displayCoord: 'ecliptic' };
    expect(qizhengLifeFields(ecliptic, params)).toMatchObject({ lifeLongitude: 130, mingGongBranchName: '午', mingDuMansion: '宿10' });
    expect(qizhengSelfFields(ecliptic, params)).toMatchObject({ shenLongitude: 50, shenGongBranchName: '酉', shenDuMansion: '宿3' });
    const eclipticRules = evaluateQizhengMoiraPatterns({ chart: ecliptic, planets: ecliptic.objects, params });
    expect(eclipticRules.lifeSignIndex).toBe(4);
    expect(eclipticRules.selfSignIndex).toBe(1);
    const planets = [...current.objects, { id: 'Mercury', lon: 10, ra: 100 }, { id: 'Venus', lon: 50, ra: 105 }];
    const matchingDisplay = evaluateQizhengMoiraPatterns({ chart: current, planets, params });
    expect(matchingDisplay.hits.some(hit => hit.name === '金水相涵')).toBe(true);
    const differentEcliptic = evaluateQizhengMoiraPatterns({ chart: ecliptic, planets, params });
    expect(differentEcliptic.hits.some(hit => hit.name === '金水相涵')).toBe(false);
  });
  it('方盘按所选命度的黄经定命宫；缺命度时不伪造宫数', () => {
    const current = chart(200); // Asc 黄经 10°，命度黄经 130°
    const wheel = (mode: string, value = current) => <QiZhengClassicWheel
      rootValue={{ chart: value, guolaoSource: 'full-astrology' }} chart={value}
      params={{ guolaoLifeMode: mode }} />;
    const view = render(wheel('asc'));
    const headers = () => Array.from(view.container.querySelectorAll('.classic-twelve-headers text'))
      .map(node => node.textContent?.replace(/\s+/g, ' ').trim());
    expect(headers().find(text => text?.includes('戌'))).toMatch(/戌 1$/);
    view.rerender(wheel('yumao'));
    expect(headers().find(text => text?.includes('午'))).toMatch(/午 1$/);
    view.rerender(wheel('yumao', { ...current, objects: [{ id: 'Asc', lon: 0, ra: 0 }] }));
    expect(headers()).toHaveLength(12);
    expect(headers().every(text => text?.endsWith('—'))).toBe(true);
    view.rerender(wheel('asc', { ...current, objects: [{ id: 'Asc', lon: 0, ra: 0 }] }));
    expect(headers().find(text => text?.includes('戌'))).toMatch(/戌 1$/);
  });

  it('赤经变化移动命度线和莫氏盘十二宫；切换命度法时取正确星体', () => {
    const renderWheel = (lifeRa: number, mode = 'yumao') => {
      const current = chart(lifeRa);
      return <QiZhengMoiraWheel rootValue={{ chart: current, guolaoSource: 'full-astrology' }} chart={current}
        params={{ date: '1990-01-01', guolaoLifeMode: mode }} />;
    };
    const view = render(renderWheel(200));
    const marker = () => view.container.querySelector('.moira-life-degree-marker')?.innerHTML;
    const houses = () => Array.from(view.container.querySelectorAll('.moira-static-twelve > g')).slice(0, 12).map(node => node.textContent);
    const firstMarker = marker();
    const firstHouses = houses();
    expect(firstMarker).toBeTruthy();
    view.rerender(renderWheel(250));
    expect(marker()).not.toEqual(firstMarker);
    expect(houses()).not.toEqual(firstHouses);
    view.rerender(renderWheel(250, 'asc'));
    expect(houses()).not.toEqual(firstHouses);
    expect(marker()).not.toEqual(firstMarker);
  });
});
