/** 转录 STAR_NAMES(67)/Su28WuXing/Su28Animal(28)/dayerStar(7)，并加 lead 要求的断言。 */
import { readFileSync, writeFileSync } from 'node:fs';

const base = new URL('../../rust/kinperchart/src/', import.meta.url);
const lines = (a) => a.join('\n');

// ── 1) stars.rs：追加 STAR_NAMES + 断言；重命名 beiji 单测 ──
{
  const p = new URL('stars.rs', base);
  let t = readFileSync(p, 'utf8');

  const names = [
    ['Algenib', '壁宿一'], ['Alpheratz', '壁宿二'], ['Zaur', '天苑一'], ['Algol', '大陵五'],
    ['Alcyone', '昴宿六'], ['Aldebaran', '毕宿五'], ['Rigel', '参宿七'], ['Capella', '五车二'],
    ['Betelgeuse', '参宿四'], ['Sirius', '天狼星'], ['Canopus', '老人星'], ['Castor', '北河二'],
    ['Pollux', '北河三'], ['Procyon', '南河三'], ['Asellus Borealis', '鬼宿三'],
    ['Asellus Australis', '鬼宿四'], ['Alphard', '星宿一'], ['Regulus', '狮心轩辕十四'],
    ['Denebola', '五帝座一'], ['Algorab', '轸宿三'], ['Spica', '角宿一'], ['Arcturus', '大角'],
    ['Alphecca', '贯索四'], ['Zuben Elgenubi', '氐宿一'], ['Zuben Eshamali', '氐宿四'],
    ['Unukalhai', '天市右垣七'], ['Agena', '马腹一'], ['Rigel Kentaurus', '南門二'],
    ['Antares', '蝎心心宿二'], ['Lesath', '尾宿九'], ['Vega', '织女星'], ['Altair', '牛郎星'],
    ['Deneb Algedi', '垒壁阵四'], ['Fomalhaut', '北落师门'], ['Deneb', '天津四'],
    ['Achernar', '水委一'], ['Alderamin', '天鉤五'], ['Andromeda', '仙女星雲'],
    ['Alrischa', '外屏七'], ['Mirach', '奎宿九'], ['Almac', '天大將軍一'], ['Alnath', '五車五'],
    ['Alnilam', '參宿二'], ['Menkalinan', '五车三'], ['Murzim', '軍市一'], ['Alhena', '井宿三'],
    ['Wasat', '天樽二'], ['Adara', '弧矢七'], ['Wezen', '弧矢一'], ['Acubens', '柳宿增三'],
    ['Suhail', '天社'], ['Avior', '海石一'], ['Vindemiatrix', '东次將'], ['Miaplacidus', '南船五'],
    ['Gacrux', '十字架一'], ['Acrux', '十字架二'], ['Unuk Alhai', '蜀'], ['Ras Alhague', '侯'],
    ['Shaula', '尾宿八'], ['Sargas', '尾宿五'], ['Apex', '太陽奔赴点'], ['Kaus Australis', '箕宿三'],
    ['Peacock', '孔雀十一'], ['Alnair', '鶴一'], ['Nashira', '壁垒阵三'], ['Skat', '羽林军二六'],
    ['Dubhe', '天枢，大熊座α'], ['Merak', '天璇，大熊座β'], ['Phecda', '天玑，大熊座γ'],
  ];

  if (!t.includes('pub const STAR_NAMES')) {
    const anchor = '/// `LIST_BEIDOU`（`const.py:383`）：北斗七星（Dubhe…Alkaid）。';
    const block = [
      '/// `STAR_NAMES`（`const.py:288-355`）：67 星中文名（`stars` 每项第 5 元素用它）。',
      '/// 注意条目数 = 69（含 `Zuben Elgenubi`/`Zuben Eshamali` 两条与两个 Unukalhai 写法），',
      '/// 而 `FIXED_STARS_67` 的 **唯一 id = 65**（Alcyone/Unuk Alhai 各重复一次）→ 断言为',
      '/// 「67 个位置逐个查得到中文名」，而非「字典长度 67」。',
      'pub fn star_name(id: &str) -> Option<&\'static str> {',
      '    Some(match id {',
      ...names.map(([id, cn]) => `        ${JSON.stringify(id)} => ${JSON.stringify(cn)},`),
      '        _ => return None,',
      '    })',
      '}',
      '',
      anchor,
    ].join('\n');
    if (!t.includes(anchor)) {
      console.error('[miss] stars anchor');
      process.exit(1);
    }
    t = t.replace(anchor, block);
  }


  // 追加 STAR_NAMES 对位断言
  if (!t.includes('fn star_names_align_with_fixed_stars_67')) {
    const anchor = '    #[test]\n    fn beidou_beiji_lists_match_python()';
    const block = [
      '    #[test]',
      '    fn star_names_align_with_fixed_stars_67() {',
      '        // 67 个位置逐个查中文名（唯一 id 65；Alcyone/Unuk Alhai 各重复一次 → 同 id 同名）。',
      '        let mut unique = std::collections::HashSet::new();',
      '        for id in FIXED_STARS_67 {',
      '            unique.insert(id);',
      '            assert!(',
      '                star_name(id).is_some(),',
      '                "FIXED_STARS_67 中的 {id} 缺少 STAR_NAMES 中文名（错位会让 stars 整组错）"',
      '            );',
      '        }',
      '        assert_eq!(unique.len(), 65, "唯一 id 应为 65（67 条含两处重复）");',
      '        assert_eq!(star_name("Algenib"), Some("壁宿一"));',
      '        assert_eq!(star_name("Antares"), Some("蝎心心宿二"));',
      '        assert_eq!(star_name("Skat"), Some("羽林军二六"));',
      '    }',
      '',
      anchor,
    ].join('\n');
    if (!t.includes(anchor)) {
      console.error('[miss] beiji test anchor');
      process.exit(1);
    }
    t = t.replace(anchor, block);
  }
  // beiji 单测重命名（旧核心行为显式留痕；放在断言插入之后，避免锚点漂移）
  t = t.replace('fn beidou_beiji_lists_match_python()', 'fn beiji_skips_polaris_because_content_lookup_misses()');
  writeFileSync(p, t);
  console.log('[ok] stars.rs STAR_NAMES + tests');
}

// ── 2) su28.rs：追加 WuXing / Animal（28，与 SU28_NAME 对位） ──
{
  const p = new URL('su28.rs', base);
  let t = readFileSync(p, 'utf8');
  if (!t.includes('pub const SU28_WU_XING')) {
    const anchor = '/// `guo74.py:91-93`：`SU28TOTALDEG`';
    const block = [
      '/// `const.py:556-586 Su28WuXing`（28 项，**与 [`SU28_NAME`] 逐位对位**；注意 虚/室/尾 等为火/水火混合，',
      '/// 不是纯五行循环，勿"顺手规范化"）。',
      'pub const SU28_WU_XING: [&str; 28] = [',
      '    "木", "金", "土", "火", "水", "火", "水", "木", "金", "土", "火", "水", "火", "水",',
      '    "木", "金", "土", "火", "水", "火", "水", "木", "金", "土", "火", "水", "火", "水",',
      '];',
      '',
      '/// `const.py:588-617 Su28Animal`（28 项，与 [`SU28_NAME`] 逐位对位；含 日/月 交替档，勿改）。',
      'pub const SU28_ANIMAL: [&str; 28] = [',
      '    "木蛟", "金龙", "土貉", "日兔", "月狐", "火虎", "水豹", "木獬", "金牛", "土蝠", "日鼠", "月燕",',
      '    "火猪", "水獝", "木狼", "金狗", "土雉", "日鸡", "月乌", "火猴", "水猿", "木犴", "金羊", "土獐",',
      '    "日马", "月鹿", "火蛇", "水蚓",',
      '];',
      '',
      anchor,
    ].join('\n');
    if (!t.includes(anchor)) {
      console.error('[miss] su28 anchor');
      process.exit(1);
    }
    t = t.replace(anchor, block);

    const testAnchor = '    #[test]\n    fn su28_tables_are_consistent()';
    const testBlock = [
      '    #[test]',
      '    fn su28_wuxing_animal_align_with_names() {',
      '        assert_eq!(SU28_WU_XING.len(), 28);',
      '        assert_eq!(SU28_ANIMAL.len(), 28);',
      '        // 与 SU28_NAME 对位（角/亢/氐/房 前四项抽查）',
      '        assert_eq!(SU28_NAME[0], "角");',
      '        assert_eq!(SU28_WU_XING[0], "木");',
      '        assert_eq!(SU28_ANIMAL[0], "木蛟");',
      '        assert_eq!(SU28_ANIMAL[3], "日兔"); // 房 = 日兔（不是火兔）',
      '        assert_eq!(SU28_ANIMAL[27], "水蚓"); // 轸',
      '    }',
      '',
      testAnchor,
    ].join('\n');
    t = t.replace(testAnchor, testBlock);
    writeFileSync(p, t);
    console.log('[ok] su28.rs wuxing/animal');
  }
}

// ── 3) dayer.rs：dayerStar 7 + 星期表（供 dayofweek/timerStar/dayerStar 共用） ──
{
  const p = new URL('dayer.rs', base);
  writeFileSync(
    p,
    lines([
      '//! `dayofweekStr` / `dayerStar` / `timerStar` 表（`perchart.py:30-56` 逐条转录）。',
      '//!',
      '//! - `dayofweekStr`（`:40-42`）= `[周日, 周一, …, 周六]`：flatlib `date.dayofweek()` 以 **0=周日** 为基；',
      '//!   金标 1990-01-01 → `周一`（对应 dayofweek()==1）。本 crate 的 `chart_obj::day_of_week` 用 JDN%7：',
      '//!   0=周一 → 与金标一致（两套基不同，务必别交叉使用）。',
      '//! - `dayerStar`（`:30-38`）= `[Sun, Moon, Mars, Mercury, Jupiter, Venus, Saturn]`，按 `dayofweek()` 直接索引。',
      '//! - `timerStar`（`:44-56`）传统迦勒底序起 Saturn；**线上主路径是行星时表**（`astroextra.compute_planetary_hours`），',
      '//!   此表仅作七政/古法分支的回落，见 `getTimerStar@3573`。',
      '',
      '/// `perchart.py:30-38 dayerStar`（索引 = `date.dayofweek()`，0=周日）。',
      'pub const DAYER_STAR: [&str; 7] = ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn"];',
      '',
      '/// `perchart.py:44-56 timerStar`（迦勒底序，回落用；主路径见 `getTimerStar@3573` 的行星时表）。',
      'pub const TIMER_STAR: [&str; 7] = ["Saturn", "Jupiter", "Mars", "Sun", "Venus", "Mercury", "Moon"];',
      '',
      '/// `perchart.py:40-42 dayofweekStr`（0=周日基）。',
      'pub const DAYOFWEEK_STR_SUNDAY_BASE: [&str; 7] =',
      '    ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];',
      '',
      '#[cfg(test)]',
      'mod tests {',
      '    use super::*;',
      '',
      '    #[test]',
      '    fn dayer_and_timer_tables_match_python() {',
      '        assert_eq!(DAYER_STAR.len(), 7);',
      '        assert_eq!(DAYER_STAR[0], "Sun");',
      '        assert_eq!(DAYER_STAR[6], "Saturn");',
      '        assert_eq!(TIMER_STAR[0], "Saturn");',
      '        assert_eq!(TIMER_STAR[6], "Moon");',
      '        assert_eq!(DAYOFWEEK_STR_SUNDAY_BASE[0], "周日");',
      '        assert_eq!(DAYOFWEEK_STR_SUNDAY_BASE[1], "周一");',
      '    }',
      '}',
      '',
    ]),
  );
  console.log('[ok] dayer.rs');
}
