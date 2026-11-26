// @ts-nocheck
// The reference 3.14 chart-details summary uses its compact snapshot labels.
import {starName,statGroups,signs} from '../renderers/deck/astroChartDetailsCore';
import {AstroTxtMsg} from '../renderers/astroClassical/astroText';
import {facesOptions,variants,lunarOptions,mundoOptions,midpointOptions} from '../renderers/deck/astroChartDetailSettings';
const CHART_DETAIL_OPTIONS={faces:facesOptions,variant:variants,lunar:lunarOptions,mundo:mundoOptions,midpoint:midpointOptions};
const POINT_NAMES={Asc:'上升',MC:'天顶','North Node':'北交','South Node':'南交','Pars Fortuna':'福点',Syzygy:'产前朔望'};
const detailPointName=(id)=>id===null||id===undefined||id===''?'无':POINT_NAMES[id]||AstroTxtMsg[id]||`${id}`;
const detailPointList=(ids)=>(ids||[]).map(detailPointName).join('、');
const detailStarName=starName;
const signed=(v)=>Number(v)>0?`+${v}`:`${v}`;
const dateOnly=(v)=>`${v||'-'}`.trim().split(' ')[0];
const ASPECT_NAMES={0:'合',30:'半六合',45:'半刑',60:'六合',90:'刑',120:'拱',135:'补八分',150:'梅花',180:'冲',parallel:'平行',contraparallel:'反平行'};
const detailAspectName=(v)=>ASPECT_NAMES[v]||`${v}`;
const SIGN_NAMES=signs;
const HOUR_ASPECT_NAMES={0:'合',60:'六合',90:'刑',120:'拱',180:'冲'};
const MIDPOINT_CONTACT_ORB=1.5;
const STAT_GROUPS=statGroups.map(([group,label,items])=>[group,label,Object.fromEntries(items)]);
const hitsOf=(rows)=>(rows||[]).filter(row=>row.hit).map(row=>row.test);
export function buildChartDetailsText(d){
	if(!d || typeof d !== 'object' || !Array.isArray(d.persian)){ return ''; }
	const lines = ['[盘面细节]'];
	const acc = d.accidental || {};
	const faces = CHART_DETAIL_OPTIONS.faces.find((item)=>item.value === d.faces);
	const variant = CHART_DETAIL_OPTIONS.variant.find((item)=>item.value === d.variant);
	if(faces || variant){ lines.push(`口径：${[faces && faces.label, variant && variant.label].filter(Boolean).join(' · ')}`); }
	const temperament = d.temperament || {};
	lines.push(`命主星：${detailPointName(acc.geniture)}`);
	lines.push(`气质：${temperament.name || '-'}(热冷 ${signed(temperament.warm)},湿干 ${signed(temperament.moist)})`);
	lines.push(`最终定位星：${d.dispositors && d.dispositors.final ? detailPointName(d.dispositors.final) : '无'}`);
	lines.push(`偶然尊贵总分：${(acc.rows || []).map((row)=>`${detailPointName(row.planet)} ${signed(row.sum)}`).join('、')}`);
	lines.push(`波斯尊贵总分：${d.persian.map((row)=>`${detailPointName(row.planet)} ${row.sum}`).join('、')}`);
	lines.push(`与日相位：${(d.sunPhases || []).map((row)=>`${detailPointName(row.planet)} ${row.phaseName}`).join('、')}`);
	const sect = d.sect || [];
	lines.push(`喜乐之位：${detailPointList(sect.filter((row)=>row.hayz).map((row)=>row.planet)) || '无'}`);
	lines.push(`失位：${detailPointList(sect.filter((row)=>row.ex).map((row)=>row.planet)) || '无'}`);
	const receptions = (d.receptions || []).filter((row)=>row.type <= 7);
	lines.push(`互容：${receptions.map((row)=>`${row.name} ${detailPointName(row.a)}、${detailPointName(row.b)}`).join(';') || '无'}`);
	const topics = d.topics || [];
	lines.push(`专题主星：${topics.map((row)=>`${row.topic} ${detailPointList(row.winners)}`).join(';')}`);
	const hyleg = d.hyleg || [];
	lines.push(`寿主：${hyleg.map((row)=>`${row.label} ${detailPointName(row.hyleg)}(寿主星 ${detailPointName(row.alcocoden)})`).join(';')}`);
	lines.push(`名望判据成立：${hitsOf(d.eminence).join('、') || '无'}`);
	lines.push(`判前考量成立：${hitsOf(d.considerations).join('、') || '无'}`);
	const slavery = (d.slavery || []).filter((row)=>row.planets && row.planets.length);
	lines.push(`奴役判据成立：${slavery.map((row)=>`${row.test}(${detailPointList(Array.from(new Set(row.planets)))})`).join('、') || '无'}`);
	const hel = d.hellenistic || {};
	lines.push(`希腊化主星：${detailPointName(hel.predominator)},三分主 ${detailPointList(hel.triplicity)},界主 ${detailPointName(hel.oversight)}`);
	const patterns = d.patterns || [];
	lines.push(`相位格局：${patterns.map((row)=>`${row.name}(${row.corners.map((corner)=>corner.map(detailPointName).join('+')).join(' / ')})`).join(';') || '无'}`);
	const hourPairs = ((d.hourAspects && d.hourAspects.pairs) || []).filter((row)=>row.aspect !== null && row.aspect !== undefined);
	lines.push(`广义时位相位：${hourPairs.map((row)=>`${detailPointName(row.a)}、${detailPointName(row.b)} ${HOUR_ASPECT_NAMES[row.aspect] || row.aspect}(差 ${Number(row.gap).toFixed(2)} 时)`).join(';') || '无'}`);
	const optionLabel = (group, value)=>{ const item = CHART_DETAIL_OPTIONS[group].find((x)=>x.value === value); return item ? item.label : value; };
	const lunar = d.lunarDays || {};
	if(Array.isArray(lunar.rows) && lunar.rows.length){
		const cur = lunar.rows.find((row)=>row.current);
		lines.push(`月亮日(${optionLabel('lunar', lunar.method)}):出生在第 ${cur ? cur.day : '-'} 日${cur && cur.phase ? `(${cur.phase})` : ''}${cur ? `,${cur.start} 至 ${cur.end}` : ''}`);
	}
	const perfections = d.perfections || [];
	if(Array.isArray(d.perfections)){ lines.push(`成相表:${perfections.slice(0, 12).map((row)=>`${detailPointName(row.a)}${detailAspectName(row.aspect)}${detailPointName(row.b)} ${dateOnly(row.datetime)}${row.applying ? '' : '(离相后下一轮)'}`).join('、') || '无'}`); }
	const mundo = d.inMundo || {};
	if(Array.isArray(mundo.aspects)){ lines.push(`世俗相位(${optionLabel('mundo', mundo.system)}):${mundo.aspects.map((row)=>`${detailPointName(row.a)}${detailAspectName(row.aspect)}${detailPointName(row.b)}(差 ${Number(row.orb).toFixed(2)}°)`).join('、') || '无'}`); }
	if(Array.isArray(d.starAspects)){ lines.push(`恒星相位:${d.starAspects.map((row)=>`${detailPointName(row.planet)}${detailAspectName(row.aspect)}${detailStarName(row.star)}(${Number(row.orb).toFixed(2)}°)`).join('、') || '无'}`); }
	const dynes = d.astrodynes || {};
	if(Array.isArray(dynes.rows)){
		const total = dynes.rows.reduce((sum, row)=>sum + Number(row.power || 0), 0) || 1;
		lines.push(`AstroDynes 力量:${dynes.rows.slice().sort((a, b)=>b.power - a.power).map((row)=>`${detailPointName(row.planet)} ${Number(row.power).toFixed(1)}(${(row.power / total * 100).toFixed(1)}%)`).join('、')}`);
		lines.push(`AstroDynes 和谐:${dynes.rows.map((row)=>`${detailPointName(row.planet)} ${signed(Number(row.harmony).toFixed(1))}`).join('、')}`);
	}
	if(Array.isArray(d.cuspAspects)){
		const close = d.cuspAspects.filter((row)=>row.orb <= 2 && !(row.planet === 'Asc' || row.planet === 'MC'));
		lines.push(`近宫头相位(2° 内):${close.map((row)=>`${detailPointName(row.planet)}${detailAspectName(row.aspect)}${row.house}宫头`).join('、') || '无'}`);
	}
	if(Array.isArray(mundo.missing) && mundo.missing.length){ lines.push(`世俗相位缺点:${detailPointList(mundo.missing)}(所选宫制在本纬度对这些点不成立)`); }
	if(Array.isArray(d.relations)){
		const items = (row)=>(row.items || []).map((x)=>(Array.isArray(x) ? x.map(detailPointName).join('→') : detailPointName(x))).join('、');
		lines.push(`行星关系:${d.relations.filter((row)=>(row.items || []).length).map((row)=>`${row.name} ${items(row)}`).join(';') || '无'}`);
	}
	if(Array.isArray(d.planetDetails)){
		lines.push(`行星细节:${d.planetDetails.map((row)=>`${detailPointName(row.planet)} 高度 ${Number(row.altitude).toFixed(1)}°、速度为均值 ${Number(row.speedMeanPct).toFixed(0)}%${row.accelerating ? '(在加速)' : '(在减速)'}`).join(';')}`);
	}
	const degrees = d.degrees || {};
	if(Array.isArray(degrees.points)){
		const marks = degrees.points.map((row)=>{
			const tags = row.school === 'lilly'
				? [row.lame && '残缺度', row.deep && '深陷(井)度', row.fortune && '增运度'].filter(Boolean)
				: [row.lame && '残缺度', row.deep && '深陷度', row.wells && `井度(${row.wells} 派)`, row.fortune && `增运度(${row.fortune} 派)`].filter(Boolean);
			return tags.length ? `${detailPointName(row.point)} ${tags.join('、')}` : '';
		}).filter(Boolean);
		lines.push(`度数性质:${marks.join(';') || '无特殊度数'}`);
	}
	// 部分相位(整座同度投照):某点按六合 / 刑 / 拱 / 冲投到相应各座的同一度,正好落在另一点上(同座同整度)即为命中
	if(Array.isArray(d.bindhu)){
		const ASP = [[60, '六合'], [90, '刑'], [120, '拱'], [180, '冲']];
		// 投照两向对称(甲投到乙即乙投到甲),按「两点排序 + 相位」去重,每对只列一次
		const seen = new Set();
		const uniq = [];
		d.bindhu.forEach((row)=>{
			ASP.forEach(([angle, name])=>{
				(row[`a${angle}`] || []).forEach((sign)=>{
					d.bindhu.forEach((other)=>{
						if(other === row || other.sign !== sign || other.degree !== row.degree){ return; }
						const pair = [`${row.point}`, `${other.point}`].sort().join('|') + `|${angle}`;
						if(seen.has(pair)){ return; }
						seen.add(pair);
						uniq.push(`${detailPointName(row.point)}${name}${detailPointName(other.point)}(同在第 ${row.degree} 度)`);
					});
				});
			});
		});
		lines.push(`部分相位(整座同度投照):${uniq.join('、') || '无同度命中'}`);
	}
	const mid = d.midpoints || {};
	// 中点坐标选黄经以外(世俗位置 / 赤经 / 方位角 / 赤纬 / 黄纬)时,盘上各点没有同坐标的值可比 → 列前若干组中点本身
	if(Array.isArray(mid.rows) && mid.coord && mid.coord !== 'ecliptic'){
		const coordLabel = optionLabel('midpoint', mid.coord);
		lines.push(`中点(${coordLabel},前 15 组):${mid.rows.slice(0, 15).map((row)=>`${detailPointName(row.a)}/${detailPointName(row.b)} ${Number(row.midpoint).toFixed(2)}°`).join('、') || '无'}`);
	}
	if(Array.isArray(mid.rows) && mid.coord === 'ecliptic' && Array.isArray(d.planetDetails)){
		const lons = d.planetDetails.map((row)=>[row.planet, Number(row.lon)]);
		const near = [];
		mid.rows.forEach((row)=>{
			lons.forEach(([id, lon])=>{
				if(id === row.a || id === row.b){ return; }
				const gap = Math.abs((((Number(row.midpoint) - lon) % 360) + 540) % 360 - 180);
				if(gap <= MIDPOINT_CONTACT_ORB){ near.push(`${detailPointName(id)}=${detailPointName(row.a)}/${detailPointName(row.b)}(${gap.toFixed(2)}°)`); }
			});
		});
		lines.push(`中点合星(黄经 ${MIDPOINT_CONTACT_ORB}° 内):${near.join('、') || '无'}`);
	}
	if(d.stats && typeof d.stats === 'object'){
		const parts = STAT_GROUPS.filter(([group])=>group !== 'dignity' && d.stats[group]).map(([group, label, names])=>
			`${label} ${Object.keys(d.stats[group]).map((k)=>`${names[k] || k} ${(d.stats[group][k] || []).length}`).join('、')}`);
		lines.push(`统计:${parts.join(';')}`);
	}
	const anatomy = d.anatomy || {};
	if(Array.isArray(anatomy.rows)){
		lines.push(`人体对应(星座管部位):${anatomy.rows.map((row)=>`${detailPointName(row.point)}落${SIGN_NAMES[row.sign]}(${row.region})`).join('、')};六宫头在${SIGN_NAMES[anatomy.sixthCusp.sign]}(${anatomy.sixthCusp.region})`);
	}
	const fert = d.fertility || {};
	if(Array.isArray(fert.rows)){
		const labels = fert.rows.map((row)=>`${row.datetime} ${row.male ? '男' : '女'}`).join('、');
		lines.push(`受孕期(日月角距 ${Number(fert.elongation).toFixed(2)}°):${labels || '无'}`);
	}
	const crisis = d.crisis || {};
	if(Array.isArray(crisis.rows)){ lines.push(`危机日(月亮每走 45°):${crisis.rows.map((row)=>`${row.arc}° ${row.datetime}${row.critical ? '(危机)' : '(判断)'}`).join('、')}`); }
	return lines.join('\n');
}
