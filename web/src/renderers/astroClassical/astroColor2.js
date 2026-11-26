/* [vendored-astro-classical] 星阙原版逐字移植（Windows Horosa-Web）
 * 原版路径: constants/AstroColor2.js
 * 原版 sha256: 605a2b8c5e0097a766bc086dbb606e816ebce21966890c99667d92cc409a359b
 * 归一化 0 处声明变更（import 路径 / require→import / JSX 扩展名），逐条见
 *   web/tests/fixtures/astro-classical-original-source-oracle.json（meta.files["astroColor2.js"].normalizations）
 * 正文与原版逐字一致；还原校验: web/tests/astro-classical-vendored-sha256.test.tsx
 */// ── vendored-body-begin ──

export const AstroColor = {
    Backgroud: '#F5FCF3',
    ChartBackgroud: '#F5FCF3',
    Stroke: '#A4CED1',
    TextStroke: '#A4CED1',
	Fill: '#FFFFFF',
    NoColor: 'transparent',
    Relation1: '#000033',
    Relation2: '#000033',
    Relation3: '#000033',
};
AstroColor['Mercury'] = '#C3DBF6';
AstroColor['Venus'] = '#FFEEAD';
AstroColor['Mars'] = '#D9534F';
AstroColor['Jupiter'] = '#98D3A8';
AstroColor['Saturn'] = '#A47C64';
AstroColor['Sun'] = '#EEC97A';
AstroColor['Moon'] = '#7F6F9D';
AstroColor['Dark Moon'] = '#000000';
AstroColor['Purple Clouds'] = '#660066';
AstroColor['North Node'] = '#0000FF';
AstroColor['South Node'] = '#0000FF';
AstroColor['Uranus'] = '#72A2B6';
AstroColor['Neptune'] = '#E2E0EF';
AstroColor['Chiron'] = '#0000FF';
AstroColor['Syzygy'] = '#0000FF';
AstroColor['Pluto'] = '#816288';
AstroColor['Asc'] = '#666600';
AstroColor['Desc'] = '#666600';
AstroColor['MC'] = '#666600';
AstroColor['IC'] = '#666600';

AstroColor['Aries'] = '#D9534F';
AstroColor['Taurus'] = '#FFEEAD';
AstroColor['Gemini'] = '#C3DBF6';
AstroColor['Cancer'] = '#7F6F9D';
AstroColor['Leo'] = '#EEC97A';
AstroColor['Virgo'] = '#C3DBF6';
AstroColor['Libra'] = '#FFEEAD';
AstroColor['Scorpio'] = '#D9534F';
AstroColor['Sagittarius'] = '#98D3A8';
AstroColor['Capricorn'] = '#A47C64';
AstroColor['Aquarius'] = '#A47C64';
AstroColor['Pisces'] = '#98D3A8';


AstroColor['Asp0'] = '#0000FF';
AstroColor['Asp60'] = '#33CC33';
AstroColor['Asp90'] = '#FF0000';
AstroColor['Asp120'] = '#33CC00';
AstroColor['Asp180'] = '#000000';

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
