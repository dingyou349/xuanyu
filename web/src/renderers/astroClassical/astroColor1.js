/* [vendored-astro-classical] 星阙原版逐字移植（Windows Horosa-Web）
 * 原版路径: constants/AstroColor1.js
 * 原版 sha256: 0b98eadea10c55c96b21943476845bda4a1e3a658e26a58a6fb44e8a3161b608
 * 归一化 0 处声明变更（import 路径 / require→import / JSX 扩展名），逐条见
 *   web/tests/fixtures/astro-classical-original-source-oracle.json（meta.files["astroColor1.js"].normalizations）
 * 正文与原版逐字一致；还原校验: web/tests/astro-classical-vendored-sha256.test.tsx
 */// ── vendored-body-begin ──

export const AstroColor = {
	Backgroud: '#FFFEFA',
    ChartBackgroud: '#FFFEFA',
	Stroke: '#D9A22B',
	TextStroke: '#000000',
	Fill: '#FFFEFA',
    NoColor: 'transparent',
    Relation1: '#000033',
    Relation2: '#000033',
	Relation3: '#000033',	
};
AstroColor['Mercury'] = '#333333';
AstroColor['Venus'] = '#333333';
AstroColor['Mars'] = '#333333';
AstroColor['Jupiter'] = '#333333';
AstroColor['Saturn'] = '#333333';
AstroColor['Sun'] = '#333333';
AstroColor['Moon'] = '#333333';
AstroColor['Dark Moon'] = '#333333';
AstroColor['Purple Clouds'] = '#333333';
AstroColor['North Node'] = '#333333';
AstroColor['South Node'] = '#333333';
AstroColor['Uranus'] = '#333333';
AstroColor['Neptune'] = '#333333';
AstroColor['Chiron'] = '#333333';
AstroColor['Syzygy'] = '#333333';
AstroColor['Pluto'] = '#333333';
AstroColor['Asc'] = '#333333';
AstroColor['Desc'] = '#333333';
AstroColor['MC'] = '#333333';
AstroColor['IC'] = '#333333';

AstroColor['Aries'] = '#F496B4';
AstroColor['Taurus'] = '#9CB4E8';
AstroColor['Gemini'] = '#F4D896';
AstroColor['Cancer'] = '#D0E6F9';
AstroColor['Leo'] = '#F496B4';
AstroColor['Virgo'] = '#9CB4E8';
AstroColor['Libra'] = '#F4D896';
AstroColor['Scorpio'] = '#D0E6F9';
AstroColor['Sagittarius'] = '#F496B4';
AstroColor['Capricorn'] = '#9CB4E8';
AstroColor['Aquarius'] = '#F4D896';
AstroColor['Pisces'] = '#D0E6F9';


AstroColor['Asp0'] = '#BD94E7';
AstroColor['Asp60'] = '#D0E6F9';
AstroColor['Asp90'] = '#F4D896';
AstroColor['Asp120'] = '#9CB4E8';
AstroColor['Asp180'] = '#F496B4';

AstroColor['命'] = '#cccc00';
AstroColor['业'] = '#cccc00';
AstroColor['胎'] = '#cccc00';

AstroColor['意'] = '#cccc00';
AstroColor['事'] = '#cccc00';
AstroColor['克'] = '#cccc00';
AstroColor['聚'] = '#cccc00';
AstroColor['同'] = '#cccc00';

AstroColor['SixHouses'] = '#66CC33';


AstroColor['House1'] = AstroColor.Stroke;
AstroColor['House2'] = AstroColor.Stroke;
AstroColor['House3'] = AstroColor.Stroke;
AstroColor['House4'] = AstroColor.Stroke;
AstroColor['House5'] = AstroColor.Stroke;
AstroColor['House6'] = AstroColor.Stroke;
AstroColor['House7'] = AstroColor.Stroke;
AstroColor['House8'] = AstroColor.Stroke;
AstroColor['House9'] = AstroColor.Stroke;
AstroColor['House10'] = AstroColor.Stroke;
AstroColor['House11'] = AstroColor.Stroke;
AstroColor['House12'] = AstroColor.Stroke;

AstroColor.SignFill = {
    Aries: 'transparent',
    Taurus: 'transparent',
    Gemini: 'transparent',
    Cancer: 'transparent',
    Leo: 'transparent',
    Virgo: 'transparent',
    Libra: 'transparent',
    Scorpio: 'transparent',
    Sagittarius: 'transparent',
    Capricorn: 'transparent',
    Aquarius: 'transparent',
    Pisces: 'transparent',
};

AstroColor.HouseFill = {
    House1: 'transparent',
    House2: 'transparent',
    House3: 'transparent',
    House4: 'transparent',
    House5: 'transparent',
    House6: 'transparent',
    House7: 'transparent',
    House8: 'transparent',
    House9: 'transparent',
    House10: 'transparent',
    House11: 'transparent',
    House12: 'transparent',
};

AstroColor.PlanetZoneFill = {
    House1: 'transparent',
    House2: 'transparent',
    House3: 'transparent',
    House4: 'transparent',
    House5: 'transparent',
    House6: 'transparent',
    House7: 'transparent',
    House8: 'transparent',
    House9: 'transparent',
    House10: 'transparent',
    House11: 'transparent',
    House12: 'transparent',
};

AstroColor.HouseMask = '#EEEEEE';
