import React, { useState, useMemo, useCallback } from 'react';
import { QiZhengTooltip } from './QiZhengTooltip';
import {
  TWELVE_SIGNS,
  HALF_STELLAR,
  MOIRA_PLANET_DEFS,
  MOIRA_BIRTH_GOD_ORDER,
  dignityBadgeChar,
} from './qizhengConstants';
import { guolaoShenShaTip } from './qizhengMoiraTables';
import { guolaoLifeCoordinates } from './qizhengFullChart';
import { moiraDisplayCoordinate, moiraDisplayPosition, moiraUsesEcliptic } from './qizhengAspects';

// 12 Signs in classical GuoLao order (戌=0, 酉=1, 申=2, 未=3, 午=4, 巳=5, 辰=6, 卯=7, 寅=8, 丑=9, 子=10, 亥=11)
const SZ_SIGNS_HEADER = [
  { ci: '降娄', branch: '戌', sep: '|', color: 'var(--classic-elem-fire)', zi: '戌' },
  { ci: '大梁', branch: '酉', sep: '|', color: 'var(--classic-elem-earth)', zi: '酉' },
  { ci: '实沉', branch: '申', sep: '|', color: 'var(--classic-elem-wood)', zi: '申' },
  { ci: '鹑首', branch: '未', sep: '--', color: 'var(--classic-elem-water)', zi: '未' },
  { ci: '鹑火', branch: '午', sep: '--', color: 'var(--classic-elem-fire)', zi: '午' },
  { ci: '鹑尾', branch: '巳', sep: '--', color: 'var(--classic-elem-earth)', zi: '巳' },
  { ci: '寿星', branch: '辰', sep: '|', color: 'var(--classic-elem-wood)', zi: '辰' },
  { ci: '大火', branch: '卯', sep: '|', color: 'var(--classic-elem-water)', zi: '卯' },
  { ci: '析木', branch: '寅', sep: '|', color: 'var(--classic-elem-fire)', zi: '寅' },
  { ci: '星纪', branch: '丑', sep: '--', color: 'var(--classic-elem-earth)', zi: '丑' },
  { ci: '玄枵', branch: '子', sep: '--', color: 'var(--classic-elem-wood)', zi: '子' },
  { ci: '娵訾', branch: '亥', sep: '--', color: 'var(--classic-elem-water)', zi: '亥' },
];

// 28 Mansions ordered 0..27 (角 亢 氐 房 心 尾 箕, 斗 牛 女 虚 危 室 壁, 奎 娄 胃 昴 毕 觜 参, 井 鬼 柳 星 张 翼 轸)
const SU28_NAMES = [
  '角', '亢', '氐', '房', '心', '尾', '箕',
  '斗', '牛', '女', '虚', '危', '室', '壁',
  '奎', '娄', '胃', '昴', '毕', '觜', '参',
  '井', '鬼', '柳', '星', '张', '翼', '轸'
];

const SU28_COLORS = [
  'var(--classic-elem-wood)', 'var(--classic-elem-wood)', 'var(--classic-elem-water)', 'var(--classic-elem-water)', 'var(--classic-elem-water)', 'var(--classic-elem-fire)', 'var(--classic-elem-fire)', // 辰卯寅
  'var(--classic-elem-earth)', 'var(--classic-elem-earth)', 'var(--classic-elem-wood)', 'var(--classic-elem-wood)', 'var(--classic-elem-wood)', 'var(--classic-elem-water)', 'var(--classic-elem-water)', // 丑子亥
  'var(--classic-elem-fire)', 'var(--classic-elem-fire)', 'var(--classic-elem-earth)', 'var(--classic-elem-earth)', 'var(--classic-elem-earth)', 'var(--classic-elem-wood)', 'var(--classic-elem-wood)', // 戌酉申
  'var(--classic-elem-water)', 'var(--classic-elem-water)', 'var(--classic-elem-fire)', 'var(--classic-elem-fire)', 'var(--classic-elem-fire)', 'var(--classic-elem-earth)', 'var(--classic-elem-earth)'  // 未午巳
];

// Planet mapping to label
const PLANET_SYMBOLS: Record<string, string> = {
  Sun: '日', Moon: '月', Mars: '火', Venus: '金', Jupiter: '木', Saturn: '土', Mercury: '水',
  NorthNode: '罗', 'North Node': '罗', Rahu: '罗',
  SouthNode: '计', 'South Node': '计', Ketu: '计',
  PurpleClouds: '炁', 'Purple Clouds': '炁', ZiQi: '炁',
  DarkMoon: '孛', 'Dark Moon': '孛', YueBei: '孛',
  Uranus: '天', Neptune: '海', Pluto: '冥',
  Asc: '升', MC: '顶'
};

const PLANET_COLORS: Record<string, string> = {
  日: 'var(--classic-elem-fire)', 月: 'var(--classic-elem-water)', 火: 'var(--classic-elem-fire)',
  金: 'var(--classic-accent)', 木: 'var(--classic-elem-wood)', 土: 'var(--classic-elem-earth)', 水: 'var(--classic-elem-water)',
  罗: 'var(--classic-accent)', 计: 'var(--classic-text)', 炁: 'var(--classic-elem-wood)', 孛: 'var(--classic-elem-water)',
  天: 'var(--classic-elem-water)', 海: 'var(--classic-elem-water)', 冥: 'var(--classic-text)', 升: 'var(--classic-accent)', 顶: 'var(--classic-accent)',
};

// （原 DEFAULT_ZI_GODS 固定神煞表已删除：无真实分宫神煞时留空并显式「未取数」，绝不回退固定表。）

function splitDeg(deg: number): [number, number] {
  const minutes = Math.round(deg * 60);
  return [Math.floor(minutes / 60), minutes % 60];
}

const normalizeDegree = (value: unknown): number | null => {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  const remainder = n % 360;
  return remainder < 0 ? remainder + 360 : remainder;
};

type ClassicBoundary = { name: string; degree: number; index: number };

/** 以服务返回的宫界作图。整宫数据可提供相同的十二星座分界；其他宫制不可替代。 */
function classicSignBoundaries(chart: any, params: any): ClassicBoundary[] {
  const explicit = Array.isArray(chart?.signsRA) ? chart.signsRA : [];
  if (explicit.length === 12) {
    const signs = explicit.map((row: any, index: number) => ({
      name: String(row?.id || row?.name || ''), degree: normalizeDegree(row?.ra), index,
    }));
    if (signs.every((row: any) => row.degree !== null)) return signs as ClassicBoundary[];
  }
  const houses = Array.isArray(chart?.houses) ? chart.houses : [];
  if (houses.length !== 12 || !houses.every((house: any) =>
    String(house?.hsys || '').toLowerCase() === 'whole sign' &&
    normalizeDegree(house?.lon) !== null && Math.abs(Number(house.lon) / 30 - Math.round(Number(house.lon) / 30)) < 1e-7)) return [];
  const ecliptic = moiraUsesEcliptic(chart, params);
  const boundaries = houses.map((house: any) => ({ name: String(house.sign || ''),
    degree: normalizeDegree(ecliptic ? house.lon : house.ra),
    index: Math.round(Number(house.lon) / 30) % 12 }));
  if (!boundaries.every((house: any) => house.degree !== null) || new Set(boundaries.map((house: any) => house.index)).size !== 12) return [];
  return boundaries.sort((a: ClassicBoundary, b: ClassicBoundary) => a.index - b.index) as ClassicBoundary[];
}

function classicMansionBoundaries(chart: any): ClassicBoundary[] {
  const rows = Array.isArray(chart?.fixedStarSu28) ? chart.fixedStarSu28 : [];
  if (rows.length !== 28) return [];
  const boundaries = rows.map((row: any, index: number) => ({ name: String(row?.name || ''),
    degree: normalizeDegree(row?.ra), index }));
  if (!boundaries.every((row: any) => row.name && row.degree !== null) ||
    new Set(boundaries.map((row: any) => row.name)).size !== 28 ||
    new Set(boundaries.map((row: any) => row.degree)).size !== 28) return [];
  return boundaries.sort((a: ClassicBoundary, b: ClassicBoundary) => a.degree - b.degree) as ClassicBoundary[];
}

function circlePoint(radius: number, degree: number, origin: number): { x: number; y: number } {
  const angle = (degree - origin) * Math.PI / 180;
  return { x: 480 - radius * Math.sin(angle), y: 480 - radius * Math.cos(angle) };
}

const angularDistance = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);

/** 圆盘保留真实星位标记；邻近星曜的文字错开并以引线连接。 */
const QiZhengClassicCircle: React.FC<{ chart: any; params: any; rootValue: any;
  display?: { hiddenPlanets?: string[] };
  ziGodsData: Record<string, { taisui: string[]; all: string[] }>;
  getHouseNum: (sign: number) => number | string;
  showTooltip: (text: string, e: React.MouseEvent | React.FocusEvent) => void; hideTooltip: () => void;
}> = ({ chart, params, rootValue, display, ziGodsData, getHouseNum, showTooltip, hideTooltip }) => {
  const mansions = classicMansionBoundaries(chart);
  const signs = classicSignBoundaries(chart, params);
  const origin = mansions.find(row => row.name === '房')?.degree ?? 0;
  const objects: any[] = Array.isArray(chart?.objects) ? chart.objects : [];
  const coordinate = moiraUsesEcliptic(chart, params) ? '黄经' : '赤经';
  const lifeId = String(params?.guolaoLifeMode || 'asc') === 'asc' ? 'Asc' : 'LifeMasterDeg74';
  const lifeObject = objects.find(object => object?.id === lifeId || (lifeId === 'Asc' && object?.id === 'ASC'));
  const life = moiraDisplayCoordinate(lifeObject, chart, params) === coordinate ? guolaoLifeCoordinates(chart, params).display : null;
  const labelAngles: number[] = [];
  const planets = objects.flatMap((object: any) => {
    const label = PLANET_SYMBOLS[object?.id];
    const position = moiraDisplayPosition(object, chart, params);
    if (!label || display?.hiddenPlanets?.includes(label) || !position || moiraDisplayCoordinate(object, chart, params) !== coordinate) return [];
    let labelDegree = position.degree;
    for (let n = 0; n < 80; n += 1) {
      const offset = n === 0 ? 0 : Math.ceil(n / 2) * 6 * (n % 2 ? 1 : -1);
      const candidate = (position.degree + offset + 360) % 360;
      if (labelAngles.every(other => angularDistance(candidate, other) >= 5.5)) {
        labelDegree = candidate;
        break;
      }
    }
    labelAngles.push(labelDegree);
    return [{ object, label, position, labelDegree }];
  });
  const nongli = rootValue?.nongli || chart?.nongli || {};
  const bazi = nongli?.bazi || {};
  const pillars = [bazi.year, bazi.month, bazi.day, bazi.time].map((part: any) => part?.ganzi).filter(Boolean).join(' ');
  const dates = nongli.birth || [params?.date, params?.time].filter(Boolean).join(' ') || '未取数';
  const lineColor = 'var(--classic-line, var(--theme-ring-stroke))';
  const textColor = 'var(--classic-text, var(--text-primary))';
  const mutedColor = 'var(--classic-text-muted, var(--text-secondary))';
  const accent = 'var(--classic-accent, var(--gold-primary))';

  return <div className="horosa-guolao-classic-wheel" style={{ width: '100%', height: '100%', display: 'flex',
    alignItems: 'center', justifyContent: 'center', background: 'var(--classic-bg, var(--theme-wheel-bg, transparent))' }}>
    <svg className="classic-circle-board" viewBox="0 0 960 960" role="img" aria-label="果老星宗经典原盘圆盘"
      style={{ width: 'auto', height: '100%', maxWidth: '100%', maxHeight: '100%', aspectRatio: '1 / 1', display: 'block' }}>
      <circle cx={480} cy={480} r={462} fill="var(--classic-board-bg, var(--theme-wheel-bg))" stroke="var(--classic-outline, var(--classic-line, var(--theme-ring-stroke)))" strokeWidth={2} />
      <g fill="none" pointerEvents="none" aria-hidden="true">
        <circle cx={480} cy={480} r={246.5} strokeWidth={83} stroke="var(--qz-chart-natal, none)" />
        <circle cx={480} cy={480} r={352} strokeWidth={48} stroke="var(--qz-chart-scale, none)" />
      </g>
      {[428, 376, 328, 288, 205].map(radius => <circle key={radius} cx={480} cy={480} r={radius}
        fill={radius === 205 ? 'var(--classic-center-bg, var(--theme-center-disc))' : 'none'} stroke={lineColor} strokeWidth={1} />)}
      <g className="classic-circle-signs">
        {signs.map((sign, index) => {
          const next = signs[(index + 1) % signs.length];
          const span = ((next.degree - sign.degree + 360) % 360) || 360;
          const start = circlePoint(376, sign.degree, origin);
          const end = circlePoint(462, sign.degree, origin);
          const label = circlePoint(444, (sign.degree + span / 2) % 360, origin);
          const godLabel = circlePoint(401, (sign.degree + span / 2) % 360, origin);
          const info = SZ_SIGNS_HEADER[sign.index];
          const gods = ziGodsData[info.branch];
          const godText = [...gods.taisui, ...gods.all];
          const houseNumber = getHouseNum(sign.index);
          const arcStart = circlePoint(445, sign.degree, origin);
          const arcEnd = circlePoint(445, next.degree, origin);
          return <g key={`sign-${sign.index}`} className="classic-circle-sign" data-start={sign.degree}>
            {houseNumber === 1 && <path className="classic-life-arc"
              d={`M ${arcStart.x} ${arcStart.y} A 445 445 0 ${span > 180 ? 1 : 0} 0 ${arcEnd.x} ${arcEnd.y}`}
              fill="none" strokeWidth={28} pointerEvents="none" aria-hidden="true" />}
            <line x1={start.x} y1={start.y} x2={end.x} y2={end.y} stroke={lineColor} />
            <text x={label.x} y={label.y} textAnchor="middle" dominantBaseline="middle" fontSize={17} fontWeight={700} fill={info.color}>
              {info.ci} · {info.branch} {houseNumber}</text>
            {godText.length > 0 && <g tabIndex={0} aria-label={`${info.branch}宫神煞：${godText.join('、')}`}
              onMouseEnter={e => showTooltip(`${info.branch}宫神煞：${godText.join('、')}`, e)} onMouseLeave={hideTooltip}
              onFocus={e => showTooltip(`${info.branch}宫神煞：${godText.join('、')}`, e)} onBlur={hideTooltip}
              onClick={e => showTooltip(`${info.branch}宫神煞：${godText.join('、')}`, e)}>
              <title>{`${info.branch}宫神煞：${godText.join('、')}`}</title>
              <text x={godLabel.x} y={godLabel.y} textAnchor="middle" dominantBaseline="middle" fontSize={12} fill={mutedColor}>
                {godText.slice(0, 3).join(' ')}{godText.length > 3 ? ' …' : ''}</text>
            </g>}
          </g>;
        })}
      </g>
      <g className="classic-circle-mansions">
        {mansions.map((mansion, index) => {
          const next = mansions[(index + 1) % mansions.length];
          const span = ((next.degree - mansion.degree + 360) % 360) || 360;
          const start = circlePoint(288, mansion.degree, origin);
          const end = circlePoint(376, mansion.degree, origin);
          const text = circlePoint(352, (mansion.degree + span / 2) % 360, origin);
          return <g key={`su-${mansion.name}`} className="classic-circle-mansion" data-name={mansion.name} data-start={mansion.degree}>
            <line x1={start.x} y1={start.y} x2={end.x} y2={end.y} stroke={lineColor} />
            <text x={text.x} y={text.y} textAnchor="middle" dominantBaseline="middle" fontSize={16} fontWeight={700} fill={textColor}>{mansion.name}</text>
            <title>{`${mansion.name}宿 · 起度 ${mansion.degree.toFixed(2)}°`}</title>
          </g>;
        })}
      </g>
      <g className="classic-circle-planets">
        {planets.map(({ object, label, position, labelDegree }, index) => {
          const actual = circlePoint(287, position.degree, origin);
          const labelPoint = circlePoint(258, labelDegree, origin);
          const host = mansions.length ? mansions.reduce((best, boundary) =>
            ((position.degree - boundary.degree + 360) % 360) < ((position.degree - best.degree + 360) % 360) ? boundary : best) : null;
          const hostText = host ? ` · ${host.name}宿 ${((position.degree - host.degree + 360) % 360).toFixed(2)}°` : ' · 宿界未取数';
          const tip = `${object.name || label} · ${coordinate} ${position.degree.toFixed(2)}°${hostText}`;
          return <g key={`${object.id}-${index}`} className="classic-circle-planet" data-id={object.id} data-degree={position.degree}
            tabIndex={0} aria-label={tip} onMouseEnter={e => showTooltip(tip, e)} onMouseLeave={hideTooltip}
            onFocus={e => showTooltip(tip, e)} onBlur={hideTooltip} onClick={e => showTooltip(tip, e)}>
            <title>{tip}</title>
            <line x1={actual.x} y1={actual.y} x2={labelPoint.x} y2={labelPoint.y} stroke={PLANET_COLORS[label] || accent} opacity={0.75} />
            <circle cx={actual.x} cy={actual.y} r={3} fill={PLANET_COLORS[label] || accent} />
            <text x={labelPoint.x} y={labelPoint.y} textAnchor="middle" dominantBaseline="middle" fontSize={17} fontWeight={700}
              fill={PLANET_COLORS[label] || accent}>{label}</text>
          </g>;
        })}
      </g>
      {life !== null && (() => {
        const inner = circlePoint(205, life, origin);
        const outer = circlePoint(288, life, origin);
        return <g className="classic-circle-life-marker" data-degree={life}>
          <title>{`命度 ${life.toFixed(2)}°`}</title>
          <line x1={inner.x} y1={inner.y} x2={outer.x} y2={outer.y} stroke={accent} strokeWidth={2} strokeDasharray="5 4" />
        </g>;
      })()}
      <g textAnchor="middle" fill={textColor}>
        <text x={480} y={411} fontSize={24} fontWeight={700} fill={accent}>经典 · 果老原盘</text>
        <text x={480} y={445} fontSize={15}>{dates}</text>
        <text x={480} y={475} fontSize={15}>{pillars ? `四柱 ${pillars}` : '四柱未取数'}</text>
        <text x={480} y={505} fontSize={15}>{life === null ? '命度未取数' : `命度 ${life.toFixed(2)}°`}</text>
        <text x={480} y={535} fontSize={13} fill={mutedColor}>
          {!mansions.length ? '宿界未取数' : !signs.length ? '宫界未取数' : '二十八宿 · 十二宫'}</text>
        {!mansions.length && !signs.length && <text x={480} y={557} fontSize={13} fill={mutedColor}>宫界未取数</text>}
      </g>
    </svg>
  </div>;
};

export interface QiZhengClassicWheelProps {
  chart?: any;
  rootValue?: any;
  params?: any;
  display?: { hiddenPlanets?: string[] };
}

export const QiZhengClassicWheel: React.FC<QiZhengClassicWheelProps> = ({ chart, rootValue, params, display }) => {
  const qzChart = chart || rootValue?.chart || {};
  const [hoverInfo, setHoverInfo] = useState<{ x: number; y: number; text: string } | null>(null);

  const showTooltip = useCallback((text: string, e: React.MouseEvent | React.FocusEvent) => {
    if (typeof window === 'undefined') return;
    const pointer = e as React.MouseEvent;
    const bounds = e.currentTarget.getBoundingClientRect();
    setHoverInfo({
      x: typeof pointer.clientX === 'number' ? pointer.clientX : bounds.left + bounds.width / 2,
      y: typeof pointer.clientY === 'number' ? pointer.clientY : bounds.top + bounds.height / 2,
      text,
    });
  }, []);

  const hideTooltip = useCallback(() => {
    setHoverInfo(null);
  }, []);

  // Board dimensions (960 x 960 viewBox)
  const W = 960;
  const H = 960;
  const MARGIN = 16;
  const realW = W - MARGIN * 2;
  const realH = H - MARGIN * 2;
  const su28Offset = 110;
  const su28OffsetY = 110;

  const su28X = MARGIN + su28Offset;
  const su28Y = MARGIN + su28OffsetY;
  const su28W = realW - su28Offset * 2;
  const su28H = realH - su28OffsetY * 2;
  const houseW = su28W / 3;
  const houseH = su28H / 3;

  // Life Master Sign & House numbers
  const ascSignIndex = useMemo(() => {
    const mode = String(params?.guolaoLifeMode || 'asc');
    const raw = Array.isArray(qzChart.objects)
      ? guolaoLifeCoordinates(qzChart, params).longitude
      : mode === 'asc' ? qzChart.ascendant : qzChart.liming;
    if (raw === null || raw === undefined || raw === '' || !Number.isFinite(Number(raw))) return null;
    const lon = ((Number(raw) % 360) + 360) % 360;
    return Math.floor(lon / 30);
  }, [qzChart, params?.guolaoLifeMode]);

  const getHouseNum = useCallback((signIdx: number) => {
    return ascSignIndex === null ? '—' : ((signIdx - ascSignIndex + 12) % 12) + 1;
  }, [ascSignIndex]);

  // 用实际宿界分宿，不能用每宫等分来代替二十八宿。
  const mansionBoundaries = useMemo(() => classicMansionBoundaries(qzChart), [qzChart]);
  const mansionPlanets = useMemo(() => {
    const map: Record<string, any[]> = {};
    SU28_NAMES.forEach((name) => { map[name] = []; });
    const objs = Array.isArray(qzChart.objects) ? qzChart.objects : [];
    objs.forEach((o: any) => {
      const label = PLANET_SYMBOLS[o?.id];
      if (!label || display?.hiddenPlanets?.includes(label)) return;
      const selectedCoordinate = moiraUsesEcliptic(qzChart, params) ? '黄经' : '赤经';
      const position = moiraDisplayCoordinate(o, qzChart, params) === selectedCoordinate ? moiraDisplayPosition(o, qzChart, params) : null;
      const host = position && mansionBoundaries.length ? mansionBoundaries.reduce((best, boundary) =>
        ((position.degree - boundary.degree + 360) % 360) < ((position.degree - best.degree + 360) % 360) ? boundary : best) : null;
      const suName = host?.name || o.su28 || o.suName || '';
      if (map[suName]) {
        map[suName].push(o);
      }
    });
    return map;
  }, [qzChart, params, mansionBoundaries, display?.hiddenPlanets]);

  // Extract Bazi & solar metadata
  const nongli = rootValue?.nongli || qzChart?.nongli || {};
  const bazi = nongli.bazi || {};
  // 严禁造假：中宫各栏一律取真实参数/盘面值，缺则显式「未取数」，不得回退夹具值。
  const zone = params?.zone?.value ?? params?.zone ?? '未取数';
  const lon = params?.lon?.value ?? params?.lon ?? '未取数';
  const lat = params?.lat?.value ?? params?.lat ?? '未取数';
  const name = params?.name?.value ?? params?.name ?? '未取数';
  const solarDate = rootValue?.solarDate || nongli?.birth?.split(' ')?.[0] || '未取数';
  const solarTime = rootValue?.solarTime || nongli?.birth?.split(' ')?.[1] || '未取数';
  const leap = nongli.leap ? '闰' : '';
  const nongliStr = nongli.year ? `${nongli.year}年${leap}${nongli.month}${nongli.day}${nongli.time?.substr?.(1) || ''}时` : '未取数';
  const baziStr = bazi.year?.ganzi ? `${bazi.year.ganzi},${bazi.month.ganzi},${bazi.day.ganzi},${bazi.time.ganzi}时` : '未取数';

  // Extract Gods per branch
  const ziGodsData = useMemo(() => {
    const raw = nongli?.bazi?.guolaoGods?.ziGods || {};
    const result: Record<string, { taisui: string[]; all: string[] }> = {};
    SZ_SIGNS_HEADER.forEach((s) => {
      const branch = s.branch;
      if (raw[branch]) {
        const taisui = raw[branch].taisuiGods || [];
        const all = [
          ...(raw[branch].goodGods || []),
          ...(raw[branch].neutralGods || []),
          ...(raw[branch].badGods || []),
        ];
        result[branch] = { taisui, all };
      } else {
        // 无真实分宫神煞数据：留空，由界面统一标注「未取数」；绝不回退固定神煞表。
        result[branch] = { taisui: [], all: [] };
      }
    });
    return result;
  }, [nongli]);

  // 真实分宫神煞是否存在（无则整圈不绘并显式标注）
  const hasRealGods = Object.values(ziGodsData).some(
    (g: { taisui: string[]; all: string[] }) => g.taisui.length > 0 || g.all.length > 0,
  );

  // Format star label in mansion
  const formatMansionStar = useCallback((pnt: any, suName: string) => {
    const label = PLANET_SYMBOLS[pnt.id] || pnt.label || pnt.name || pnt.id;
    const selectedCoordinate = moiraUsesEcliptic(qzChart, params) ? '黄经' : '赤经';
    const position = moiraDisplayCoordinate(pnt, qzChart, params) === selectedCoordinate ? moiraDisplayPosition(pnt, qzChart, params) : null;
    const boundary = mansionBoundaries.find(item => item.name === suName);
    const suDeg = position && boundary ? (position.degree - boundary.degree + 360) % 360 : null;
    const [deg, min] = suDeg === null ? [0, 0] : splitDeg(suDeg);
    const isRetrograde = (position?.speed !== null && position?.speed !== undefined && position.speed < 0) || pnt.retrograde;
    return {
      label,
      text: suDeg === null ? `${label} 宿度未取数` : `${label} ${String(deg).padStart(2, '0')}°${suName}${String(min).padStart(2, '0')}'${isRetrograde ? ' 逆' : ''}`,
      color: PLANET_COLORS[label] || 'var(--classic-text, var(--text-primary))',
      pnt,
    };
  }, [qzChart, params, mansionBoundaries]);

  // Geometry definitions for 28 mansions around 3x3 grid
  const mansionGeometries = useMemo(() => {
    const sx = su28X;
    const sy = su28Y;
    const sw = su28W;
    const sh = su28H;
    const hw = houseW;
    const hh = houseH;

    // 28 mansion polygons and star layout anchors
    const items: {
      name: string;
      color: string;
      points: string;
      textPos: { x: number; y: number };
      starAnchor: { x: number; y: number; dir: 'v' | 'h' };
    }[] = [];

    // Left side (0..6): 角 亢 氐 房 心 尾 箕
    // 0: 角 (Top-left diagonal corner triangle)
    items.push({
      name: '角',
      color: SU28_COLORS[0],
      points: `${sx},${sy} ${sx},${sy + hh / 2} ${sx + hw / 2},${sy + hh / 2}`,
      textPos: { x: sx + 14, y: sy + 24 },
      starAnchor: { x: sx + 14, y: sy + 44, dir: 'v' },
    });
    // 1: 亢 (Top-left trapezoid)
    items.push({
      name: '亢',
      color: SU28_COLORS[1],
      points: `${sx},${sy} ${sx},${sy + hh / 2} ${sx + hw},${sy + hh / 2} ${sx + hw / 2},${sy}`,
      textPos: { x: sx + 34, y: sy + hh / 2 - 12 },
      starAnchor: { x: sx + 60, y: sy + 20, dir: 'v' },
    });
    // 2: 氐
    items.push({
      name: '氐',
      color: SU28_COLORS[2],
      points: `${sx},${sy + hh} ${sx + hw},${sy + hh} ${sx + hw},${sy + hh + hh / 3} ${sx},${sy + hh + hh / 3}`,
      textPos: { x: sx + 16, y: sy + hh + hh / 6 },
      starAnchor: { x: sx + 40, y: sy + hh + hh / 6, dir: 'h' },
    });
    // 3: 房
    items.push({
      name: '房',
      color: SU28_COLORS[3],
      points: `${sx},${sy + hh + hh / 3} ${sx + hw},${sy + hh + hh / 3} ${sx + hw},${sy + hh + 2 * hh / 3} ${sx},${sy + hh + 2 * hh / 3}`,
      textPos: { x: sx + 16, y: sy + hh + hh / 2 },
      starAnchor: { x: sx + 40, y: sy + hh + hh / 2, dir: 'h' },
    });
    // 4: 心
    items.push({
      name: '心',
      color: SU28_COLORS[4],
      points: `${sx},${sy + hh + 2 * hh / 3} ${sx + hw},${sy + hh + 2 * hh / 3} ${sx + hw},${sy + 2 * hh} ${sx},${sy + 2 * hh}`,
      textPos: { x: sx + 16, y: sy + hh + 5 * hh / 6 },
      starAnchor: { x: sx + 40, y: sy + hh + 5 * hh / 6, dir: 'h' },
    });
    // 5: 尾 (Bottom-left trapezoid)
    items.push({
      name: '尾',
      color: SU28_COLORS[5],
      points: `${sx},${sy + 2 * hh} ${sx},${sy + 2 * hh + hh / 2} ${sx + hw / 2},${sy + 2 * hh + hh / 2} ${sx + hw},${sy + 2 * hh}`,
      textPos: { x: sx + 24, y: sy + 2 * hh + 20 },
      starAnchor: { x: sx + 50, y: sy + 2 * hh + 20, dir: 'v' },
    });
    // 6: 箕 (Bottom-left diagonal corner triangle)
    items.push({
      name: '箕',
      color: SU28_COLORS[6],
      points: `${sx},${sy + 2 * hh} ${sx},${sy + 2 * hh + hh / 2} ${sx + hw},${sy + 2 * hh}`,
      textPos: { x: sx + 14, y: sy + 2 * hh + hh / 2 - 16 },
      starAnchor: { x: sx + 34, y: sy + 2 * hh + hh / 2 - 16, dir: 'v' },
    });

    // Bottom side (7..13): 斗 牛 女 虚 危 室 壁
    // 7: 斗
    items.push({
      name: '斗',
      color: SU28_COLORS[7],
      points: `${sx},${sy + 3 * hh} ${sx + hw / 2},${sy + 3 * hh} ${sx + hw / 2},${sy + 2 * hh + hh / 2}`,
      textPos: { x: sx + 16, y: sy + 3 * hh - 14 },
      starAnchor: { x: sx + 34, y: sy + 3 * hh - 14, dir: 'h' },
    });
    // 8: 牛
    items.push({
      name: '牛',
      color: SU28_COLORS[8],
      points: `${sx + hw / 2},${sy + 2 * hh + hh / 2} ${sx + hw},${sy + 3 * hh} ${sx + hw},${sy + 2 * hh} ${sx + hw / 2},${sy + 2 * hh}`,
      textPos: { x: sx + hw / 2 + 16, y: sy + 3 * hh - 24 },
      starAnchor: { x: sx + hw / 2 + 36, y: sy + 3 * hh - 24, dir: 'v' },
    });
    // 9: 女
    items.push({
      name: '女',
      color: SU28_COLORS[9],
      points: `${sx + hw},${sy + 2 * hh} ${sx + hw + hw / 3},${sy + 2 * hh} ${sx + hw + hw / 3},${sy + 3 * hh} ${sx + hw},${sy + 3 * hh}`,
      textPos: { x: sx + hw + hw / 6, y: sy + 3 * hh - 18 },
      starAnchor: { x: sx + hw + hw / 6, y: sy + 2 * hh + 20, dir: 'v' },
    });
    // 10: 虚
    items.push({
      name: '虚',
      color: SU28_COLORS[10],
      points: `${sx + hw + hw / 3},${sy + 2 * hh} ${sx + hw + 2 * hw / 3},${sy + 2 * hh} ${sx + hw + 2 * hw / 3},${sy + 3 * hh} ${sx + hw + hw / 3},${sy + 3 * hh}`,
      textPos: { x: sx + hw + hw / 2, y: sy + 3 * hh - 18 },
      starAnchor: { x: sx + hw + hw / 2, y: sy + 2 * hh + 20, dir: 'v' },
    });
    // 11: 危
    items.push({
      name: '危',
      color: SU28_COLORS[11],
      points: `${sx + hw + 2 * hw / 3},${sy + 2 * hh} ${sx + 2 * hw},${sy + 2 * hh} ${sx + 2 * hw},${sy + 3 * hh} ${sx + hw + 2 * hw / 3},${sy + 3 * hh}`,
      textPos: { x: sx + hw + 5 * hw / 6, y: sy + 3 * hh - 18 },
      starAnchor: { x: sx + hw + 5 * hw / 6, y: sy + 2 * hh + 20, dir: 'v' },
    });
    // 12: 室
    items.push({
      name: '室',
      color: SU28_COLORS[12],
      points: `${sx + 2 * hw},${sy + 2 * hh} ${sx + 2 * hw + hw / 2},${sy + 2 * hh + hh / 2} ${sx + 2 * hw},${sy + 3 * hh}`,
      textPos: { x: sx + 2 * hw + 16, y: sy + 3 * hh - 24 },
      starAnchor: { x: sx + 2 * hw + 36, y: sy + 3 * hh - 24, dir: 'v' },
    });
    // 13: 壁
    items.push({
      name: '壁',
      color: SU28_COLORS[13],
      points: `${sx + 2 * hw + hw / 2},${sy + 2 * hh + hh / 2} ${sx + 3 * hw},${sy + 3 * hh} ${sx + 2 * hw + hw / 2},${sy + 3 * hh}`,
      textPos: { x: sx + 2 * hw + hw / 2 + 14, y: sy + 3 * hh - 16 },
      starAnchor: { x: sx + 2 * hw + hw / 2 + 34, y: sy + 3 * hh - 16, dir: 'h' },
    });

    // Right side (14..20): 奎 娄 胃 昴 毕 觜 参
    // 14: 奎
    items.push({
      name: '奎',
      color: SU28_COLORS[14],
      points: `${sx + 3 * hw},${sy + 3 * hh} ${sx + 3 * hw},${sy + 2 * hh + hh / 2} ${sx + 2 * hw + hw / 2},${sy + 2 * hh + hh / 2}`,
      textPos: { x: sx + 3 * hw - 24, y: sy + 3 * hh - 16 },
      starAnchor: { x: sx + 3 * hw - 44, y: sy + 3 * hh - 16, dir: 'v' },
    });
    // 15: 娄
    items.push({
      name: '娄',
      color: SU28_COLORS[15],
      points: `${sx + 3 * hw},${sy + 2 * hh + hh / 2} ${sx + 3 * hw},${sy + 2 * hh} ${sx + 2 * hw},${sy + 2 * hh} ${sx + 2 * hw + hw / 2},${sy + 2 * hh + hh / 2}`,
      textPos: { x: sx + 3 * hw - 24, y: sy + 2 * hh + 20 },
      starAnchor: { x: sx + 2 * hw + 20, y: sy + 2 * hh + 20, dir: 'v' },
    });
    // 16: 胃
    items.push({
      name: '胃',
      color: SU28_COLORS[16],
      points: `${sx + 2 * hw},${sy + hh + 2 * hh / 3} ${sx + 3 * hw},${sy + hh + 2 * hh / 3} ${sx + 3 * hw},${sy + 2 * hh} ${sx + 2 * hw},${sy + 2 * hh}`,
      textPos: { x: sx + 3 * hw - 24, y: sy + hh + 5 * hh / 6 },
      starAnchor: { x: sx + 2 * hw + 20, y: sy + hh + 5 * hh / 6, dir: 'h' },
    });
    // 17: 昴
    items.push({
      name: '昴',
      color: SU28_COLORS[17],
      points: `${sx + 2 * hw},${sy + hh + hh / 3} ${sx + 3 * hw},${sy + hh + hh / 3} ${sx + 3 * hw},${sy + hh + 2 * hh / 3} ${sx + 2 * hw},${sy + hh + 2 * hh / 3}`,
      textPos: { x: sx + 3 * hw - 24, y: sy + hh + hh / 2 },
      starAnchor: { x: sx + 2 * hw + 20, y: sy + hh + hh / 2, dir: 'h' },
    });
    // 18: 毕
    items.push({
      name: '毕',
      color: SU28_COLORS[18],
      points: `${sx + 2 * hw},${sy + hh} ${sx + 3 * hw},${sy + hh} ${sx + 3 * hw},${sy + hh + hh / 3} ${sx + 2 * hw},${sy + hh + hh / 3}`,
      textPos: { x: sx + 3 * hw - 24, y: sy + hh + hh / 6 },
      starAnchor: { x: sx + 2 * hw + 20, y: sy + hh + hh / 6, dir: 'h' },
    });
    // 19: 觜
    items.push({
      name: '觜',
      color: SU28_COLORS[19],
      points: `${sx + 3 * hw},${sy + hh} ${sx + 3 * hw},${sy + hh / 2} ${sx + 2 * hw + hw / 2},${sy + hh / 2} ${sx + 2 * hw},${sy + hh}`,
      textPos: { x: sx + 3 * hw - 24, y: sy + hh - 20 },
      starAnchor: { x: sx + 2 * hw + 20, y: sy + hh - 20, dir: 'v' },
    });
    // 20: 参
    items.push({
      name: '参',
      color: SU28_COLORS[20],
      points: `${sx + 3 * hw},${sy} ${sx + 3 * hw},${sy + hh / 2} ${sx + 2 * hw + hw / 2},${sy + hh / 2}`,
      textPos: { x: sx + 3 * hw - 24, y: sy + 24 },
      starAnchor: { x: sx + 3 * hw - 44, y: sy + 44, dir: 'v' },
    });

    // Top side (21..27): 井 鬼 柳 星 张 翼 轸
    // 21: 井
    items.push({
      name: '井',
      color: SU28_COLORS[21],
      points: `${sx + 2 * hw + hw / 2},${sy} ${sx + 3 * hw},${sy} ${sx + 2 * hw + hw / 2},${sy + hh / 2}`,
      textPos: { x: sx + 2 * hw + hw / 2 + 14, y: sy + 20 },
      starAnchor: { x: sx + 2 * hw + hw / 2 + 34, y: sy + 20, dir: 'h' },
    });
    // 22: 鬼
    items.push({
      name: '鬼',
      color: SU28_COLORS[22],
      points: `${sx + 2 * hw},${sy} ${sx + 2 * hw + hw / 2},${sy} ${sx + 2 * hw + hw / 2},${sy + hh / 2} ${sx + 2 * hw},${sy + hh}`,
      textPos: { x: sx + 2 * hw + 16, y: sy + 24 },
      starAnchor: { x: sx + 2 * hw + 36, y: sy + 24, dir: 'v' },
    });
    // 23: 柳
    items.push({
      name: '柳',
      color: SU28_COLORS[23],
      points: `${sx + hw + 2 * hw / 3},${sy} ${sx + 2 * hw},${sy} ${sx + 2 * hw},${sy + hh} ${sx + hw + 2 * hw / 3},${sy + hh}`,
      textPos: { x: sx + hw + 5 * hw / 6, y: sy + 20 },
      starAnchor: { x: sx + hw + 5 * hw / 6, y: sy + 42, dir: 'v' },
    });
    // 24: 星
    items.push({
      name: '星',
      color: SU28_COLORS[24],
      points: `${sx + hw + hw / 3},${sy} ${sx + hw + 2 * hw / 3},${sy} ${sx + hw + 2 * hw / 3},${sy + hh} ${sx + hw + hw / 3},${sy + hh}`,
      textPos: { x: sx + hw + hw / 2, y: sy + 20 },
      starAnchor: { x: sx + hw + hw / 2, y: sy + 42, dir: 'v' },
    });
    // 25: 张
    items.push({
      name: '张',
      color: SU28_COLORS[25],
      points: `${sx + hw},${sy} ${sx + hw + hw / 3},${sy} ${sx + hw + hw / 3},${sy + hh} ${sx + hw},${sy + hh}`,
      textPos: { x: sx + hw + hw / 6, y: sy + 20 },
      starAnchor: { x: sx + hw + hw / 6, y: sy + 42, dir: 'v' },
    });
    // 26: 翼
    items.push({
      name: '翼',
      color: SU28_COLORS[26],
      points: `${sx + hw / 2},${sy} ${sx + hw},${sy} ${sx + hw},${sy + hh} ${sx + hw / 2},${sy + hh / 2}`,
      textPos: { x: sx + hw / 2 + 16, y: sy + 24 },
      starAnchor: { x: sx + hw / 2 + 36, y: sy + 24, dir: 'v' },
    });
    // 27: 轸
    items.push({
      name: '轸',
      color: SU28_COLORS[27],
      points: `${sx},${sy} ${sx + hw / 2},${sy} ${sx + hw / 2},${sy + hh / 2}`,
      textPos: { x: sx + 20, y: sy + 20 },
      starAnchor: { x: sx + 20, y: sy + 40, dir: 'h' },
    });

    return items;
  }, [su28X, su28Y, su28W, su28H, houseW, houseH]);

  // Center hub box
  const centerBox = useMemo(() => {
    return {
      x: su28X + houseW,
      y: su28Y + houseH,
      w: houseW,
      h: houseH,
    };
  }, [su28X, su28Y, houseW, houseH]);

  if ((params?.classicShape?.value ?? params?.classicShape) === 'circle') {
    return <>
      <QiZhengClassicCircle chart={qzChart} params={params} rootValue={rootValue} display={display} ziGodsData={ziGodsData}
        getHouseNum={getHouseNum} showTooltip={showTooltip} hideTooltip={hideTooltip} />
      {hoverInfo && <QiZhengTooltip info={hoverInfo} />}
    </>;
  }

  return (
    <div className="horosa-guolao-classic-wheel">
      <svg
        className="classic-square-board"
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label="果老星宗经典原盘方盘"
      >
        {/* 全盘背景 */}
        <rect x={0} y={0} width={W} height={H} fill="var(--classic-board-bg, var(--theme-wheel-bg))" />

        {/* 1. 外围 12 宫格 (巳、午、未、申、酉、戌、亥、子、丑、寅、卯、辰) */}
        <g className="classic-twelve-outer-houses" stroke="var(--classic-line, var(--theme-ring-stroke))" strokeWidth={1.2}>
          {/* House 5: 巳 (Top-Left) */}
          <polygon
            className={ascSignIndex === 5 ? 'qz-life-sector' : undefined}
            points={`${MARGIN},${MARGIN} ${su28X + houseW},${MARGIN} ${su28X + houseW},${su28Y} ${su28X},${su28Y}`}
            fill="var(--classic-cell-bg, var(--theme-panel-bg))"
          />
          {/* House 4: 午 (Top-Center) */}
          <polygon
            className={ascSignIndex === 4 ? 'qz-life-sector' : undefined}
            points={`${su28X + houseW},${MARGIN} ${su28X + 2 * houseW},${MARGIN} ${su28X + 2 * houseW},${su28Y} ${su28X + houseW},${su28Y}`}
            fill="var(--classic-cell-bg, var(--theme-panel-bg))"
          />
          {/* House 3: 未 (Top-Right) */}
          <polygon
            className={ascSignIndex === 3 ? 'qz-life-sector' : undefined}
            points={`${su28X + 2 * houseW},${MARGIN} ${W - MARGIN},${MARGIN} ${su28X + su28W},${su28Y} ${su28X + 2 * houseW},${su28Y}`}
            fill="var(--classic-cell-bg, var(--theme-panel-bg))"
          />
          {/* House 2: 申 (Right-Top) */}
          <polygon
            className={ascSignIndex === 2 ? 'qz-life-sector' : undefined}
            points={`${W - MARGIN},${MARGIN} ${W - MARGIN},${su28Y + houseH} ${su28X + su28W},${su28Y + houseH} ${su28X + su28W},${su28Y}`}
            fill="var(--classic-cell-bg, var(--theme-panel-bg))"
          />
          {/* House 1: 酉 (Right-Center) */}
          <polygon
            className={ascSignIndex === 1 ? 'qz-life-sector' : undefined}
            points={`${W - MARGIN},${su28Y + houseH} ${W - MARGIN},${su28Y + 2 * houseH} ${su28X + su28W},${su28Y + 2 * houseH} ${su28X + su28W},${su28Y + houseH}`}
            fill="var(--classic-cell-bg, var(--theme-panel-bg))"
          />
          {/* House 0: 戌 (Right-Bottom) */}
          <polygon
            className={ascSignIndex === 0 ? 'qz-life-sector' : undefined}
            points={`${W - MARGIN},${su28Y + 2 * houseH} ${W - MARGIN},${H - MARGIN} ${su28X + su28W},${su28Y + su28H} ${su28X + su28W},${su28Y + 2 * houseH}`}
            fill="var(--classic-cell-bg, var(--theme-panel-bg))"
          />
          {/* House 11: 亥 (Bottom-Right) */}
          <polygon
            className={ascSignIndex === 11 ? 'qz-life-sector' : undefined}
            points={`${su28X + 2 * houseW},${su28Y + su28H} ${su28X + su28W},${su28Y + su28H} ${W - MARGIN},${H - MARGIN} ${su28X + 2 * houseW},${H - MARGIN}`}
            fill="var(--classic-cell-bg, var(--theme-panel-bg))"
          />
          {/* House 10: 子 (Bottom-Center) */}
          <polygon
            className={ascSignIndex === 10 ? 'qz-life-sector' : undefined}
            points={`${su28X + houseW},${su28Y + su28H} ${su28X + 2 * houseW},${su28Y + su28H} ${su28X + 2 * houseW},${H - MARGIN} ${su28X + houseW},${H - MARGIN}`}
            fill="var(--classic-cell-bg, var(--theme-panel-bg))"
          />
          {/* House 9: 丑 (Bottom-Left) */}
          <polygon
            className={ascSignIndex === 9 ? 'qz-life-sector' : undefined}
            points={`${su28X},${su28Y + su28H} ${su28X + houseW},${su28Y + su28H} ${su28X + houseW},${H - MARGIN} ${MARGIN},${H - MARGIN}`}
            fill="var(--classic-cell-bg, var(--theme-panel-bg))"
          />
          {/* House 8: 寅 (Left-Bottom) */}
          <polygon
            className={ascSignIndex === 8 ? 'qz-life-sector' : undefined}
            points={`${MARGIN},${su28Y + 2 * houseH} ${su28X},${su28Y + 2 * houseH} ${su28X},${su28Y + su28H} ${MARGIN},${H - MARGIN}`}
            fill="var(--classic-cell-bg, var(--theme-panel-bg))"
          />
          {/* House 7: 卯 (Left-Center) */}
          <polygon
            className={ascSignIndex === 7 ? 'qz-life-sector' : undefined}
            points={`${MARGIN},${su28Y + houseH} ${su28X},${su28Y + houseH} ${su28X},${su28Y + 2 * houseH} ${MARGIN},${su28Y + 2 * houseH}`}
            fill="var(--classic-cell-bg, var(--theme-panel-bg))"
          />
          {/* House 6: 辰 (Left-Top) */}
          <polygon
            className={ascSignIndex === 6 ? 'qz-life-sector' : undefined}
            points={`${MARGIN},${MARGIN} ${su28X},${su28Y} ${su28X},${su28Y + houseH} ${MARGIN},${su28Y + houseH}`}
            fill="var(--classic-cell-bg, var(--theme-panel-bg))"
          />
        </g>

        {/* 2. 12 宫标题条与神煞列 */}
        <g className="classic-twelve-headers" pointerEvents="none">
          {/* 巳 5 */}
          <text x={su28X + houseW / 2} y={MARGIN + 22} fill={SZ_SIGNS_HEADER[5].color} fontSize={16} fontWeight={700} textAnchor="middle">
            鹑尾 -- 巳 {getHouseNum(5)}
          </text>
          {/* 午 4 */}
          <text x={su28X + 1.5 * houseW} y={MARGIN + 22} fill={SZ_SIGNS_HEADER[4].color} fontSize={16} fontWeight={700} textAnchor="middle">
            鹑火 -- 午 {getHouseNum(4)}
          </text>
          {/* 未 3 */}
          <text x={su28X + 2.5 * houseW} y={MARGIN + 22} fill={SZ_SIGNS_HEADER[3].color} fontSize={16} fontWeight={700} textAnchor="middle">
            鹑首 -- 未 {getHouseNum(3)}
          </text>
          {/* 申 2 */}
          <text x={W - MARGIN - 18} y={su28Y + houseH / 2} fill={SZ_SIGNS_HEADER[2].color} fontSize={16} fontWeight={700} textAnchor="middle" style={{ writingMode: 'vertical-rl' }}>
            实沉 | 申 {getHouseNum(2)}
          </text>
          {/* 酉 1 */}
          <text x={W - MARGIN - 18} y={su28Y + 1.5 * houseH} fill={SZ_SIGNS_HEADER[1].color} fontSize={16} fontWeight={700} textAnchor="middle" style={{ writingMode: 'vertical-rl' }}>
            大梁 | 酉 {getHouseNum(1)}
          </text>
          {/* 戌 12 */}
          <text x={W - MARGIN - 18} y={su28Y + 2.5 * houseH} fill={SZ_SIGNS_HEADER[0].color} fontSize={16} fontWeight={700} textAnchor="middle" style={{ writingMode: 'vertical-rl' }}>
            降娄 | 戌 {getHouseNum(0)}
          </text>
          {/* 亥 11 */}
          <text x={su28X + 2.5 * houseW} y={H - MARGIN - 12} fill={SZ_SIGNS_HEADER[11].color} fontSize={16} fontWeight={700} textAnchor="middle">
            娵訾 -- 亥 {getHouseNum(11)}
          </text>
          {/* 子 10 */}
          <text x={su28X + 1.5 * houseW} y={H - MARGIN - 12} fill={SZ_SIGNS_HEADER[10].color} fontSize={16} fontWeight={700} textAnchor="middle">
            玄枵 -- 子 {getHouseNum(10)}
          </text>
          {/* 丑 9 */}
          <text x={su28X + houseW / 2} y={H - MARGIN - 12} fill={SZ_SIGNS_HEADER[9].color} fontSize={16} fontWeight={700} textAnchor="middle">
            星纪 -- 丑 {getHouseNum(9)}
          </text>
          {/* 寅 8 */}
          <text x={MARGIN + 18} y={su28Y + 2.5 * houseH} fill={SZ_SIGNS_HEADER[8].color} fontSize={16} fontWeight={700} textAnchor="middle" style={{ writingMode: 'vertical-rl' }}>
            析木 | 寅 {getHouseNum(8)}
          </text>
          {/* 卯 7 */}
          <text x={MARGIN + 18} y={su28Y + 1.5 * houseH} fill={SZ_SIGNS_HEADER[7].color} fontSize={16} fontWeight={700} textAnchor="middle" style={{ writingMode: 'vertical-rl' }}>
            大火 | 卯 {getHouseNum(7)}
          </text>
          {/* 辰 6 */}
          <text x={MARGIN + 18} y={su28Y + houseH / 2} fill={SZ_SIGNS_HEADER[6].color} fontSize={16} fontWeight={700} textAnchor="middle" style={{ writingMode: 'vertical-rl' }}>
            寿星 | 辰 {getHouseNum(6)}
          </text>
        </g>

        {/* 3. 12 宫神煞条列 */}
        <g className="classic-twelve-gods" fontSize={11} fill="var(--classic-text-muted, var(--text-secondary))" pointerEvents="none">
          {!hasRealGods && (
            <text x={W / 2} y={H - MARGIN - 22} textAnchor="middle" fontSize={12} fill="var(--classic-text-muted, var(--text-muted))">
              神煞：未取数（原盘未提供分宫神煞）
            </text>
          )}
          {/* 巳 */}
          <text x={su28X + 10} y={MARGIN + 48}>
            {ziGodsData['巳']?.taisui.join(' ')}
          </text>
          <text x={su28X + 10} y={MARGIN + 68} opacity={0.85}>
            {ziGodsData['巳']?.all.slice(0, 4).join(' ')}
          </text>
          {/* 午 */}
          <text x={su28X + houseW + 10} y={MARGIN + 48}>
            {ziGodsData['午']?.taisui.join(' ')}
          </text>
          <text x={su28X + houseW + 10} y={MARGIN + 68} opacity={0.85}>
            {ziGodsData['午']?.all.slice(0, 4).join(' ')}
          </text>
          {/* 未 */}
          <text x={su28X + 2 * houseW + 10} y={MARGIN + 48}>
            {ziGodsData['未']?.taisui.join(' ')}
          </text>
          <text x={su28X + 2 * houseW + 10} y={MARGIN + 68} opacity={0.85}>
            {ziGodsData['未']?.all.slice(0, 4).join(' ')}
          </text>

          {/* 申 */}
          <text x={W - su28Offset + 8} y={su28Y + 28} style={{ writingMode: 'vertical-rl' }}>
            {ziGodsData['申']?.taisui.join(' ')}
          </text>
          <text x={W - su28Offset + 28} y={su28Y + 28} style={{ writingMode: 'vertical-rl' }} opacity={0.85}>
            {ziGodsData['申']?.all.slice(0, 4).join(' ')}
          </text>
          {/* 酉 */}
          <text x={W - su28Offset + 8} y={su28Y + houseH + 28} style={{ writingMode: 'vertical-rl' }}>
            {ziGodsData['酉']?.taisui.join(' ')}
          </text>
          <text x={W - su28Offset + 28} y={su28Y + houseH + 28} style={{ writingMode: 'vertical-rl' }} opacity={0.85}>
            {ziGodsData['酉']?.all.slice(0, 4).join(' ')}
          </text>
          {/* 戌 */}
          <text x={W - su28Offset + 8} y={su28Y + 2 * houseH + 28} style={{ writingMode: 'vertical-rl' }}>
            {ziGodsData['戌']?.taisui.join(' ')}
          </text>
          <text x={W - su28Offset + 28} y={su28Y + 2 * houseH + 28} style={{ writingMode: 'vertical-rl' }} opacity={0.85}>
            {ziGodsData['戌']?.all.slice(0, 4).join(' ')}
          </text>

          {/* 亥 */}
          <text x={su28X + 2 * houseW + 10} y={H - su28OffsetY + 28}>
            {ziGodsData['亥']?.taisui.join(' ')}
          </text>
          <text x={su28X + 2 * houseW + 10} y={H - su28OffsetY + 48} opacity={0.85}>
            {ziGodsData['亥']?.all.slice(0, 4).join(' ')}
          </text>
          {/* 子 */}
          <text x={su28X + houseW + 10} y={H - su28OffsetY + 28}>
            {ziGodsData['子']?.taisui.join(' ')}
          </text>
          <text x={su28X + houseW + 10} y={H - su28OffsetY + 48} opacity={0.85}>
            {ziGodsData['子']?.all.slice(0, 4).join(' ')}
          </text>
          {/* 丑 */}
          <text x={su28X + 10} y={H - su28OffsetY + 28}>
            {ziGodsData['丑']?.taisui.join(' ')}
          </text>
          <text x={su28X + 10} y={H - su28OffsetY + 48} opacity={0.85}>
            {ziGodsData['丑']?.all.slice(0, 4).join(' ')}
          </text>

          {/* 寅 */}
          <text x={MARGIN + 36} y={su28Y + 2 * houseH + 28} style={{ writingMode: 'vertical-rl' }}>
            {ziGodsData['寅']?.taisui.join(' ')}
          </text>
          <text x={MARGIN + 56} y={su28Y + 2 * houseH + 28} style={{ writingMode: 'vertical-rl' }} opacity={0.85}>
            {ziGodsData['寅']?.all.slice(0, 4).join(' ')}
          </text>
          {/* 卯 */}
          <text x={MARGIN + 36} y={su28Y + houseH + 28} style={{ writingMode: 'vertical-rl' }}>
            {ziGodsData['卯']?.taisui.join(' ')}
          </text>
          <text x={MARGIN + 56} y={su28Y + houseH + 28} style={{ writingMode: 'vertical-rl' }} opacity={0.85}>
            {ziGodsData['卯']?.all.slice(0, 4).join(' ')}
          </text>
          {/* 辰 */}
          <text x={MARGIN + 36} y={su28Y + 28} style={{ writingMode: 'vertical-rl' }}>
            {ziGodsData['辰']?.taisui.join(' ')}
          </text>
          <text x={MARGIN + 56} y={su28Y + 28} style={{ writingMode: 'vertical-rl' }} opacity={0.85}>
            {ziGodsData['辰']?.all.slice(0, 4).join(' ')}
          </text>
        </g>

        {/* 4. 二十八宿方格网 (Su28Chart) */}
        <g className="classic-su28-grid" stroke="var(--classic-line, var(--theme-ring-stroke))" strokeWidth={1}>
          {mansionGeometries.map((m) => {
            const stars = mansionPlanets[m.name] || [];
            return (
              <g
                key={`mansion-${m.name}`}
                onMouseEnter={(e) =>
                  showTooltip(
                    `${m.name}宿\n所躔星曜：${stars.map((s) => s.name || s.id).join('、') || '无'}`,
                    e
                  )
                }
                onMouseLeave={hideTooltip}
              >
                <polygon points={m.points} fill="none" />
                {/* 宿名 */}
                <text
                  x={m.textPos.x}
                  y={m.textPos.y}
                  fill={m.color}
                  fontSize={18}
                  fontWeight={800}
                  dominantBaseline="central"
                  textAnchor="middle"
                  pointerEvents="none"
                >
                  {m.name}
                </text>

                {/* 星曜列表 */}
                {stars.map((p, idx) => {
                  const item = formatMansionStar(p, m.name);
                  const offsetY = idx * (stars.length > 4 ? 10 : 14);
                  return (
                    <text
                      key={`star-${m.name}-${idx}`}
                      className="classic-su28-star"
                      data-id={p.id}
                      x={m.starAnchor.x}
                      y={m.starAnchor.y + offsetY}
                      fill={item.color}
                      fontSize={stars.length > 4 ? 8 : 11}
                      fontWeight={600}
                      dominantBaseline="central"
                      pointerEvents="none"
                    >
                      {item.text}
                    </text>
                  );
                })}
              </g>
            );
          })}
        </g>

        {/* 5. 四角对角连线 (Outer Corner to Center Box Corners) */}
        <g className="classic-diagonal-lines" stroke="var(--classic-line, var(--theme-ring-stroke))" strokeWidth={1.2}>
          {/* Top-Left */}
          <line x1={MARGIN} y1={MARGIN} x2={centerBox.x} y2={centerBox.y} />
          {/* Top-Right */}
          <line x1={W - MARGIN} y1={MARGIN} x2={centerBox.x + centerBox.w} y2={centerBox.y} />
          {/* Bottom-Right */}
          <line x1={W - MARGIN} y1={H - MARGIN} x2={centerBox.x + centerBox.w} y2={centerBox.y + centerBox.h} />
          {/* Bottom-Left */}
          <line x1={MARGIN} y1={H - MARGIN} x2={centerBox.x} y2={centerBox.y + centerBox.h} />
        </g>

        {/* 6. 中心中宫九行信息卡 (HouseSuCenter) */}
        <g className="classic-center-hub" stroke="var(--classic-line, var(--theme-ring-stroke))">
          <rect
            x={centerBox.x}
            y={centerBox.y}
            width={centerBox.w}
            height={centerBox.h}
            fill="var(--classic-center-bg, var(--theme-center-disc))"
            strokeWidth={1.4}
          />
          <g fontSize={12} fill="var(--classic-text, var(--text-primary))" pointerEvents="none">
            <text x={centerBox.x + 14} y={centerBox.y + 24} fontWeight={700} fill="var(--classic-accent, var(--gold-primary))">
              经典 · 果老原盘
            </text>
            <text x={centerBox.x + 14} y={centerBox.y + 46}>
              时区：{zone}
            </text>
            <text x={centerBox.x + 14} y={centerBox.y + 66}>
              经度：{lon}
            </text>
            <text x={centerBox.x + 14} y={centerBox.y + 86}>
              纬度：{lat}
            </text>
            <text x={centerBox.x + 14} y={centerBox.y + 106}>
              真太阳日：{solarDate}
            </text>
            <text x={centerBox.x + 14} y={centerBox.y + 126}>
              真太阳时：{solarTime}
            </text>
            <text x={centerBox.x + 14} y={centerBox.y + 146}>
              农历: {nongliStr}
            </text>
            <text x={centerBox.x + 14} y={centerBox.y + 166} fontWeight={600} fill="var(--classic-elem-green, var(--horosa-bazi-wood))">
              四柱: {baziStr}
            </text>
            <text x={centerBox.x + 14} y={centerBox.y + 186}>
              姓名：{name}
            </text>
            <text x={centerBox.x + 14} y={centerBox.y + 208} fontSize={11} fill="var(--classic-text-muted, var(--text-muted))">
              立命：{qzChart.mingDuMansion ? `${qzChart.mingDuMansion}${qzChart.mingDuDegree != null ? ` ${qzChart.mingDuDegree}°` : ''}` : '未取数'} · 命主 {qzChart.lifeMaster || '未取数'}
            </text>
          </g>
        </g>
      </svg>

      {/* 悬浮窗 Portal */}
      {hoverInfo && <QiZhengTooltip info={hoverInfo} />}
    </div>
  );
};

export default QiZhengClassicWheel;
