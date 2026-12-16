// 根据星阙 3.13 原版移植：仅调整导入路径与盘面无障碍名称。
import * as AstroConst from '../../astroClassical/astroConst';
import * as AstroText from '../../astroClassical/astroText';
import { projectToDial, spreadDialAngles } from '../../../platform/relative/uranianDial';
import { appendPlanetGlyphD3 } from './UranianGlyphs.jsx';
import { polar, glyphTip } from './uranianDialShared';
import { resolvePlanetGlyphText, UranianTrueDialBase } from './UranianDialBase.jsx';

// 宇宙图(Cosmogram)= 量化盘第三盘式:外环按真实黄经(360°)画行星(=模数盘几何),
// 内侧再叠一圈「折叠记号环」——把每个真位 projectToDial 到所选盘基(默认 90°)的折叠位,
// 画放射记号 + 字形,让用户一眼看清真位与谐波折叠位的并置。指针/读数与模数盘共用 uranianDial 引擎。
export default class UranianCosmogram extends UranianTrueDialBase {
	svgPrefix = 'uracosmo_';
	ariaLabel = '量化宇宙图';
	houseFrameOpacity = 0.18;
	centerSuffix = '折叠';
	degPrefix = '折';
	hasFoldRing = true;

	drawExtraRingLayer(g, ring, tone, baseSz, labels, cx, cy, base, showTnp, RfoldRing) {
		// —— 折叠记号环:把本环真位 projectToDial 到所选盘基的折叠位,画放射记号 + 字形(本命环不旋转最直观,
		//    行运/太阳弧环亦随各自旋转一并折叠,故记号挂在同一旋转组 g 内,与真位同步转)——
		const foldVisible = (ring.points || []).filter((p) => showTnp || !AstroText.isUranian(p.id));
		const foldMinGap = Math.min(13, (baseSz * 1.0) / Math.max(50, RfoldRing) * 180 / Math.PI);
		const foldPlaced = spreadDialAngles(foldVisible.map((p) => ({ p, displayAngle: projectToDial(p.lon, base) })), foldMinGap);
		foldPlaced.forEach((item) => {
			const p = item.p;
			const [mx, my] = polar(cx, cy, RfoldRing, item.displayAngle);
			const [m2x, m2y] = polar(cx, cy, RfoldRing - 6, item.displayAngle);
			const [gx, gy] = polar(cx, cy, RfoldRing - 13, item.glyphAngle);
			const { tnp, glyphCh } = resolvePlanetGlyphText(p.id);
			g.append('line').attr('x1', mx).attr('y1', my).attr('x2', m2x).attr('y2', m2y).attr('stroke', tone).attr('stroke-width', 1).attr('opacity', 0.6);
			let fgl = appendPlanetGlyphD3(g, p.id, gx, gy, baseSz * 0.8, tone, 0.84);
			if (!fgl) {
				fgl = g.append('text').attr('x', gx).attr('y', gy).attr('text-anchor', 'middle').attr('dominant-baseline', 'central')
					.attr('font-size', (tnp ? baseSz * 0.62 : baseSz * 0.78)).attr('fill', tone).attr('opacity', 0.8)
					.attr('font-family', tnp ? 'inherit' : AstroConst.AstroChartFont).attr('font-weight', tnp ? 600 : 400)
					.style('letter-spacing', tnp ? '0.2px' : '0').style('pointer-events', 'none')
					.text(glyphCh);
			}
			fgl.append('title').text(ring.label + ' · 折叠位 ' + glyphTip(p.id) + ' ' + projectToDial(p.lon, base).toFixed(1) + '°');
			labels.push({ node: fgl, x: gx, y: gy });
		});
	}

	drawAfterRings(root, cx, cy, stroke, RfoldRing) {
		// —— 折叠记号环底圈(固定参考圈,不旋转)——
		root.append('circle').attr('cx', cx).attr('cy', cy).attr('r', RfoldRing).attr('fill', 'none').attr('stroke', stroke).attr('stroke-width', 0.7).attr('stroke-dasharray', '2 3').attr('opacity', 0.35);
	}
}
