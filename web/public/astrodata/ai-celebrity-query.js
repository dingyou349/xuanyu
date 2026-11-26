/* Offline Astro-Databank queries shared by the local worker and its tests. */
(() => {
  'use strict';
  const attribution = '出生资料来自 Astro-Databank（Astrodienst AG），仅供非商业占星研究；请保留 Rodden 评级和原页链接。简介来自维基百科（CC BY-SA 4.0），请保留原文链接。';
  const signs = ['ari', 'tau', 'gem', 'can', 'leo', 'vir', 'lib', 'sco', 'sag', 'cap', 'aqu', 'pis'];
  const zh = ['白羊座', '金牛座', '双子座', '巨蟹座', '狮子座', '处女座', '天秤座', '天蝎座', '射手座', '摩羯座', '水瓶座', '双鱼座'];
  const en = ['aries', 'taurus', 'gemini', 'cancer', 'leo', 'virgo', 'libra', 'scorpio', 'sagittarius', 'capricorn', 'aquarius', 'pisces'];
  const sign = value => {
    const s = String(value || '').trim().toLowerCase();
    let i = signs.indexOf(s);
    if (i < 0) i = en.indexOf(s);
    if (i < 0) i = zh.findIndex(item => item === s || item.slice(0, 2) === s);
    if (i < 0) throw Error('无法识别星座，请使用中文、英文或三字母缩写。');
    return signs[i];
  };
  const signZh = value => { const i = signs.indexOf(value); return i < 0 ? value || '' : zh[i]; };
  const clip = (value, n) => {
    const chars = Array.from(String(value || ''));
    return { text: chars.slice(0, n).join(''), truncated: chars.length > n };
  };
  const array = value => {
    try { const v = JSON.parse(value || '[]'); if (Array.isArray(v)) return v; } catch { /* handled below */ }
    throw Error('名人库中的关联资料格式无效。');
  };
  const like = value => '%' + String(value).replace(/[\\%_]/g, '\\$&') + '%';
  const rows = (db, sql, params = []) => {
    const statement = db.prepare(sql);
    try {
      statement.bind(params);
      const result = [];
      while (statement.step()) result.push(statement.getAsObject());
      return result;
    } finally { statement.free(); }
  };
  const brief = row => {
    const summary = clip(row.summary_zh || row.wiki_summary, 120);
    return { id: row.cid, name: row.name, nameZh: row.name_zh || '', born: row.born_zh || row.born_display || '',
      birth: row.birth_chart || '', pos: row.pos_zh || row.pos || '',
      gender: Number(row.gender) === 1 ? '男' : Number(row.gender) === 0 ? '女' : '未知',
      rodden: row.rodden || '', hasTime: Number(row.has_time) === 1, sun: signZh(row.sun), moon: signZh(row.moon),
      asc: Number(row.has_time) === 1 ? signZh(row.asc) : '', summary: summary.text, summaryTruncated: summary.truncated };
  };
  const byteBudget = value => JSON.stringify(JSON.stringify(value)).length - 2;
  const withPage = (meta, values, maximum, offset, total) => {
    const items = [];
    const result = () => ({ ...meta, total, offset, nextOffset: offset + items.length < total ? offset + items.length : null, items });
    for (const value of values.slice(0, maximum)) {
      items.push(value);
      if (byteBudget(result()) > 7800) { items.pop(); break; }
    }
    if (!items.length && values.length) throw Error('名人资料超过单次发送预算，请缩小查询范围。');
    return result();
  };
  const orLike = (columns, variants, params) => '(' + variants.flatMap(value =>
    columns.map(column => { params.push(like(value)); return column + " LIKE ? ESCAPE '\\' COLLATE NOCASE"; })).join(' OR ') + ')';

  function search(db, args, variants) {
    const where = [], params = [];
    const q = args.query;
    if (q) {
      const cols = { any: ['name_zh', 'name', 'title', 'pos_zh', 'pos', 'summary_zh', 'wiki_summary'],
        name: ['name_zh', 'name', 'title'], bio: ['summary_zh', 'wiki_summary'] }[args.scope || 'any'];
      where.push(orLike(cols, variants.length ? variants : [q], params));
    }
    if (args.gender) { where.push('gender=?'); params.push(args.gender === 'male' ? 1 : 0); }
    for (const [key, op] of [['birthYear', '='], ['birthYearFrom', '>='], ['birthYearTo', '<=']]) {
      if (args[key] !== undefined) { where.push('birth_year' + op + '?'); params.push(args[key]); }
    }
    if (args.rodden?.length) { where.push('rodden IN (' + args.rodden.map(() => '?').join(',') + ')'); params.push(...args.rodden); }
    for (const key of ['sun', 'moon', 'asc']) if (args[key]) {
      where.push(key + '=?'); params.push(sign(args[key]));
      if (key === 'asc') where.push('has_time=1');
    }
    if (args.hasTime !== undefined) { where.push('has_time=?'); params.push(args.hasTime ? 1 : 0); }
    if (args.categories?.length) {
      where.push('id IN (SELECT p2.id FROM person p2 JOIN category c ON c.person_title=p2.title WHERE c.category IN (' + args.categories.map(() => '?').join(',') + ') GROUP BY p2.id HAVING COUNT(DISTINCT c.category)=?)');
      params.push(...args.categories, args.categories.length);
    }
    if (args.category) {
      const cv = args.categoryVariants?.length ? args.categoryVariants : [args.category];
      const cond = orLike(['c.category', 'z.zh'], cv, params);
      where.push('title IN (SELECT c.person_title FROM category c LEFT JOIN category_zh z ON z.en=c.category WHERE ' + cond + ')');
    }
    const filter = where.length ? ' WHERE ' + where.join(' AND ') : '';
    const total = Number(rows(db, 'SELECT COUNT(*) AS n FROM person' + filter, params)[0].n);
    const orders = { relevance: " ORDER BY (wiki_summary<>'') DESC, name COLLATE NOCASE, id",
      name: ' ORDER BY name COLLATE NOCASE, id', birth_asc: ' ORDER BY birth_year, name COLLATE NOCASE, id',
      birth_desc: ' ORDER BY birth_year DESC, name COLLATE NOCASE, id' };
    const rowParams = params.slice();
    let order = orders[args.sort || 'relevance'];
    if (q && (!args.sort || args.sort === 'relevance')) {
      const hits = orLike(['name_zh', 'name', 'title'], variants.length ? variants : [q], rowParams);
      order = " ORDER BY CASE WHEN " + hits + " THEN 0 ELSE 1 END, (wiki_summary<>'') DESC, name COLLATE NOCASE, id";
    }
    const limit = args.limit || 10, offset = args.offset || 0;
    const fields = 'cid,name,name_zh,title,born_display,born_zh,birth_chart,pos,pos_zh,gender,rodden,sun,moon,asc,has_time,wiki_summary,summary_zh';
    const result = rows(db, 'SELECT ' + fields + ' FROM person' + filter + order + ' LIMIT ? OFFSET ?', [...rowParams, limit, offset]).map(brief);
    return withPage({ attribution }, result, limit, offset, total);
  }
  function categories(db, args, variants) {
    const params = [];
    const filter = args.query ? ' WHERE ' + orLike(['c.category', 'z.zh'], variants.length ? variants : [args.query], params) : '';
    const limit = args.limit || 30;
    const result = rows(db, 'SELECT c.category AS category, z.zh AS zh, COUNT(*) AS cnt FROM category c LEFT JOIN category_zh z ON z.en=c.category' + filter + ' GROUP BY c.category ORDER BY cnt DESC, c.category LIMIT ?',
      [...params, limit + 1]).map(row => ({ category: row.category, zh: row.zh || '', count: Number(row.cnt) }));
    const items = [];
    for (const item of result.slice(0, limit)) {
      items.push(item);
      if (byteBudget({ items, truncated: true }) > 7800) { items.pop(); break; }
    }
    if (!items.length && result.length) throw Error('分类资料超过单次发送预算，请缩小查询范围。');
    return { items, truncated: items.length < result.length };
  }
  function get(db, args) {
    const matches = args.id ? rows(db, 'SELECT * FROM person WHERE cid=? LIMIT 7', [args.id]) :
      rows(db, "SELECT * FROM person WHERE name=? COLLATE NOCASE OR title=? COLLATE NOCASE OR name_zh=? OR name_zh LIKE ? ESCAPE '\\' LIMIT 7",
        [args.name, args.name, args.name, String(args.name).replace(/[\\%_]/g, '\\$&') + ' (%']);
    if (!matches.length) return { found: false, candidates: [], attribution };
    if (matches.length > 1) return { found: false, candidates: matches.slice(0, 6).map(brief), candidatesTruncated: matches.length > 6, attribution };
    const row = matches[0], max = args.maxChars || 1500, summary = clip(row.summary_zh || row.wiki_summary, max);
    const summaryEn = row.summary_zh ? clip(row.wiki_summary, Math.floor(max / 2)) : { text: '', truncated: false };
    const rel = array(row.rel_json), evt = array(row.evt_json);
    const cats = rows(db, 'SELECT c.category AS category, z.zh AS zh FROM category c LEFT JOIN category_zh z ON z.en=c.category WHERE c.person_title=? ORDER BY c.category', [row.title]);
    const person = { ...brief(row), title: row.title || '',
      birthData: { birth: row.birth_chart || '', zone: row.zone || '', tzAbbr: row.tz_abbr || '', timeType: row.time_type || '',
        lat: row.lat, lon: row.lon, gpsLat: row.gpsLat, gpsLon: row.gpsLon, pos: row.pos || '', hasTime: Number(row.has_time) === 1 },
      dataSource: row.data_source || '', collector: row.collector || '', timeAccuracy: row.time_accuracy || '',
      longitudes: { sun: row.sun_lon, moon: row.moon_lon, asc: Number(row.has_time) === 1 ? row.asc_lon : null },
      summary: summary.text, summaryTruncated: summary.truncated, summaryEn: summaryEn.text, summaryEnTruncated: summaryEn.truncated,
      summarySource: row.summary_src || (row.wiki_summary ? 'wiki' : ''),
      relations: rel.slice(0, 20), relationsTruncated: rel.length > 20, events: evt.slice(0, 20), eventsTruncated: evt.length > 20,
      categories: cats.slice(0, 60).map(c => c.zh ? c.zh + '(' + c.category + ')' : c.category), categoriesTruncated: cats.length > 60,
      links: { astroDatabank: row.adb_url || '', wikipedia: row.wiki_url || '' } };
    const result = { found: true, person, attribution };
    for (const key of ['relations', 'events', 'categories']) {
      while (byteBudget(result) > 7800 && person[key].length) { person[key].pop(); person[key + 'Truncated'] = true; }
    }
    for (const key of ['summaryEn', 'summary']) {
      while (byteBudget(result) > 7800 && person[key].length) {
        person[key] = Array.from(person[key]).slice(0, Math.floor(Array.from(person[key]).length * .75)).join('');
        person[key + 'Truncated'] = true;
      }
    }
    if (byteBudget(result) > 7800) throw Error('名人详情超过单次发送预算。');
    return result;
  }
  globalThis.HorosaCelebrityQuery = Object.freeze({ search, categories, get });
})();
