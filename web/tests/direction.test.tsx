import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import {
  parsePromittor,
  parseSignificator,
  formatPdRawRow,
} from '../src/direction/primaryDirectionEngine';
import {
  pdPresetOf,
  PD_SCHOOL_PRESETS,
  DIRECTION_TECHNIQUES,
  formatDegree,
} from '../src/direction/directionConstants';
import { TestDirectionBoard as AstroDirectBoard } from './support/directionRadixFixture';
import { AstroPrimaryDirectionTable } from '../src/direction/AstroPrimaryDirectionTable';

describe('星运 · 天体推运核心计算与解析', () => {
  it('正确解析迫星（Promittor）ID 为占星语义与字符', () => {
    // 合相 / 冲相
    const nSun = parsePromittor('N_Sun_0');
    expect(nSun.text).toBe('☉ 本体');
    expect(nSun.glyph).toBe('☉');

    const nSaturn180 = parsePromittor('N_Saturn_180');
    expect(nSaturn180.text).toBe('♄ 的 180度相位处');
    expect(nSaturn180.aspectGlyph).toBe('☍');

    // 右相位 / 左相位
    const dMars60 = parsePromittor('D_Mars_60');
    expect(dMars60.text).toContain('♂ 的 ✶60度右相位处');
    expect(dMars60.hand).toBe('dexter');

    const sVenus90 = parsePromittor('S_Venus_90');
    expect(sVenus90.text).toContain('♀ 的 □90度左相位处');
    expect(sVenus90.hand).toBe('sinister');

    // 界分界
    const tJupMars = parsePromittor('T_Jupiter_Mars');
    expect(tJupMars.text).toBe('♂ 的 ♃ 界');

    // 赤纬平行
    const pdMoon = parsePromittor('PD_Moon_0');
    expect(pdMoon.text).toBe('☽ 的赤纬平行点');

    // 世俗平行（保留原版旧数字轴 ID 的兼容显示）
    const mpSaturn = parsePromittor('MP_Saturn_0');
    expect(mpSaturn.text).toBe('♄ 的世俗平行·MC');
  });

  it('正确解析应星（Significator）ID', () => {
    const sigSun = parseSignificator('N_Sun_0');
    expect(sigSun.text).toBe('☌ ☉');
    expect(sigSun.glyph).toBe('☉');

    const sigAsc = parseSignificator('N_Asc_0');
    expect(sigAsc.text).toBe('☌ ASC');
  });

  it('流派预设 pdPresetOf 准确双向反查', () => {
    // 星阙(默认)
    expect(pdPresetOf(PD_SCHOOL_PRESETS.horosa)).toBe('horosa');
    // 希腊化
    expect(pdPresetOf(PD_SCHOOL_PRESETS.hellenistic)).toBe('hellenistic');
    // 中世纪
    expect(pdPresetOf(PD_SCHOOL_PRESETS.lilly_morin)).toBe('lilly_morin');
    // 半弧现代
    expect(pdPresetOf(PD_SCHOOL_PRESETS.placidian)).toBe('placidian');
    // 自定义
    expect(pdPresetOf({ pdProjection: 'campanus', pdFrame: 'morinus' })).toBe('custom');
  });

  it('度分格式化 formatDegree', () => {
    expect(formatDegree(0.216666)).toBe('0度13分');
    expect(formatDegree(-0.083333)).toBe('-0度5分');
    expect(formatDegree(15.5)).toBe('15度30分');
  });

  it('正确格式化主限表行 formatPdRawRow', () => {
    const birthMs = new Date('2000-01-01T12:00:00').getTime();
    const raw: [number, string, string, string, string] = [
      0.22,
      'N_Saturn_180',
      'N_Sun_0',
      'Z',
      '2000-03-21 15:40:00',
    ];
    const row = formatPdRawRow(raw, 0, birthMs);

    expect(row.isConverse).toBe(false);
    expect(row.dcText).toBe('顺 D');
    expect(row.promittorText).toContain('♄');
    expect(row.significatorText).toBe('☌ ☉');
    expect(row.date).toBe('2000-03-21 15:40:00');
    // 参考端年龄列保留一位小数。
    expect(row.age).toBe('0.2');
  });

  it('包含33项星运技法入口（含产前朔望、多重回归与时主轮转）', () => {
    expect(DIRECTION_TECHNIQUES).toHaveLength(33);
    const keys = DIRECTION_TECHNIQUES.map((t) => t.key);
    expect(keys).toContain('primarydirect');
    expect(keys).toContain('firdaria');
    expect(keys).toContain('zodialrelease');
    expect(keys).toContain('profection');
    expect(keys).toContain('solarreturn');
    expect(keys).toContain('lunarreturn');
    expect(keys).toContain('solararc');
    expect(keys).toContain('lunationphase');
    expect(keys).toContain('prenatalsyzygy');
    expect(keys).toContain('extrareturns');
    expect(keys).toContain('timelords');
  });

  it('保留原有28项入口顺序并包含五项扩展技法', () => {
    // 保留原有入口顺序，扩展技法列在末尾。
    const REFERENCE: [string, string][] = [
      ['jaynesprog', '赤纬推运'],
      ['vedicprog', '恒星推运'],
      ['progressions', '推运'],
      ['primarydirect', '主限法'],
      ['distributions', '界推运'],
      ['agepoint', '年龄推进点'],
      ['ephemeris', '星历'],
      ['returntimeline', '回归轴'],
      ['primarydirchart', '主限法盘'],
      ['primarydirsphere', '主限天球'],
      ['persiandirected', '波斯向运'],
      ['planetaryarc', '行星弧'],
      ['profection', '小限法'],
      ['solararc', '太阳弧'],
      ['solarreturn', '太阳返照'],
      ['lunarreturn', '月亮返照'],
      ['givenyear', '流年法'],
      ['firdaria', '法达星限'],
      ['decennials', '十年大运'],
      ['zodialrelease', '黄道星释'],
      ['planetaryages', '行星年龄'],
      ['yearsystem129', '129年系统'],
      ['balbillus', '巴尔比卢斯法'],
      ['triplicityrulers', '三分主星'],
      ['keypoints', '数字相位'],
      ['lunationphase', '月相推运'],
      ['prenatalsyzygy', '产前朔望'],
      ['extrareturns', '多重回归'],
      ['neroman', '演进推运'],
      ['bezzafigure', '推运图'],
      ['jayprofection', '周日小限'],
      ['michon', '双黄道'],
      ['timelords', '时主轮转'],
    ];
    expect(DIRECTION_TECHNIQUES.map((t) => tuple(t.key, t.name))).toEqual(
      REFERENCE.map(([key, name]) => tuple(key, name)),
    );
  });
});

function tuple(a: string, b: string): string {
  return `${a}|${b}`;
}

describe('星运 UI 交互与响应式渲染', () => {
  it('桌面工具入口移到工作台顶栏后仍能打开工具抽屉', async () => {
    const {container}=render(<><div className="xy-direction-tools-slot"/><AstroDirectBoard chart={{name:'测试盘',params:{date:'2000-01-01',time:'12:00:00',zone:'+08:00'}}}/></>);
    const slot=container.querySelector('.xy-direction-tools-slot') as HTMLElement;
    await waitFor(()=>expect(within(slot).getByRole('button',{name:'星运工具（桌面）'})).toBeInTheDocument());
    expect(container.querySelector('.desktop-direction-tabs-sidebar')?.querySelector('[aria-label="星运工具（桌面）"]')).toBeNull();
    fireEvent.click(within(slot).getByRole('button',{name:'星运工具（桌面）'}));
    expect(screen.getByRole('button',{name:'显示与样式'})).toBeInTheDocument();
  });
  it('不显示工作台横幅并保留主照法控制条', async () => {
    const { container } = render(
      <AstroDirectBoard
        chart={{
          name: '测试盘',
          params: { date: '2000-01-01', time: '12:00:00', zone: '+08:00' },
        }}
      />
    );

    expect(screen.queryByText(/星运 · 专业天体推运工作台/i)).not.toBeInTheDocument();
    expect(container.querySelector('.direction-top-header')).toBeNull();
    expect(screen.getByRole('button',{name:'星运工具（桌面）'})).toBeInTheDocument();

    // 检查主照法控制项（主控项直显，进阶项收于「更多参数」内）
    expect((await screen.findAllByText('流派'))[0]).toBeInTheDocument();
    expect(screen.getAllByText('弧算法')[0]).toBeInTheDocument();
    expect(screen.getAllByText('向运')[0]).toBeInTheDocument();
    expect(screen.getAllByText('年数')[0]).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '更多参数' }));
    expect(screen.getAllByText('盘面宫制')[0]).toBeInTheDocument();
    expect(screen.getAllByText('弧度键值')[0]).toBeInTheDocument();
    expect(screen.getAllByText('方向')[0]).toBeInTheDocument();

    // 检查完整右侧页签
    const sidebarTabs = container.querySelectorAll('.sidebar-tab-item');
    expect(sidebarTabs.length).toBe(33);
  });

  it('支持切换技法并展示对应面板', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query === '(min-width: 1024px)',
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    }));
    try {
    render(
      <AstroDirectBoard
        chart={{
          name: '测试盘',
          params: { date: '2000-01-01', time: '12:00:00', zone: '+08:00' },
        }}
      />
    );

    // 点击法达星限
    const firdariaBtns = screen.getAllByTitle(/波斯法达大限与子限轮值/i);
    fireEvent.click(firdariaBtns[0]);
    // 星运入口直接使用当前技法，不再重复提供另一个技法选择器。
    expect(firdariaBtns[0]).toHaveClass('active');
    expect(await screen.findByLabelText('西占传统时限')).toBeInTheDocument();
    expect(screen.getByText(/本命盘缺少儒略日/)).toBeInTheDocument();

    // 点击次限推运
    const progBtns = screen.getAllByTitle(/一日代一年的次限推进/i);
    fireEvent.click(progBtns[0]);
    expect(await screen.findByLabelText('次限推运面板')).toBeInTheDocument();
    // Without a genuine natal chart, new Swiss computation refuses fabricated defaults.
    expect(screen.getByText(/缺少真实本命/i)).toBeInTheDocument();

    // 点击赤纬推运
    const declBtns = screen.getAllByTitle(/赤纬平行与反平行进展/i);
    fireEvent.click(declBtns[0]);
    // 赤纬页正常可达（取数失败时由面板如实显示错误，不使用静态假数据）
    expect(await screen.findByLabelText('赤纬推运面板')).toBeInTheDocument();
    expect(screen.getByText(/缺少真实本命盘参数/)).toBeInTheDocument();

    // 点击年龄推进点
    const ageBtns = screen.getAllByTitle(/胡伯学派生活点年龄轮动/i);
    fireEvent.click(ageBtns[0]);
    expect(await screen.findByLabelText('Huber Koch年龄推进点')).toBeInTheDocument();

    // 点击精密星历
    const ephemBtns = screen.getAllByTitle(/长周期高精度天文星历/i);
    fireEvent.click(ephemBtns[0]);
    expect(await screen.findByLabelText('星历', {selector: '.direction-ephemeris'})).toBeInTheDocument();

    // 点击太阳法盘
    const pdChartBtns = screen.getAllByTitle(/主限弧投影双圈星盘/i);
    fireEvent.click(pdChartBtns[0]);
    expect(await screen.findByLabelText('主限法盘', {selector: '.direction-pdchart'})).toBeInTheDocument();

    // 点击主限天球
    const pdSphereBtns = screen.getAllByTitle(/天球与地平赤道3D空间解析/i);
    fireEvent.click(pdSphereBtns[0]);
    expect(await screen.findByLabelText("原生主限天球本命地平投影")).toBeInTheDocument();

    // 点击行星年龄
    const ageStagesBtns = screen.getAllByTitle(/人生七阶段主宰行星时钟/i);
    fireEvent.click(ageStagesBtns[0]);
    expect(await screen.findByLabelText('托勒密七行星人生阶段')).toBeInTheDocument();

    // 点击数字相位
    const keyPointBtns = screen.getAllByTitle(/谐波与泛音度数数字相位点/i);
    fireEvent.click(keyPointBtns[0]);
    expect(await screen.findByLabelText('120年数字相位关键点')).toBeInTheDocument();
    // Windows 原版第 26 项月相推运: 无本命日月黄经时必须拒绝模拟。
    fireEvent.click(screen.getAllByTitle(/次限日月差按星历推算/i)[0]);
    await waitFor(() => expect(screen.getAllByRole('status').some(el=>/缺日月黄经数据，无法推算/.test(el.textContent||''))).toBe(true));
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('移除顶部双模式与精选条、移除状态绿点，把追问收入工具抽屉并支持全部技法搜索', async () => {
    const { container } = render(
      <AstroDirectBoard
        chart={{
          name: '测试盘',
          params: { date: '2000-01-01', time: '12:00:00', zone: '+08:00' },
        }}
      />
    );

    expect(container.querySelector('.astro-direction-mode-bar')).toBeNull();
    expect(container.querySelector('.astro-direction-curated-strip')).toBeNull();
    expect(container.querySelector('.status-dot-green')).toBeNull();
    expect(container.querySelectorAll('.sidebar-tab-item .direction-tab-featured-dot')).toHaveLength(6);

    fireEvent.click(screen.getByRole('button', { name: '星运工具（桌面）' }));
    const askBtn = await screen.findByRole('button', { name: '追问此运限' });
    expect(askBtn).toBeInTheDocument();
    expect(askBtn.textContent).not.toContain('✦');
    fireEvent.click(askBtn);

    fireEvent.click(await screen.findByRole('button', { name: '更多星运技法' }));
    const drawerDialog = await screen.findByRole('dialog');
    const searchInput = within(drawerDialog).getByRole('searchbox', { name: '搜索星运技法' });
    fireEvent.change(searchInput, { target: { value: '赤纬' } });
    expect(within(drawerDialog).getByRole('button', { name: /赤纬推运/ })).toBeInTheDocument();
    expect(within(drawerDialog).queryAllByRole('button', { name: /主限法/ })).toHaveLength(0);

    fireEvent.change(searchInput, { target: { value: '' } });
    expect(within(drawerDialog).getAllByRole('button', { name: /主限法/ }).length).toBeGreaterThanOrEqual(1);
  });
});
