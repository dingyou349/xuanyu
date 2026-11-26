// 神数正传 · 铁板神数「完整起数 / 条文匹配」模型层。
//
// 本层只做三件事，算法本体与数表全部来自 `zhengchuanTieban.js`（原版逐函数移植）：
//   1. 归一四柱 / 性别 / 求测时辰输入；
//   2. 取得农历月日（优先显式传入；无则用 lunar-javascript 按四柱+出生年份反推唯一解）；
//   3. 把 calcTieban 的结果整理成面板/AI 快照可直接消费的条文行（条文号 + 号段 + 原文）。
//
// 任何一步缺真值都返回 `{ ok: false, reason }`，绝不补造农历日、条文号或条文正文。
import { Solar, SolarUtil } from 'lunar-javascript';
import { calcTieban, loadTiebanVerses, TIEBAN_META } from './zhengchuanTieban.js';

const GAN = '甲乙丙丁戊己庚辛壬癸';
const ZHI = '子丑寅卯辰巳午未申酉戌亥';

/** 月支 → 该月支所在「八字月」对应的公历月（子跨 12/1 月，丑跨 1/2 月）。 */
const MONTH_BRANCH_SOLAR = { 寅: 2, 卯: 3, 辰: 4, 巳: 5, 午: 6, 未: 7, 申: 8, 酉: 9, 戌: 10, 亥: 11, 子: 12, 丑: 1 };

export function isTiebanGanzhi(value) {
  const t = `${value == null ? '' : value}`.trim();
  return t.length === 2 && GAN.includes(t[0]) && ZHI.includes(t[1]);
}

/** 与 ShuSuanBoard / 原版同口径的性别归一（0/女/Female → 女，其余 → 男）。 */
export function normalizeTiebanGender(value) {
  return value === 0 || value === '0' || value === '女' || value === 'female' || value === 'Female'
    ? '女'
    : '男';
}

function normalizePillars(pillars) {
  if (!pillars || typeof pillars !== 'object') return null;
  const out = {
    yearGz: String(pillars.year ?? pillars.yearGz ?? '').trim(),
    monthGz: String(pillars.month ?? pillars.monthGz ?? '').trim(),
    dayGz: String(pillars.day ?? pillars.dayGz ?? '').trim(),
    hourGz: String(pillars.hour ?? pillars.hourGz ?? '').trim(),
  };
  return [out.yearGz, out.monthGz, out.dayGz, out.hourGz].every(isTiebanGanzhi) ? out : null;
}

function daysOfMonth(year, month) {
  try {
    const n = Number(SolarUtil.getDaysOfMonth(year, month));
    if (Number.isInteger(n) && n >= 28 && n <= 31) return n;
  } catch { /* fall through */ }
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/**
 * 四柱 + 出生公历年 → 农历月/日/闰。
 *
 * 原理：年柱在 ±1 年内唯一确定「八字年」；月柱确定该八字年内的公历月窗口；
 * 日柱为 60 日循环，在约 60 日的窗口内至多命中一日 → 唯一解。
 * 若四柱经真太阳时/经纬度校正而与该公历日的干支不符，则无解 → 显式失败。
 */
export function deriveTiebanLunarFromPillars(pillars, birthYear) {
  const p = normalizePillars(pillars);
  const year = Number(birthYear);
  if (!p || !Number.isInteger(year) || year < 1 || year > 9998) {
    return { ok: false, reason: '缺少合法的出生年份，无法由四柱反推农历日' };
  }
  // 1) 年柱定位八字年（该年的年中必属同一八字年）
  let baziYear = null;
  for (const y of [year - 1, year, year + 1]) {
    try {
      if (Solar.fromYmd(y, 6, 1).getLunar().getEightChar().getYear() === p.yearGz) { baziYear = y; break; }
    } catch { /* keep trying */ }
  }
  if (!baziYear) return { ok: false, reason: `出生年 ${year} 附近未找到年柱 ${p.yearGz} 对应之年` };

  // 2) 月支定位公历月窗口（子/丑跨年）
  const branch = p.monthGz[1];
  const baseMonth = MONTH_BRANCH_SOLAR[branch];
  if (!baseMonth) return { ok: false, reason: `未知月支 ${branch}` };
  const windows = [];
  if (branch === '子') {
    windows.push([baziYear, 12], [baziYear + 1, 1]);
  } else if (branch === '丑') {
    windows.push([baziYear + 1, 1], [baziYear + 1, 2]);
  } else {
    windows.push([baziYear, baseMonth]);
  }

  // 3) 日柱在窗口内唯一命中
  const hits = [];
  for (const [y, m] of windows) {
    const days = daysOfMonth(y, m);
    for (let d = 1; d <= days; d += 1) {
      let lunar;
      let ec;
      try {
        lunar = Solar.fromYmd(y, m, d).getLunar();
        ec = lunar.getEightChar();
      } catch { continue; }
      if (ec.getYear() !== p.yearGz) continue;
      if (ec.getMonth() !== p.monthGz) continue;
      if (ec.getDay() !== p.dayGz) continue;
      const lm = Number(lunar.getMonth());
      const ld = Number(lunar.getDay());
      if (!Number.isInteger(lm) || lm === 0 || !Number.isInteger(ld) || ld < 1) continue;
      hits.push({
        month: Math.abs(lm),
        day: ld,
        leap: lm < 0,
        solar: `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
      });
    }
  }
  if (!hits.length) {
    return { ok: false, reason: '四柱未能与出生年份附近的任何公历日唯一对应（可能含真太阳时/日界校正）' };
  }
  const distinct = [];
  hits.forEach((h) => {
    if (!distinct.some((x) => x.month === h.month && x.day === h.day && x.leap === h.leap)) distinct.push(h);
  });
  if (distinct.length !== 1) {
    return { ok: false, reason: `四柱反推得到 ${distinct.length} 个农历日，无法唯一确定` };
  }
  return { ok: true, ...distinct[0], source: 'derived' };
}

/** 显式农历输入（opts.lunar 或 opts.lunarMonth/lunarDay/isLeapMonth）。 */
export function readExplicitTiebanLunar(opts = {}) {
  const src = opts.lunar && typeof opts.lunar === 'object' ? opts.lunar : null;
  const month = Number(src ? src.month : opts.lunarMonth);
  const day = Number(src ? src.day : opts.lunarDay);
  const leap = src ? src.leap === true : opts.isLeapMonth === true;
  if (!Number.isInteger(month) || month < 1 || month > 12) return null;
  if (!Number.isInteger(day) || day < 1 || day > 30) return null;
  return { ok: true, month, day, leap, source: 'input' };
}

/**
 * 条文号 → 号段。原版条文库只存编号与正文，未载「宫部」元数据；
 * 此处仅按编号千位给出可复核的号段，不冒称宫名。
 */
export function tiebanVerseSegment(num) {
  if (!Number.isFinite(Number(num))) return '';
  const n = Number(num);
  const thousand = Math.floor(n / 1000);
  if (thousand <= 0) return '';
  if (thousand === 13) return '13000 号段';
  return `${thousand * 1000 + 1}–${thousand * 1000 + 999} 号段`;
}

export function tiebanVerseText(verses, num) {
  if (!verses || num === null || num === undefined) return null;
  const text = verses[String(num)];
  return typeof text === 'string' ? text : null;
}

/**
 * 完整正传模型。
 * @returns {{ok:true, input, lunar, askGz, model} | {ok:false, reason}}
 */
export function buildTiebanZhengchuanModel({ pillars, opts = {} } = {}) {
  const p = normalizePillars(pillars);
  if (!p) return { ok: false, reason: '四柱不齐或含非法干支' };
  const gender = normalizeTiebanGender(opts.gender);
  const explicit = readExplicitTiebanLunar(opts);
  const lunar = explicit || deriveTiebanLunarFromPillars(p, opts.birthYear);
  if (!lunar || lunar.ok !== true) {
    return { ok: false, reason: (lunar && lunar.reason) || '缺少农历月/日，无法起数' };
  }
  const askGz = isTiebanGanzhi(opts.askGz) ? String(opts.askGz).trim() : p.hourGz;
  const input = {
    yearGz: p.yearGz, monthGz: p.monthGz, dayGz: p.dayGz, hourGz: p.hourGz,
    gender,
    lunarMonth: lunar.month,
    lunarDay: lunar.day,
    isLeapMonth: lunar.leap,
    askGz,
  };
  const model = calcTieban(input, {
    fromAge: Number(opts.fromAge) || 1,
    toAge: Number(opts.toAge) || 108,
  });
  if (!model || !model.benming || !Number.isFinite(model.benming.benMingShu)) {
    return { ok: false, reason: '起数失败：本命数不可得' };
  }
  return {
    ok: true,
    input,
    lunar: { month: lunar.month, day: lunar.day, leap: lunar.leap, solar: lunar.solar || null },
    lunarSource: lunar.source || 'input',
    askGz,
    model,
  };
}

const ITEM_ORDER = ['性格', '才能前程', '财运', '兄弟个数'];

/** 本命条文展开成行（含号段；正文由调用方按条文库补入）。 */
export function tiebanBenmingRows(result) {
  if (!result || result.ok !== true) return [];
  const items = result.model.benming.items || {};
  const rows = [];
  ITEM_ORDER.forEach((label) => {
    const item = items[label];
    if (!item) return;
    if (item.skipped) {
      rows.push({ item: label, skipped: true, reason: item.reason, num: null, segment: '', text: null });
      return;
    }
    (item.nums || []).forEach((num) => {
      rows.push({ item: label, skipped: false, reason: '', num, segment: tiebanVerseSegment(num), text: null });
    });
  });
  return rows;
}

/** 给条文行补正文（条文库未载则 text=null，并保留 missing 标记）。 */
export function attachTiebanVerseText(rows, verses) {
  return (rows || []).map((row) => {
    if (!row || row.num === null || row.num === undefined) return row;
    return { ...row, text: tiebanVerseText(verses, row.num) };
  });
}

/** AI 快照：完整起数 + 条文（条文库未载时只出号并如实标注）。 */
export function buildTiebanZhengchuanSnapshot(result, verses) {
  if (!result || result.ok !== true) return '';
  const { input, lunar, lunarSource, askGz, model } = result;
  const b = model.benming;
  const lines = [];
  const lunarLabel = `${lunar.leap ? '闰' : ''}${['正月', '二月', '三月', '四月', '五月', '六月', '七月', '八月', '九月', '十月', '十一月', '十二月'][lunar.month - 1]}${lunar.day}日`;
  lines.push('[正传·起数输入]');
  lines.push(`四柱：${input.yearGz} ${input.monthGz} ${input.dayGz} ${input.hourGz}　性别：${input.gender}`);
  lines.push(`农历：${lunarLabel}（${lunarSource === 'derived' ? '由四柱+出生年反推' : '显式输入'}）　求测时辰：${askGz}`);
  lines.push('');
  lines.push('[正传·本命推算]');
  b.steps.forEach((s, i) => lines.push(`${i + 1}. ${s.label}：${s.input} → ${s.table} → ${s.output}`));
  lines.push('');
  lines.push('[正传·本命结论]');
  lines.push(`考刻：${b.ke}　本命数：${b.benMingShu}　十二辟卦：${b.biGua || '—'}　基数＋序数：${b.base != null ? `${b.base}＋${b.xuShu}` : '—'}`);
  lines.push('');
  lines.push('[正传·本命条文]');
  const rows = attachTiebanVerseText(tiebanBenmingRows(result), verses);
  if (!rows.length) lines.push('（无本命条文数据）');
  rows.forEach((r) => {
    if (r.skipped) {
      lines.push(`${r.item}：${r.reason}`);
      return;
    }
    lines.push(`${r.item}　${r.num}（${r.segment}）　${r.text || (verses ? '条文库未载此号正文' : '条文库载入中')}`);
  });
  lines.push('');
  if (model.liunian) {
    const ln = model.liunian;
    lines.push('[正传·流年]');
    lines.push(`天四声（12 年一循环）：${ln.seq.join(' ')}　后天命数：${ln.houTian}　覆盖：${ln.rows.length} 年`);
    ln.rows.forEach((r) => {
      lines.push(`${r.age}岁 ${r.gz}　${r.missing ? '古籍原缺此格' : `${r.num} ${tiebanVerseText(verses, r.num) || (verses ? '条文库未载此号正文' : '条文库载入中')}`}`);
    });
  }
  if (b.notes && b.notes.length) {
    lines.push('');
    lines.push('[正传·说明]');
    b.notes.forEach((n) => lines.push(`· ${n}`));
  }
  lines.push('');
  lines.push('[数据边界]');
  lines.push('数表/条文库随包且与原版逐字节一致；古籍未印之格显式标缺，不外推。');
  lines.push('框架层的秘传层（乾坤甲流度全表/斗宫十二刻/太玄起数调整数）不属于本起数链，仍未实现。');
  return lines.join('\n');
}

export { loadTiebanVerses, TIEBAN_META };
