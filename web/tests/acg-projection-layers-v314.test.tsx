import { describe, it, expect } from 'vitest';
import { geoPath, geoOrthographic, geoEquirectangular, geoMercator, select } from 'd3';
import AcgD3Map from '../src/platform/acg/AcgD3Map.jsx';
import { climesLines } from '../src/platform/acg/acgLayers.js';
import { isRealAcgEclipse } from '../src/platform/acg/acgPanelModel';
import oracle from '../../rust/horosa-western/test-data/acg-eclipse-v314.json';

const eclipse = oracle.cases.find(c => c.name === 'total-2017-west-zone')!.expected!;
function map(projection: any, props = {}) {
  const page: any = new AcgD3Map({ projection: 'orthographic', climes: 'klimata', climesObliquity: 'ptolemy', ...props });
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  page.projection = projection; page.path = geoPath(projection); page.size = { w: 800, h: 400 };
  page.geoG = select(svg).append('g'); page.labelG = select(svg).append('g');
  return { page, svg };
}

describe('v3.14 geographic overlay visibility', () => {
  it('clips the greatest-eclipse marker on the hidden hemisphere and shows it after rotating the globe', () => {
    const projection = geoOrthographic().translate([400, 200]).scale(190).clipAngle(90);
    const { page, svg } = map(projection);
    const data = { eclipse: { ...eclipse, greatest: { lon: 150, lat: 10 } } };
    expect(page.path({ type: 'Point', coordinates: [150, 10] })).toBeNull();
    page.drawEclipse(data, page.theme);
    expect(svg.querySelectorAll('circle')).toHaveLength(0);
    page.geoG.selectAll('*').remove(); projection.rotate([-150, 0]);
    page.drawEclipse(data, page.theme);
    expect(svg.querySelectorAll('circle')).toHaveLength(1);
  });

  it('anchors all seven climate labels on the visible part of their latitude instead of projecting the back of the globe', () => {
    const projection = geoOrthographic().rotate([0, -15]).translate([400, 200]).scale(190).clipAngle(90);
    const { page, svg } = map(projection);
    page.drawClimes({ meta: { obliquity: 23.44 } }, page.theme);
    const labels = [...svg.querySelectorAll('.acg-clime-label')];
    expect(labels).toHaveLength(7);
    const rows = climesLines('klimata', 'ptolemy', 23.44).filter((r: any) => r.kind === 'center');
    rows.forEach((row: any, index: number) => {
      const lon = row.band % 2 ? -172 : -112;
      expect(page.path({ type: 'Point', coordinates: [lon, row.lat] })).toBeNull();
      const old = projection([lon, row.lat])!;
      expect(labels[index].getAttribute('transform')).not.toBe(`translate(${(old[0] + 4).toFixed(1)},${old[1].toFixed(1)})`);
    });
  });

  it.each([geoEquirectangular, geoMercator])('retains the real greatest point on flat projections', make => {
    const projection = make().translate([400, 200]).scale(100);
    const { page, svg } = map(projection);
    page.drawEclipse({ eclipse }, page.theme);
    const point = svg.querySelector('circle')!;
    const expected = projection([eclipse.greatest.lon, eclipse.greatest.lat])!;
    expect(Number(point.getAttribute('cx'))).toBeCloseTo(expected[0], 8);
    expect(Number(point.getAttribute('cy'))).toBeCloseTo(expected[1], 8);
    expect([...svg.querySelectorAll('path')].every(path => !/NaN|Infinity/.test(path.getAttribute('d') || ''))).toBe(true);
  });

  it('requires a measured birth obliquity for improved climate curves while allowing the explicit classical constants',()=>{
    const {page,svg}=map(geoEquirectangular(),{climesObliquity:'date'});
    page.drawClimes(null,page.theme);
    expect(svg.querySelectorAll('path')).toHaveLength(0);
    page.props={...page.props,climesObliquity:'ptolemy'};
    page.drawClimes(null,page.theme);
    expect(svg.querySelectorAll('path')).toHaveLength(21);
  });
});

describe('optional eclipse payload validation', () => {
  it('accepts real central and partial paths and a central path with unavailable envelope', () => {
    for (const c of oracle.cases) if (c.expected) expect(isRealAcgEclipse(c.expected, c.expected.which, c.expected.filter), c.name).toBe(true);
    expect(isRealAcgEclipse({ ...eclipse, north: null, south: [] }, 'prenatal', 'any')).toBe(true);
  });
  it('rejects absent, coerced, stale and malformed overlays independently from the base map', () => {
    for (const value of [null, {}, { ...eclipse, greatest: { lat: null, lon: 10 } },
      { ...eclipse, greatest: { lat: 0, lon: 200 } }, { ...eclipse, jd: '2457987' },
      { ...eclipse, track: [{ lat: 0, lon: 0 }] }, { ...eclipse, north: [{ lat: Infinity, lon: 0 }] },
      { ...eclipse, daysFromBirth: 1 }, { ...eclipse, type: 'partial', central: true }]) {
      expect(isRealAcgEclipse(value, 'prenatal', 'any')).toBe(false);
    }
    expect(isRealAcgEclipse(eclipse, 'postnatal', 'any')).toBe(false);
    expect(isRealAcgEclipse(eclipse, 'prenatal', 'central')).toBe(false);
  });
});
