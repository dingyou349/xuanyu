/* [vendored-astro-classical] 星阙原版逐字移植（Windows Horosa-Web）
 * 原版路径: constants/AstroColor3.js
 * 原版 sha256: 2adee9fde0eb46c934b007dc6e2b1282879882b592cbc5cadc36a105ad5137e3
 * 归一化 0 处声明变更（import 路径 / require→import / JSX 扩展名），逐条见
 *   web/tests/fixtures/astro-classical-original-source-oracle.json（meta.files["astroColor3.js"].normalizations）
 * 正文与原版逐字一致；还原校验: web/tests/astro-classical-vendored-sha256.test.tsx
 */// ── vendored-body-begin ──

export const AstroColor = {
    Backgroud: '#FFFFFF',
    ChartBackgroud: '#FFFFFF',
    Stroke: '#A4CED1',
    TextStroke: '#A4CED1',
	Fill: '#FFFFFF',
    NoColor: 'transparent',
    Relation1: '#000033',
    Relation2: '#000033',
    Relation3: '#000033',
};
AstroColor['Mercury'] = '#A4CED1';
AstroColor['Venus'] = '#DCD4BA';
AstroColor['Mars'] = '#ECA89E';
AstroColor['Jupiter'] = '#A44A55';
AstroColor['Saturn'] = '#C6926B';
AstroColor['Sun'] = '#D55C5A';
AstroColor['Moon'] = '#C2A4C0';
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

AstroColor['Aries'] = '#ECA89E';
AstroColor['Taurus'] = '#DCD4BA';
AstroColor['Gemini'] = '#A4CED1';
AstroColor['Cancer'] = '#C2A4C0';
AstroColor['Leo'] = '#D55C5A';
AstroColor['Virgo'] = '#F7CB8C';
AstroColor['Libra'] = '#487D83';
AstroColor['Scorpio'] = '#816288';
AstroColor['Sagittarius'] = '#A44A55';
AstroColor['Capricorn'] = '#C6926B';
AstroColor['Aquarius'] = '#72A2B6';
AstroColor['Pisces'] = '#E2E0EF';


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
