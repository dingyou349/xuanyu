// @ts-nocheck
/**
 * 星阙原版 `components/direction/AstroDirectMain.js` —— 主限法 AI 快照生成器。
 * 辅助函数拆至 ./primaryDirectSnapshotHelpers，保持导出与逐字行为完全一致。
 */
import { buildCurrentMomentLines, buildMethodNoteLines } from './astroAiSnapshot';
import { pdSolarArcRegressiveApplies, PD_FRAME_LABELS, PD_FRAMEWORK_LABELS } from './primaryDirectionSync';
import { projectionChoiceLabel } from '../../../direction/pdProjectionChoices';
import {
	splitDegree,
	degreeText,
	primaryDirectionMethodText,
	primaryDirectionTimeKeyText,
	directionObjText,
	isBoundDirectionRow,
	isCoreUnsupportedDirectionRow,
	appendBirthAndChartInfo,
} from './primaryDirectSnapshotHelpers';

export { splitDegree };

function readPdSphereStamp(_params: unknown) {
	return null;
}

const safeHelperLines = (fn, ...args) => (typeof fn === 'function' ? fn(...args) : []);

export function buildPrimaryDirectSnapshotText(chartObj) {
	const lines = [];
	const obj = chartObj || {};
	const allPds = obj.predictives && Array.isArray(obj.predictives.primaryDirection) ? obj.predictives.primaryDirection : [];
	const showPdBounds = !(obj.params && (obj.params.showPdBounds === 0 || obj.params.showPdBounds === false));
	const pdMethod = obj.params?.pdProjection === 'horosa_legacy' ? 'horosa_legacy' : (obj.params?.pdMethod || 'core_alchabitius');
	const pdTimeKey = obj.params && obj.params.pdTimeKey ? obj.params.pdTimeKey : 'Ptolemy';
	const degreeLabel = pdMethod === 'horosa_legacy' ? '赤经' : 'Arc';

	const extParams = obj.params || {};
	const extSigKeys = Array.isArray(extParams.pdSignificators) ? extParams.pdSignificators : [];
	const isExtensionDirectionRow = (pd) => {
		const prom = `${(pd && pd[1]) || ''}`;
		if (/^(HC|FS|FSD|FSS|LT|PD|PC|MP|RP)_/.test(prom)) return true;
		if (!extSigKeys.length) return false;
		const sigBase = `${(pd && pd[2]) || ''}`.split('_')[1] || '';
		if (extSigKeys.indexOf('Desc') >= 0 && sigBase === 'Desc') return true;
		if (extSigKeys.indexOf('IC') >= 0 && sigBase === 'IC') return true;
		if (extSigKeys.indexOf('Syzygy') >= 0 && sigBase === 'Syzygy') return true;
		if (extSigKeys.indexOf('Spirit') >= 0 && sigBase === 'Spirit') return true;
		if (extSigKeys.indexOf('Cusps') >= 0 && /^Cusp\d+$/.test(sigBase)) return true;
		if ((extSigKeys.indexOf('Stars') >= 0 || extSigKeys.indexOf('Lots') >= 0)
			&& sigBase && !/^(Sun|Moon|Mercury|Venus|Mars|Jupiter|Saturn|Uranus|Neptune|Pluto)$/.test(sigBase)) {
			return true;
		}
		return false;
	};
	const pds = allPds.filter((pd) => {
		if (pdMethod === 'core_alchabitius' && isCoreUnsupportedDirectionRow(pd) && !isExtensionDirectionRow(pd)) {
			return false;
		}
		if (!showPdBounds && pdMethod === 'core_alchabitius' && isBoundDirectionRow(pd)) {
			return false;
		}
		return true;
	});

	appendBirthAndChartInfo(lines, obj);

	const pdParams = obj.params || {};
	const pdTypeText = Number(pdParams.pdtype) === 4 ? '场平面（Field Plane）' : Number(pdParams.pdtype) === 1 ? '世俗（In Mundo）' : '黄道（In Zodiaco）';
	const wantDirect = pdParams.pdDirect === 0 ? false : true;
	const wantConverse = !!pdParams.pdConverse;
	let pdDirText = '顺向 Direct';
	if (wantDirect && wantConverse) {
		pdDirText = '顺向 Direct + 逆向 Converse';
	} else if (wantConverse) {
		pdDirText = '逆向 Converse';
	}
	lines.push('');
	lines.push('[主限法设置]');
	lines.push(`推运方法：${primaryDirectionMethodText(pdMethod)}`);
	lines.push(`度数换算：${primaryDirectionTimeKeyText(pdTimeKey)}`);
	lines.push(`方向类型：${pdTypeText}`);
	lines.push(`向运方向：${pdDirText}`);
	lines.push(`映点迫星：${pdParams.pdAntiscia ? '是' : '否'}`);
	lines.push(`界迫星：${pdParams.pdTerms ? '是' : '否'}`);

	const projection = pdParams.pdProjection || 'ptolemy';
	let projLabel = projectionChoiceLabel(projection, pdParams.pdGeometry === 'classic' ? 'classic' : 'improved', {
		pdtype: Number(pdParams.pdtype) || 0,
		pdFrame: pdParams.pdFrame || 'alcabitius',
		pdParallel: pdParams.pdParallel === true || pdParams.pdParallel === 'true' || Number(pdParams.pdParallel) === 1,
	});
	const PROJ_WITH_MUNDO = ['placidus', 'regiomontanus', 'campanus', 'topocentric'];
	const dedicatedFrame = (pdParams.pdProjection || 'ptolemy') === 'ptolemy'
		&& ['alcabitius', 'meridian', 'equal_hour_circle', 'porphyry', 'equal'].includes(pdParams.pdFrame || 'alcabitius');
	if (Number(pdParams.pdtype) === 1 && PROJ_WITH_MUNDO.indexOf(pdParams.pdProjection) < 0 && !dedicatedFrame) {
		projLabel += '（世界主限下走核内基线）';
	}
	if (Number(pdParams.pdtype) === 4 && !['ptolemy', 'placidus', 'regiomontanus', 'campanus', 'morinus', 'in_zodiaco_abs', 'in_zodiaco_lon'].includes(pdParams.pdProjection)) {
		projLabel += '（Field Plane 下走核内基线）';
	}
	const frameLabel = PD_FRAME_LABELS[pdParams.pdFrame] || pdParams.pdFrame || 'Alcabitius';
	const fwLabel = PD_FRAMEWORK_LABELS[pdParams.pdFramework] || pdParams.pdFramework || '相位主限';
	lines.push(`弧算法（投影）：${projLabel}`);
	lines.push(`盘面宫制（分宫）：${frameLabel}`);
	lines.push(`框架：${fwLabel}`);
	lines.push(`相位侧：${Number(pdParams.pdAspectSide) === 1 ? '只出右旋' : Number(pdParams.pdAspectSide) === 2 ? '只出左旋' : '两侧都出'}`);
	lines.push(`传统逆向：${pdParams.pdTradConverse === false || pdParams.pdTradConverse === 0 || pdParams.pdTradConverse === '0' || pdParams.pdTradConverse === 'false' ? '关' : '开'}`);
	lines.push(`相位点黄纬：${['在黄道上', '合冲带黄纬', '余弦递减', '线性递减', '按宫位'][Number(pdParams.pdPromAspectLat)] || '在黄道上'}`);
	const pointOptionOn = (v: unknown) => v === true || v === 1 || v === '1' || v === 'true';
	for (const [key, label] of [['pdIgnoreSigLat', '忽略应星黄纬'], ['pdIgnorePromLat', '忽略迫星黄纬'], ['pdLunarParallax', '月亮视差'], ['pdTruePosition', '真位置']]) {
		lines.push(`${label}：${pointOptionOn(pdParams[key]) ? '开' : '关'}`);
	}
	lines.push(`日期年长：${Number(pdParams.pdYearDays) === 1 ? '365 / 366' : '实际天数'}`);
	if (pdSolarArcRegressiveApplies(pdTimeKey)) lines.push(`逆向弧用出生前太阳：${Number(pdParams.pdSolarArcRegressive) === 1 ? '开' : '关'}`);
	if (pdParams.pdParallel) {
		lines.push(`平行迫星：${pdParams.pdtype === 1 ? '世界平行' : '赤纬平行（映点法）'}`);
	}
	if (pdParams.pdRaptParallel) {
		lines.push('急动平行迫星：是');
	}
	if (pdParams.termsVariant >= 1 && pdParams.termsVariant <= 4) {
		lines.push(`界系：${({ 1: '托勒密界·校勘本', 2: '托勒密界·经典传本', 3: '迦勒底界', 4: '自定义界表' })[pdParams.termsVariant]}`);
	}
	if (pdParams.pdTimeKey === 'User' && pdParams.pdTimeKeyCustom) {
		lines.push(`自定义钥匙率：${pdParams.pdTimeKeyCustom}°/年`);
	}
	if (Array.isArray(pdParams.pdSignificators) && pdParams.pdSignificators.length) {
		lines.push(`应星扩展：${pdParams.pdSignificators.join('、')}`);
	}
	if (Array.isArray(pdParams.pdPromissorTypes) && pdParams.pdPromissorTypes.length) {
		lines.push(`迫星扩展：${pdParams.pdPromissorTypes.join('、')}`);
	}
	lines.push(`显示界限法：${showPdBounds ? '是' : '否'}`);

	lines.push('');
	lines.push('[主限法表格]');
	lines.push(`| ${degreeLabel} | 迫星 | 应星 | 日期(UTC) |`);
	lines.push('| --- | --- | --- | --- |');
	if (pds.length === 0) {
		lines.push('| 无 | 无 | 无 | 无 |');
	} else {
		pds.forEach((pd) => {
			const degree = degreeText(pd && pd[0], pdMethod);
			const promittor = directionObjText(pd && pd[1], obj);
			const significator = directionObjText(pd && pd[2], obj);
			const date = pd && pd[4] ? `${pd[4]}` : '';
			lines.push(`| ${degree || '无'} | ${promittor || '无'} | ${significator || '无'} | ${date || '无'} |`);
		});
	}

	let nearestLine = '';
	if (pds.length) {
		const nowMs = Date.now();
		let best = null;
		pds.forEach((pd) => {
			const t = Date.parse(`${(pd && pd[4]) || ''}`.trim().replace(/\//g, '-'));
			if (Number.isNaN(t)) return;
			const dist = Math.abs(t - nowMs);
			if (!best || dist < best.dist) best = { pd, dist };
		});
		if (best) {
			const bpd = best.pd;
			nearestLine = `表中距今最近行：${degreeText(bpd && bpd[0], pdMethod) || '无'}（${directionObjText(bpd && bpd[1], obj) || '无'} → ${directionObjText(bpd && bpd[2], obj) || '无'}，${bpd && bpd[4] ? `${bpd[4]}` : '无'}）`;
		}
	}

	const sphereStamp = readPdSphereStamp(obj.params || {});
	if (sphereStamp) {
		lines.push('');
		lines.push('[主限天球·当前动画所指]');
		lines.push(`${sphereStamp.txt}`);
	}
	lines.push('');
	lines.push(...safeHelperLines(buildCurrentMomentLines, obj, nearestLine ? [nearestLine] : []));
	lines.push(...safeHelperLines(buildMethodNoteLines, 'primarydirect'));
	while (lines.length && lines[lines.length - 1] === '') lines.pop();
	return lines.join('\n');
}
