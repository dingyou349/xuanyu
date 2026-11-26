import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { VedicDashaDeck } from '../src/renderers/vedic/VedicDashaDeck';
import { VedicDashaExtras } from '../src/renderers/vedic/VedicDashaExtras';
import { VedicAnnualPanel, VedicArudhaPanel, VedicFriendshipPanel, VedicNadiPanel, VedicRemediesPanel, VedicTransitPanel, VedicUpagrahaPanel, VedicYogaPanel } from '../src/renderers/vedic/VedicExtraPanels';
import { INDIA_DASHA_SEED_OPTIONS, INDIA_DASHA_SYSTEM_OPTIONS } from '../src/renderers/vedic/vedicConstants';
import { dashaBirthClock, dashaMoment } from '../src/renderers/vedic/vedicDashaHelper';
import { sanitizeCalculateBody } from '../src/platform/calculateContractParams';

describe('印度占星参考端功能对齐', () => {
  it('Sthira 起座显示当前选择并按选择重算', () => {
    const change = vi.fn();
    const jyotish = { rasiDasha: { sthira: { available: true, mahadashas: [{ rasi: 'Aries', years: 7 }] } } };
    const view = render(<VedicDashaExtras jyotish={jyotish} birthDate="1990-01-01" birthTime="12:00:00"
      yearLength={365.25} chartParams={{ sthiraStart: 'lagna' }} onRecalculate={change} />);
    const options = screen.getByRole('group', { name: 'Sthira 起座' });
    expect(within(options).getByRole('button', { name: '命宫' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(within(options).getByRole('button', { name: 'Brahma' }));
    expect(change).toHaveBeenCalledWith({ sthiraStart: 'brahma' });
    view.rerender(<VedicDashaExtras jyotish={jyotish} birthDate="1990-01-01" birthTime="12:00:00"
      yearLength={365.25} chartParams={{ sthiraStart: 'brahma' }} onRecalculate={change} />);
    expect(within(options).getByRole('button', { name: 'Brahma' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('选择 Sudarśana Chakra 时展示真实三轮表，不误报缺少运期', () => {
    render(<VedicDashaDeck chartParams={{ dashaSystem: 'sudarshanaChakra' }} chartObj={{ jyotish: { dasha: {
      sudarshanaChakra: { available: true, system: 'SudarshanaChakra', rows: [
        { year: 1, slLabel: '白羊', clLabel: '金牛', jlLabel: '双子', current: true },
      ] },
    } } }} />);
    expect(screen.getByText('Sudarśana Chakra 大运')).toBeInTheDocument();
    expect(screen.getByRole('row', { name: /白羊 金牛 双子/ })).toHaveTextContent('当前');
    expect(screen.queryByText('当前大运体系无已验证的 Rust 原生运期数据。')).toBeNull();
    expect(screen.queryByLabelText('大运运期')).toBeNull();
  });

  it('条件大运与九曜、特殊上升和副星起点均可选择', () => {
    const systems = INDIA_DASHA_SYSTEM_OPTIONS.map(item => item.value);
    expect(systems).toEqual(expect.arrayContaining(['chaturashitiSama', 'dwisaptatiSama', 'shashtihayani', 'shattrimshaSama']));
    const seeds = INDIA_DASHA_SEED_OPTIONS.map(item => item.value);
    expect(seeds).toEqual(expect.arrayContaining(['moon', 'sun', 'mars', 'mercury', 'jupiter', 'venus', 'saturn', 'rahu', 'ketu', 'asc', 'bhavaLagna', 'horaLagna', 'ghatikaLagna', 'sreeLagna', 'gulika', 'maandi', 'dhuma', 'vyatipata', 'parivesha', 'indrachapa', 'upaketu']));
    render(<VedicDashaDeck chartParams={{ dashaSystem: 'chaturashitiSama' }} chartObj={{ jyotish: { extendedDashas: { conditional: {
      chaturashitiSama: { available: false, reason: 'condition_not_met' },
    } } } }} />);
    expect(screen.getByRole('status')).toHaveTextContent('不满足该条件大运的适用条件');
  });

  it('条件大运从完整首运起点展开日期，并可继续下钻', () => {
    const mars = { key: 'Mars', label: '火星', years: 4 };
    const mercury = { key: 'Mercury', label: '水星', years: 5 };
    render(<VedicDashaDeck birthDate="1990-01-01" birthTime="12:00:00"
      chartParams={{ zone: '+08:00', dashaSystem: 'shattrimshaSama' }} chartObj={{ jyotish: {
        extendedDashas: { conditional: { shattrimshaSama: { available: true, totalYears: 9,
          firstElapsedYears: 1, firstBalanceYears: 3, mahadashas: [
            { lord: mars, years: 3, fullYears: 4, balance: true, antardashas: [
              { lord: mars, years: 3 * 4 / 9 }, { lord: mercury, years: 3 * 5 / 9 },
            ] },
            { lord: mercury, years: 5, fullYears: 5 },
          ],
        } } },
      } }} />);
    const drill = screen.getByLabelText('大运运期');
    const first = within(drill).getByRole('button', { name: /火星/ });
    expect(first).toHaveTextContent('1989-01-01 ~ 1993-01-01');
    expect(first).toHaveTextContent('出生前1.0年');
    fireEvent.click(first);
    const sub = within(drill).getByRole('button', { name: /火星\s*Mars/ });
    expect(sub).toHaveTextContent('1989-01-01 ~ 1990-10-12');
    fireEvent.click(sub);
    expect(within(drill).getByText('子运 · Pratyantar')).toBeInTheDocument();
  });

  it('大运时间保留出生地时区和历史民用日期', () => {
    const birth = dashaBirthClock('1500-02-29', '12:34:56', '-05:30');
    expect(birth).not.toBeNull();
    expect(dashaMoment(birth!.timestamp, birth!.offset)?.label).toBe('1500-02-29 12:34:56');
    expect(dashaMoment(birth!.timestamp, birth!.offset)?.iso).toContain('-05:30');
    expect(dashaBirthClock('1582-10-10', '12:00:00', '+08:00')).toBeNull();
  });

  it('条件大运以计算结果里的出生时刻为准，即使表单已改变', () => {
    render(<VedicDashaDeck birthDate="2003-11-28" birthTime="16:30:25"
      chartParams={{ zone: '-05:30', dashaSystem: 'shattrimshaSama' }} chartObj={{
        params: { birth: '1990-01-01 12:00:00', zone: '+08:00' },
        jyotish: { extendedDashas: { conditional: { shattrimshaSama: { available: true,
          firstElapsedYears: 1, mahadashas: [{ lord: { key: 'Mars', label: '火星', years: 4 }, years: 3, fullYears: 4 }],
        } } } },
      }} />);
    expect(within(screen.getByLabelText('大运运期')).getByText(/1989-01-01 ~ 1993-01-01/)).toBeInTheDocument();
  });

  it('行运日期触发重算，显示真实遮蔽、八分点及大运联动', () => {
    const change = vi.fn();
    render(<VedicTransitPanel chartParams={{ transitDate: '2026-11-12' }} onRecalculate={change} jyotish={{ gochara: {
      available: true, transitDate: '2026/11/12',
      fromMoon: [{ planet: 'Sun', planetLabel: '太阳', sign: 'Libra', house: 9, good: false, effective: false, vedhaBy: null, av: { savBindu: 30, bavBindu: 4 } },
        { planet: 'Mars', planetLabel: '火星', sign: 'Cancer', house: 6, good: true, effective: false, vedhaBy: 'Saturn', av: { savBindu: 24, bavBindu: 2 } },
        { planet: 'North Node', planetLabel: '罗睺', sign: 'Virgo', house: 8, good: false, effective: false, av: { savBindu: 28, bavBindu: null } },
        { planet: 'South Node', planetLabel: '计都', sign: 'Pisces', house: 2, good: false, effective: false, av: { savBindu: 0 } }],
      dashaLink: { systemLabel: 'Vimshottari', atDate: '2026-11-12', mahaLord: { label: '土星' }, transitFromMoon: { house: 2, good: false }, antarLord: { label: '金星' }, antarTransitFromMoon: { house: 8, good: true, effective: false, vedhaBy: 'North Node' } },
    } }} />);
    const sun = screen.getByText('太阳').closest('li')!;
    expect(sun).toHaveTextContent('SAV 30'); expect(sun).toHaveTextContent('BAV 4');
    expect(sun).not.toHaveTextContent('被遮');
    expect(screen.getByText('火星').closest('li')).toHaveTextContent('Vedha（土星）');
    const rahu = screen.getByText('罗睺').closest('li')!;
    expect(rahu).toHaveTextContent('凶位 · SAV 28');
    expect(rahu).not.toHaveTextContent(/Vedha|BAV/);
    const ketu = screen.getByText('计都').closest('li')!;
    expect(ketu).toHaveTextContent('凶位 · SAV 0');
    expect(ketu).not.toHaveTextContent(/Vedha|BAV/);
    expect(screen.getByText(/过运 × 大运联动/)).toBeInTheDocument();
    expect(screen.getByText(/从月第 2 宫/)).toHaveTextContent('土星');
    expect(screen.getByText(/从月第 8 宫/)).toHaveTextContent('Vedha（罗睺）');
    fireEvent.doubleClick(screen.getByRole('button', { name: '过运日期' }));
    fireEvent.change(screen.getByLabelText('过运日期快捷时间'), { target: { value: '20300506000000' } });
    expect(change).toHaveBeenLastCalledWith({ transitDate: '2030-05-06' });
    fireEvent.click(screen.getByRole('button', { name: '回今日' }));
    expect(change).toHaveBeenLastCalledWith({ transitDate: null });
  });

  it('年度盘年份与返照类型通过契约保留，年运真实条目可读', () => {
    const change = vi.fn();
    render(<VedicAnnualPanel chartParams={{ tajakaYear: 2026, annualChartType: 'varsha' }} onRecalculate={change} jyotish={{ tajaka: {
      available: true, tajakaYear: 2026, annualType: 'varsha', yearLord: { planet: 'Venus', via: 'test', panchaBala: 9 },
      dasas: { mudda: { available: true, sequence: [{ key: 'Mars', days: 21, balance: 3 }] }, annualYogini: { available: true, sequence: [{ yogini: 'Siddha', lordCN: '金星', days: 70 }] }, patyayini: { order: [{ ref: 'Saturn', days: 26.5, patyamsa: 1.96 }] } },
    } }} />);
    fireEvent.change(screen.getByLabelText('年度盘年份'), { target: { value: '2030' } });
    fireEvent.click(screen.getByRole('button', { name: '计算年度盘' }));
    expect(change).toHaveBeenLastCalledWith({ tajakaYear: 2030 });
    fireEvent.click(screen.getByRole('radio', { name: /阴历返照/ }));
    expect(change).toHaveBeenLastCalledWith(expect.objectContaining({ annualChartType: 'tithi' }));
    fireEvent.change(screen.getByLabelText('年度盘年份'), { target: { value: '5000' } });
    expect(screen.getByRole('button', { name: '计算年度盘' })).toBeDisabled();
    fireEvent.change(screen.getByLabelText('年度盘年份'), { target: { value: '2031' } });
    fireEvent.keyDown(screen.getByLabelText('年度盘年份'), { key: 'Enter' });
    expect(change).toHaveBeenLastCalledWith({ tajakaYear: 2031 });
    expect(screen.getByText(/Mudda 年运/)).toBeInTheDocument();
    expect(screen.getByText('Siddha')).toBeInTheDocument();
    expect((sanitizeCalculateBody({ kind: 'india', params: { tajakaYear: 2030, annualChartType: 'tithi' } }) as any).params.options)
      .toEqual(expect.objectContaining({ tajakaYear: 2030, annualChartType: 'tithi' }));
  });

  it('年度盘展示敏感点、格局、两种力量及宿距三旗的计算结果', () => {
    render(<VedicAnnualPanel jyotish={{ tajaka: {
      available: true, tajakaYear: 2026, annualType: 'varsha', dayBirth: false,
      muntha: { sign: 'Pisces', lord: 'Jupiter', houseFromNatalLagna: 1, houseInAnnual: 10 },
      yearLord: { planet: 'Venus', via: 'malefic_aspect', panchaBala: 8.7427 },
      sahams: { punya: { label: '福德', sign: 'Capricorn', signLon: 23.4756 } },
      yogas: { position: { ishkavala: false, induvara: true }, higher: {
        nakta: [{ a: 'Sun', b: 'Mars', via: 'Moon' }], yamaya: [],
        kamboola: [{ pair: ['Venus', 'Mars'], moonWith: 'Venus' }],
      } },
      harshaBala: { Moon: { total: 10, sources: [0, 5, 0] } },
      panchaVargeeyaBala: { Sun: { total: 6.5418, hadda: 3.75, uchcha: 7.4171, kshetra: 15, drekkana: 0, navamsa: 0 } },
      tripatakiNak: { available: true, baseNak: 'Rohini', baseNakIndex: 4, note: '按宿距计算', rows: [
        { planet: 'Sun', transitNak: 'Ashadha', transitNakIndex: 20, distance: 17, flag: 2, taraLabel: '友', good: true, verdict: '吉' },
      ] },
    } }} />);
    expect(screen.getByText(/距本命上升第 1 宫/)).toHaveTextContent('年盘第 10 宫');
    expect(screen.getByText(/年主依据/).parentElement).toHaveTextContent('凶相照年上升');
    expect(screen.getByText('福德').closest('tr')).toHaveTextContent('摩羯座 23°28′');
    expect(screen.getByText('Ishkavala').closest('tr')).toHaveTextContent('未成立');
    expect(screen.getByText('Induvara').closest('tr')).toHaveTextContent('成立');
    expect(screen.getByText(/Nakta 传光/).closest('tr')).toHaveTextContent('太阳–火星');
    expect(screen.getByText(/Kamboola 月助/).closest('tr')).toHaveTextContent('金星–火星');
    expect(screen.getByText(/Harsha Bala/)).toBeInTheDocument();
    expect(screen.getByText(/Pancha-Vargeeya Bala/)).toBeInTheDocument();
    expect(screen.getByText(/Tripataki 宿距三旗/)).toBeInTheDocument();
    expect(screen.getByText('Ashadha').closest('tr')).toHaveTextContent('中旗');
  });

  it('化解全表、外行星和映象干涉显示来源数据', () => {
    const { rerender } = render(<VedicRemediesPanel jyotish={{ remedies: { recommendations: [], table: [{ planet: 'Sun', planetCn: '太阳', gem: '红宝石', metal: '黄金', finger: '无名指', deity: ['湿婆'], grain: '小麦', goodDeed: '帮助他人' }] } }} />);
    expect(screen.getByText('红宝石')).toBeInTheDocument();
    expect(screen.getByText(/湿婆/)).toHaveTextContent('小麦');
    rerender(<VedicUpagrahaPanel jyotish={{ upagraha: { available: true }, outerPlanets: { available: true, planets: [{ id: 'Uranus', label: '天王 Ur', signLabel: '射手', signlon: 12.04, house: 10, nakshatra: 'Mula', pada: 4 }] } }} />);
    expect(screen.getByText('天王 Ur')).toBeInTheDocument();
    expect(screen.getByText(/Mula/)).toHaveTextContent('4');
    rerender(<VedicArudhaPanel jyotish={{ arudha: { available: true, houseArudhas: [{ house: 1, label: 'A1', refSign: 'Pisces', sign: 'Gemini' }], argala: { 1: { argala: [{ dist: 4, sign: 'Gemini', planets: ['Jupiter'], count: 1 }], virodha: [{ dist: 10, sign: 'Sagittarius', planets: ['Sun'], count: 1 }], argalaCount: 1, virodhaCount: 1, netStronger: 'equal' } } } }} />);
    const row = screen.getByRole('row', { name: /A1/ });
    expect(row).toHaveTextContent('双子'); expect(row).toHaveTextContent('木星'); expect(row).toHaveTextContent('太阳');
  });

  it('纳迪展示木星推进和 Karaka，敌友展示座相及三层关系', () => {
    const { rerender } = render(<VedicNadiPanel jyotish={{ nadi: { available: true,
      d150: [{ planet: 'Moon', sign: 'Aquarius', nadiamsa: 26, startLon: 305, endLon: 305.2 }],
      jupiterProgression: { ruleLabel: '每座一年', segments: [{ index: 1, sign: 'Gemini', startAge: 0, endAge: 1, startDate: '1990-01-01', endDate: '1991-01-01', natalPlanets: ['Jupiter'] }] },
      karakas: [{ planet: 'Jupiter', label: '木星', primary: true, significations: ['智慧', '子女'] }],
    } }} />);
    expect(screen.getByText(/木星推进时间轴/)).toBeInTheDocument();
    expect(screen.getByText(/5°00′ ~ 5°12′/)).toBeInTheDocument();
    expect(screen.getByText('1990-01-01 ~ 1991-01-01')).toBeInTheDocument();
    expect(screen.getByText(/智慧 · 子女/)).toBeInTheDocument();
    rerender(<VedicFriendshipPanel jyotish={{ grahaMaitri: { available: true,
      matrix: [{ planet: 'Sun', planetLabel: '太阳', cells: [{ planet: 'Moon', naturalCn: '友', temporalCn: '临友', compoundCn: '大友' }] }],
      rasiDrishti: [{ sign: 'Aries', aspects: ['Leo', 'Scorpio', 'Aquarius'] }],
    } }} />);
    expect(screen.getByTitle('自然 友 · 临时 临友 · 复合 大友')).toBeInTheDocument();
    expect(screen.getByText(/Jaimini 座相/)).toBeInTheDocument();
    expect(screen.getByText(/狮子座、天蝎座、水瓶座/)).toBeInTheDocument();
  });

  it('副星展示生育敏感点、边界提示和特殊上升变体', () => {
    render(<VedicUpagrahaPanel jyotish={{ upagraha: { available: true, specialLagnas: {
      pranapada: { key: 'PP', label: 'Praṇapada', lon: 10, variantSunrise: 10, variantBirth: 11 },
    } }, sensitivePoints: { available: true, beejaKshetra: {
      beeja: { available: true, lon: 250, navamsa: { signLabel: '巨蟹' }, verdictLabel: '中平' },
      kshetra: { available: true, lon: 242, navamsa: { signLabel: '白羊' }, verdictLabel: '中平' },
    }, gandanta: { hits: [{ bodyLabel: '月亮', gandanta: { junctionLabel: '水火', nakshatraPair: 'A-B', arcminToBoundary: 5 } }] } },
    supplementaryLagnas: { available: true, grahaLagnas: [{ planet: 'Sun', label: '太阳', sign: 'Aries' }] },
    nadi: { available: true, bhriguBindu: { lon: 299, nakshatra: { name: 'Dhanishta', pada: 2 } } },
    }} />);
    expect(screen.getByText(/日出太阳/)).toBeInTheDocument();
    expect(screen.getByText(/出生太阳/)).toBeInTheDocument();
    expect(screen.getByText(/Beeja/)).toBeInTheDocument();
    expect(screen.getByText(/Kshetra/)).toBeInTheDocument();
    expect(screen.getByText(/Gandanta 水火/)).toBeInTheDocument();
    expect(screen.getByText('Graha Lagna')).toBeInTheDocument();
    expect(screen.getByText(/Bhrigu Bindu 福点/)).toBeInTheDocument();
  });

  it('Yoga 展示夹击和三盘合参，大运风险因子默认关闭并可按需查看', () => {
    const { rerender } = render(<VedicYogaPanel jyotish={{ yogas: { available: true, items: [], notes: ['规则口径'] },
      kartari: { available: true, yogas: [{ targetLabel: '月亮', typeLabel: '吉夹', prevLabels: ['木星'], nextLabels: ['金星'] }] },
      sudarshana: { available: true, lagnaSign: 'Pisces', sunSign: 'Aries', moonSign: 'Gemini', rows: [{ planet: 'Sun', planetLabel: '太阳', houseFromLagna: 2, houseFromSun: 1, houseFromMoon: 11 }] },
    }} />);
    expect(screen.getByText(/Kartari 夹击/)).toBeInTheDocument();
    expect(screen.getByText(/木星 夹 金星/)).toBeInTheDocument();
    expect(screen.getByText(/Sudarshana 三盘合参/)).toBeInTheDocument();
    expect(screen.getByText('规则口径')).toBeInTheDocument();
    rerender(<VedicDashaDeck chartObj={{ jyotish: { sensitivePoints: { deathIndicators: { available: true,
      drekkana22: { drekkanaSignLabel: '水瓶', containingSignLabel: '天秤', lordLabel: '土星' }, disclaimer: '仅供研究',
    } } } }} />);
    const toggle = screen.getByRole('checkbox', { name: /显示风险因子/ });
    expect(toggle).not.toBeChecked();
    expect(screen.queryByText(/22nd Drekkana/)).not.toBeInTheDocument();
    fireEvent.click(toggle);
    expect(screen.getByText(/22nd Drekkana/).parentElement).toHaveTextContent('水瓶 · 主 土星');
    expect(screen.getByText('仅供研究')).toBeInTheDocument();
  });

  it('大运原生子运可下钻，座运和寿命候选数据可查看', () => {
    render(<VedicDashaDeck birthDate="1990-01-01" birthTime="12:00:00" chartObj={{ jyotish: {
      dasha: { vimshottari: { available: true, system: 'Vimshottari', mahadashas: [{ lord: { key: 'Mars', label: '火星', years: 7 }, years: 7, start: '1990-01-01', end: '1997-01-01', startAge: 0, endAge: 7, antardashas: [{ lord: { key: 'Rahu', label: '罗睺', years: 18 }, years: 1, start: '1990-01-01', end: '1991-01-01', pratyantardashas: [{ lord: { key: 'Jupiter', label: '木星', years: 16 }, years: 0.2, start: '1990-01-01', end: '1990-03-15' }] }] }] }, naisargika: { available: true, periods: [{ planet: 'Moon', planetCN: '月', years: 1, startAge: 0, endAge: 1, start: '1990-01-01', end: '1991-01-01' }] } },
      rasiDasha: { narayana: { seed: 'Pisces', mahadashas: [{ rasi: 'Pisces', years: 9 }] } },
      ayurdaya: { available: true, pindayu: { baseYears: 99.59, contributions: [{ planet: 'Sun', planetCN: '日', fullYears: 19, arcFromDebil: 67, years: 13.023 }] } },
    } }} />);
    expect(screen.getByText(/Naisargika 自然大运/)).toBeInTheDocument();
    expect(screen.getByText(/Narayana 座位大运/)).toBeInTheDocument();
    expect(screen.getByText('99.59 年')).toBeInTheDocument();
    const drill = screen.getByLabelText('大运运期');
    fireEvent.click(within(drill).getByRole('button', { name: /火星/ }));
    fireEvent.click(within(drill).getByRole('button', { name: /罗睺/ }));
    expect(within(drill).getByText('木星')).toBeInTheDocument();
    fireEvent.click(within(drill).getByRole('button', { name: '大运' }));
    expect(within(drill).getByText('火星')).toBeInTheDocument();
  });

  it('微运和息运显示天、时和分，而非舍入为零个月', () => {
    const lords = [
      ['Mars', '火星', 7], ['Rahu', '罗睺', 18], ['Jupiter', '木星', 16],
      ['Saturn', '土星', 19], ['Mercury', '水星', 17], ['Ketu', '计都', 7],
      ['Venus', '金星', 20], ['Sun', '太阳', 6], ['Moon', '月亮', 10],
    ] as const;
    const start = '1984-04-01T11:05:00';
    const end = '1984-05-28T23:44:00';
    const praty = { lord: { key: 'Rahu', label: '罗睺', years: 18 }, startIso: start, endIso: end,
      years: (Date.parse(`${end}Z`) - Date.parse(`${start}Z`)) / (365.25 * 86400000) };
    const mahadashas = lords.map(([key, label, years], index) => ({ lord: { key, label, years }, years,
      ...(index === 0 ? { antardashas: [{ lord: { key: 'Rahu', label: '罗睺', years: 18 }, years: 1,
        pratyantardashas: [praty] }] } : {}) }));
    render(<VedicDashaDeck chartObj={{ jyotish: { dasha: { vimshottari: { available: true, mahadashas } } } }} />);
    const drill = screen.getByLabelText('大运运期');
    fireEvent.click(within(drill).getByRole('button', { name: /火星/ }));
    fireEvent.click(within(drill).getByRole('button', { name: /罗睺/ }));
    fireEvent.click(within(drill).getByRole('button', { name: /罗睺\s*Rahu/ }));
    expect(within(drill).getByRole('button', { name: /罗睺\s*Rahu/ })).toHaveTextContent('8天15时');
    fireEvent.click(within(drill).getByRole('button', { name: /罗睺\s*Rahu/ }));
    expect(within(drill).getByText('息运 · Prāṇa')).toBeInTheDocument();
    expect(within(drill).getAllByText(/天|时|分/).length).toBeGreaterThan(0);
  });
});
