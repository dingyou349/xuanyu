// 汉堡学派 / 乌拉尼亚盘面与面板高定精雕矢量适配器
// 全面委托至全站单一矢量事实源：shared/design/planetGlyphs.ts、zodiacGlyphs.ts 与 aspectGlyphs.ts。
// D3 盘面一律走 appendPlanetGlyphD3 / appendZodiacGlyphD3 / appendMotionGlyphD3 以封闭 fillRule="evenodd" <path> 直插。
import React from 'react';
import * as AstroConst from '../../astroClassical/astroConst';
import { resolvePlanetGlyph } from '../../../../../shared/design/planetGlyphs';
import { resolveZodiacSign } from '../../../../../shared/design/zodiacGlyphs';
import { resolveMotionGlyph } from '../../../../../shared/design/aspectGlyphs';
import { PlanetIcon } from '../../../components/shared/PlanetIcon';

function appendEngravedPathsD3(parent, paths, x, y, px, color, opacity, attrs = {}) {
	if (!parent || !paths || !paths.length) return null;
	const outer = parent.append('g');
	Object.entries(attrs).forEach(([k, v]) => {
		if (v !== undefined && v !== null) outer.attr(k, v);
	});
	const s = px / 24;
	const inner = outer.append('g')
		.attr('transform', `translate(${x - px / 2}, ${y - px / 2}) scale(${s})`)
		.attr('fill', color || 'currentColor')
		.attr('stroke', 'none')
		.style('pointer-events', 'none');
	if (opacity !== undefined && opacity !== null) inner.attr('opacity', opacity);
	paths.forEach((d) => {
		inner.append('path').attr('d', d).attr('fill-rule', 'evenodd').attr('clip-rule', 'evenodd');
	});
	return outer;
}

export function appendZodiacGlyphD3(parent, sign, x, y, px, color, opacity = 1) {
	const spec = resolveZodiacSign(sign);
	if (!spec) return null;
	return appendEngravedPathsD3(parent, spec.paths, x, y, px, color, opacity, {
		'data-zodiac-sign': spec.id,
		'data-vector-sign': spec.id,
	});
}

export function appendPlanetGlyphD3(parent, id, x, y, px, color, opacity = 1) {
	if (id === AstroConst.ARIES_POINT) {
		return appendZodiacGlyphD3(parent, 'Aries', x, y, px, color, opacity);
	}
	const spec = resolvePlanetGlyph(id);
	if (!spec) return null;
	return appendEngravedPathsD3(parent, spec.paths, x, y, px, color, opacity, {
		'data-planet-id': spec.id,
		'data-vector-planet': spec.id,
	});
}

export function appendMotionGlyphD3(parent, motion, x, y, px, color, opacity = 0.85) {
	const spec = resolveMotionGlyph(motion);
	if (!spec) return null;
	return appendEngravedPathsD3(parent, spec.paths, x, y, px, color, opacity, {
		'data-motion-id': spec.id,
	});
}

export function tnpGlyph(id, size, color) {
	const spec = resolvePlanetGlyph(id);
	if (!spec) return null;
	return (
		<PlanetIcon
			planet={spec.id}
			size={size || 16}
			style={color ? { color } : undefined}
		/>
	);
}
