// 根据星阙 3.13 原版移植：仅调整导入路径与盘面无障碍名称。
import { Component } from 'react';
import { watchChartAppearance } from '../../../platform/acg/chartDrawGuard';
import { currentAppearance, syncChartPalette } from '../../../platform/acg/appearance';
import * as d3 from 'd3';
import { randomStr } from '../../../ai/original/astro/helperShim';
import * as AstroConst from '../../astroClassical/astroConst';
import * as AstroText from '../../astroClassical/astroText';
import { cursorReadout, spreadDialAngles, antiscion } from '../../../platform/relative/uranianDial';
import { appendMotionGlyphD3, appendPlanetGlyphD3, appendZodiacGlyphD3 } from './UranianGlyphs.jsx';
import { TAU, norm360, polar, glyphTip } from './uranianDialShared';
import { dialBaseDegText } from './dialStyle';

export const COMMON_RING_TONE = {
	natal: 'currentColor',
	// WP-9 合盘叠盘人(最多 4):取全站三主题盘面令牌,四人以蓝/紫/青/琥珀区分(与本命/行运/太阳弧不撞)。
	syn0: 'var(--xy-chart-info)', syn1: 'var(--xy-chart-aspect-45)', syn2: 'var(--xy-chart-aspect-60)', syn3: 'var(--xy-warning)',
	progressed: 'var(--xy-chart-axis-meridian)',
	composite: 'var(--xy-gold)', davison: 'var(--xy-seal)',
};
export const POINTER_COLOR = 'var(--xy-chart-danger)';

export function resolvePlanetGlyphText(id) {
	const tnp = AstroText.isUranian(id) && id !== AstroConst.ARIES_POINT;
	const glyphCh = tnp ? AstroText.uranianGlyph(id)
		: (id === AstroConst.ARIES_POINT ? AstroText.AstroMsg[AstroConst.ARIES] : (AstroText.AstroMsg[id] || AstroText.uranianGlyph(id)));
	return { tnp, glyphCh };
}

export function drawAdaptiveScaleTicks(root, cx, cy, Rtick, Rnum, base, stroke, opts) {
	const { minorLen, majorLen, minorWidth, minorOpacity, majorWidth, majorOpacity, fontSize, textOpacity } = opts;
	const majors = d3.ticks(0, base, 9);
	const majorStep = majors.length > 1 ? (majors[1] - majors[0]) : (base / 9);
	const minorStep = majorStep / 5;
	const fmt = (v) => { if (base >= 10) return `${Math.round(v)}`; const d = Math.floor(v + 1e-9); const m = Math.round((v - d) * 60); return m ? `${d}°${m}′` : `${d}°`; };
	for (let v = minorStep / 2; v < base - 1e-9; v += minorStep) {
		const a = v / base * 360;
		const [x1, y1] = polar(cx, cy, Rtick, a), [x2, y2] = polar(cx, cy, Rtick - minorLen, a);
		root.append('line').attr('x1', x1).attr('y1', y1).attr('x2', x2).attr('y2', y2).attr('stroke', stroke).attr('stroke-width', minorWidth).attr('opacity', minorOpacity);
	}
	majors.forEach((v) => {
		if (v >= base - 1e-9) return;
		const a = v / base * 360;
		const [x1, y1] = polar(cx, cy, Rtick, a), [x2, y2] = polar(cx, cy, Rtick - majorLen, a);
		root.append('line').attr('x1', x1).attr('y1', y1).attr('x2', x2).attr('y2', y2).attr('stroke', stroke).attr('stroke-width', majorWidth).attr('opacity', majorOpacity);
		const [nx, ny] = polar(cx, cy, Rnum, a);
		root.append('text').attr('x', nx).attr('y', ny).attr('dy', '0.35em').attr('text-anchor', 'middle').attr('font-size', fontSize).attr('fill', stroke).attr('opacity', textOpacity).text(fmt(v));
	});
}

export function drawAntisciaMarks(root, natalGroup, rings, cx, cy, showTnp, stroke, angleForLon) {
	if (!natalGroup) return;
	const ag = root.append('g');
	(rings[0].points || []).filter((p) => showTnp || !AstroText.isUranian(p.id)).forEach((p) => {
		const [ax, ay] = polar(cx, cy, natalGroup.outer, angleForLon(antiscion(p.lon)));
		ag.append('circle').attr('cx', ax).attr('cy', ay).attr('r', 3).attr('fill', 'none').attr('stroke', stroke).attr('stroke-width', 0.9).attr('opacity', 0.45)
			.append('title').text('映点 Spiegelpunkt · ' + (AstroText.AstroMsgCN[p.id] || p.id));
	});
}

export function drawDialLegend(root, rings, stroke, ringTone) {
	if (rings.length <= 1) return;
	// 图例文字曾继承父组 stroke(同色 1px 描边→发糊);g 层显式切断,组内 text/circle 全免疫。
	const legend = root.append('g').attr('stroke', 'none');
	rings.forEach((ring, ri) => {
		const ly = 12 + ri * 16;
		const tone = ringTone[ring.key] === 'currentColor' ? stroke : (ringTone[ring.key] || stroke);
		legend.append('circle').attr('cx', 10).attr('cy', ly).attr('r', 4).attr('fill', tone).attr('opacity', 0.9);
		legend.append('text').attr('x', 19).attr('y', ly).attr('dy', '0.35em').attr('font-size', 11).attr('fill', stroke).attr('opacity', 0.78).text(ring.label + (ring.key === 'natal' ? '（锁定）' : ''));
	});
	legend.append('text').attr('x', 10).attr('y', 12 + rings.length * 16 + 4).attr('dy', '0.35em').attr('font-size', 10).attr('fill', stroke).attr('opacity', 0.5).text('拖行运/太阳弧环或红指针');
}

export function drawHouseFrameLines(root, cx, cy, rInner, rOuter, stroke, opacity) {
	for (let h = 0; h < 6; h++) {
		const vis = h / 6 * 360;
		const [hx1, hy1] = polar(cx, cy, rInner, vis), [hx2, hy2] = polar(cx, cy, rOuter, vis);
		root.append('line').attr('x1', hx1).attr('y1', hy1).attr('x2', hx2).attr('y2', hy2).attr('stroke', stroke).attr('stroke-width', 0.8).attr('stroke-dasharray', '3 3').attr('opacity', opacity);
	}
}

export function renderRingPlanetGlyphs(g, ring, cx, cy, opts) {
	const { rOuter, rPlanet, baseSz, minGap, tone, dotRadius, tnpFontScale, textStrokeNone, angleForLon, titleFor, showTnp } = opts;
	const labels = [];
	const visible = (ring.points || []).filter((p) => showTnp || !AstroText.isUranian(p.id));
	const placed = spreadDialAngles(visible.map((p) => ({ p, displayAngle: angleForLon(p.lon) })), minGap);
	placed.forEach((item) => {
		const p = item.p;
		const [px, py] = polar(cx, cy, rOuter, item.displayAngle);
		const [lx, ly] = polar(cx, cy, rPlanet, item.glyphAngle);
		const { tnp, glyphCh } = resolvePlanetGlyphText(p.id);
		g.append('line').attr('x1', px).attr('y1', py).attr('x2', lx).attr('y2', ly).attr('stroke', tone).attr('stroke-width', 0.7).attr('opacity', 0.42);
		g.append('circle').attr('cx', px).attr('cy', py).attr('r', dotRadius).attr('fill', tone).attr('opacity', 0.85);
		let gl = appendPlanetGlyphD3(g, p.id, lx, ly, baseSz * 1.02, tone, 1);
		if (!gl) {
			gl = g.append('text').attr('x', lx).attr('y', ly).attr('text-anchor', 'middle').attr('dominant-baseline', 'central')
				.attr('font-size', tnp ? baseSz * tnpFontScale : baseSz).attr('fill', tone);
			if (textStrokeNone) gl.attr('stroke', 'none');
			gl.attr('font-family', tnp ? 'inherit' : AstroConst.AstroChartFont).attr('font-weight', tnp ? 600 : 400)
				.style('letter-spacing', tnp ? '0.3px' : '0').style('pointer-events', 'none')
				.text(glyphCh);
		}
		gl.append('title').text(titleFor(ring, p));
		labels.push({ node: gl, x: lx, y: ly });
		// 逆行 ℞ 小标(lonspeed<0):随环标签反向旋转保持竖直。
		if (p.speed != null && p.speed < 0) {
			const rxX = lx + baseSz * 0.5, rxY = ly - baseSz * 0.42;
			const rgL = appendMotionGlyphD3(g, 'retrograde', rxX, rxY, baseSz * 0.55, tone, 0.85);
			if (rgL) labels.push({ node: rgL, x: rxX, y: rxY });
		}
	});
	return labels;
}

export class UranianDialBase extends Component {
	svgPrefix = 'uradial_';
	ariaLabel = '量化盘';
	ringTone = COMMON_RING_TONE;
	allowInnerPointerFallback = false;

	constructor(props) {
		super(props);
		this.svgid = this.svgPrefix + randomStr(8);
		this.rotations = {};
		this.pointerAngle = 0;
		this._ringGroups = {};
		this._pointerG = null;
		this._drag = null;
		this.draw = this.draw.bind(this);
		this._onMove = this._onMove.bind(this);
		this._onUp = this._onUp.bind(this);
	}
	componentDidMount() {
		syncChartPalette(currentAppearance());
		this.draw();
		this._detachAppearance = watchChartAppearance(() => this.draw());
		if (typeof MutationObserver !== 'undefined' && typeof document !== 'undefined' && document.documentElement) {
			this._themeObserver = new MutationObserver(() => this.draw());
			this._themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'data-xuanyu-tone'] });
		}
	}
	componentDidUpdate(prev) {
		if (prev.base !== this.props.base || prev.rings !== this.props.rings || prev.size !== this.props.size || prev.showTnp !== this.props.showTnp || prev.showAntiscia !== this.props.showAntiscia
			|| prev.crossPointer !== this.props.crossPointer || prev.showHouseFrames !== this.props.showHouseFrames) {
			this.draw();
			this.emitReadout();
		} else if (prev.showSumPoints !== this.props.showSumPoints || prev.showArcOpenings !== this.props.showArcOpenings || prev.orb !== this.props.orb || prev.orbPersonal !== this.props.orbPersonal || prev.onlyPersonal !== this.props.onlyPersonal || prev.personal !== this.props.personal) {
			this.emitReadout();
		}
	}
	componentWillUnmount() { if (this._detachAppearance) { this._detachAppearance(); this._detachAppearance = null; } if (this._themeObserver) { this._themeObserver.disconnect(); this._themeObserver = null; } if (this._raf) { cancelAnimationFrame(this._raf); this._raf = null; } this._detach(); }

	rings() { return (this.props.rings && this.props.rings.length) ? this.props.rings : [{ key: 'natal', label: '本命', points: this.props.points || [] }]; }

	_metrics(evt) {
		const node = document.getElementById(this.svgid);
		if (!node) return null;
		const r = node.getBoundingClientRect();
		const scale = r.width / (this.props.size || 600) || 1;
		const dx = evt.clientX - (r.left + r.width / 2);
		const dy = evt.clientY - (r.top + r.height / 2);
		return { ang: Math.atan2(-dx, -dy) * 180 / Math.PI, rad: Math.hypot(dx, dy) / scale };
	}

	emitReadout() {
		const { base, orb, personal, onlyPersonal, showSumPoints, showArcOpenings, orbPersonal, crossPointer } = this.props;
		const ro = { personal, onlyPersonal, sum: !!showSumPoints, arc: !!showArcOpenings, orbPersonal };
		const armOffsets = this.readoutArmOffsets(base, crossPointer);
		const raw = [];
		this.rings().forEach((ring) => {
			const rot = this.rotations[ring.key] || 0;
			armOffsets.forEach((off) => {
				cursorReadout(ring.points || [], this.readoutCursorLon(rot, off, base), base, orb, ro)
					.forEach((h) => raw.push({ ...h, ring: ring.label, ringKey: ring.key, cross: off !== 0 }));
			});
		});
		const out = crossPointer ? this._mergeCrossHits(raw) : raw;
		out.sort((a, b) => a.sep - b.sep);
		if (this.props.onCursorChange) this.props.onCursorChange(out);
	}

	_mergeCrossHits(raw) {
		const keyOf = (h) => {
			const ids = h.kind === 'body' ? [h.id] : [h.a, h.b].slice().sort();
			return `${h.ringKey}|${h.kind}|${ids.join('+')}`;
		};
		const byKey = new Map();
		raw.forEach((h) => {
			const k = keyOf(h);
			const prev = byKey.get(k);
			if (!prev) { byKey.set(k, { ...h }); return; }
			if (h.sep < prev.sep) byKey.set(k, { ...h, cross: h.cross && prev.cross });
			else prev.cross = prev.cross && h.cross;
		});
		return Array.from(byKey.values());
	}

	applyRingRotation(key, R, emit) {
		this.rotations[key] = R;
		const rg = this._ringGroups[key];
		if (!rg) return;
		rg.group.attr('transform', `rotate(${-R}, ${this._cx}, ${this._cy})`);
		for (let i = 0; i < rg.labels.length; i++) { rg.labels[i].node.attr('transform', `rotate(${R}, ${rg.labels[i].x}, ${rg.labels[i].y})`); }
		if (emit && key === 'solararc' && this.props.onSaArc) { this.props.onSaArc(this.saArcFromRotation(R)); }
	}
	applyPointerAngle(A) {
		this.pointerAngle = A;
		if (this._pointerG) this._pointerG.attr('transform', `rotate(${-A}, ${this._cx}, ${this._cy})`);
		if (this._degText && this.formatPointerDeg) this._degText.text(this.formatPointerDeg(A));
	}
	_scheduleReadout() { if (this._raf) cancelAnimationFrame(this._raf); this._raf = requestAnimationFrame(() => this.emitReadout()); }
	_attach() { window.addEventListener('pointermove', this._onMove); window.addEventListener('pointerup', this._onUp); }
	_detach() { window.removeEventListener('pointermove', this._onMove); window.removeEventListener('pointerup', this._onUp); }

	_onDown(evt) {
		const m = this._metrics(evt);
		if (!m) return;
		if (m.rad > this._outerDragR) {
			this._drag = { type: 'pointer', ang0: m.ang, base: this.pointerAngle };
		} else {
			let pick = null;
			for (const ring of this.rings()) {
				if (ring.key === 'natal') continue;
				const rg = this._ringGroups[ring.key];
				if (rg && m.rad <= rg.outer + 4 && m.rad >= rg.inner - 4) { pick = ring.key; break; }
			}
			if (!pick) {
				if (!this.allowInnerPointerFallback) return;
				this._drag = { type: 'pointer', ang0: m.ang, base: this.pointerAngle };
			} else {
				this._drag = { type: 'ring', key: pick, ang0: m.ang, base: this.rotations[pick] || 0 };
			}
		}
		try { evt.target.setPointerCapture && evt.target.setPointerCapture(evt.pointerId); } catch (e) { /* noop */ }
		this._attach();
		d3.select('#' + this.svgid).style('cursor', 'grabbing');
	}
	_onMove(evt) {
		if (!this._drag) return;
		const m = this._metrics(evt);
		if (!m) return;
		const delta = m.ang - this._drag.ang0;
		if (this._drag.type === 'pointer') this.applyPointerAngle(this._drag.base + delta);
		else this.applyRingRotation(this._drag.key, this._drag.base + delta, true);
		this._scheduleReadout();
	}
	_onUp() { if (!this._drag) return; this._drag = null; this._detach(); d3.select('#' + this.svgid).style('cursor', 'grab'); this.emitReadout(); }

	_finalizeSvg(root, cx, cy, R, rings, stroke) {
		const hit = root.append('circle').attr('cx', cx).attr('cy', cy).attr('r', R).attr('fill', 'transparent').style('cursor', 'grab').style('pointer-events', 'all');
		hit.node().addEventListener('pointerdown', (e) => { e.preventDefault(); this._onDown(e); });
		rings.forEach((ring) => this.applyRingRotation(ring.key, this.rotations[ring.key] || 0));
		this.applyPointerAngle(this.pointerAngle);
		drawDialLegend(root, rings, stroke, this.ringTone);
	}

	render() {
		const size = this.props.size || 600;
		return <svg role="img" aria-label={this.ariaLabel} id={this.svgid} viewBox={`0 0 ${size} ${size}`} width={size} height={size} className="xuanyu-uranian-dial xq-chart-renderer xq-chart-renderer-astro" style={{ maxWidth: '100%', height: 'auto', display: 'block', margin: '0 auto', touchAction: 'none', textRendering: 'geometricPrecision', fontFeatureSettings: '"liga" 1, "dlig" 1, "calt" 1' }} />;
	}
}

export class UranianTrueDialBase extends UranianDialBase {
	ringTone = { ...COMMON_RING_TONE, transit: 'var(--xy-chart-danger)', solararc: 'var(--xy-chart-aspect-120)' };
	allowInnerPointerFallback = true;
	houseFrameOpacity = 0.22;
	centerSuffix = '模数';
	degPrefix = '模';
	hasFoldRing = false;

	constructor(props) {
		super(props);
		this.svgid = this.svgPrefix + randomStr(8);
	}
	readoutArmOffsets(base, crossPointer) { return crossPointer ? [0, 22.5, -22.5, 67.5, -67.5].map((o) => o * base / 360) : [0]; }
	readoutCursorLon(rot, off) { return norm360(norm360(this.pointerAngle - rot) + off); }
	saArcFromRotation(R) { return ((R % 360) + 360) % 360; }
	formatPointerDeg(A) { return `${norm360(A).toFixed(1)}° · ${this.degPrefix} ${(norm360(A) % this.props.base).toFixed(1)}°`; }

	draw() {
		const { base, showTnp } = this.props;
		const rings = this.rings();
		const size = this.props.size || 600;
		const cx = size / 2, cy = size / 2;
		this._cx = cx; this._cy = cy;
		const R = size / 2 - 14;
		const Rtick = R - 4;
		const Rsign = R - Math.max(22, size * 0.034);
		const Rringtop = Rsign - 14;
		this._outerDragR = Rringtop;
		const Rcen = Math.max(58, size * 0.14);
		const RfoldRing = this.hasFoldRing ? Rcen + Math.max(18, size * 0.04) : Rcen;
		const stroke = 'currentColor';
		this._ringGroups = {};
		const svg = d3.select('#' + this.svgid);
		svg.selectAll('*').remove();
		const root = svg.append('g').attr('color', 'var(--xy-chart-stroke, currentColor)');

		root.append('circle').attr('cx', cx).attr('cy', cy).attr('r', R).attr('fill', 'none').attr('stroke', stroke).attr('stroke-width', 1.3).attr('opacity', 0.9);
		root.append('circle').attr('cx', cx).attr('cy', cy).attr('r', Rsign + 1).attr('fill', 'none').attr('stroke', stroke).attr('stroke-width', 0.8).attr('opacity', 0.4);
		for (let s = 0; s < 12; s++) {
			const sigName = AstroConst.LIST_SIGNS[s];
			const a0 = s * 30;
			const [lx, ly] = polar(cx, cy, Rsign - (Rsign - Rringtop) * 0.5 + 6, a0 + 15);
			appendZodiacGlyphD3(root, sigName, lx, ly, Math.max(13, size * 0.02), AstroConst.AstroColor[sigName] || stroke, 0.72);
			const [bx, by] = polar(cx, cy, R, a0), [bx2, by2] = polar(cx, cy, Rringtop, a0);
			root.append('line').attr('x1', bx).attr('y1', by).attr('x2', bx2).attr('y2', by2).attr('stroke', stroke).attr('stroke-width', 0.7).attr('opacity', 0.3);
		}
		for (let k = 0; k < 360; k += 1) {
			const isLong = (k % 30 === 0), isMed = (k % 10 === 0);
			if (!isMed && size < 620) continue;
			const r2 = Rtick - (isLong ? 9 : isMed ? 6 : 3);
			const [x1, y1] = polar(cx, cy, Rtick, k), [x2, y2] = polar(cx, cy, r2, k);
			root.append('line').attr('x1', x1).attr('y1', y1).attr('x2', x2).attr('y2', y2).attr('stroke', stroke).attr('stroke-width', isLong ? 1.2 : 0.6).attr('opacity', isLong ? 0.8 : isMed ? 0.5 : 0.28);
			if (isLong) { const [nx, ny] = polar(cx, cy, Rtick - 16, k); root.append('text').attr('x', nx).attr('y', ny).attr('dy', '0.35em').attr('text-anchor', 'middle').attr('font-size', 9).attr('fill', stroke).attr('opacity', 0.7).text(k); }
		}

		if (this.props.showHouseFrames) drawHouseFrameLines(root, cx, cy, Rcen, Rringtop, stroke, this.houseFrameOpacity);

		const band = Rringtop - RfoldRing - 12;
		const per = band / rings.length;
		rings.forEach((ring, ri) => {
			const rInner = RfoldRing + 12 + ri * per;
			const rOuter = rInner + per;
			const rPlanet = (rOuter + rInner) / 2;
			const tone = this.ringTone[ring.key] || stroke;
			const g = root.append('g').style('cursor', ring.key === 'natal' ? 'default' : 'grab');
			g.append('circle').attr('cx', cx).attr('cy', cy).attr('r', rOuter).attr('fill', 'none').attr('stroke', tone).attr('stroke-width', 0.6).attr('opacity', 0.22);
			const baseSz = Math.min(18, Math.max(12, per * 0.36));
			const minGap = Math.min(16, (baseSz * 1.25) / Math.max(60, rPlanet) * 180 / Math.PI);
			const labels = renderRingPlanetGlyphs(g, ring, cx, cy, {
				rOuter, rPlanet, baseSz, minGap, tone, dotRadius: 1.8, tnpFontScale: 0.8, textStrokeNone: false, showTnp,
				angleForLon: norm360,
				titleFor: (rg, p) => rg.label + ' · ' + glyphTip(p.id) + ' ' + norm360(p.lon).toFixed(2) + '°',
			});
			this.drawExtraRingLayer?.(g, ring, tone, baseSz, labels, cx, cy, base, showTnp, RfoldRing);
			this._ringGroups[ring.key] = { group: g, labels, inner: rInner, outer: rOuter };
			this.rotations[ring.key] = this.rotations[ring.key] || 0;
		});

		this.drawAfterRings?.(root, cx, cy, stroke, RfoldRing);
		if (this.props.showAntiscia) drawAntisciaMarks(root, this._ringGroups['natal'], rings, cx, cy, showTnp, stroke, norm360);

		root.append('circle').attr('cx', cx).attr('cy', cy).attr('r', Rcen).attr('fill', 'var(--xy-chart-disc, var(--xy-surface))').attr('stroke', stroke).attr('stroke-width', 0.8).attr('opacity', 0.85);
		drawAdaptiveScaleTicks(root, cx, cy, Rcen, Rcen - 17, base, stroke, {
			minorLen: 5, majorLen: 9, minorWidth: 0.5, minorOpacity: 0.35, majorWidth: 1, majorOpacity: 0.7, fontSize: 8.5, textOpacity: 0.65,
		});
		root.append('text').attr('x', cx).attr('y', cy - 7).attr('text-anchor', 'middle').attr('font-size', 10).attr('fill', stroke).attr('opacity', 0.5).text(`${dialBaseDegText(base)} ${this.centerSuffix}`);
		this._degText = root.append('text').attr('x', cx).attr('y', cy + 9).attr('text-anchor', 'middle').attr('font-size', 11).attr('font-weight', 600).attr('fill', POINTER_COLOR).attr('opacity', 0.9);

		const pg = root.append('g').style('cursor', 'grab');
		this._pointerG = pg;
		const [tipx, tipy] = polar(cx, cy, R + 3, 0);
		pg.append('line').attr('x1', cx).attr('y1', Rcen ? (cy - Rcen) : cy).attr('x2', tipx).attr('y2', tipy).attr('stroke', POINTER_COLOR).attr('stroke-width', 1.6).attr('opacity', 0.9);
		pg.append('polygon').attr('points', `${tipx},${tipy} ${tipx - 5},${tipy + 11} ${tipx + 5},${tipy + 11}`).attr('fill', POINTER_COLOR);
		const [hx, hy] = polar(cx, cy, R - 6, 0);
		pg.append('circle').attr('cx', hx).attr('cy', hy).attr('r', 5).attr('fill', POINTER_COLOR).attr('opacity', 0.92).append('title').text('拖动红指针扫描');
		if (this.props.crossPointer) {
			[22.5, -22.5, 67.5, -67.5].forEach((o) => {
				const d = o * base / 360;
				const [a1x, a1y] = polar(cx, cy, R + 1, d), [a2x, a2y] = polar(cx, cy, Rringtop, d);
				pg.append('line').attr('x1', a1x).attr('y1', a1y).attr('x2', a2x).attr('y2', a2y).attr('stroke', POINTER_COLOR).attr('stroke-width', 0.9).attr('stroke-dasharray', '4 3').attr('opacity', 0.5);
			});
		}

		this._finalizeSvg(root, cx, cy, R, rings, stroke);
	}
}
