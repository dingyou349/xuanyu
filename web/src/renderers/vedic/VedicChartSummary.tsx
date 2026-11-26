import { INFO_CARD } from "@/components/shared/surfaces";
import { ResultFeedback } from "@/components/shared/ResultFeedback";
import React from 'react';
import { INDIA_PLANET_CN_NAMES, SIGN_EN_NAMES, SIGN_NAMES } from './vedicConstants';
import { Card as SharedCard } from '../../components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../../components/ui/table';
import { SectionHeader } from '../../components/shared/SectionHeader';

const classical = new Set(['Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn']);
const karaka = ['日', '木', '火', '月', '木', '火土', '金', '土', '木日', '水木日土', '木', '土'];
const kinds = ['角·三方', '杀', '增益', '角', '三方', '凶·增益', '角·杀', '凶', '三方', '角·增益', '增益', '凶'];
const text = (value: unknown) => value === null || value === undefined || value === '' ? '未取数' : String(value);
const sign = (value: unknown) => {
  const index = Object.entries(SIGN_EN_NAMES).find(([, name]) => name === value)?.[0];
  return index ? SIGN_NAMES[Number(index)].replace(/座$/, '') : text(value);
};
const shortPlanet = (value: unknown) => {
  const name = INDIA_PLANET_CN_NAMES[String(value)] || text(value);
  return name.endsWith('星') ? name.slice(0, -1) : name === '太阳' ? '日' : name === '月亮' ? '月' : name;
};
const degree = (value: unknown) => {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '未取数';
  const minutes = Math.floor(((value % 30) + 30) % 30 * 60);
  return `${Math.floor(minutes / 60)}°${String(minutes % 60).padStart(2, '0')}′`;
};

/** The house classifications are fixed reference labels; all chart fields come from the current result. */
export function VedicChartSummary({ chartObj }: { chartObj: any }) {
  const params = chartObj?.params || {};
  const houses: any[] = Array.isArray(chartObj?.chart?.houses) ? chartObj.chart.houses : [];
  const indexed = houses.map((house: any) => ({ house, number: Number(String(house?.id ?? '').match(/\d+$/)?.[0]) }))
    .filter(row => Number.isInteger(row.number) && row.number >= 1 && row.number <= 12)
    .sort((a, b) => a.number - b.number);
  const location = [params.lon, params.lat].filter(value => value !== null && value !== undefined && value !== '').join(' · ');

  return <div className="horosa-india-stack" data-testid="vedic-chart-summary">
    <SharedCard as="section" size="sm" variant="default" className={`${INFO_CARD} horosa-info-card`}>
      <SectionHeader title="基本参数" titleAs="h3" className="horosa-info-card-title" />
      <div className="horosa-info-row"><span>时间</span><strong>{text(params.birth)}</strong></div>
      <div className="horosa-info-row"><span>地点</span><strong>{text(location)}</strong></div>
      <div className="horosa-info-row"><span>时区</span><strong>{text(params.zone)}</strong></div>
      <div className="horosa-info-row"><span>计算引擎</span><strong>{text(params.engine)}</strong></div>
      <div className="horosa-info-row"><span>黄道</span><strong>{text(params.zodiacal ?? chartObj?.chart?.zodiacal)}</strong></div>
      <div className="horosa-info-row"><span>岁差</span><strong>{text(params.ayanamsaLabel)}</strong></div>
    </SharedCard>
    <SharedCard as="section" size="sm" variant="default" className={`${INFO_CARD} horosa-info-card`} data-testid="vedic-houses-summary">
      <SectionHeader title="宫子表 · 星座 / 宫头 / 宫主 / 居星" titleAs="h3" className="horosa-info-card-title" />
      <Table density="dense" aria-label="宫子表" className="horosa-india-shad-table horosa-india-house-table" containerProps={{ className: "horosa-india-table-scroll" }}>
        <TableHeader><TableRow><TableHead>宫</TableHead><TableHead>星座</TableHead><TableHead>宫头</TableHead><TableHead>宫主</TableHead><TableHead>居星</TableHead><TableHead>Karaka</TableHead><TableHead>分类</TableHead></TableRow></TableHeader>
        <TableBody>{indexed.map(({ house, number }) => {
          const occupants = Array.isArray(house.planets) ? house.planets.filter((id: unknown) => classical.has(String(id))) : null;
          return <TableRow key={number}><TableHead scope="row">{number}</TableHead><TableCell>{sign(house.sign)}</TableCell><TableCell>{degree(house.signlon)}</TableCell>
            <TableCell>{shortPlanet(house.ruler)}</TableCell><TableCell>{occupants ? occupants.map(shortPlanet).join('') || '—' : '未取数'}</TableCell>
            <TableCell>{karaka[number - 1]}</TableCell><TableCell>{kinds[number - 1]}</TableCell></TableRow>;
        })}</TableBody>
      </Table>
      {!indexed.length && <ResultFeedback className="horosa-india-card-note" status={<>本次排盘未返回宫位数据，未取数。</>} />}
    </SharedCard>
    <SharedCard as="section" size="sm" variant="default" className={`${INFO_CARD} horosa-info-card`}>
      <SectionHeader title="星座属性参考 · 主星 / 阴阳 / 三元 / 元素" titleAs="h3" className="horosa-info-card-title" />
      <Table density="dense" aria-label="星座属性参考" className="horosa-india-shad-table horosa-india-sign-reference" containerProps={{ className: "horosa-india-table-scroll" }}>
        <TableHeader><TableRow><TableHead>座</TableHead><TableHead>主</TableHead><TableHead>阴阳</TableHead><TableHead>三元</TableHead><TableHead>元素</TableHead></TableRow></TableHeader>
        <TableBody>{Object.entries(SIGN_NAMES).map(([index, label]) => {
          const i = Number(index) - 1;
          return <TableRow key={index}><TableHead scope="row">{label.replace(/座$/, '')}</TableHead>
            <TableCell>{['火', '金', '水', '月', '日', '水', '金', '火', '木', '土', '土', '木'][i]}</TableCell>
            <TableCell>{i % 2 === 0 ? '阳' : '阴'}</TableCell><TableCell>{['动', '固', '变'][i % 3]}</TableCell><TableCell>{['火', '土', '风', '水'][i % 4]}</TableCell></TableRow>;
        })}</TableBody>
      </Table>
    </SharedCard>
  </div>;
}
