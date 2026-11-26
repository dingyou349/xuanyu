/* [vendored-sanshi] 星阙原版逐字移植（Windows Horosa-Web）
 * 原版路径: components/sanshi/SanShiZiWeiSihua.js
 * 原版 sha256: 7fb3a37b1b627c3aefd72d6040f9b7637fd13f4ff97a8483a91f309a9ace2967
 * 区间: 41-46 / 51-95（逐字切片，区间 sha256 见 meta.files）
 * 归一化 0 处声明变更，逐条见 web/tests/fixtures/sanshi-original-source-oracle.json（meta.files["sanShiZiWeiSihuaSlice.js"]）
 * 正文与原版逐字一致；还原校验: web/tests/sanshi-original-source-parity.test.ts
 * 3.15 中文流派名的适配记录见 web/tests/fixtures/sanshi-v315-source-adaptations.json
 */// ── vendored-imports-begin ──
import { getLayerSihua } from './ziWeiHelperSlice.js';
import { buildDaxianItems, buildLiunianItems, houseName } from '../../renderers/ziwei/ziweiLuck';
import * as ZWConst from './zwConstSihuaSlice.js';
import { zwSihuaSchoolLabel } from '../ziwei/sihuaSchoolLabel';
// ── vendored-body-begin ──
function pickYearGan(chart){
	if(!chart){ return ''; }
	if(chart.yearGan){ return `${chart.yearGan}`.charAt(0); }
	if(chart.nongli && chart.nongli.yearGanZi){ return `${chart.nongli.yearGanZi}`.charAt(0); }
	return '';
}
export function buildSanShiZiweiSihuaSnapshotLines(chart, daxianIdx, liunianIdx){
	if(!chart){
		return [];
	}
	// 单层四化行文案:与 renderHuaChips 芯片同构(化名+星名+·落宫短名)。
	const fmtRows = (gan)=>{
		const rows = gan ? (getLayerSihua(chart, gan) || []) : [];
		if(!rows.length){
			return '';
		}
		return rows.map((r)=>{
			const palace = r.houseIndex >= 0 ? houseName(chart, r.houseIndex, true) : '—';
			return `${r.hua}${r.star}·${palace}`;
		}).join('；');
	};
	const lines = [];
	const yearGan = pickYearGan(chart);
	const birthText = fmtRows(yearGan);
	if(birthText){
		lines.push(`◆ 生年四化（${yearGan}）：${birthText}`);
	}
	const daxianItems = buildDaxianItems(chart) || [];
	// 下标钳制与 render 同口径(选中项越界回退末项)。
	const dxIdx = Math.min(Math.max(0, daxianIdx || 0), Math.max(0, daxianItems.length - 1));
	const dx = daxianItems.length ? daxianItems[dxIdx] : null;
	if(dx){
		const dxText = fmtRows(dx.gan);
		if(dxText){
			lines.push(`◆ 大运四化（${dx.top}　${dx.ganzi}限）：${dxText}`);
		}
		const liunianItems = buildLiunianItems(chart, dx) || [];
		const lnIdx = Math.min(Math.max(0, liunianIdx || 0), Math.max(0, liunianItems.length - 1));
		const ln = liunianItems.length ? liunianItems[lnIdx] : null;
		if(ln){
			const lnText = fmtRows(ln.gan);
			if(lnText){
				lines.push(`◆ 流年四化（${ln.top}　${ln.ganzi}）：${lnText}`);
			}
		}
	}
	if(lines.length){
		lines.push(`四化随当前紫微流派（${zwSihuaSchoolLabel(ZWConst.ZWSchool ? ZWConst.ZWSchool.school : 'beipai')}）取表；按起课时间排盘。`);
	}
	return lines;
}
