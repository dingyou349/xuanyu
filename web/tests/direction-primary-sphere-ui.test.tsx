import { chooseSelectValue } from './helpers/select';
import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, waitFor, cleanup, fireEvent } from '@testing-library/react';
import {
  spherical, dot, cross, normalize, northOf, eastOf, zenithOf,
  primaryPositionCircle, originalCircleKind, originalSignificatorBaseId,
  originalEclipticPoint, originalEclipticRing, originalEclipticZodiacTicks,
  originalEquatorialHourCircles, originalEquatorialDeclinationCircles,
  originalZodiacLabelPositions, originalZodiacGlyphs, ORIGINAL_ZODIAC_GLYPHS,
  originalPromissorSpin, originalPromissorEq, originalPrimaryArcPath, rotateByArc,
  originalPrimaryAnimationEndpoint, originalPrimaryAngularGap, originalPrimaryEncounterGap,
  originalPrimaryStarfield, originalPrimaryViewTarget, primaryOuterViewFov,
} from '../src/direction/astroPrimarySphereGeometry';
import { AstroOriginalPrimaryEvent3DSphere } from '../src/direction/AstroOriginalPrimaryEvent3DSphere';
import { PrimaryDirSpherePanel } from '../src/direction/AstroPrimarySkyOriginalPanels';
import { AstroPrimaryDirectedEventPanel as DirectEventPanel } from '../src/direction/AstroPrimaryDirectedEventPanel';
import { primaryNatalKey, writePrimaryEvent, readPrimaryEvent } from '../src/direction/primaryEventSelection';
import { readPdSession, writePdSession } from '../src/direction/pdSettingsSession';
import { clearDirectionCalculationCacheSource, setDirectionCalculationCacheSource } from '../src/direction/directionCalculationCache';
import { invokeUniversalBackendRpc, isTauri } from '../src/platform/tauriBridge';
import { houseCusps, cuspSystemOfFrame, eclLonToEq } from '../src/direction/pdHouseCuspsOriginal';

const native = vi.hoisted(() => ({ tauri: true, invoke: vi.fn() }));
vi.mock('../src/platform/tauriBridge', () => ({
  isTauri: vi.fn(() => native.tauri),
  invokeUniversalBackendRpc: native.invoke,
}));

const approx = (a: number, b: number, t = 1e-9) => expect(Math.abs(a - b)).toBeLessThan(t);
const natalParams = {
  date: '1990/02/28', time: '23:31:00', zone: '+08:00',
  lat: 31.23, lon: 121.48, hsys: 0, zodiacal: 0, siderealAyanamsa: 'lahiri',
};
const natal = {
  params: natalParams,
  result: { chart: { objects: [{ id: 'Sun', lon: 330.1 }, { id: 'Moon', lon: 45.2 }], houses: [{ id: 'House1', lon: 10 }] } },
};
const markers = [{
  id: 'FS_Aldebaran_0', role: 'promittor' as const, kind: 'star',
  natal: { lon: 69.01, lat: .34, ra: 70.12, decl: 21.5, raZ: 69.6, declZ: 21.4 },
  directed: { lon: 80.5, lat: .34, ra: 82.62, decl: 21.5, raZ: 82.1, declZ: 21.4, lonZ: 80.5 },
}, {
  id: 'N_Pars Spirit_0', role: 'significator' as const, kind: 'lot',
  natal: { lon: 350.125, lat: 0, ra: 345.1, decl: -3.2, raZ: 345.1, declZ: -3.2 },
  directed: { lon: 10.5, lat: 0, ra: 357.6, decl: -3.2, raZ: 357.6, declZ: -3.2, lonZ: 10.5 },
}];

void PrimaryDirSpherePanel;

describe('主限三维球面几何与三维同步', () => {
  beforeEach(() => {
    native.tauri = true;
    vi.mocked(isTauri).mockReturnValue(true);
    sessionStorage.clear();
  });

  it('手机可读的事件信息随所选真实事件变化，静态天球不显示', () => {
    const props = {
      ramc: 100, natalRamc: 100, latitude: 30, obliquity: 23.44,
      arc: -.2, projection: 'ptolemy', category: 'Z', significatorId: 'N_North Node_0', objects: [],
    };
    const selected = [{
      ...markers[0], id: 'S_Pluto_90', kind: 'aspect',
      natal: { lon: 317.083333, lat: 15.283333, ra: 319.533333, decl: -15.716667, raZ: 319.533333, declZ: -15.716667 },
    }, { ...markers[1], id: 'N_North Node_0', kind: 'planet' }];
    const view = render(<AstroOriginalPrimaryEvent3DSphere {...props} markers={selected} />);
    const details = screen.getByLabelText('主限天球事件标注');
    expect(details.textContent).toContain('迫星·冥王星·90°');
    expect(details.textContent).toContain('应星·北交');
    expect(details.textContent).toContain('λ=317°05′ β=15°17′');
    view.rerender(<AstroOriginalPrimaryEvent3DSphere {...props} markers={[]} staticMode />);
    expect(screen.queryByLabelText('主限天球事件标注')).toBeNull();
  });

  it('窄屏外视保留球体边距，桌面沿用原版视角', () => {
    const apparent = Math.tan(Math.asin(1 / 2.75));
    for (const width of [264, 334]) {
      const half = primaryOuterViewFov(45, width, width) * Math.PI / 360;
      expect(apparent / Math.tan(half)).toBeLessThan(.92);
    }
    const width = 430, height = 680;
    const tallHalf = primaryOuterViewFov(45, width, height) * Math.PI / 360;
    expect(apparent / (Math.tan(tallHalf) * width / height)).toBeLessThan(.92);
    expect(primaryOuterViewFov(45, 620, 390)).toBe(45);
  });

  it('Windows星空固定LCG 20260717 × 260组，复挂载不漂移', () => {
    const stars = originalPrimaryStarfield();
    expect(stars).toHaveLength(260);
    expect(originalPrimaryStarfield()).toEqual(stars);
    for (const [i, ra, decl, mag] of [
      [0, 117.40200318396091, 10.996314267076121, .35296889254823327],
      [1, 281.4972554985434, 14.212429307131366, .8976701672654599],
      [2, 241.6447844915092, 3.149734507074949, .8595275022089481],
      [3, 90.60563600622118, 30.463367103806394, .30712513462640345],
    ]) {
      approx(stars[i].ra, ra, 1e-10);
      approx(stars[i].decl, decl, 1e-10);
      approx(stars[i].mag, mag, 1e-10);
    }
    for (const star of stars) {
      expect(star.mag).toBeGreaterThanOrEqual(0);
      expect(star.mag).toBeLessThan(1);
      approx(Math.hypot(star.position.x, star.position.y, star.position.z), 1);
    }
  });

  it('Windows六圈分层和标签独立开关使用持久化key，恢复时逐字段校验', () => {
    const key = 'horosa.pdsphere.frameLayers';
    const before = localStorage.getItem(key);
    try {
      localStorage.removeItem(key);
      const props = {
        ramc: 112.5, natalRamc: 100, latitude: 32, obliquity: 23.44, arc: 12.5,
        projection: 'campanus', category: 'Z', significatorId: 'N_Moon_0', objects: [], markers,
      };
      const view = render(<AstroOriginalPrimaryEvent3DSphere {...props} />);
      const toggles = [
        '主限三维显示真实黄道及12星座刻度', '主限三维显示赤道大圆', '主限三维显示赤道网格',
        '主限三维显示地平圈', '主限三维显示子午圈', '主限三维显示卯酉圈', '主限三维显示星座及宫位标签',
      ];
      for (const name of toggles) {
        const input = screen.getByRole('checkbox', { name });
        expect(input, name).toBeChecked();
        fireEvent.click(input);
        expect(input, name).not.toBeChecked();
      }
      expect(JSON.parse(localStorage.getItem(key)!)).toEqual({
        ecliptic: false, equator: false, grid: false, horizon: false, meridian: false, primeVertical: false, labels: false,
      });
      view.unmount();
      const again = render(<AstroOriginalPrimaryEvent3DSphere {...props} />);
      for (const name of toggles) expect(screen.getByRole('checkbox', { name })).not.toBeChecked();
      again.unmount();
    } finally {
      if (before === null) localStorage.removeItem(key);
      else localStorage.setItem(key, before);
    }
  });

  it('三档视角金标：外视经纬、面南北点20°仰角、球心朝东', () => {
    const ramc = 100, phi = 32, R = 1.1, D = R * 2.75;
    const globe = originalPrimaryViewTarget('globe', ramc, phi, R);
    const g = spherical(-58, 24);
    approx(globe.pos.x, g.x * D); approx(globe.pos.y, g.y * D); approx(globe.pos.z, g.z * D);
    expect(globe.fov).toBe(45);
    const obs = originalPrimaryViewTarget('observer', ramc, phi, R);
    const zen = zenithOf(ramc, phi), north = northOf(ramc, phi)!;
    approx(dot(obs.up, zen), 1);
    approx(dot(obs.pos, zen) / D, Math.sin(20 * Math.PI / 180));
    approx(dot(obs.pos, north) / D, Math.cos(20 * Math.PI / 180));
    expect(obs.fov).toBe(45);
    const center = originalPrimaryViewTarget('center', ramc, phi, R);
    approx(Math.hypot(center.pos.x, center.pos.y, center.pos.z), R * .02);
    approx(dot(center.look, eastOf(ramc)) / R, 1);
    expect(center.fov).toBe(70);
  });

  it('三维星空与三档视角偏好均可关闭/切换持久化，无WebGL不伪造', () => {
    localStorage.removeItem('horosa.pdsphere.starfield');
    localStorage.removeItem('horosa.pdsphere.viewMode');
    const { unmount } = render(<AstroOriginalPrimaryEvent3DSphere
      ramc={112.5} natalRamc={100} latitude={32} obliquity={23.44} arc={12.5}
      projection="campanus" category="Z" significatorId="N_Moon_0" objects={[]} markers={markers} />);
    const sky = screen.getByRole('checkbox', { name: '主限三维程序化星空' });
    expect(sky).toBeChecked();
    fireEvent.click(sky);
    expect(sky).not.toBeChecked();
    expect(localStorage.getItem('horosa.pdsphere.starfield')).toBe('off');
    expect(screen.getByRole('combobox', { name: '主限三维观察视角' })).toHaveAttribute('data-slot', 'select-trigger');
    chooseSelectValue('主限三维观察视角', 'observer');
    expect(localStorage.getItem('horosa.pdsphere.viewMode')).toBe('observer');
    chooseSelectValue('主限三维观察视角', 'center');
    expect(screen.getByLabelText('主限三维视角说明').textContent).toContain('球心环视');
    unmount();
    localStorage.removeItem('horosa.pdsphere.starfield');
    localStorage.removeItem('horosa.pdsphere.viewMode');
  });

  it('球面坐标严格采用sph：东点 -Z, 北天极 +Y', () => {
    const east = spherical(90, 0), north = spherical(0, 90);
    approx(east.x, 0); approx(east.y, 0); approx(east.z, -1);
    approx(north.x, 0); approx(north.y, 1); approx(north.z, 0);
    const z = zenithOf(100, 32), e = eastOf(100), n = northOf(100, 32)!;
    approx(dot(z, e), 0); approx(dot(z, n), 0); approx(dot(e, n), 0);
    approx(Math.hypot(n.x, n.y, n.z), 1);
  });

  it('三维黄道145点+12星座刻度采用真黄赤交角，位置圈用平均角', () => {
    const trueEps = 23.442512497531567, meanEps = 23.44055439492448;
    const ring = originalEclipticRing(trueEps), ticks = originalEclipticZodiacTicks(trueEps);
    expect(ring).toHaveLength(145); expect(ticks).toHaveLength(12);
    approx(dot(ring[0], ring[144]), 1, 1e-10);
    approx(dot(ring[0], ticks[0]), 1, 1e-12);
    for (let i = 0; i < 12; i++) approx(dot(ticks[i], ring[i * 12]), 1, 1e-12);
    const vernal = originalEclipticPoint(0, trueEps);
    approx(vernal.x, 1, 1e-12); approx(vernal.y, 0, 1e-12); approx(vernal.z, 0, 1e-12);
    const p30 = originalEclipticPoint(30, trueEps), p90 = originalEclipticPoint(90, trueEps);
    approx(p30.y, Math.sin(11.473481518795 * Math.PI / 180), 1e-11);
    approx(p90.y, Math.sin(trueEps * Math.PI / 180), 1e-12);
    expect(Math.abs(p90.y - originalEclipticPoint(90, meanEps).y)).toBeGreaterThan(.00002);
    expect(primaryPositionCircle('ecliptic-meridian', 120, 31, meanEps, { ra: 145, decl: 12 })).toHaveLength(1);
  });

  it('赤道网格12时圈含24方向、赤纬4纬圈并全是单位真球面', () => {
    const hours = originalEquatorialHourCircles(), decls = originalEquatorialDeclinationCircles();
    expect(hours).toHaveLength(12); expect(decls).toHaveLength(4);
    for (let h = 0; h < 12; h++) {
      expect(hours[h]).toHaveLength(97);
      const meridian = hours[h];
      approx(dot(meridian[0], spherical(0, 90)), 1, 1e-12);
      approx(dot(meridian[48], spherical(0, 90)), -1, 1e-12);
      approx(dot(meridian[24], spherical(h * 15, 0)), 1, 1e-12);
      for (const pt of meridian) approx(Math.hypot(pt.x, pt.y, pt.z), 1, 1e-10);
    }
    for (let i = 0; i < decls.length; i++) {
      expect(decls[i]).toHaveLength(121);
      const lat = Math.asin(decls[i][0].y) * 180 / Math.PI;
      approx(lat, [-60, -30, 30, 60][i], 1e-9);
      for (const pt of decls[i]) approx(Math.hypot(pt.x, pt.y, pt.z), 1, 1e-10);
    }
    expect(ORIGINAL_ZODIAC_GLYPHS.join('')).toBe('abcdefghijkl');
    expect(originalZodiacGlyphs(180).join('')).toBe('ghijklabcdef');
    expect(originalZodiacGlyphs(-30).join('')).toBe('labcdefghijk');
    expect(originalZodiacGlyphs(Infinity).join('')).toBe('abcdefghijkl');
    const labels = originalZodiacLabelPositions(23.442512497531567);
    expect(labels).toHaveLength(12);
    for (let i = 0; i < 12; i++) approx(dot(labels[i], originalEclipticPoint(15 + i * 30, 23.442512497531567)), 1, 1e-12);
  });

  it('pdHouseCusps 数值金标：十种宫制/十二宫原样，对宫严格180度', () => {
    const goldens: [string, number[], boolean][] = [
      ['alcabitius', [99.836100643, 121.505026243, 144.490410764, 168.939809519, 208.824356227, 245.651073587, 279.836100643, 301.505026243, 324.490410764, 348.939809519, 28.824356227, 65.651073587], true],
      ['regiomontanus', [99.836100643, 124.391074868, 148.036405972, 168.939809519, 212.603225137, 251.264814923, 279.836100643, 304.391074868, 328.036405972, 348.939809519, 32.603225137, 71.264814923], true],
      ['topocentric', [99.836100643, 119.536951083, 141.536707201, 168.939809519, 204.277891984, 244.161273199, 279.836100643, 299.536951083, 321.536707201, 348.939809519, 24.277891984, 64.161273199], true],
      ['placidus', [99.836100643, 119.630602055, 141.562932996, 168.939809519, 204.286990971, 244.295974324, 279.836100643, 299.630602055, 321.562932996, 348.939809519, 24.286990971, 64.295974324], true],
      ['porphyry', [99.836100643, 122.870670269, 145.905239894, 168.939809519, 205.905239894, 242.870670269, 279.836100643, 302.870670269, 325.905239894, 348.939809519, 25.905239894, 62.870670269], true],
      ['meridian', [80.656344720, 108.309499075, 137.385523101, 168.939809519, 201.460255410, 232.244823815, 260.656344720, 288.309499075, 317.385523101, 348.939809519, 21.460255410, 52.244823815], true],
      ['wholesign', [90, 120, 150, 180, 210, 240, 270, 300, 330, 0, 30, 60], true],
      ['campanus', [99.836100643, 127.275539265, 147.959587137, 168.939809519, 197.408129397, 239.130375744, 279.836100643, 307.275539265, 327.959587137, 348.939809519, 17.408129397, 59.130375744], true],
      ['morinus', [78.939809519, 111.460255410, 142.244823815, 170.656344720, 198.309499075, 227.385523101, 258.939809519, 291.460255410, 322.244823815, 350.656344720, 18.309499075, 47.385523101], true],
      ['koch', [99.836100643, 123.420713418, 146.106886230, 168.939809519, 216.285631344, 252.576897808, 279.836100643, 303.420713418, 326.106886230, 348.939809519, 36.285631344, 72.576897808], true],
    ];
    for (const [frame, expected, full] of goldens) {
      const r = houseCusps(cuspSystemOfFrame(frame), 349.8327093250319, 39.9, 23.440626);
      expect(r.full).toBe(full); expect(r.cusps).toHaveLength(12);
      for (let i = 0; i < 12; i++) {
        if (Number.isNaN(expected[i])) { expect(r.cusps[i], frame).toBeNull(); continue; }
        const got = r.cusps[i];
        expect(got, frame).not.toBeNull();
        approx(Math.abs(got! - expected[i]), 0, 1e-7);
      }
      for (let i = 0; i < 6; i++) {
        if (r.cusps[i] === null) continue;
        approx((r.cusps[i + 6]! - r.cusps[i]! + 360) % 360, 180, 1e-7);
      }
    }
    expect(cuspSystemOfFrame('equal_hour_circle')).toBe('meridian');
    const eq = eclLonToEq(houseCusps('placidus', 349.8327093250319, 39.9, 23.440626).cusps[0]!, 23.440626);
    approx(eq.ra, 99.914043313, 1);
  });

  it('地平、子午、卯酉及其位置圈都位于真实三维大圆', () => {
    const frame = { armc: 100, phi: 32, eps: 23.4 }, sig = { ra: 145, decl: 12 };
    for (const kind of ['horizon-east', 'meridian', 'prime-vertical', 'position-circle', 'ecliptic-meridian', 'hour-circle'] as const) {
      const segments = primaryPositionCircle(kind, frame.armc, frame.phi, frame.eps, sig);
      expect(segments).toHaveLength(1); expect(segments[0]).toHaveLength(129);
      for (const point of segments[0]) approx(Math.hypot(point.x, point.y, point.z), 1, 1e-8);
    }
    const pos = primaryPositionCircle('position-circle', 100, 32, 23.4, sig)[0];
    approx(dot(normalize(cross(pos[0], pos[32]))!, spherical(sig.ra, sig.decl)), 0, 1e-8);
  });

  it('7类位置圈语义完整，Placidus／Topocentric 禁止伪大圆', () => {
    expect(originalCircleKind('N_Asc_0', 'placidus')).toBe('horizon-east');
    expect(originalCircleKind('N_MC_0', 'placidus')).toBe('meridian');
    expect(originalCircleKind('N_Vertex_0', 'placidus')).toBe('prime-vertical');
    expect(originalCircleKind('N_Spica_0', 'placidus')).toBe('sampled');
    expect(originalCircleKind('N_Moon_0', 'topocentric')).toBe('sampled');
    expect(originalCircleKind('N_Moon_0', 'horizontal')).toBe('sampled');
    expect(originalCircleKind('N_Moon_0', 'koch')).toBe('sampled');
    expect(originalCircleKind('N_Spica_0', 'campanus')).toBe('position-circle');
    expect(originalCircleKind('N_Moon_0', 'regiomontanus')).toBe('position-circle');
    expect(originalCircleKind('N_Moon_0', 'in_zodiaco_lon')).toBe('ecliptic-meridian');
    expect(originalCircleKind('N_Moon_0', 'ptolemy')).toBe('hour-circle');
    expect(primaryPositionCircle('sampled', 100, 32, 23.4, { ra: 145, decl: 12 })).toEqual([]);
    expect(primaryPositionCircle('sampled', 100, 32, 23.4, { ra: 145, decl: 12 }, [[{ ra: 10, decl: -20 }, { ra: 25, decl: -5 }]])).toHaveLength(1);
  });

  it('3D特殊点本体解析：反映点、界星、恒星、阿点和中间宫头与pdSphereMath精确一致', () => {
    for (const [source, expected] of [
      ['N_MC_0', 'MC'], ['A_Asc', 'Asc'], ['C_MC', 'MC'], ['T_Jupiter_Aries', 'Jupiter'],
      ['FS_Aldebaran_0', 'Aldebaran'], ['LT_Pars Spirit_0', 'Pars Spirit'], ['HC_Cusp12_0', 'Cusp12'],
      ['N_Moon_180', 'Moon'], ['N_Vertex_0', 'Vertex'], ['MC', 'MC'],
    ]) expect(originalSignificatorBaseId(source)).toBe(expected);
    expect(originalCircleKind('A_Asc', 'placidus')).toBe('horizon-east');
    expect(originalCircleKind('C_MC', 'topocentric')).toBe('meridian');
    expect(originalCircleKind('N_Vertex_0', 'placidus')).toBe('prime-vertical');
    expect(originalPromissorSpin(12.5, 'A_Asc', 'Z')).toBe(-12.5);
    expect(originalPromissorSpin(12.5, 'C_MC', 'Z')).toBe(-12.5);
    expect(originalPromissorSpin(12.5, 'T_Jupiter_Aries', 'T')).toBe(-12.5);
    expect(originalPromissorSpin(12.5, 'N_Moon_180', 'Z')).toBe(12.5);
  });

  it('主限动态方向按应星族和带符号弧区别，converse不双重翻转', () => {
    expect(originalPromissorSpin(15, 'N_Moon_0', 'Z')).toBe(15);
    expect(originalPromissorSpin(-15, 'N_Moon_0', 'Z')).toBe(-15);
    expect(originalPromissorSpin(15, 'N_MC_0', 'Z')).toBe(-15);
    expect(originalPromissorSpin(-15, 'N_MC_0', 'Z')).toBe(15);
    expect(originalPromissorSpin(15, 'N_Moon_0', 'M')).toBe(-15);
    expect(originalPromissorSpin(15, 'N_Moon_0', 'T')).toBe(-15);
    expect(rotateByArc({ ra: 355, decl: 20 }, 15)).toEqual({ ra: 10, decl: 20 });
  });

  it('Windows5族真实迫星动画目标: Z零黄纬/M真黄纬/轴类-T族负弧及逆向', () => {
    const cases = [
      { arc: 12.5, sig: 'N_Moon_0', cat: 'Z', ra: 354.3, raZ: 350.1, decl: -2, declZ: 0, wantRa: 2.6, wantDecl: 0 },
      { arc: -23.6, sig: 'N_MC_0', cat: 'Z', ra: 241.28, raZ: 244.5, decl: -18.9, declZ: -13.2, wantRa: 268.1, wantDecl: -13.2 },
      { arc: 31.125, sig: 'N_Vertex_0', cat: 'M', ra: 241.28172163, raZ: 244.5, decl: -18.9, declZ: -13.2, wantRa: 210.15672163, wantDecl: -18.9 },
      { arc: 15.75, sig: 'N_Asc_0', cat: 'T', ra: 70.25, raZ: 71.3, decl: 10, declZ: 11, wantRa: 55.55, wantDecl: 11 },
      { arc: 24.3, sig: 'N_Pars Fortuna_0', cat: 'Z', ra: 241.2, raZ: 244.5, decl: -18.9, declZ: -13.2, wantRa: 268.8, wantDecl: -13.2 },
    ];
    for (const row of cases) {
      const endpoint = originalPrimaryAnimationEndpoint(row, row.arc, row.sig, row.cat)!;
      approx(endpoint.ra, row.wantRa, 1e-9); approx(endpoint.decl, row.wantDecl, 1e-10);
      const path = originalPrimaryArcPath(originalPromissorEq(row, row.cat), row.arc, row.sig, row.cat);
      approx(dot(path[path.length - 1], spherical(endpoint.ra, endpoint.decl)), 1, 1e-10);
    }
    expect(originalPrimaryAnimationEndpoint(cases[0], Infinity, 'N_Moon_0', 'Z')).toBeNull();
  });

  it('相遇圈剩余角距严格由两球面向量而非赤经单变量计算', () => {
    const end = { ra: 355, decl: 25 };
    approx(originalPrimaryAngularGap(end, { ra: -5, decl: 25 }), 0, 1e-6);
    approx(originalPrimaryAngularGap(end, { ra: 175, decl: -25 }), 180, 1e-6);
    const gap = originalPrimaryEncounterGap(end, { point: spherical(10, 25), method: 'analytic' as const, declError: 0 })!;
    expect(gap).toBeGreaterThan(13); expect(gap).toBeLessThan(15);
    expect(originalPrimaryEncounterGap(end, null)).toBeNull();
    expect(Number.isNaN(originalPrimaryAngularGap({ ra: NaN, decl: 0 }, { ra: 1, decl: 1 }))).toBe(true);
  });

  it('无WebGL时仍能核对黄道真角、主限点平均角及十二星座刻度开关', () => {
    render(<AstroOriginalPrimaryEvent3DSphere ramc={112.5} natalRamc={100} latitude={39.9} obliquity={23.442512497531567}
      eventObliquity={23.44055439492448} arc={12.5} projection="in_zodiaco_lon" category="Z" significatorId="N_Moon_0" objects={[]} markers={markers} />);
    const frame = screen.getByLabelText('主限三维双黄赤交角');
    expect(frame.textContent).toContain('23.442512498'); expect(frame.textContent).toContain('23.440554395');
    expect(screen.getByRole('checkbox', { name: '主限三维显示真实黄道及12星座刻度' })).toBeChecked();
    expect(screen.getByText('黄道')).toBeTruthy();
    cleanup();
  });

  it('三维天球宫位显示跟随pdFrame，三种分宫现出全十二宫首', () => {
    const { rerender } = render(<AstroOriginalPrimaryEvent3DSphere ramc={2} natalRamc={349.8327093250319} latitude={39.9}
      obliquity={23.442512497531567} eventObliquity={23.440626} pdFrame="campanus" arc={12.5} projection="campanus" category="Z" significatorId="N_Pars Spirit_0" objects={[]} markers={markers} />);
    fireEvent.click(screen.getByRole('checkbox', { name: '主限三维显示本命定局宫首' }));
    expect(screen.getByLabelText('主限三维本命宫制与宫首完整性').textContent).toContain('campanus · 本命固定宫首 12 个');
    expect(screen.getByLabelText('主限三维本命宫制与宫首完整性').textContent).not.toContain('未补造中间宫头');
    rerender(<AstroOriginalPrimaryEvent3DSphere ramc={2} natalRamc={349.8327093250319} latitude={39.9}
      obliquity={23.442512497531567} eventObliquity={23.440626} pdFrame="placidus" arc={12.5} projection="campanus" category="Z" significatorId="N_Pars Spirit_0" objects={[]} markers={markers} />);
    expect(screen.getByLabelText('主限三维本命宫制与宫首完整性').textContent).toContain('placidus · 本命固定宫首 12 个');
    const grid = screen.getByRole('checkbox', { name: '主限三维显示赤道网格' }), labels = screen.getByRole('checkbox', { name: '主限三维显示星座及宫位标签' });
    expect(grid).toBeChecked(); expect(labels).toBeChecked();
    fireEvent.click(grid); fireEvent.click(labels);
    expect(grid).not.toBeChecked(); expect(labels).not.toBeChecked();
    cleanup();
  });

  it('浏览器无WebGL时不伪造三维画布位置圈，仍有位置类型说明', () => {
    const { container } = render(<AstroOriginalPrimaryEvent3DSphere ramc={112.5} natalRamc={100} latitude={31.23} obliquity={23.44}
      arc={12.5} projection="placidus" category="Z" significatorId="N_Pars Spirit_0" objects={[]} markers={markers} />);
    expect(screen.getByRole('group', { name: '主限三维控制' })).toBeTruthy();
    expect(screen.getAllByRole('status').some(p => p.textContent?.includes('采样数据'))).toBe(true);
    expect(screen.getByLabelText('主限三维球面画布')).toBeTruthy();
    expect(container.querySelector('canvas')).toBeNull();
    cleanup();
  });

  it('原生 Swiss 位置圈采样传入时使用真实线段且不再显示缺失提示', () => {
    const sampled = [[{ ra: 10, decl: -30 }, { ra: 15, decl: -20 }], [{ ra: 220, decl: 35 }, { ra: 225, decl: 40 }]];
    render(<AstroOriginalPrimaryEvent3DSphere ramc={112.5} natalRamc={100} latitude={31.23} obliquity={23.44}
      arc={12.5} projection="topocentric" category="M" significatorId="N_Pars Spirit_0" objects={[]} markers={markers} sampled={sampled} />);
    expect(screen.getByText(/sampled/)).toBeTruthy();
    expect(screen.getByText(/世俗 M 类采用应星真实黄纬/)).toBeTruthy();
    expect(screen.getByText(/Swiss 4 个实测采样点/)).toBeTruthy();
    expect(screen.getAllByRole('status').every(p => !p.textContent?.includes('尚无原生采样数据'))).toBe(true);
  });

  it('年表真实选中事件直传三维法盘和数据：不使用伪造周年弧', async () => {
    writePrimaryEvent({
      degree: 12.5, date: '2002-08-20 08:00:00', promittorId: 'FS_Aldebaran_0', significatorId: 'N_Pars Spirit_0',
      natalKey: primaryNatalKey(natalParams), frame: 'alcabitius', projection: 'regiomontanus', timeKey: 'Ptolemy', category: 'Z',
    });
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({
      arc: 12.5, directedArc: 12.5, natalRamc: 100, directedRamc: 112.5, obliquity: 23.44, converse: false,
      date: '2002-08-20', frame: 'alcabitius',
      chart: { objects: [], houses: Array.from({ length: 12 }, (_, i) => ({ id: `House${i + 1}`, lon: i * 30, ra: i * 30, decl: 0 })) },
      natal: { chart: { objects: [{ id: 'Sun', ra: 120, decl: 5, lon: 120 }], houses: [{ id: 'House1', lon: 10 }] } },
      lots: [], eventPoints: markers,
    });
    render(<DirectEventPanel chart={natal} showEventSky />);
    expect(await screen.findByRole('region', { name: '原生主限事件推进法盘' })).toBeTruthy();
    await waitFor(() => expect(screen.getByRole('group', { name: '主限三维控制' })).toBeTruthy());
    expect(screen.getByText(/position-circle/)).toBeTruthy();
    expect(screen.getByRole('button', { name: '播放所选主限弧' })).toBeTruthy();
    expect(vi.mocked(invokeUniversalBackendRpc)).toHaveBeenCalledWith('astro_predictive_native', expect.objectContaining({
      params: expect.objectContaining({ eventArc: 12.5, eventPromittorId: 'FS_Aldebaran_0', eventSignificatorId: 'N_Pars Spirit_0' }),
    }));
  });
});

describe('主限天球页接通真实事件时间轴', () => {
  const chart = {
    params: { date: '2000/01/01', time: '12:00:00', zone: '+08:00', latitude: 39.9, longitude: 116.4 },
    result: { chart: { objects: [{ id: 'Sun', lon: 280 }, { id: 'Moon', lon: 154 }] } },
  };
  const params = { date: '2000/01/01', time: '12:00:00', zone: '+08:00', latitude: '39.9', longitude: '116.4' };
  const sky = {
    frame: { armc: 276.9509203972028, phi: 39.9, eps: 23.442362123789202, epsMean: 23.440580404912346, jd: 2447892.6666666665, pdMethod: 'core_alchabitius', pdType: 0, pdTimeKey: 'Ptolemy' },
    points: {
      N_Asc_0: { lon: 11.823856520568034, lat: 33.2516168952549, ra: 355.7445226019077, decl: 34.83607986935127, raZ: 10.872329238317846, declZ: 4.675377675485135, kind: 'angle' },
      N_MC_0: { lon: 276.38214038055395, lat: 33.2516168952549, ra: 275.41524483143604, decl: 9.930936042018857, raZ: 276.9508275916507, declZ: -23.28671259490493, kind: 'angle' },
      N_Jupiter_0: { lon: 95.19365033765915, lat: -0.11779759643045594, ra: 95.65288591148565, decl: 23.220921024513473, raZ: 96.1, declZ: 23.6, kind: 'planet' },
      S_Neptune_90: { lon: 110, lat: 0, ra: 112, decl: 21, raZ: 112, declZ: 21, kind: 'aspect' },
    },
    circles: { N_Asc_0: { type: 'horizon-east' }, N_MC_0: { type: 'meridian' } },
    rows: [
      { i: 0, arc: 0.1202187830573962, prom: 'S_Neptune_90', sig: 'N_Asc_0', cat: 'Z', date: '1990-02-14 01:06:59' },
      { i: 686, arc: -99.88882066627833, prom: 'D_North Node_120', sig: 'N_Jupiter_0', cat: 'Z', date: '2089-11-21 14:04:08' },
    ],
  };

  beforeEach(() => {
    native.tauri = true;
    vi.mocked(isTauri).mockReturnValue(true);
    native.invoke.mockReset().mockResolvedValue(sky);
    sessionStorage.clear();
    localStorage.clear();
  });
  afterEach(() => clearDirectionCalculationCacheSource());

  it('切回时复用同档案的天球几何，仍读取当前主限设置', async () => {
    const source = { ...chart, calculationId: 'sphere-revisit' };
    setDirectionCalculationCacheSource(source.calculationId);
    const open = () => render(<PrimaryDirSpherePanel chart={source} chartParams={params} />);
    const first = open();
    await screen.findByLabelText('主限天球参考坐标');
    first.unmount();
    const same = open();
    await screen.findByLabelText('主限天球参考坐标');
    expect(native.invoke).toHaveBeenCalledTimes(1);
    same.unmount();
    writePdSession(chart.params, { pdYears: 150 });
    open();
    await screen.findByLabelText('主限天球参考坐标');
    expect(native.invoke).toHaveBeenCalledTimes(2);
    expect(native.invoke.mock.lastCall?.[1].params.pdYears).toBe(150);
  });

  it('显示真实双泳道时间轴与静态原生三维天球', async () => {
    render(<PrimaryDirSpherePanel chart={chart} chartParams={params} />);
    expect(await screen.findByLabelText('主限G4双泳道生命时间轴')).toBeTruthy();
    expect(screen.getByLabelText('主限三维球面画布')).toBeTruthy();
    expect(screen.getByRole('button', { name: /主限事件 1 .*海左90°/ })).toBeTruthy();
  });

  it('释放或界行设置下说明天球时间轴采用相位事件而非框架事件表', async () => {
    for (const framework of ['release', 'bounds']) {
      writePdSession(chart.params, { pdFramework: framework });
      const view = render(<PrimaryDirSpherePanel chart={chart} chartParams={params} />);
      expect(await screen.findByLabelText('主限天球事件来源说明')).toHaveTextContent('相位主限事件');
      expect(screen.getByLabelText('主限天球事件来源说明')).toHaveTextContent('主限法');
      view.unmount(); sessionStorage.clear();
    }
  });

  it('点击时间轴事件只写入真实后端行并驱动共享事件选择', async () => {
    render(<PrimaryDirSpherePanel chart={chart} chartParams={params} />);
    fireEvent.click(await screen.findByRole('button', { name: /主限事件 1 .*海左90°/ }));
    await waitFor(() => {
      const selected = JSON.parse(sessionStorage.getItem('xuanyu.primary.original.event.v1')!);
      expect(selected.degree).toBe(0.1202187830573962);
      expect(selected.promittorId).toBe('S_Neptune_90');
      expect(selected.significatorId).toBe('N_Asc_0');
      expect(selected.date).toBe('1990-02-14 01:06:59');
    });
  });

  it('天球响应的南半球读法传到事件标注，动画仍使用物理坐标', async () => {
    native.invoke.mockResolvedValue({ ...sky, labelTurn: 180 });
    render(<PrimaryDirSpherePanel chart={chart} chartParams={params} />);
    fireEvent.click(await screen.findByRole('button', { name: /主限事件 1 .*海左90°/ }));
    expect(await screen.findByLabelText('主限天球事件标注')).toHaveTextContent('λ=290°00′ β=0°00′ · α=112°00′ δ=21°00′');
    expect(screen.getByLabelText('主限三维动画终点及相遇圈残差')).toHaveTextContent('RA 111.879781°');
  });

  it('修改时间轴年限实际重新请求原生天球并更新标尺', async () => {
    render(<PrimaryDirSpherePanel chart={chart} chartParams={params} />);
    await screen.findByLabelText('主限年龄轴真实计算上限');
    chooseSelectValue('主限年龄轴真实计算上限', '150');
    await waitFor(() => expect(native.invoke).toHaveBeenCalledWith('astro_predictive_native', expect.objectContaining({
      method: 'pd_sky_geometry', params: expect.objectContaining({ pdYears: 150 }),
    })));
  });

  it('按主限已应用的相位与自定义界表发出同一真实天球请求', async () => {
    const customTermsDay = Array.from({ length: 12 }, () => [['jupiter', 6], ['venus', 6], ['mercury', 6], ['mars', 6], ['saturn', 6]]);
    writePdSession(chart.params, { pdTerms: 1, termsVariant: 4, pdYearDays: 1, pdaspects: [0, 60, 90], customTermsDay, customTermsNight: null });
    render(<PrimaryDirSpherePanel chart={chart} chartParams={params} />);
    await waitFor(() => expect(native.invoke).toHaveBeenCalledWith('astro_predictive_native', expect.objectContaining({
      method: 'pd_sky_geometry', params: expect.objectContaining({ pdTerms: 1, termsVariant: 4, pdYearDays: 1, pdaspects: [0, 60, 90], customTermsDay, customTermsNight: null }),
    })));
  });

  it('本命参数由调用方补充分宫时仍恢复已应用主限设置', async () => {
    const fullParams = { ...params, hsys: 9 };
    writePdSession(fullParams, { pdFrame: 'regiomontanus', pdProjection: 'regiomontanus', pdTerms: 1, termsVariant: 2, pdaspects: [0, 90] });
    render(<PrimaryDirSpherePanel chart={chart} chartParams={fullParams} />);
    await waitFor(() => expect(native.invoke).toHaveBeenCalledWith('astro_predictive_native', expect.objectContaining({
      method: 'pd_sky_geometry', params: expect.objectContaining({ hsys: 9, pdFrame: 'regiomontanus', pdProjection: 'regiomontanus', pdTerms: 1, termsVariant: 2, pdaspects: [0, 90] }),
    })));
  });

  it('主限法盘应用的方法随事件及天球请求保留，不回落到本命盘旧方法', async () => {
    const previous = { ...chart, params: { ...chart.params, pdMethod: 'core_alchabitius' } };
    writePdSession(params, { pdMethod: 'placidus', pdProjection: 'placidus', pdFrame: 'placidus' });
    render(<PrimaryDirSpherePanel chart={previous} chartParams={params} />);
    await waitFor(() => expect(native.invoke).toHaveBeenCalledWith('astro_predictive_native', expect.objectContaining({
      method: 'pd_sky_geometry', params: expect.objectContaining({ pdMethod: 'placidus', pdProjection: 'placidus', pdFrame: 'placidus' }),
    })));
    fireEvent.click(await screen.findByRole('button', { name: /主限事件 1 .*海左90°/ }));
    expect(readPrimaryEvent(params)).toMatchObject({ pdOptions: { pdMethod: 'placidus' } });
  });

  it('自定义界表选中事件以本命身份读取并使用天球接口返回的点', async () => {
    const customTermsDay = Array.from({ length: 12 }, () => [['jupiter', 6], ['venus', 6], ['mercury', 6], ['mars', 6], ['saturn', 6]]);
    writePdSession(chart.params, { pdTerms: 1, termsVariant: 4, customTermsDay, customTermsNight: null });
    render(<PrimaryDirSpherePanel chart={chart} chartParams={params} />);
    fireEvent.click(await screen.findByRole('button', { name: /主限事件 1 .*海左90°/ }));
    expect(readPrimaryEvent(params)).toMatchObject({ degree: 0.1202187830573962, pdOptions: { pdTerms: 1, termsVariant: 4, customTermsDay, customTermsNight: null } });
    expect(await screen.findByLabelText('主限三维动画终点及相遇圈残差')).toHaveTextContent('RA 111.879781°');
    expect(native.invoke.mock.calls.some(([, call]) => call?.method === 'primary_directed_chart')).toBe(false);
  });

  it('界推运事件按原版直接从真实天球点播放，不请求赤经法盘', async () => {
    writePdSession(chart.params, { pdtype: 2 });
    native.invoke.mockResolvedValue({
      ...sky, points: { ...sky.points, N_Sun_180: { lon: 210, lat: 0, ra: 200, decl: 5, raZ: 200, declZ: 5, kind: 'aspect' } },
      rows: [{ i: 0, arc: 25, prom: 'N_Sun_180', sig: 'N_Jupiter_0', cat: 'T', date: '2025-01-01 12:00:00' }],
    });
    render(<PrimaryDirSpherePanel chart={chart} chartParams={params} />);
    fireEvent.click(await screen.findByRole('button', { name: /主限事件 1 .*日180°/ }));
    expect(await screen.findByLabelText('主限三维动画终点及相遇圈残差')).toHaveTextContent('RA 175.000000°');
    expect(native.invoke.mock.calls.some(([, call]) => call?.method === 'primary_directed_chart')).toBe(false);
  });

  it('使用天球响应中该事件应星的位置圈类型及真实采样点', async () => {
    writePdSession(chart.params, { pdProjection: 'horosa_legacy' });
    native.invoke.mockResolvedValue({
      ...sky, circles: { ...sky.circles, N_Jupiter_0: { type: 'sampled', points: [[{ ra: 90, decl: 20 }, { ra: 91, decl: 21 }]] } },
      rows: [{ i: 0, arc: 15, prom: 'S_Neptune_90', sig: 'N_Jupiter_0', cat: 'Z', date: '2015-01-01 12:00:00' }],
    });
    render(<PrimaryDirSpherePanel chart={chart} chartParams={params} />);
    fireEvent.click(await screen.findByRole('button', { name: /主限事件 1 .*海左90°/ }));
    expect(await screen.findByLabelText('主限位置圈类型')).toHaveTextContent('sampled');
    expect(screen.getByLabelText('主限位置圈类型')).toHaveTextContent('2 个实测采样点');
  });

  it('接口缺失事件点时明确提示，不绘制虚构的运动端点', async () => {
    const points = { ...sky.points }; delete (points as Partial<typeof sky.points>).S_Neptune_90;
    native.invoke.mockResolvedValue({ ...sky, points });
    render(<PrimaryDirSpherePanel chart={chart} chartParams={params} />);
    fireEvent.click(await screen.findByRole('button', { name: /主限事件 1 .*海左90°/ }));
    const notice = await screen.findByLabelText('主限天球事件点缺失');
    expect(notice).toHaveTextContent(/90度左相位处缺少坐标/);
    expect(notice).not.toHaveTextContent('S_Neptune_90');
    expect(screen.queryByLabelText('主限三维动画终点及相遇圈残差')).toBeNull();
  });

  it('静态球点选星体时选择年表中真实关联行', async () => {
    render(<PrimaryDirSpherePanel chart={chart} chartParams={params} />);
    await screen.findByLabelText('主限三维从真实星点选应期');
    chooseSelectValue('主限三维从真实星点选应期', 'N_Jupiter_0');
    await waitFor(() => expect(JSON.parse(sessionStorage.getItem('xuanyu.primary.original.event.v1') || 'null')).toMatchObject({
      degree: -99.88882066627833, promittorId: 'D_North Node_120', significatorId: 'N_Jupiter_0',
    }));
  });

  it('天球扩展勾选应星与迫星后重算，并保留原主限设置', async () => {
    writePdSession(chart.params, { pdProjection: 'regiomontanus', pdaspects: [0, 90], pdYears: 65, pdSignificators: ['Spirit'], pdPromissorTypes: [] });
    render(<PrimaryDirSpherePanel chart={chart} chartParams={params} />);
    fireEvent.click(await screen.findByRole('button', { name: /天球扩展/ }));
    fireEvent.click(screen.getByRole('checkbox', { name: '下降 DSC' }));
    await waitFor(() => expect(native.invoke).toHaveBeenLastCalledWith('astro_predictive_native', expect.objectContaining({
      method: 'pd_sky_geometry', params: expect.objectContaining({ pdProjection: 'regiomontanus', pdYears: 65, pdaspects: [0, 90], pdSignificators: ['Spirit', 'Desc'], pdPromissorTypes: [] }),
    })));
    fireEvent.click(screen.getByRole('checkbox', { name: '宫始点' }));
    await waitFor(() => expect(native.invoke).toHaveBeenLastCalledWith('astro_predictive_native', expect.objectContaining({
      method: 'pd_sky_geometry', params: expect.objectContaining({ pdSignificators: ['Spirit', 'Desc'], pdPromissorTypes: ['cusps'] }),
    })));
    expect(readPdSession(params)).toMatchObject({ pdProjection: 'regiomontanus', pdaspects: [0, 90], pdYears: 65, pdSignificators: ['Spirit', 'Desc'], pdPromissorTypes: ['cusps'] });
  });

  it('天球扩展变更撤销旧事件，过期请求结果不能覆盖新请求', async () => {
    let resolveFirst: (value: typeof sky) => void = () => {};
    let resolveSecond: (value: typeof sky) => void = () => {};
    native.invoke.mockResolvedValueOnce(sky).mockImplementationOnce(() => new Promise(resolve => { resolveFirst = resolve; }))
      .mockImplementationOnce(() => new Promise(resolve => { resolveSecond = resolve; }));
    render(<PrimaryDirSpherePanel chart={chart} chartParams={params} />);
    fireEvent.click(await screen.findByRole('button', { name: /主限事件 1 .*海左90°/ }));
    fireEvent.click(screen.getByRole('button', { name: /天球扩展/ }));
    fireEvent.click(screen.getByRole('checkbox', { name: '下降 DSC' }));
    fireEvent.click(screen.getByRole('checkbox', { name: '宫始点' }));
    expect(readPrimaryEvent(params)).toBeNull();
    resolveSecond({ ...sky, rows: [sky.rows[1]] });
    expect(await screen.findByRole('button', { name: /北交右120°/ })).toBeTruthy();
    resolveFirst(sky);
    await waitFor(() => expect(screen.queryByRole('button', { name: /海左90°/ })).toBeNull());
  });

  it('天球扩展面板可关闭、按 Escape 或点击外部收起', async () => {
    render(<PrimaryDirSpherePanel chart={chart} chartParams={params} />);
    const trigger = await screen.findByRole('button', { name: /天球扩展/ });
    fireEvent.click(trigger); fireEvent.click(screen.getByRole('button', { name: '关闭天球扩展' }));
    expect(screen.queryByRole('group', { name: '主限天球应星与迫星扩展' })).toBeNull();
    fireEvent.click(trigger); fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('group', { name: '主限天球应星与迫星扩展' })).toBeNull();
    fireEvent.click(trigger); fireEvent.pointerDown(document.body);
    expect(screen.queryByRole('group', { name: '主限天球应星与迫星扩展' })).toBeNull();
  });

  it('天球请求失败后可重试并恢复真实时间轴', async () => {
    native.invoke.mockRejectedValueOnce(new Error('服务暂不可用')).mockResolvedValueOnce(sky);
    render(<PrimaryDirSpherePanel chart={chart} chartParams={params} />);
    expect(await screen.findByRole('alert')).toHaveTextContent('服务暂不可用');
    fireEvent.click(screen.getByRole('button', { name: '重试天球计算' }));
    expect(await screen.findByLabelText('主限G4双泳道生命时间轴')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
