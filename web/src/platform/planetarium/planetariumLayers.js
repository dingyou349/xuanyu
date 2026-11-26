/* [vendored-planetarium] 星阙原版逐字提取移植（Windows Horosa-Web）
 * 原版路径: components/planetarium/PlanetariumBabylon.js（七图层与天体渲染主体，5889 行）
 * 原版 sha256: 443e5bec90c64521c24be90e999332063128a9c4ca60a20cba0b6313aae7ffcc
 * 提取段 sha256: 6c842aa09965e893884ea6b60cff5146f4452b10b45a93d6bd4e071171356694（本文件正文 = 下方列出的原版行区间逐字节连接）
 * 提取块（原版行号，正文逐字节一致，逐块 sha256 见 fixture meta.files["planetariumLayers.js"].blocks）:
 *   - SKY_RADIUS: 行 46-46
 *   - BODY_RADIUS: 行 47-47
 *   - STAR_RADIUS: 行 48-48
 *   - LINE_RADIUS: 行 49-49
 *   - OBSERVER_EYE_HEIGHT: 行 50-50
 *   - GROUND_MIN_FOV: 行 51-51
 *   - GROUND_MAX_FOV: 行 52-52
 *   - ORBIT_MIN_RADIUS: 行 53-53
 *   - ORBIT_MAX_RADIUS: 行 54-54
 *   - PLANETARIUM_PERF_KEY: 行 55-55
 *   - STAR_MAG_LIMIT_MIN: 行 58-58
 *   - STAR_MAG_LIMIT_MAX: 行 59-59
 *   - BODY_LABELS: 行 62-76
 *   - BODY_ENGLISH_LABELS: 行 78-92
 *   - DEFAULT_LAYERS: 行 131-168
 *   - LAYER_GROUPS: 行 180-187
 *   - PROFESSIONAL_LAYERS: 行 189-189
 *   - SU28_PALACE_COLORS: 行 191-196
 *   - SU28_SEQUENCE: 行 200-200
 *   - su28SequenceIndex: 行 201-208
 *   - ASTERISM_GROUP_COLORS: 行 213-217
 *   - ASTERISM_SYMBOL_COLORS: 行 218-225
 *   - ASTERISM_DEFAULT_COLOR: 行 226-226
 *   - asterismColor: 行 227-231
 *   - degToRad: 行 233-235
 *   - normalizeAzimuth: 行 244-246
 *   - clamp: 行 248-250
 *   - toSkyVector: 行 271-282
 *   - normalizeDegrees: 行 314-316
 *   - radToDeg: 行 318-320
 *   - parseGeoDegree: 行 394-412
 *   - observerFromData: 行 440-456
 *   - angularDistance: 行 550-552
 *   - circularMidpoint: 行 554-556
 *   - su28DisplayName: 行 558-564
 *   - houseDisplayName: 行 566-571
 *   - preferredVisiblePoint: 行 573-580
 *   - allAboveHorizon: 行 582-584
 *   - shouldShowModeBoundItem: 行 586-601
 *   - ZODIAC_LABELS_CN: 行 680-680
 *   - ZODIAC_LABELS_EN: 行 681-681
 *   - zodiacInfoForLon: 行 683-693
 *   - houseForLon: 行 697-710
 *   - starLimitForMag: 行 1206-1215
 *   - buildRequestParams: 行 1217-1238
 *   - createLine: 行 2956-2970
 *   - createShortRadialLine: 行 2972-2987
 *   - createOverlayLines: 行 3138-3150
 *   - createHouseLabels: 行 3152-3188
 *   - createZodiacSectors: 行 3190-3226
 *   - createSu28Sectors: 行 3559-3621
 *   - createTraditionalLayer: 行 3809-3829
 *   - magVisible: 行 1647-1650
 *   - layerAllowsMesh: 行 4222-4266
 * 归一化 31 处（BABYLON.Color3/Vector3 → 纯数组/对象，可逐条逆向回放），见 fixture normalizations。
 * 正文与原版逐字一致；还原校验: web/tests/planetarium-original-source-parity.test.ts
 */
// ── vendored-body-begin ──
const SKY_RADIUS = 2600;
const BODY_RADIUS = 820;
const STAR_RADIUS = 780;
const LINE_RADIUS = 760;
const OBSERVER_EYE_HEIGHT = 5;
const GROUND_MIN_FOV = 0.18;
const GROUND_MAX_FOV = 1.62;
const ORBIT_MIN_RADIUS = 80;
const ORBIT_MAX_RADIUS = 2400;
const PLANETARIUM_PERF_KEY = '__horosaPlanetariumPerf';
const STAR_MAG_LIMIT_MIN = 1.0;
const STAR_MAG_LIMIT_MAX = 6.5;
const BODY_LABELS = {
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
const BODY_ENGLISH_LABELS = {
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
const DEFAULT_LAYERS = {
	stars: false, // 默认关闭恒星层(用户偏好:开盘默认不显裸眼恒星,界面更简洁;可在左栏「天体与星官」一键开启)
	bodies: true,
	atmosphere: true, // 大气层(默认开):关→天空纯黑(白天也黑)、关大气折射、无地平辉光,变纯黑底真空星空
	ground: true, // 地面(默认开):地表观测下关→看到地平线以下整个天球(不被地面遮挡)
	horizon: true,
	equator: true,
	ecliptic: true,
	zodiacSectors: true,
	houses: true,
	su28: true,
	su28Sectors: true,
	beidou: true,
	// [TL-12] qizheng 键删除:无芯片、全文件零读取(七政四余不是天文馆图层;天文馆=纯天文)
	// 「对标专业星图」增强层(默认关,经折叠面板/一键预设开启;celestialPoles 例外见下)。
	starNames: false,
	threeEnclosures: false,
	galacticEquator: false,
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
	celestialPoles: true, // 保「北天极一直可见」旧行为
	eclipticPoles: false,
	galacticPoles: false,
	precessionCircle: false,
	analemma: false,
	milkyWay: false,
	xingguan: false, // 完整星官(312)连线+名,默认关 → 零回归
	planetTrails: false, // 行星视运动轨迹,默认关 → 默认不带 includeTrails、零额外请求
};
const LAYER_GROUPS = [
	{ id: 'scene', title: '场景 · 地面', chips: [['atmosphere', '大气层'], ['ground', '地面']] },
	{ id: 'objects', title: '天体与星官', chips: [['stars', '恒星'], ['bodies', '星体'], ['starNames', '星名'], ['su28', '二十八宿'], ['su28Sectors', '宿区间'], ['threeEnclosures', '三垣'], ['beidou', '北斗'], ['xingguan', '星官']] },
	{ id: 'circles', title: '参考圈', chips: [['horizon', '地平/子午'], ['equator', '天赤道'], ['ecliptic', '黄道'], ['zodiacSectors', '星座区间'], ['houses', '宫位'], ['galacticEquator', '银道'], ['constellationLines', '星座连线'], ['constellationBounds', '星座边界']] },
	{ id: 'grids', title: '坐标网格', legend: { horizontalGrid: 'grid-h', equatorialGrid: 'grid-eq', eclipticGrid: 'grid-ec', su28Grid: 'grid-su28' }, chips: [['horizontalGrid', '地平网格'], ['equatorialGrid', '赤道网格'], ['eclipticGrid', '黄道网格'], ['su28Grid', '宿度网格']] },
	{ id: 'scales', title: '刻度与标注', chips: [['coordLabels', '坐标数字'], ['raHourScale', '赤经时标'], ['eclipticDegreeScale', '黄道度标'], ['azimuthScale', '方位刻度'], ['altitudeScale', '高度刻度']] },
	{ id: 'poles', title: '极点与高阶', chips: [['celestialPoles', '天极'], ['eclipticPoles', '黄极'], ['galacticPoles', '银极'], ['milkyWay', '银河'], ['precessionCircle', '岁差圈'], ['analemma', '日行迹'], ['planetTrails', '行星轨迹']] }, // 银河(milkyWay)程序化银道带,默认关;行星轨迹(planetTrails)开启才带 includeTrails 重取
];
const PROFESSIONAL_LAYERS = { equatorialGrid: true, eclipticGrid: true, coordLabels: true, raHourScale: true, eclipticDegreeScale: true, celestialPoles: true, eclipticPoles: true, galacticEquator: true, starNames: true };
const SU28_PALACE_COLORS = [
	[0.34, 0.78, 0.92],
	[0.44, 0.82, 0.58],
	[0.94, 0.74, 0.38],
	[0.78, 0.58, 0.96],
];
const SU28_SEQUENCE = ['角', '亢', '氐', '房', '心', '尾', '箕', '斗', '牛', '女', '虚', '危', '室', '壁', '奎', '娄', '胃', '昴', '毕', '觜', '参', '井', '鬼', '柳', '星', '张', '翼', '轸'];
function su28SequenceIndex(item){
	const raw = String((item && (item.name || item.displayName || item.id)) || '').trim();
	if(!raw){ return -1; }
	let i = SU28_SEQUENCE.indexOf(raw);
	if(i < 0){ i = SU28_SEQUENCE.indexOf(raw.replace(/宿$/, '')); }
	if(i < 0){ i = SU28_SEQUENCE.indexOf(raw[0]); }
	return i;
}
const ASTERISM_GROUP_COLORS = {
	紫微垣: [0.86, 0.62, 0.98],
	太微垣: [0.7, 0.7, 0.98],
	天市垣: [0.62, 0.86, 0.96],
};
const ASTERISM_SYMBOL_COLORS = {
	青龙: [0.34, 0.82, 0.86],
	玄武: [0.56, 0.5, 0.86],
	白虎: [0.86, 0.88, 0.92],
	朱雀: [0.96, 0.46, 0.42],
	三垣: [0.82, 0.7, 0.96],
	近南极: [0.62, 0.78, 0.7],
};
const ASTERISM_DEFAULT_COLOR = [0.72, 0.78, 0.86];
function asterismColor(item){
	if(item && item.group && ASTERISM_GROUP_COLORS[item.group]){ return ASTERISM_GROUP_COLORS[item.group]; }
	if(item && item.symbol && ASTERISM_SYMBOL_COLORS[item.symbol]){ return ASTERISM_SYMBOL_COLORS[item.symbol]; }
	return ASTERISM_DEFAULT_COLOR;
}
function degToRad(deg){
	return (Number(deg) || 0) * Math.PI / 180;
}
function normalizeAzimuth(azimuth){
	return ((Number(azimuth) || 0) + 180) % 360;
}
function clamp(value, min, max){
	return Math.max(min, Math.min(max, value));
}
function toSkyVector(item, radius){
	const alt = Number(item.altitudeAppa !== undefined && item.altitudeAppa !== null ? item.altitudeAppa : item.altitudeTrue) || 0;
	const az = normalizeAzimuth(item.azimuth);
	const altRad = degToRad(alt);
	const azRad = degToRad(az);
	const r = radius * Math.cos(altRad);
	return { x: r * Math.sin(azRad), y: radius * Math.sin(altRad), z: r * Math.cos(azRad) };
}
function normalizeDegrees(deg){
	return ((Number(deg) % 360) + 360) % 360;
}
function radToDeg(rad){
	return (Number(rad) || 0) * 180 / Math.PI;
}
function parseGeoDegree(value){
	if(value === undefined || value === null || value === ''){
		return null;
	}
	if(typeof value === 'number' && Number.isFinite(value)){
		return value;
	}
	const text = `${value}`.trim().toLowerCase();
	const direct = Number(text);
	if(Number.isFinite(direct)){
		return direct;
	}
	const sign = /[ws]/.test(text) ? -1 : 1;
	const parts = text.replace(/[nsew]/g, ' ').trim().split(/[^0-9.]+/).filter(Boolean).map(Number);
	if(!parts.length || !Number.isFinite(parts[0])){
		return null;
	}
	return sign * (Math.abs(parts[0]) + (Number(parts[1]) || 0) / 60 + (Number(parts[2]) || 0) / 3600);
}
function observerFromData(observer){
	const src = observer || {};
	const firstGeo = (...values)=>{
		for(let i = 0; i < values.length; i += 1){
			const parsed = parseGeoDegree(values[i]);
			if(parsed !== null && parsed !== undefined && Number.isFinite(parsed)){
				return parsed;
			}
		}
		return 0;
	};
	return {
		lat: firstGeo(src.gpsLat, src.lat),
		lon: firstGeo(src.gpsLon, src.lon),
		jd: src.jd,
	};
}
function angularDistance(start, end){
	return normalizeDegrees(Number(end) - Number(start));
}
function circularMidpoint(start, end){
	return normalizeDegrees(Number(start) + angularDistance(start, end) / 2);
}
function su28DisplayName(item){
	const name = item && (item.name || item.id);
	if(!name){
		return '宿';
	}
	return `${name}`.indexOf('宿') >= 0 ? `${name}` : `${name}宿`;
}
function houseDisplayName(item, idx){
	const raw = item && (item.id || item.name || item.label);
	const match = raw !== undefined && raw !== null ? `${raw}`.match(/\d+/) : null;
	const num = match ? Number(match[0]) : idx + 1;
	return `${Number.isFinite(num) && num > 0 ? num : idx + 1}宫`;
}
function preferredVisiblePoint(points){
	const visible = (points || []).filter((point)=>Number(point && point.altitudeAppa) > 0);
	const pool = visible.length ? visible : (points || []);
	if(!pool.length){
		return null;
	}
	return pool[Math.floor(pool.length / 2)];
}
function allAboveHorizon(items){
	return (items || []).every((item)=>Number(item && item.altitudeAppa) > 0);
}
function shouldShowModeBoundItem(item, viewMode, showBelowHorizon){
	if(!item || !item.visibilityMode){
		return true;
	}
	if(showBelowHorizon){
		return true; // 关「地面」:看地平线以下整个天球 —— 宿区间/区间等 mode-bound 元素不再按地平裁
	}
	if(item.visibilityMode === 'allAbove'){
		return viewMode === 'orbit' || allAboveHorizon(item.lastProjectedSources || item.visibilitySources);
	}
	if(item.visibilityMode === 'sourceAbove'){
		const source = item.lastProjectedSource || item.lastProjected || item.source;
		return viewMode === 'orbit' || Number(source && source.altitudeAppa) > 0;
	}
	return true;
}
const ZODIAC_LABELS_CN = ['白羊','金牛','双子','巨蟹','狮子','处女','天秤','天蝎','射手','摩羯','水瓶','双鱼'];
const ZODIAC_LABELS_EN = ['Aries','Taurus','Gemini','Cancer','Leo','Virgo','Libra','Scorpio','Sagittarius','Capricorn','Aquarius','Pisces'];
function zodiacInfoForLon(lon){
	const norm = ((Number(lon) % 360) + 360) % 360;
	const idx = Math.floor(norm / 30) % 12;
	return {
		zodiacSign: ZODIAC_LABELS_CN[idx],
		zodiacSignId: ZODIAC_LABELS_EN[idx],
		zodiacDegree: norm - idx * 30,
		sign: ZODIAC_LABELS_EN[idx],
		signlon: norm - idx * 30,
	};
}
function houseForLon(lon, houses){
	if(!houses || houses.length < 12) return null;
	const norm = ((Number(lon) % 360) + 360) % 360;
	for(let i = 0; i < 12; i++){
		const start = ((Number(houses[i].lon) % 360) + 360) % 360;
		const end = ((Number(houses[(i+1) % 12].lon) % 360) + 360) % 360;
		if(start <= end){
			if(norm >= start && norm < end) return i + 1;
		}else{
			if(norm >= start || norm < end) return i + 1;
		}
	}
	return null;
}
function starLimitForMag(magLimit){
	const m = Number(magLimit);
	if(!Number.isFinite(m) || m >= STAR_MAG_LIMIT_MAX){ return 9000; }
	if(m <= 4){ return 800; }
	if(m <= 4.5){ return 1300; }
	if(m <= 5){ return 2200; }
	if(m <= 5.5){ return 3800; }
	if(m <= 6){ return 6000; }
	return 9000;
}
function buildRequestParams(fields, time, extras){
	return {
		date: time.format('YYYY/MM/DD'),
		time: time.format('HH:mm:ss'),
		ad: time.ad,
		zone: time.zone,
		lat: fields.lat.value,
		lon: fields.lon.value,
		gpsLat: fields.gpsLat.value,
		gpsLon: fields.gpsLon.value,
		name: fields.name ? fields.name.value : null,
		pos: fields.pos ? fields.pos.value : null,
		hsys: fields.hsys ? fields.hsys.value : 1,
		// 天文馆=纯天文,与星盘/七政四余绝对独立:黄道模式/岁差/宿度制 一律强制纯天文值,不继承图表设置
		// (否则选恒星黄道或七政宿度制时,二十八宿会落到黄道线上)。仅借 hsys(宫位)+ 观测地/时间。
		zodiacal: 0, siderealAyanamsa: '',
		doubingSu28: 0,
		southchart: 0,
		starLimit: 9000,
		...(extras || {}),
	};
}
function createLine(host, name, points, color, alpha, parent, radius, projectable = false){
		if(!points || points.length < 2){
			return null;
		}
		const vectors = points.map((p)=>toSkyVector(p, radius || LINE_RADIUS));
		const line = host.BABYLON.MeshBuilder.CreateLines(name, { points: vectors, updatable: true }, host.scene);
		line.color = color;
		line.alpha = alpha === undefined ? 1 : alpha;
		line.parent = parent;
		line.isPickable = false;
		if(projectable){
			host.registerProjectableLine(line, points, radius || LINE_RADIUS);
		}
		return line;
	}
function createShortRadialLine(host, name, item, color, alpha, parent, outerRadius, innerRadius, projectable = false){
		if(!item){
			return null;
		}
		const p1 = toSkyVector(item, outerRadius);
		const p2 = toSkyVector(item, innerRadius);
		const line = host.BABYLON.MeshBuilder.CreateLines(name, { points: [p1, p2], updatable: true }, host.scene);
		line.color = color;
		line.alpha = alpha;
		line.parent = parent;
		line.isPickable = false;
		if(projectable){
			host.registerProjectableLine(line, [item], outerRadius, innerRadius);
		}
		return line;
	}
function createOverlayLines(host, overlays, observer){
		const normalizedObserver = observerFromData(observer);
		const group = host.makeGroup('overlay-layer');
		host.createLine('horizon', overlays.horizon && overlays.horizon.points, [0.48, 0.82, 0.96], 0.5, group, LINE_RADIUS);
		host.createLine('meridian', overlays.meridian && overlays.meridian.points, [0.48, 0.68, 0.88], 0.18, group, LINE_RADIUS - 2);
		host.createLine('equator', overlays.equator && overlays.equator.points, [0.42, 0.54, 0.92], 0.2, group, LINE_RADIUS - 4, true);
		host.createLine('ecliptic', overlays.ecliptic && overlays.ecliptic.points, [1.0, 0.7, 0.22], 0.82, group, LINE_RADIUS + 14, true);
		(overlays.houses || []).forEach((item)=>{
			host.createShortRadialLine(`house-${item.id}`, item, [0.48, 0.82, 0.68], 0.22, group, LINE_RADIUS + 20, LINE_RADIUS - 46, true);
		});
		host.createHouseLabels(overlays.houses || [], normalizedObserver, group);
		host.createZodiacSectors(overlays.zodiac || [], normalizedObserver);
	}
function createHouseLabels(host, houses, observer, parent){
		const list = (houses || []).filter((item)=>item && Number.isFinite(Number(item.lon)));
		if(list.length < 2){
			return;
		}
		const radius = LINE_RADIUS - 12;
		const jd = observer && observer.jd ? observer.jd : 2451545;
		list.forEach((item, idx)=>{
			const next = list[(idx + 1) % list.length];
			if(!next || !Number.isFinite(Number(next.lon))){
				return;
			}
			const label = houseDisplayName(item, idx);
			const labelLon = circularMidpoint(item.lon, next.lon);
			const eq = eclipticToEquatorial(labelLon, 0, jd) || { ra: labelLon, decl: 0 };
			const source = {
				id: `house-label-${idx + 1}`,
				name: label,
				lon: labelLon,
				lat: 0,
				ra: eq.ra,
				decl: eq.decl,
			};
			const projected = projectedEquatorialItem(source, jd, observer || { lat: 0, lon: 0 });
			const text = host.createTextPlane(label, 48, '#d7ffe4', 'rgba(0,0,0,0)');
			text.name = `house-label-${idx + 1}`;
			text.position = toSkyVector(projected, radius);
			text.parent = parent;
			text.billboardMode = host.BABYLON.Mesh.BILLBOARDMODE_ALL;
			text.metadata = { labelKind: 'houseSector' };
			text.setEnabled(host.viewMode === 'orbit' || Number(projected && projected.altitudeAppa) > 0);
			host.registerProjectableMesh(text, source, radius, {
				visibilityMode: 'sourceAbove',
				lastProjectedSource: projected,
			});
		});
	}
function createZodiacSectors(host, zodiacItems, observer){
		if(!zodiacItems || !zodiacItems.length){
			return;
		}
		const group = host.makeGroup('zodiac-sector-layer');
		const labelRadius = LINE_RADIUS + 30;
		zodiacItems.forEach((item, idx)=>{
			const points = item && item.points ? item.points : [];
			if(points.length < 2){
				return;
			}
			const label = item.label || `星座${idx + 1}`;
			const anchor = preferredVisiblePoint(points) || points[Math.floor(points.length / 2)];
			const anchorLon = Number(anchor && anchor.lon);
			const labelLon = Number.isFinite(anchorLon)
				? anchorLon
				: (Number.isFinite(Number(item.startLon)) && Number.isFinite(Number(item.endLon))
					? circularMidpoint(item.startLon, item.endLon)
					: 0);
			const labelLat = 2.2;
			const jd = observer && observer.jd ? observer.jd : 2451545;
			const eq = eclipticToEquatorial(labelLon, labelLat, jd) || { ra: labelLon, decl: 0 };
			const labelSource = {
				lon: labelLon,
				lat: labelLat,
				ra: eq.ra,
				decl: eq.decl,
				name: `${label}座`,
			};
			const text = host.createTextPlane(`${label}座`, 52, '#ffe9a8', 'rgba(0,0,0,0)');
			text.position = toSkyVector(projectedEquatorialItem(labelSource, jd, observer || { lat: 0, lon: 0 }), labelRadius);
			text.parent = group;
			text.billboardMode = host.BABYLON.Mesh.BILLBOARDMODE_ALL;
			text.metadata = { labelKind: 'zodiacSector' };
			host.registerProjectableMesh(text, labelSource, labelRadius);
		});
	}
function createSu28Sectors(host, items, observer){
		const normalizedObserver = observerFromData(observer);
		// The 28 宿 are EQUATORIAL (赤道宿度): the mansions are placed by their distance-stars'
		// right ascension, NOT the ecliptic. Order/split by ra. Sectors come from the 28
		// distance-STARS only — the su28 list also carries planet markers via fillPlanetSu28,
		// which must not split the intervals (now that A2 re-projects them they'd be visible).
		const sectorStars = (items || [])
			.filter((item)=>item && item.type === 'Fixed Star' && Number.isFinite(Number(item.ra)))
			.slice()
			.sort((a, b)=>Number(a.ra) - Number(b.ra));
		if(sectorStars.length < 2){
			return;
		}
		const group = host.makeGroup('su28-sector-layer');
		const sectorRadius = BODY_RADIUS - 22;
		const labelRadius = BODY_RADIUS - 2;
		sectorStars.forEach((item, idx)=>{
			const next = sectorStars[(idx + 1) % sectorStars.length];
			const startRa = normalizeDegrees(item.ra);
			const endRa = normalizeDegrees(next.ra);
			const midRa = circularMidpoint(startRa, endRa);
			const midDecl = clamp((Number(item.decl) + Number(next.decl)) / 2, -72, 78);
			const sectorLabel = su28DisplayName(item);
			const color = SU28_PALACE_COLORS[Math.floor(idx / 7) % SU28_PALACE_COLORS.length];
			const segmentVisible = host.showBelowHorizon() || allAboveHorizon([item, next]);
			const segment = host.createLine(
				`su28-sector-${item.id || item.name || idx}`,
				[item, next],
				color,
				0.7,
				group,
				sectorRadius,
				true,
			);
			if(segment){
				segment.metadata = { layerKind: 'su28Sector', label: `${sectorLabel}区间` };
				segment.setEnabled(segmentVisible);
				const registered = host.projectableLines.find((lineItem)=>lineItem.mesh === segment);
				if(registered){
					registered.visibilityMode = 'allAbove';
					registered.lastProjectedSources = [item, next];
				}
			}
			const labelSource = {
				ra: midRa,
				decl: midDecl,
				name: `${sectorLabel}区间`,
				altitudeAppa: 0,
				azimuth: 0,
			};
			const label = host.createTextPlane(`${sectorLabel}区间`, 26, '#dceeff', 'rgba(0,0,0,0)');
			label.position = toSkyVector(projectedEquatorialItem(labelSource, normalizedObserver && normalizedObserver.jd ? normalizedObserver.jd : 2451545, normalizedObserver), labelRadius);
			label.parent = group;
			label.billboardMode = host.BABYLON.Mesh.BILLBOARDMODE_ALL;
			label.metadata = { labelKind: 'su28Sector' };
			label.setEnabled(segmentVisible);
			host.registerProjectableMesh(label, labelSource, labelRadius, {
				visibilityMode: 'allAbove',
				visibilitySources: [item, next],
				lastProjectedSources: [item, next],
			});
		});
	}
function createTraditionalLayer(host, kind, items, color, diameter){
		const group = host.makeGroup(`${kind}-layer`);
		items.forEach((raw)=>{
			// [Q-371/T-350] 二十八宿星点按传统距星真实位置画(后端 trueStar:胃=35 Ari / 鬼=θ Cnc,当日历元 + 地平坐标);
			// 宿界/宿区间仍按 item.ra(REAL 口径含经验赤经修正)——两者此前同用修正后坐标,星点不落在任何真实星位上。
			const ts = kind === 'su28' && raw && raw.trueStar && Number.isFinite(Number(raw.trueStar.ra)) ? raw.trueStar : null;
			const item = ts ? { ...raw, ra: ts.ra, decl: ts.decl, azimuth: ts.azimuth, altitudeTrue: ts.altitudeTrue, altitudeAppa: ts.altitudeAppa, distanceStar: ts.name } : raw;
			const mesh = host.BABYLON.MeshBuilder.CreateSphere(`${kind}-${item.id || item.name}`, { diameter: diameter || 5, segments: 8 }, host.scene);
			mesh.position = toSkyVector(item, BODY_RADIUS - 28);
			mesh.material = host.material(`${kind}-mat-${item.id || item.name}`, color, 0.9);
			mesh.parent = group;
			mesh.metadata = { body: { ...item, displayName: item.name || item.id, layer: kind } };
			host.pickMeshes.push(mesh);
			host.registerProjectableMesh(mesh, item, BODY_RADIUS - 28);
			if(item.id){ host.bodyMeshes[item.id] = mesh; }
			if(item.name){ host.bodyMeshes[item.name] = mesh; }
		});
		if(kind === 'beidou' && items.length > 1){
			host.createLine('beidou-line', items, color, 0.72, group, BODY_RADIUS - 28, true);
		}
	}
function magVisible(host, mag){
		if(host.magLimit >= STAR_MAG_LIMIT_MAX){ return true; }
		return Number(mag) <= host.magLimit;
	}
function layerAllowsMesh(host, mesh){
		if(!mesh){
			return true;
		}
		const name = mesh.name || '';
		const parentName = mesh.parent && mesh.parent.name ? mesh.parent.name : '';
		if(parentName.indexOf('overlay-layer') === 0){
			if(name.indexOf('horizon') >= 0 || name.indexOf('meridian') >= 0){ return !!host.layers.horizon; }
			if(name.indexOf('equator') >= 0){ return !!host.layers.equator; }
			if(name.indexOf('ecliptic') >= 0){ return !!host.layers.ecliptic; }
			if(name.indexOf('house') >= 0){ return !!host.layers.houses; }
		}
		if(parentName.indexOf('su28-sector-layer') === 0){
			return !!host.layers.su28Sectors;
		}
		if(parentName.indexOf('zodiac-sector-layer') === 0){
			return !!host.layers.zodiacSectors;
		}
		const md = mesh.metadata || {};
		if(md.gridKey){
			if(md.labelKind === 'gridCoord'){ return !!host.layers[md.gridKey] && !!host.layers.coordLabels; }
			return !!host.layers[md.gridKey];
		}
		if(parentName.indexOf('scale-equator-layer') === 0){ return !!host.layers.raHourScale; }
		if(parentName.indexOf('scale-ecliptic-layer') === 0){ return !!host.layers.eclipticDegreeScale; }
		if(parentName.indexOf('scale-horizon-layer') === 0){ return !!host.layers.azimuthScale; }
		if(parentName.indexOf('scale-meridian-layer') === 0){ return !!host.layers.altitudeScale; }
		if(parentName.indexOf('galactic-layer') === 0){ return !!host.layers.galacticEquator; }
		if(parentName.indexOf('milkyway-layer') === 0){ return !!host.layers.milkyWay; }
		if(parentName.indexOf('precession-layer') === 0){ return !!host.layers.precessionCircle; }
		if(parentName.indexOf('analemma-layer') === 0){ return !!host.layers.analemma; }
		if(parentName.indexOf('sanyuan-layer') === 0){ return !!host.layers.threeEnclosures; }
		if(parentName.indexOf('constellation-line-layer') === 0){ return !!host.layers.constellationLines; }
		if(parentName.indexOf('constellation-bound-layer') === 0){ return !!host.layers.constellationBounds; }
		if(parentName.indexOf('starname-layer') === 0){ return !!host.layers.starNames; }
		if(parentName.indexOf('asterism-xingguan-layer') === 0){ return !!host.layers.xingguan; }
		if(parentName.indexOf('asterism-trails-layer') === 0){ return !!host.layers.planetTrails; }
		if(parentName.indexOf('pole-layer') === 0){
			const tag = md.poleId || name || '';
			if(tag.indexOf('ecliptic-pole') >= 0){ return !!host.layers.eclipticPoles; }
			if(tag.indexOf('galactic-pole') >= 0){ return !!host.layers.galacticPoles; }
			return !!host.layers.celestialPoles;
		}
		return true;
	}
import { eclipticToEquatorial, projectedEquatorialItem } from "./planetariumProjection.js";
const PLANETARIUM_LAYER_BLOCKS = ["SKY_RADIUS","BODY_RADIUS","STAR_RADIUS","LINE_RADIUS","OBSERVER_EYE_HEIGHT","GROUND_MIN_FOV","GROUND_MAX_FOV","ORBIT_MIN_RADIUS","ORBIT_MAX_RADIUS","STAR_MAG_LIMIT_MIN","STAR_MAG_LIMIT_MAX","BODY_LABELS","BODY_ENGLISH_LABELS","DEFAULT_LAYERS","LAYER_GROUPS","PROFESSIONAL_LAYERS","SU28_PALACE_COLORS","SU28_SEQUENCE","su28SequenceIndex","ASTERISM_GROUP_COLORS","ASTERISM_SYMBOL_COLORS","ASTERISM_DEFAULT_COLOR","asterismColor","degToRad","normalizeAzimuth","clamp","toSkyVector","normalizeDegrees","radToDeg","parseGeoDegree","observerFromData","angularDistance","circularMidpoint","su28DisplayName","houseDisplayName","preferredVisiblePoint","allAboveHorizon","shouldShowModeBoundItem","ZODIAC_LABELS_CN","ZODIAC_LABELS_EN","zodiacInfoForLon","houseForLon","starLimitForMag","buildRequestParams","createLine","createShortRadialLine","createOverlayLines","createHouseLabels","createZodiacSectors","createSu28Sectors","createTraditionalLayer","magVisible","layerAllowsMesh"];
export {
	SKY_RADIUS,
	BODY_RADIUS,
	STAR_RADIUS,
	LINE_RADIUS,
	OBSERVER_EYE_HEIGHT,
	GROUND_MIN_FOV,
	GROUND_MAX_FOV,
	ORBIT_MIN_RADIUS,
	ORBIT_MAX_RADIUS,
	STAR_MAG_LIMIT_MIN,
	STAR_MAG_LIMIT_MAX,
	BODY_LABELS,
	BODY_ENGLISH_LABELS,
	DEFAULT_LAYERS,
	LAYER_GROUPS,
	PROFESSIONAL_LAYERS,
	SU28_PALACE_COLORS,
	SU28_SEQUENCE,
	su28SequenceIndex,
	ASTERISM_GROUP_COLORS,
	ASTERISM_SYMBOL_COLORS,
	ASTERISM_DEFAULT_COLOR,
	asterismColor,
	degToRad,
	normalizeAzimuth,
	clamp,
	toSkyVector,
	normalizeDegrees,
	radToDeg,
	parseGeoDegree,
	observerFromData,
	angularDistance,
	circularMidpoint,
	su28DisplayName,
	houseDisplayName,
	preferredVisiblePoint,
	allAboveHorizon,
	shouldShowModeBoundItem,
	ZODIAC_LABELS_CN,
	ZODIAC_LABELS_EN,
	zodiacInfoForLon,
	houseForLon,
	starLimitForMag,
	buildRequestParams,
	createLine,
	createShortRadialLine,
	createOverlayLines,
	createHouseLabels,
	createZodiacSectors,
	createSu28Sectors,
	createTraditionalLayer,
	magVisible,
	layerAllowsMesh,
	PLANETARIUM_LAYER_BLOCKS,
};
