// planetariumConstants.js - Astronomical constants and styling configurations for Planetarium
import { planetTextureQuality } from './planetariumTextures';

export const PLANETARIUM_IDLE_FRAME_MS = 100;
export const PLANETARIUM_SETTLE_MS = 600;

export const SKY_RADIUS = 2600;
export const BODY_RADIUS = 820;
export const STAR_RADIUS = 780;
export const LINE_RADIUS = 760;
export const OBSERVER_EYE_HEIGHT = 5;
export const GROUND_MIN_FOV = 0.18;
export const GROUND_MAX_FOV = 1.62;
export const ORBIT_MIN_RADIUS = 80;
export const ORBIT_MAX_RADIUS = 2400;
export const PLANETARIUM_PERF_KEY = '__horosaPlanetariumPerf';
export const HORIZON_PANORAMA_URL = 'planetarium/horizon-panorama.webp?v=20261130-webp-1';

export const STAR_MAG_LIMIT_MIN = 1.0;
export const STAR_MAG_LIMIT_MAX = 6.5;

export function defaultPlanetariumMagLimit(): number {
	return planetTextureQuality() === 'high' ? 5.2 : 4.5;
}

export const CALIB_BLEND_MS = 700;
export const LAT_EXTRAP_MAX_DAYS = 2;
export const CALIB_SIM_GAP_DAYS = 0.25;
export const CALIB_MIN_WALL_MS = 250;

export const BODY_LABELS = {
	Sun: '太阳',
	Moon: '月亮',
	Earth: '地球',
	Mercury: '水星',
	Venus: '金星',
	Mars: '火星',
	Jupiter: '木星',
	Saturn: '土星',
	Uranus: '天王星',
	Neptune: '海王星',
	Pluto: '冥王星',
	'North Node': '北交点',
	'South Node': '南交点',
};

export const BODY_ENGLISH_LABELS = {
	Sun: 'Sun',
	Moon: 'Moon',
	Earth: 'Earth',
	Mercury: 'Mercury',
	Venus: 'Venus',
	Mars: 'Mars',
	Jupiter: 'Jupiter',
	Saturn: 'Saturn',
	Uranus: 'Uranus',
	Neptune: 'Neptune',
	Pluto: 'Pluto',
	'North Node': 'North Node',
	'South Node': 'South Node',
};

export const BODY_COLOR_RGB = {
	Sun: [1.0, 0.76, 0.25],
	Moon: [0.82, 0.9, 1.0],
	Earth: [0.24, 0.55, 0.95],
	Mercury: [0.72, 0.72, 0.68],
	Venus: [0.98, 0.72, 0.48],
	Mars: [1.0, 0.34, 0.22],
	Jupiter: [0.95, 0.72, 0.48],
	Saturn: [0.92, 0.82, 0.56],
	Uranus: [0.44, 0.9, 0.96],
	Neptune: [0.38, 0.52, 1.0],
	Pluto: [0.78, 0.66, 0.58],
	'North Node': [0.75, 0.88, 1.0],
	'South Node': [0.7, 0.58, 0.96],
};

export const TEXTURED_BODY_IDS = new Set([
	'Sun', 'Moon', 'Earth', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune', 'Pluto',
]);

export const ALWAYS_LABELED_BODY_IDS = new Set([
	'Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune', 'Pluto',
]);

export const BODY_VISUALS = {
	Sun: { emissive: 1.35, haloScale: 2.85, haloAlpha: 0.2 },
	Moon: { emissive: 0.92, haloScale: 1.75, haloAlpha: 0.1 },
	Mercury: { emissive: 0.58, haloScale: 1.55, haloAlpha: 0.07 },
	Venus: { emissive: 0.9, haloScale: 1.85, haloAlpha: 0.13 },
	Mars: { emissive: 0.72, haloScale: 1.7, haloAlpha: 0.1 },
	Jupiter: { emissive: 0.78, haloScale: 1.75, haloAlpha: 0.11 },
	Saturn: { emissive: 0.72, haloScale: 1.72, haloAlpha: 0.1 },
	Uranus: { emissive: 0.7, haloScale: 1.64, haloAlpha: 0.09 },
	Neptune: { emissive: 0.72, haloScale: 1.64, haloAlpha: 0.09 },
	Pluto: { emissive: 0.56, haloScale: 1.5, haloAlpha: 0.06 },
};

export const DEFAULT_LAYERS = {
	stars: true,
	bodies: true,
	atmosphere: true,
	ground: true,
	horizon: true,
	equator: true,
	ecliptic: true,
	zodiacSectors: true,
	houses: true,
	su28: true,
	su28Sectors: true,
	beidou: true,
	starNames: false,
	threeEnclosures: true,
	galacticEquator: true,
	milkyWayGlow: true,
	constellationLines: false,
	constellationBounds: false,
	horizontalGrid: false,
	equatorialGrid: false,
	eclipticGrid: false,
	su28Grid: false,
	coordLabels: false,
	raHourScale: false,
	eclipticDegreeScale: false,
	azimuthScale: false,
	altitudeScale: false,
	celestialPoles: true,
	eclipticPoles: false,
	galacticPoles: false,
	precessionCircle: false,
	analemma: false,
	milkyWay: false,
	xingguan: false,
	planetTrails: false,
};

export const LAYER_GROUPS = [
	{ id: 'scene', title: '场景 · 地面', chips: [['atmosphere', '大气层'], ['ground', '地面']] },
	{ id: 'objects', title: '天体与星官', chips: [['stars', '恒星'], ['bodies', '星体'], ['starNames', '星名'], ['su28', '二十八宿'], ['su28Sectors', '宿区间'], ['threeEnclosures', '三垣'], ['beidou', '北斗'], ['xingguan', '星官']] },
	{ id: 'circles', title: '参考圈', chips: [['horizon', '地平/子午'], ['equator', '天赤道'], ['ecliptic', '黄道'], ['zodiacSectors', '星座区间'], ['houses', '宫位'], ['galacticEquator', '银道'], ['milkyWayGlow', '银河星尘'], ['constellationLines', '星座连线'], ['constellationBounds', '星座边界']] },
	{ id: 'grids', title: '坐标网格', legend: { horizontalGrid: 'grid-h', equatorialGrid: 'grid-eq', eclipticGrid: 'grid-ec', su28Grid: 'grid-su28' }, chips: [['horizontalGrid', '地平网格'], ['equatorialGrid', '赤道网格'], ['eclipticGrid', '黄道网格'], ['su28Grid', '宿度网格']] },
	{ id: 'scales', title: '刻度与标注', chips: [['coordLabels', '坐标数字'], ['raHourScale', '赤经时标'], ['eclipticDegreeScale', '黄道度标'], ['azimuthScale', '方位刻度'], ['altitudeScale', '高度刻度']] },
	{ id: 'poles', title: '极点与高阶', chips: [['celestialPoles', '天极'], ['eclipticPoles', '黄极'], ['galacticPoles', '银极'], ['milkyWay', '银纬网格带'], ['precessionCircle', '岁差圈'], ['analemma', '日行迹'], ['planetTrails', '行星轨迹']] },
];

export type PlanetariumPresetId = 'observatory' | 'oriental' | 'zodiac' | 'celestial' | 'minimal';

export interface PlanetariumPreset {
	id: PlanetariumPresetId;
	label: string;
	description: string;
	viewMode?: 'ground' | 'orbit';
	magLimit?: number;
	layers: Partial<Record<keyof typeof DEFAULT_LAYERS, boolean>>;
}

export const PLANETARIUM_PRESETS: ReadonlyArray<PlanetariumPreset> = [
	{
		id: 'observatory',
		label: '浑天全貌',
		description: '恒星、日月五星、黄赤道、二十八宿、三垣、北斗与银河微带',
		viewMode: 'ground',
		layers: {
			...DEFAULT_LAYERS,
		},
	},
	{
		id: 'oriental',
		label: '东方星官',
		description: '三垣二十八宿、宿区间、北斗、古星官连线与星名',
		viewMode: 'ground',
		layers: {
			...DEFAULT_LAYERS,
			stars: true,
			bodies: true,
			starNames: true,
			su28: true,
			su28Sectors: true,
			threeEnclosures: true,
			beidou: true,
			xingguan: true,
			galacticEquator: true,
			milkyWayGlow: true,
			constellationLines: false,
			constellationBounds: false,
			houses: false,
			zodiacSectors: false,
			equatorialGrid: false,
			eclipticGrid: false,
		},
	},
	{
		id: 'zodiac',
		label: '黄道星历',
		description: '黄道、十二星座区间、十二宫位、黄道度标与黄道网格',
		viewMode: 'ground',
		layers: {
			...DEFAULT_LAYERS,
			stars: true,
			bodies: true,
			ecliptic: true,
			equator: true,
			zodiacSectors: true,
			houses: true,
			eclipticDegreeScale: true,
			eclipticGrid: true,
			coordLabels: true,
			su28: true,
			su28Sectors: false,
			threeEnclosures: false,
			xingguan: false,
		},
	},
	{
		id: 'celestial',
		label: '天球古仪',
		description: '浑天仪外环全览、赤黄经纬刻环与天黄两极',
		viewMode: 'orbit',
		layers: {
			...DEFAULT_LAYERS,
			atmosphere: false,
			ground: false,
			horizon: true,
			equator: true,
			ecliptic: true,
			raHourScale: true,
			eclipticDegreeScale: true,
			equatorialGrid: true,
			celestialPoles: true,
			eclipticPoles: true,
			su28: true,
			threeEnclosures: true,
			constellationLines: true,
			milkyWayGlow: true,
			stars: true,
			bodies: true,
		},
	},
	{
		id: 'minimal',
		label: '纯净夜空',
		description: '真实暗夜星空、星尘银河带、日月行星与地平线',
		viewMode: 'ground',
		layers: {
			...DEFAULT_LAYERS,
			stars: true,
			bodies: true,
			atmosphere: true,
			ground: true,
			horizon: true,
			milkyWayGlow: true,
			equator: false,
			ecliptic: false,
			zodiacSectors: false,
			houses: false,
			su28: false,
			su28Sectors: false,
			beidou: false,
			threeEnclosures: false,
			galacticEquator: false,
			constellationLines: false,
			constellationBounds: false,
			celestialPoles: false,
			xingguan: false,
		},
	},
];

export const PROFESSIONAL_LAYERS = {
	equatorialGrid: true,
	eclipticGrid: true,
	coordLabels: true,
	raHourScale: true,
	eclipticDegreeScale: true,
	celestialPoles: true,
	eclipticPoles: true,
	galacticEquator: true,
	starNames: true,
};

const SU28_PALACE_COLOR_RGB = [
	[0.34, 0.78, 0.92],
	[0.44, 0.82, 0.58],
	[0.94, 0.74, 0.38],
	[0.78, 0.58, 0.96],
];

export const SU28_SEQUENCE = [
	'角', '亢', '氐', '房', '心', '尾', '箕',
	'斗', '牛', '女', '虚', '危', '室', '壁',
	'奎', '娄', '胃', '昴', '毕', '觜', '参',
	'井', '鬼', '柳', '星', '张', '翼', '轸'
];

const ASTERISM_GROUP_COLORS_RGB = {
	紫微垣: [0.86, 0.62, 0.98],
	太微垣: [0.7, 0.7, 0.98],
	天市垣: [0.62, 0.86, 0.96],
};

const ASTERISM_SYMBOL_COLORS_RGB = {
	青龙: [0.34, 0.82, 0.86],
	玄武: [0.56, 0.5, 0.86],
	白虎: [0.86, 0.88, 0.92],
	朱雀: [0.96, 0.46, 0.42],
	三垣: [0.82, 0.7, 0.96],
	近南极: [0.62, 0.78, 0.7],
};

const ASTERISM_DEFAULT_COLOR_RGB = [0.72, 0.78, 0.86];
