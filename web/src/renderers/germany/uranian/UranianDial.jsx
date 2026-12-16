// 根据星阙 3.13 原版移植：仅调整导入路径与盘面无障碍名称。
import * as d3 from 'd3';
import * as AstroConst from '../../astroClassical/astroConst';
import { projectToDial } from '../../../platform/relative/uranianDial';
import { appendZodiacGlyphD3 } from './UranianGlyphs.jsx';
import { TAU, norm360, polar, glyphTip } from './uranianDialShared';
import {
	COMMON_RING_TONE,
	POINTER_COLOR,
	UranianDialBase,
	drawAdaptiveScaleTicks,
	drawAntisciaMarks,
	drawHouseFrameLines,
	renderRingPlanetGlyphs,
} from './UranianDialBase.jsx';

// 90°盘三 modality 扇区（各 30 黄道度 = 120 视觉度），柔色 + 代表星座字形。
const SECTORS = [
	{ rep: AstroConst.ARIES, name: '基本', fill: 'rgba(214,108,90,0.10)' },
	{ rep: AstroConst.TAURUS, name: '固定', fill: 'rgba(96,150,104,0.10)' },
	{ rep: AstroConst.GEMINI, name: '变动', fill: 'rgba(92,118,186,0.10)' },
];

export default class UranianDial extends UranianDialBase {
	svgPrefix = 'uradial_';
	ariaLabel = '量化折叠盘';
	ringTone = { ...COMMON_RING_TONE, transit: 'var(--xy-chart-danger)', solararc: 'var(--xy-chart-aspect-120)' };
	allowInnerPointerFallback = false;

	readoutArmOffsets(_base, crossPointer) { return crossPointer ? [0, 22.5, -22.5, 67.5, -67.5] : [0]; }
	readoutCursorLon(rot, off, base) {
		const rel = norm360(this.pointerAngle + off - rot);
		return ((rel / 360 * base) % base + base) % base;
	}
	saArcFromRotation(R) { return ((R % 360) + 360) % 360 * this.props.base / 360; }

	draw() {
		const { base, showTnp } = this.props;
		const rings = this.rings();
		const size = this.props.size || 600;
		const cx = size / 2, cy = size / 2;
		this._cx = cx; this._cy = cy;
		const R = size / 2 - 14;
		const Rtick = R - 4;
		const Rin = Rtick - Math.max(26, size * 0.05);
		const Rnum = Rin + Math.max(13, size * 0.022);
		const Rhole = Math.max(46, Rin * 0.30);
		this._outerDragR = Rin;
		const stroke = 'currentColor';
		this._ringGroups = {};
		const svg = d3.select('#' + this.svgid);
		svg.selectAll('*').remove();
		const root = svg.append('g').attr('color', 'var(--xy-chart-stroke, currentColor)');

		// —— 固定参考框架（不旋转）：外框 + 三模态扇区 + 细刻度 + 度数 ——
		root.append('circle').attr('cx', cx).attr('cy', cy).attr('r', R).attr('fill', 'none').attr('stroke', stroke).attr('stroke-width', 1.3).attr('opacity', 0.9);
		if (base === 90) {
			SECTORS.forEach((s, bi) => {
				const a0 = (bi * 30) / 90 * TAU, a1 = ((bi + 1) * 30) / 90 * TAU;
				const arc = d3.arc().innerRadius(Rhole).outerRadius(Rin).startAngle(-a0).endAngle(-a1);
				root.append('path').attr('transform', `translate(${cx},${cy})`).attr('d', arc()).attr('fill', s.fill).attr('stroke', 'none');
				const [lx, ly] = polar(cx, cy, Rin, bi * 30 / 90 * 360);
				root.append('line').attr('x1', polar(cx, cy, Rhole, bi * 30 / 90 * 360)[0]).attr('y1', polar(cx, cy, Rhole, bi * 30 / 90 * 360)[1]).attr('x2', lx).attr('y2', ly).attr('stroke', stroke).attr('opacity', 0.14);
				const [gx, gy] = polar(cx, cy, Rhole * 0.62, (bi * 30 + 15) / 90 * 360);
				appendZodiacGlyphD3(root, s.rep, gx, gy, Math.min(28, Rhole * 0.5), AstroConst.AstroColor[s.rep] || stroke, 0.34);
			});
		}
		root.append('circle').attr('cx', cx).attr('cy', cy).attr('r', Rtick).attr('fill', 'none').attr('stroke', stroke).attr('stroke-width', 0.9).attr('opacity', 0.6);
		root.append('circle').attr('cx', cx).attr('cy', cy).attr('r', Rin).attr('fill', 'none').attr('stroke', stroke).attr('stroke-width', 0.9).attr('opacity', 0.45);
		if (this.props.showHouseFrames) drawHouseFrameLines(root, cx, cy, Rhole, Rin, stroke, 0.22);
		drawAdaptiveScaleTicks(root, cx, cy, Rtick, Rnum, base, stroke, {
			minorLen: 8, majorLen: 20, minorWidth: 0.7, minorOpacity: 0.42, majorWidth: 1.3, majorOpacity: 0.85,
			fontSize: Math.max(10, size * 0.016), textOpacity: 0.75,
		});

		// —— 旋转：每环行星带（本命=最内圈，行运/太阳弧依次向外）——
		const band = Rin - Rhole - 8;
		const per = band / rings.length;
		rings.forEach((ring, ri) => {
			const rInner = Rhole + 8 + ri * per;
			const rOuter = rInner + per;
			const rPlanet = (rOuter + rInner) / 2 + per * 0.06;
			const tone = this.ringTone[ring.key] || stroke;
			const g = root.append('g').style('cursor', ring.key === 'natal' ? 'default' : 'grab');
			g.append('circle').attr('cx', cx).attr('cy', cy).attr('r', rOuter).attr('fill', 'none').attr('stroke', tone).attr('stroke-width', 0.6).attr('opacity', 0.22);
			const baseSz = Math.min(19, Math.max(13, per * 0.26));
			const minGap = Math.min(20, (baseSz * 1.25) / Math.max(40, rPlanet) * 180 / Math.PI);
			const labels = renderRingPlanetGlyphs(g, ring, cx, cy, {
				rOuter, rPlanet, baseSz, minGap, tone, dotRadius: 1.9, tnpFontScale: 0.78, textStrokeNone: true, showTnp,
				angleForLon: (lon) => projectToDial(lon, base),
				titleFor: (rg, p) => rg.label + ' · ' + glyphTip(p.id),
			});
			this._ringGroups[ring.key] = { group: g, labels, inner: rInner, outer: rOuter, rPlanet };
			this.rotations[ring.key] = this.rotations[ring.key] || 0;
		});

		if (this.props.showAntiscia) {
			drawAntisciaMarks(root, this._ringGroups['natal'], rings, cx, cy, showTnp, stroke, (lon) => projectToDial(lon, base));
		}

		// 中心 hub
		root.append('circle').attr('cx', cx).attr('cy', cy).attr('r', 3.2).attr('fill', stroke).attr('opacity', 0.5);

		// —— 可拖红指针（含东西 ±22.5° 标记）——
		const pg = root.append('g').style('cursor', 'grab');
		this._pointerG = pg;
		const drawArrow = (group, deg, col, w, op, dash) => {
			const [tipx, tipy] = polar(cx, cy, R + 3, deg), [bx, by] = polar(cx, cy, R - 16, deg);
			const a = deg / 360 * TAU;
			const tx = Math.cos(a), ty = -Math.sin(a);
			const ln = group.append('line').attr('x1', cx).attr('y1', cy).attr('x2', bx).attr('y2', by).attr('stroke', col).attr('stroke-width', w).attr('opacity', op);
			if (dash) ln.attr('stroke-dasharray', '4 3');
			group.append('polygon').attr('points', `${tipx},${tipy} ${bx + 7 * tx},${by + 7 * ty} ${bx - 7 * tx},${by - 7 * ty}`).attr('fill', col).attr('opacity', op);
		};
		drawArrow(pg, 0, POINTER_COLOR, 1.6, 0.9);
		drawArrow(pg, 180, POINTER_COLOR, 1.2, 0.5);
		[22.5, -22.5, 157.5, 202.5].forEach((d) => {
			const [a1, b1] = [polar(cx, cy, R, d), polar(cx, cy, R - 12, d)];
			pg.append('line').attr('x1', a1[0]).attr('y1', a1[1]).attr('x2', b1[0]).attr('y2', b1[1]).attr('stroke', POINTER_COLOR).attr('stroke-width', 1).attr('opacity', 0.45);
		});
		if (this.props.crossPointer) {
			[22.5, -22.5, 67.5, -67.5].forEach((d) => drawArrow(pg, d, POINTER_COLOR, 0.9, 0.55, true));
		}
		const [hx, hy] = polar(cx, cy, R - 6, 0);
		pg.append('circle').attr('cx', hx).attr('cy', hy).attr('r', 5).attr('fill', POINTER_COLOR).attr('opacity', 0.92).append('title').text('拖动红指针扫描对齐');

		this._finalizeSvg(root, cx, cy, R, rings, stroke);
	}
}
