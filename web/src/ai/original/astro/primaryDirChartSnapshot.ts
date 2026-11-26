// @ts-nocheck
/**
 * 主限法盘 AI 快照。主体来源于星阙原版 AstroPrimaryDirectionChart.js，
 * 设置段按安装版 3.13 的独立弧算法、几何口径和宫制更新。
 *
 * 正文结构和星位表沿用原版；设置段通过本仓共享的选项标签实现 3.13 口径。
 * 本仓由 primaryDirChartPersist.ts 将原生法盘结果提供给该格式层。
 */

import * as AstroConst from '../../../renderers/astroClassical/astroConst';
import { buildStarAndLotPositionLines, buildHouseCuspLines } from './astroAiSnapshot';
import { getPdTimeKeyLabel, pdSolarArcRegressiveApplies, PD_FRAME_LABELS } from './primaryDirectionSync';
import { projectionChoiceLabel } from '../../../direction/pdProjectionChoices';

function splitDegreeText(value){
	const num = Number(value);
	if(!Number.isFinite(num)){
		return `${value || ''}`;
	}
	const neg = num < 0 ? '-' : '';
	const abs = Math.abs(num);
	const deg = Math.floor(abs + 1e-12);
	let minute = Math.round((abs - deg) * 60);
	if(minute >= 60){
		return `${neg}${deg + 1}度0分`;
	}
	return `${neg}${deg}度${minute}分`;
}


export function buildSnapshotText(chartObj, currentDt, currentArc, dirChart){
	const params = chartObj && chartObj.params ? chartObj.params : {};
	const chart = chartObj && chartObj.chart ? chartObj.chart : {};
	const lines = [];
	lines.push('[出生时间]');
	lines.push(`出生时间：${params.birth || '无'}`);
	lines.push('');
	lines.push('[星盘信息]');
	lines.push(`经纬度：${params.lon || ''} ${params.lat || ''}`.trim() || '无');
	lines.push(`时区：${params.zone || '无'}`);
	const zodiacalRaw = chart.zodiacal || AstroConst.ZODIACAL[`${params.zodiacal}`];
	if(zodiacalRaw){
		const ayanKey = params.siderealAyanamsa || chart.siderealAyanamsa || '';
		lines.push(`黄道：${AstroConst.zodiacalDisplayText(zodiacalRaw, ayanKey)}`);
	}
	const hsysLabel = AstroConst.HouseSys[`${params.hsys}`] || chart.hsys;
	if(hsysLabel){
		lines.push(`宫制：${hsysLabel}`);
	}
	lines.push('');
	lines.push('[主限法盘设置]');
	lines.push(`时间选择：${currentDt ? currentDt.format('YYYY-MM-DD HH:mm:ss') : '无'}`);
		const projection = params.pdProjection || 'ptolemy';
		const frame = params.pdFrame || 'alcabitius';
		const geometry = params.pdGeometry === 'classic' ? 'classic' : 'improved';
		const context = {pdtype: Number(params.pdtype) || 0, pdFrame: frame, pdParallel: !!Number(params.pdParallel)};
		lines.push(`弧算法（主限法表用）：${projectionChoiceLabel(projection, geometry, context)}`);
		lines.push(`盘面宫制（外圈宫头）：${PD_FRAME_LABELS[frame] || frame}`);
		lines.push(`度数换算：${getPdTimeKeyLabel(params.pdTimeKey)}`);
		lines.push(`向运方向：${params.direction === 'converse' ? '逆向 Converse' : '顺向 Direct'}`);
		lines.push(`日期年长：${Number(params.pdYearDays) === 1 ? '365 / 366' : '实际天数'}`);
		if (pdSolarArcRegressiveApplies(params.pdTimeKey)) {
			lines.push(`逆向弧用出生前太阳：${Number(params.pdSolarArcRegressive) === 1 ? '开' : '关'}`);
		}
	lines.push(`当前Arc：${splitDegreeText(currentArc)}`);
	lines.push('');
	// 本命盘配置(内圈):行星落座 + 宫位宫头
	lines.push('[本命盘配置]');
	const natalStars = buildStarAndLotPositionLines(chartObj);
	const natalHouses = buildHouseCuspLines(chartObj);
	if(natalStars.length){ lines.push('星与虚点'); lines.push(...natalStars); }
	if(natalHouses.length){ lines.push('宫位宫头'); lines.push(...natalHouses); }
	if(!natalStars.length && !natalHouses.length){ lines.push('无'); }
	lines.push('');
	// 主限法盘配置(外圈/时段盘):推导出的各星曜与虚点位置 + 宫位
	lines.push('[主限法盘配置]');
	const dirStars = buildStarAndLotPositionLines(dirChart);
	const dirHouses = buildHouseCuspLines(dirChart);
	if(dirStars.length){ lines.push('星与虚点'); lines.push(...dirStars); }
	if(dirHouses.length){ lines.push('宫位宫头'); lines.push(...dirHouses); }
	if(!dirStars.length && !dirHouses.length){ lines.push('无'); }
	lines.push('');
	lines.push('[主限法盘说明]');
	lines.push('左侧双盘内圈为本命盘，外圈为按当前主限法设置和所选时间推导出的主限法盘位置。');
	lines.push('当前页面会先将所选时间换算为主限年龄弧，再按后台主限法算法推进各星曜与虚点，最后统一投影回黄道后与本命盘套盘显示。');
	return lines.join('\n');
}

// 原版为文件内私有函数；本仓跨文件调用故导出别名。
export { buildSnapshotText as buildPrimaryDirChartSnapshotText };
