// @ts-nocheck
// Installed Starque 3.13 primaryDirectionSync; constants split into ./primaryMountDirectionSyncData.
import { randomStr } from './helperShim';
import {
	PD_SYNC_REV,
	DEFAULT_PD_METHOD,
	DEFAULT_PD_PROJECTION,
	DEFAULT_PD_FRAME,
	DEFAULT_PD_FRAMEWORK,
	DEFAULT_PD_TIME_KEY,
	DEFAULT_PD_TYPE,
	SUPPORTED_PD_TYPES,
	SUPPORTED_PD_PROJECTIONS,
	PD_PROJECTION_LABELS,
	PD_EXTRA_SETTING_SPECS,
	PD_EXTRA_SETTING_KEYS,
	PD_CHART_DATE_SETTING_KEYS,
	PD_GEOMETRY_APPLIES,
	PD_STAR_ID_HEADS,
	PD_EXTENSION_PROMISSOR_HEADS,
	PD_METHOD_LABELS,
	PD_TIME_KEY_LABELS,
	PD_METHOD_TO_PAIR,
	VALID_DIRECTION_SUB_TABS,
} from './primaryMountDirectionSyncData';

export * from './primaryMountDirectionSyncData';

export function normalizePdType(value) {
	const num = Number(value);
	return SUPPORTED_PD_TYPES.indexOf(num) >= 0 ? num : DEFAULT_PD_TYPE;
}

export function pdExtensionLabels(values, options) {
	const list = Array.isArray(values) ? values : [];
	return list.map((v) => {
		const hit = options.find((o) => o.value === v);
		return hit ? hit.label : `${v}`;
	});
}

function normalizePdExtraValue(spec, raw) {
	if (raw === undefined || raw === null || raw === '') return spec.default;
	if (spec.type === 'switch') {
		if (raw === false || raw === 0 || raw === '0' || raw === 'false') return 0;
		return (raw === true || raw === 1 || raw === '1' || raw === 'true') ? 1 : spec.default;
	}
	const hit = spec.options.find((o) => o.value === raw || `${o.value}` === `${raw}`);
	return hit ? hit.value : spec.default;
}

export function pickPdExtraSettings(...sources) {
	const out = {};
	PD_EXTRA_SETTING_SPECS.forEach((spec) => {
		let raw;
		for (let i = 0; i < sources.length; i++) {
			const src = sources[i];
			if (src && src[spec.key] !== undefined && src[spec.key] !== null) {
				raw = src[spec.key];
				break;
			}
		}
		out[spec.key] = normalizePdExtraValue(spec, raw);
	});
	return out;
}

export function pdExtraSettingsDefaults() {
	return pickPdExtraSettings();
}

export function pdExtraRequestParams(values) {
	const v = pickPdExtraSettings(values);
	const out = {};
	PD_EXTRA_SETTING_SPECS.forEach((spec) => {
		if (v[spec.key] !== spec.default) out[spec.key] = v[spec.key];
	});
	return out;
}

export function pdChartDateRequestParams(...sources) {
	const all = pdExtraRequestParams(pickPdExtraSettings(...sources));
	const out = {};
	PD_CHART_DATE_SETTING_KEYS.forEach((k) => {
		if (all[k] !== undefined) out[k] = all[k];
	});
	return out;
}

export function pdExtraSettingsKey(values) {
	const v = pickPdExtraSettings(values);
	return PD_EXTRA_SETTING_KEYS.map((k) => v[k]).join('.');
}

export function pdExtraSettingValueLabel(spec, value) {
	if (spec.type === 'switch') return value ? '是' : '否';
	const opt = spec.options.find((o) => o.value === value);
	return opt ? opt.label : `${value}`;
}

export function pdExtraSettingLines(values) {
	const v = pickPdExtraSettings(values);
	return PD_EXTRA_SETTING_SPECS.filter((spec) => !spec.inProjection)
		.map((spec) => `${spec.label}：${pdExtraSettingValueLabel(spec, v[spec.key])}`);
}

export function pdGeometryApplies({ pdtype, pdProjection, pdFrame, pdParallel } = {}) {
	const t = normalizePdType(pdtype);
	const proj = pdProjection || DEFAULT_PD_PROJECTION;
	const frame = pdFrame || DEFAULT_PD_FRAME;
	return PD_GEOMETRY_APPLIES.some(([at, ap, af, needPar]) => at === t && ap === proj
		&& (af === '*' || af === frame) && (!needPar || !!Number(pdParallel)));
}

const PD_GEOMETRY_SPEC = PD_EXTRA_SETTING_SPECS.find((s) => s.key === 'pdGeometry');

export function pdProjectionChoiceOptions(ctx) {
	const out = [];
	SUPPORTED_PD_PROJECTIONS.forEach((proj) => {
		const label = PD_PROJECTION_LABELS[proj] || proj;
		if (pdGeometryApplies({ ...ctx, pdProjection: proj })) {
			PD_GEOMETRY_SPEC.options.forEach((o) => out.push({ value: `${proj}|${o.value}`, label: `${label}（${o.label}）` }));
		} else {
			out.push({ value: proj, label });
		}
	});
	return out;
}

export function pdProjectionChoiceValue(ctx, geometry) {
	const proj = SUPPORTED_PD_PROJECTIONS.indexOf(ctx.pdProjection) >= 0 ? ctx.pdProjection : DEFAULT_PD_PROJECTION;
	if (!pdGeometryApplies({ ...ctx, pdProjection: proj })) return proj;
	return `${proj}|${pickPdExtraSettings({ pdGeometry: geometry }).pdGeometry}`;
}

export function parsePdProjectionChoice(value) {
	const [proj, geo] = `${value || ''}`.split('|');
	return {
		pdProjection: SUPPORTED_PD_PROJECTIONS.indexOf(proj) >= 0 ? proj : DEFAULT_PD_PROJECTION,
		pdGeometry: pickPdExtraSettings({ pdGeometry: geo }).pdGeometry,
	};
}

export function pdProjectionLabelWithGeometry(ctx, geometry) {
	const proj = ctx.pdProjection;
	const label = PD_PROJECTION_LABELS[proj] || proj || '';
	if (!label || !pdGeometryApplies(ctx)) return label;
	const geo = pickPdExtraSettings({ pdGeometry: geometry }).pdGeometry;
	return `${label}（${PD_GEOMETRY_SPEC.options.find((o) => o.value === geo).label}）`;
}

export function isPdExtensionPromissorId(id) {
	return PD_EXTENSION_PROMISSOR_HEADS.indexOf(`${id || ''}`.split('_')[0]) >= 0;
}

export function parsePdStarPointId(id) {
	const parts = `${id || ''}`.split('_');
	const head = PD_STAR_ID_HEADS[parts[0]];
	if (!head || parts.length < 3) return null;
	const deg = Number(parts[parts.length - 1]);
	return { head, name: parts.slice(1, parts.length - 1).join('_'), deg: Number.isFinite(deg) ? deg : 0 };
}

export function pdStarPointText(id, nameOf) {
	const sp = parsePdStarPointId(id);
	if (!sp) return null;
	const nm = `恒星 ${(nameOf && nameOf(sp.name)) || sp.name}`;
	if (sp.head === 'D') return `${nm}的${sp.deg}度右相位处`;
	if (sp.head === 'S') return `${nm}的${sp.deg}度左相位处`;
	return sp.deg ? `${nm}的${sp.deg}度相位处` : nm;
}

export function pdStarPointShort(id, nameOf) {
	const sp = parsePdStarPointId(id);
	if (!sp) return null;
	const nm = `★${(nameOf && nameOf(sp.name)) || sp.name}`;
	if (sp.head === 'D') return `${nm}右${sp.deg}°`;
	if (sp.head === 'S') return `${nm}左${sp.deg}°`;
	return sp.deg ? `${nm}${sp.deg}°` : nm;
}

export function pdDisplayMethod(pdMethod, pdProjection) {
	if (`${pdProjection || ''}` === 'horosa_legacy') return 'horosa_legacy';
	return pdMethod ? `${pdMethod}` : 'core_alchabitius';
}

const PD_MUNDO_DEDICATED_PROJECTIONS = ['placidus', 'regiomontanus', 'campanus', 'topocentric', 'morinus', 'horizontal', 'koch'];
const PD_MUNDO_DEDICATED_PTOLEMY_FRAMES = ['alcabitius', 'meridian', 'equal_hour_circle'];
const PD_FIELD_PLANE_DEDICATED_PROJECTIONS = ['ptolemy', 'placidus', 'regiomontanus', 'campanus', 'morinus', 'in_zodiaco_abs', 'in_zodiaco_lon'];

const PD_LEGACY_INERT_KEYS = ['pdTradConverse', 'pdIgnoreSigLat', 'pdIgnorePromLat', 'pdLunarParallax', 'pdTruePosition',
	'pdPromAspectLat', 'pdSolarArcRegressive', 'pdAntiscia', 'pdTerms', 'pdParallel', 'pdDirect', 'pdConverse'];
const PD_LEGACY_REASON = 'Horosa原方法是本程序沿革保留的旧内核,黄道制下不读这一项;换其余弧算法才起作用';
const PD_MUNDO_AXIS_KERNELS = ['ptolemy', 'placidus', 'regiomontanus', 'campanus', 'morinus', 'horizontal', 'koch'];
const PD_SOLAR_RA_TIME_KEYS = ['TrueSolarArc', 'TrueSolarArcMean', 'VanDam'];
const PD_ECLIPTIC_POINT_PROJECTIONS = ['zodiacal', 'ra_direct'];

export function pdSettingInertReason(key, ctx) {
	const c = ctx || {};
	const t = normalizePdType(c.pdtype);
	const proj = c.projection || DEFAULT_PD_PROJECTION;
	const v = pickPdExtraSettings(c.values || {});
	if (t === 0 && proj === 'horosa_legacy' && PD_LEGACY_INERT_KEYS.indexOf(key) >= 0) {
		return PD_LEGACY_REASON;
	}
	switch (key) {
		case 'pdTradConverse':
			if (t === 4) return 'Field Plane 的相位点本就是迫星在动,传统 / 新式逆向是同一条弧';
			if (t === 0 && proj === 'in_zodiaco_abs') return 'Edmund Jones 的弧不分方向,逆向写法不影响结果';
			return '';
		case 'pdDirect':
		case 'pdConverse':
			if (t === 0 && proj === 'in_zodiaco_abs') return 'Edmund Jones 的弧不分方向,顺 / 逆勾选对它不起作用';
			return '';
		case 'pdIgnoreSigLat':
			if (proj === 'morinus' || (proj === 'in_zodiaco_lon' && t !== 1) || (t === 0 && PD_ECLIPTIC_POINT_PROJECTIONS.indexOf(proj) >= 0)) {
				return '该弧算法按应星的黄道度数取点(黄纬恒为 0),忽略与否结果相同';
			}
			return '';
		case 'pdIgnorePromLat':
			if (t === 0 && (PD_ECLIPTIC_POINT_PROJECTIONS.indexOf(proj) >= 0 || proj === 'in_zodiaco_lon')) {
				return '该弧算法把迫星点投到黄道上(黄纬恒为 0),忽略与否结果相同';
			}
			if (t === 0 && !v.pdPromAspectLat) return '黄道制下「相位点黄纬」为「在黄道上」时迫星相位点本就不带黄纬;改选其余黄纬档后此项才起作用';
			if (t === 4 && proj === 'in_zodiaco_lon') return 'Along Ecliptic 只用黄经,不带黄纬';
			if (t === 4 && `${c.geometry || ''}` === 'classic') return 'Field Plane「（经典）」口径下此项不起作用(相位点照借黄纬)';
			return '';
		case 'pdPromAspectLat':
			if (t !== 0 && !(t === 4 && proj === 'in_zodiaco_lon')) return '世俗制与 Field Plane 用天体真位置,不受此项影响';
			if (PD_ECLIPTIC_POINT_PROJECTIONS.indexOf(proj) >= 0) return '该弧算法把所有点投到黄道上(黄纬恒为 0),此项不起作用';
			return '';
		case 'pdSolarArcRegressive':
			if (PD_SOLAR_RA_TIME_KEYS.indexOf(`${c.timeKey || ''}`) < 0) return '只对度数Key「真太阳弧 / Van Dam」起作用';
			return '';
		case 'pdRaptParallel':
			if (t !== 1) return '急动平行是严格世界主限技法:先把「方向」切到 In Mundo';
			return '';
		default:
			return '';
	}
}

export function pdExtensionOptionInertReason(group, value, ctx) {
	const c = ctx || {};
	const t = normalizePdType(c.pdtype);
	const proj = c.projection || DEFAULT_PD_PROJECTION;
	if (t === 0 && proj === 'horosa_legacy') return PD_LEGACY_REASON;
	if (group === 'pdSignificators' && (value === 'Desc' || value === 'IC')) {
		if (t === 1 && PD_MUNDO_AXIS_KERNELS.indexOf(proj) >= 0) return '这一世俗核的表里本就列四轴应星(上升 / 天顶 / 下降 / 天底),再勾只是重复';
		if (t === 4 && proj !== 'in_zodiaco_lon') return 'Field Plane 的表里本就列四轴应星(上升 / 天顶 / 下降 / 天底),再勾只是重复';
	}
	return '';
}

export function pdTypeBaselineNote(pdtype, projection, frame) {
	const t = normalizePdType(pdtype);
	const proj = projection || DEFAULT_PD_PROJECTION;
	const fr = frame || DEFAULT_PD_FRAME;
	if (t === 1) {
		const dedicated = PD_MUNDO_DEDICATED_PROJECTIONS.indexOf(proj) >= 0
			|| (proj === 'ptolemy' && PD_MUNDO_DEDICATED_PTOLEMY_FRAMES.indexOf(fr) >= 0);
		return dedicated ? '' : '（世界主限下走核内基线）';
	}
	if (t === 4) {
		return PD_FIELD_PLANE_DEDICATED_PROJECTIONS.indexOf(proj) >= 0 ? '' : '（Field Plane 下走核内基线）';
	}
	return '';
}

export function pdPairOfMethod(method) {
	return PD_METHOD_TO_PAIR[method] || [DEFAULT_PD_PROJECTION, DEFAULT_PD_FRAME];
}

export function pdMethodOfPair(projection, frame) {
	const p = projection || DEFAULT_PD_PROJECTION;
	const f = frame || DEFAULT_PD_FRAME;
	const hit = Object.keys(PD_METHOD_TO_PAIR).find((k) => {
		const pair = PD_METHOD_TO_PAIR[k];
		return pair[0] === p && (pair[1] === f || (pair[1] === null && f === DEFAULT_PD_FRAME));
	});
	return hit || null;
}

export function pdPairParamsFor(method, explicitProjection, explicitFrame) {
	const proj = explicitProjection || DEFAULT_PD_PROJECTION;
	const frame = explicitFrame || DEFAULT_PD_FRAME;
	const m = method || '';
	if (!m || pdMethodOfPair(proj, frame) === m) return { pdProjection: proj, pdFrame: frame };
	const pair = pdPairOfMethod(m);
	if (!pair || !pair[0]) return { pdProjection: proj, pdFrame: frame };
	return { pdProjection: pair[0], pdFrame: pair[1] || frame };
}

export function getPdMethodLabel(value) {
	if (value && PD_METHOD_LABELS[value]) return PD_METHOD_LABELS[value];
	return PD_METHOD_LABELS[DEFAULT_PD_METHOD];
}

export function getPdTimeKeyLabel(value) {
	if (value && PD_TIME_KEY_LABELS[value]) return PD_TIME_KEY_LABELS[value];
	return PD_TIME_KEY_LABELS[DEFAULT_PD_TIME_KEY];
}

export function normalizePrimaryDirectionSubTabKey(key) {
	return VALID_DIRECTION_SUB_TABS.has(key) ? key : 'primarydirect';
}

export function mergePrimaryDirectionChartObj(chartObj, options = {}) {
	const {
		pdRows, showPdBounds, pdMethod, pdTimeKey, pdtype, pdDirect, pdConverse, pdAntiscia, pdTerms,
		pdProjection, pdFrame, pdFramework, pdParallel, pdRaptParallel, pdTimeKeyCustom,
		pdSignificators, pdPromissorTypes, pdExtra, termsVariant, name, pos, chartId,
	} = options;
	const nextChartId = chartId === undefined ? randomStr(8) : chartId;
	return {
		...(chartObj || {}),
		params: {
			...((chartObj && chartObj.params) || {}),
			...(name !== undefined ? { name } : {}),
			...(pos !== undefined ? { pos } : {}),
			showPdBounds: showPdBounds === 0 ? 0 : 1,
			pdtype: normalizePdType(pdtype),
			pdDirect: pdDirect === 0 ? 0 : 1,
			pdConverse: pdConverse === 0 ? 0 : 1,
			pdAntiscia: pdAntiscia ? 1 : 0,
			pdTerms: pdTerms ? 1 : 0,
			pdMethod: pdMethod || DEFAULT_PD_METHOD,
			pdProjection: pdProjection || DEFAULT_PD_PROJECTION,
			pdFrame: pdFrame || DEFAULT_PD_FRAME,
			pdFramework: pdFramework || DEFAULT_PD_FRAMEWORK,
			pdParallel: pdParallel ? 1 : 0,
			pdRaptParallel: pdRaptParallel ? 1 : 0,
			termsVariant: (() => { const n = Number(termsVariant); return (Number.isFinite(n) && n >= 0 && n <= 4) ? n : 0; })(),
			...(pdTimeKeyCustom !== undefined ? { pdTimeKeyCustom } : {}),
			...(Array.isArray(pdSignificators) ? { pdSignificators } : {}),
			...(Array.isArray(pdPromissorTypes) ? { pdPromissorTypes } : {}),
			...(pdExtra ? pickPdExtraSettings(pdExtra) : {}),
			pdTimeKey: pdTimeKey || DEFAULT_PD_TIME_KEY,
			pdSyncRev: PD_SYNC_REV,
		},
		predictives: {
			...((chartObj && chartObj.predictives) || {}),
			primaryDirection: Array.isArray(pdRows) ? pdRows : [],
		},
		...(nextChartId ? { chartId: nextChartId } : {}),
	};
}
