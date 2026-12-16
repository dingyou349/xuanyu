import { PALACE_NAME, GUA_POS_MAP, OUTER_RING_CLOCKWISE } from './qimenPalaces';

export const QIMEN_OVERLAY_DEFAULTS = {
	showJiGan: false, showTianQin: false, tuiYanView: 'off', tuiYanGong: 'shigan', showJianChu: false,
};
export const TUIYAN_VIEW_OPTIONS = [
	{ value: 'off', label: '常规（默认）' },
	{ value: 'fan', label: '翻宫（上翻过去·下翻将来）' },
	{ value: 'zhuan', label: '转宫（空亡转对宫·大伏吟转先天位）' },
];
const LUOSHU_ORDER = [8, 3, 4, 1, 5, 9, 6, 7, 2];
export const TUIYAN_GONG_OPTIONS = [
	{ value: 'shigan', label: '时干落宫（默认）' },
	{ value: 'zhifu', label: '值符落宫' },
	{ value: 'zhishi', label: '值使落宫' },
	...LUOSHU_ORDER.map((n, index)=>({ value: String(n), label: `${PALACE_NAME[n]}${'一二三四五六七八九'[index]}宫` })).filter(({ value })=>value !== '5'),
];

export function normalizeQimenOverlayOptions(options = {}){
	const result = {};
	for(const key of ['showJiGan', 'showTianQin', 'showJianChu']){
		if([true, 1, '1'].includes(options[key])){ result[key] = true; }
	}
	if(options.tuiYanView === 'fan' || options.tuiYanView === 'zhuan'){ result.tuiYanView = options.tuiYanView; }
	const gong = String(options.tuiYanGong || '');
	if(gong !== 'shigan' && TUIYAN_GONG_OPTIONS.some((option)=>option.value === gong)){ result.tuiYanGong = gong; }
	return result;
}

const OPPOSITE = { 1: 9, 9: 1, 2: 8, 8: 2, 3: 7, 7: 3, 4: 6, 6: 4 };
const XIANTIAN = { 8: 6, 2: 4, 9: 2, 3: 8, 4: 7, 1: 3, 7: 9, 6: 1 };
const HOME_STAR = { 8: '蓬', 7: '任', 4: '冲', 1: '辅', 2: '英', 3: '芮禽内', 6: '柱', 9: '心' };
const HOME_DOOR = { 8: '休', 7: '生', 4: '伤', 1: '杜', 2: '景', 3: '死', 6: '惊', 9: '开' };
const first = (value)=>String(value || '').charAt(0);
const gongName = (n)=>`${PALACE_NAME[n] || n}宫`;

export function resolveJiGan({ isFeipan, diPanBase, diPan, tianPan, jiGongGua }){
	if(isFeipan){ return null; }
	const gan = first(diPanBase[5]);
	const homeGan = first(diPanBase[GUA_POS_MAP[jiGongGua]]);
	if(!gan || !homeGan){ return null; }
	const find = (map)=>OUTER_RING_CLOCKWISE.find((n)=>first(map[n]) === homeGan) || 0;
	const diNum = find(diPan);
	const tianNum = find(tianPan);
	return diNum || tianNum ? { gan, diNum, tianNum } : null;
}

function resolveYongShenGong(spec, { tianPan, shiGan, shiDun, ji, zhiFuPalace, zhiShiPalace }){
	const viaHost = (palace)=>palace === 5 && ji?.diNum ? ji.diNum : palace;
	if(spec === 'zhifu'){ return viaHost(zhiFuPalace); }
	if(spec === 'zhishi'){ return viaHost(zhiShiPalace); }
	if(/^[1-46-9]$/.test(spec)){ return Number(spec); }
	const target = shiGan === '甲' ? shiDun : shiGan;
	if(!target){ return 0; }
	const outer = OUTER_RING_CLOCKWISE.find((n)=>first(tianPan[n]) === target);
	if(outer){ return outer; }
	if(ji?.gan === target && ji.tianNum){ return ji.tianNum; }
	return !ji && first(tianPan[5]) === target ? 5 : 0;
}

function fanGong(tianPan, diPan, ji, start){
	const fuyin = Boolean(start && start !== 5 && first(tianPan[start]) && first(tianPan[start]) === first(diPan[start]));
	const walk = (from, to, host)=>{
		const steps = [];
		const visited = new Set([start]);
		let current = start;
		for(let i = 0; i < 3; i++){
			const gan = first(from[current]);
			if(!gan){ break; }
			const next = OUTER_RING_CLOCKWISE.find((n)=>first(to[n]) === gan || (n === host && ji?.gan === gan));
			if(!next || visited.has(next)){ break; }
			steps.push({ num: next, gan });
			visited.add(next);
			current = next;
		}
		return steps;
	};
	if(!start || start === 5 || fuyin){ return { start, fuyin, up: [], down: [] }; }
	return { start, fuyin, up: walk(tianPan, diPan, ji?.diNum), down: walk(diPan, tianPan, ji?.tianNum) };
}

function zhuanGong(star, men, kongPalaces, start){
	const kong = kongPalaces.filter((n)=>OPPOSITE[n]).map((from)=>({ from, to: OPPOSITE[from] }));
	const allHome = (map, home)=>OUTER_RING_CLOCKWISE.every((n)=>first(map[n]) && home[n].includes(first(map[n])));
	const daFuyin = allHome(star, HOME_STAR) && allHome(men, HOME_DOOR);
	return {
		start, kong, daFuyin,
		startKong: kong.some(({ from })=>from === start),
		xianTian: daFuyin ? OUTER_RING_CLOCKWISE.map((from)=>({ from, to: XIANTIAN[from] })) : [],
		startXianTian: daFuyin ? XIANTIAN[start] || 0 : 0,
	};
}

export function buildQimenOverlays(options, cells, plates){
	const { ji, tianPan, diPan, star, men, kongPalaces, flyingStars } = plates;
	const opt = normalizeQimenOverlayOptions(options);
	const show = Boolean(opt.showJiGan && ji);
	const tianQin = Boolean(opt.showTianQin && ji?.tianNum && !flyingStars);
	const overlay = {};
	if(show || tianQin){
		overlay.jiGan = { ...ji, show, tianQin };
		for(const cell of cells){
			if(show && cell.palaceNum === ji.tianNum){ cell.jiTianGan = ji.gan; }
			if(show && cell.palaceNum === ji.diNum){ cell.jiDiGan = ji.gan; }
			if(tianQin && cell.palaceNum === ji.tianNum){ cell.tianQin = true; }
		}
	}
	const view = opt.tuiYanView;
	if(!view){ return overlay; }
	const gong = opt.tuiYanGong || QIMEN_OVERLAY_DEFAULTS.tuiYanGong;
	const start = resolveYongShenGong(gong, plates);
	const fan = view === 'fan' ? fanGong(tianPan, diPan, ji, start) : null;
	const zhuan = view === 'zhuan' ? zhuanGong(star, men, kongPalaces, start) : null;
	const gongLabel = TUIYAN_GONG_OPTIONS.find(({ value })=>value === gong).label;
	overlay.tuiYan = { view, gong, gongLabel, start, fan, zhuan };
	const tags = new Map();
	const add = (n, tag)=>{
		if(n){ tags.set(n, [...(tags.get(n) || []), tag]); }
	};
	add(start, '用');
	fan?.up.forEach(({ num }, index)=>add(num, `上${index + 1}`));
	fan?.down.forEach(({ num }, index)=>add(num, `下${index + 1}`));
	zhuan?.kong.forEach(({ from, to })=>add(from, `空转${PALACE_NAME[to]}`));
	add(zhuan?.startXianTian, '先天位');
	for(const cell of cells){
		if(tags.has(cell.palaceNum)){ cell.tuiYanTags = tags.get(cell.palaceNum); }
	}
	return overlay;
}

export function jiGanRows(ji){
	if(!ji?.gan){ return []; }
	const rows = [];
	if(ji.show){ rows.push(['寄干', `中五宫${ji.gan}：地盘寄${ji.diNum ? gongName(ji.diNum) : '—'}，天盘随星寄${ji.tianNum ? gongName(ji.tianNum) : '—'}`]); }
	if(ji.tianQin && ji.tianNum){ rows.push(['天禽', `随寄宫之星落${gongName(ji.tianNum)}`]); }
	return rows;
}

export function tuiYanRows(tuiYan){
	if(!tuiYan){ return null; }
	const { view, start, fan, zhuan } = tuiYan;
	const label = String(tuiYan.gongLabel || '').replace(/[（(]默认[)）]$/, '');
	const rows = [['用神宫', `${start ? gongName(start) : '未找到'}（${label}）`]];
	if(view === 'fan' && fan){
		const title = '推演 · 翻宫';
		if(!start){ return { title, rows, note: '' }; }
		if(start === 5 || fan.fuyin){
			rows.push(['翻宫', start === 5 ? '用神宫在中五宫，翻宫只在外八宫之间取，此局不取' : '用神宫天地盘同干（伏吟），翻宫无效，宜改看转宫']);
			return { title, rows, note: '' };
		}
		const chain = (steps, tag)=>steps.length ? steps.map(({ num, gan }, index)=>`${tag}${index + 1}\u00a0${gongName(num)}（${gan}）`).join(' → ') : '无';
		rows.push(['上翻（往过去）', chain(fan.up, '上')], ['下翻（往将来）', chain(fan.down, '下')]);
		return { title, rows, note: '天盘为现在、地盘为过去；翻宫只取象推前因后果、区分同类，生克成败仍以原宫为准。' };
	}
	if(view !== 'zhuan' || !zhuan){ return null; }
	const { kong, daFuyin, startXianTian } = zhuan;
	const startKong = kong.find(({ from })=>from === start);
	rows.push(['空亡转宫', startKong ? `用神宫空亡，信息转看对冲${gongName(startKong.to)}` : '用神宫不空亡']);
	if(kong.length){ rows.push(['全盘空亡', kong.map(({ from, to })=>`${gongName(from)}→${gongName(to)}`).join('、')]); }
	rows.push(['大伏吟', daFuyin ? `星门全伏吟，用神宫转看先天位${gongName(startXianTian)}` : '非大伏吟']);
	return { title: '推演 · 转宫', rows, note: '空亡转对冲（逢孤看虚）、大伏吟转先天八卦位，只作辅助取信息；应期与生克仍取原宫。' };
}

export const jiGanLines = (ji)=>jiGanRows(ji).map(([key, value])=>`${key}：${value}`);

export function tuiYanLines(tuiYan){
	const result = tuiYanRows(tuiYan);
	if(!result){ return []; }
	const lines = [`${result.title}：${result.rows.map(([key, value])=>`${key} ${value}`).join('；').replace(/\u00a0/g, ' ')}`];
	if(result.note){ lines.push(`推演说明：${result.note}`); }
	return lines;
}

// 暗干 / 暗支快照行(奇门页「盘型」段与三式合一「概览」段同一份):暗干关 = 空数组,快照逐字不变
export function anGanLines(anGan, anZhi, label){
	if(!anGan){ return []; }
	const out = [`暗干：${label || ''}`];
	const parts = [];
	'坎坤震巽中乾兑艮离'.split('').forEach((gua)=>{
		if(anGan[gua]){ parts.push(`${gua}${anGan[gua]}${anZhi && anZhi[gua] ? anZhi[gua] : ''}`); }
	});
	if(parts.length){ out.push(`暗干分布：${parts.join('、')}`); }
	return out;
}
