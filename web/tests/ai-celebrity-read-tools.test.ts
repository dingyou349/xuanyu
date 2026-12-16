import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { runInNewContext } from 'node:vm';
import { beforeAll, afterAll, describe, expect, it } from 'vitest';
import { parseReadOnlyToolResponse } from '../src/ai/readOnlyTools';

const action = (name: string, args: unknown) => '```xuanyu-action\n' + JSON.stringify({
  __xuanyuType: 'action', __schema: 1, calls: [{ id: 'c1', name, args }],
}) + '\n```';

describe('名人资料只读工具参数', () => {
  it('接受参考端的检索、分类和详情参数', () => {
    for (const [name, args] of [
      ['search_celebrities', { query: 'Einstein', scope: 'name', birthYearFrom: 1800, birthYearTo: 1900, rodden: ['AA'], sun: '双鱼', limit: 5 }],
      ['list_celebrity_categories', { query: 'Paris', limit: 3 }],
      ['get_celebrity', { id: 'adb-1', maxChars: 500 }],
    ] as const) expect(parseReadOnlyToolResponse(action(name, args))).toMatchObject({ kind: 'calls', calls: [{ name }] });
  });

  it('拒绝类型、值域、互斥参数和额外字段错误', () => {
    for (const [name, args] of [
      ['search_celebrities', { scope: 'private' }], ['search_celebrities', { birthYearFrom: 2000, birthYearTo: 1900 }],
      ['search_celebrities', { rodden: ['AAAA'] }], ['search_celebrities', { hasTime: 'true' }],
      ['search_celebrities', { sort: 'name; DROP TABLE person' }], ['search_celebrities', { limit: 51 }],
      ['list_celebrity_categories', { query: 'x', offset: 5 }], ['get_celebrity', { id: 'adb-1', name: 'Name' }],
      ['get_celebrity', { id: 'adb-1; DROP TABLE person' }], ['get_celebrity', {}],
    ] as const) expect(() => parseReadOnlyToolResponse(action(name, args))).toThrow();
  });
});

describe('随包名人库查询', () => {
  let native: DatabaseSync;
  let query: any;
  let db: any;
  beforeAll(() => {
    const context: Record<string, unknown> = {};
    runInNewContext(readFileSync(resolve('public/astrodata/ai-celebrity-query.js'), 'utf8'), context);
    query = context.HorosaCelebrityQuery;
    native = new DatabaseSync(':memory:');
    native.exec(`CREATE TABLE person (id INTEGER, cid TEXT, name TEXT, name_zh TEXT, title TEXT, born_display TEXT,
      born_zh TEXT, birth_chart TEXT, pos TEXT, pos_zh TEXT, gender INTEGER, rodden TEXT, birth_year INTEGER,
      sun TEXT, moon TEXT, asc TEXT, has_time INTEGER, wiki_summary TEXT, summary_zh TEXT, zone TEXT, tz_abbr TEXT,
      time_type TEXT, lat REAL, lon REAL, gpsLat REAL, gpsLon REAL, data_source TEXT, collector TEXT, time_accuracy TEXT,
      sun_lon REAL, moon_lon REAL, asc_lon REAL, summary_src TEXT, rel_json TEXT, evt_json TEXT, adb_url TEXT, wiki_url TEXT);
      CREATE TABLE category (person_title TEXT, category TEXT);
      CREATE TABLE category_zh (en TEXT, zh TEXT);`);
    native.exec(`INSERT INTO person (id,cid,name,name_zh,title,born_display,birth_chart,pos,gender,rodden,birth_year,sun,moon,asc,has_time,wiki_summary,summary_zh,zone,data_source,rel_json,evt_json,adb_url,wiki_url) VALUES
      (1,'adb-1','Albert Einstein','爱因斯坦','Einstein, Albert','14 March 1879','1879-03-14 11:30','Ulm',1,'AA',1879,'pis','sag','can',1,'German physicist','德国物理学家','+00:53','birth record','[]','[]','https://astro.example/1','https://wiki.example/1'),
      (2,'adb-2','Alice Example','示例','Example, Alice','1900','1900-01-01 12:00','Paris',0,'A',1900,'ari','pis','tau',0,'An example bio','','+01:00','','[]','[]','','');
      INSERT INTO category VALUES ('Einstein, Albert','Birthplace Ulm, DE'),('Einstein, Albert','1879 births'),('Example, Alice','Birthplace Paris, FR');
      INSERT INTO category_zh VALUES ('Birthplace Ulm, DE','出生地 乌尔姆'),('Birthplace Paris, FR','出生地 巴黎');`);
    db = { prepare(sql: string) {
      const stmt = native.prepare(sql); let params: any[] = []; let iterator: Iterator<any>; let current: any;
      return { bind(values: any[]) { params = values; }, step() { if (!iterator) iterator = stmt.iterate(...params)[Symbol.iterator](); const next = iterator.next(); current = next.value; return !next.done; },
        getAsObject() { return current; }, free() {} };
    } };
  });
  afterAll(() => native?.close());

  it('按筛选条件和分类交集检索，保留来源与分页', () => {
    const result = query.search(db, { query: 'Einstein', scope: 'name', birthYearFrom: 1800, birthYearTo: 1900,
      rodden: ['AA'], sun: '双鱼', categories: ['1879 births', 'Birthplace Ulm, DE'], limit: 1, offset: 0 }, ['Einstein']);
    expect(result).toMatchObject({ total: 1, nextOffset: null, items: [{ id: 'adb-1', name: 'Albert Einstein', rodden: 'AA', hasTime: true }] });
    expect(result.attribution).toContain('Astro-Databank');
    expect(query.search(db, { query: '%', limit: 10 }, ['%']).total).toBe(0);
    expect(query.search(db, { limit: 1 }, []).nextOffset).toBe(1);
  });

  it('支持分类中文查询、详情和同名歧义，未知时辰不虚构上升', () => {
    expect(query.categories(db, { query: '巴黎', limit: 5 }, ['巴黎']).items).toEqual([
      { category: 'Birthplace Paris, FR', zh: '出生地 巴黎', count: 1 },
    ]);
    expect(query.categories(db, { limit: 1 }, [])).toMatchObject({ items: [expect.any(Object)], truncated: true });
    const person = query.get(db, { id: 'adb-1', maxChars: 200 });
    expect(person).toMatchObject({ found: true, person: { id: 'adb-1', birthData: { birth: '1879-03-14 11:30', hasTime: true }, dataSource: 'birth record' } });
    expect(person.attribution).toContain('维基百科');
    expect(query.get(db, { id: 'adb-2', maxChars: 200 }).person).toMatchObject({ asc: '', longitudes: { asc: null }, birthData: { hasTime: false } });
    expect(query.get(db, { id: 'adb-999' })).toMatchObject({ found: false, candidates: [] });
  });

  it('详情按预算截断并标注，损坏的关联数据不会冒充空列表', () => {
    native.prepare('UPDATE person SET rel_json=?, summary_zh=? WHERE cid=?')
      .run(JSON.stringify([{ note: 'x'.repeat(10000) }]), '中文'.repeat(4000), 'adb-1');
    const result = query.get(db, { id: 'adb-1', maxChars: 6000 });
    expect(result.person).toMatchObject({ relations: [], relationsTruncated: true, summaryTruncated: true });
    expect(JSON.stringify(JSON.stringify(result)).length - 2).toBeLessThanOrEqual(7800);
    native.prepare('UPDATE person SET rel_json=? WHERE cid=?').run('{invalid', 'adb-1');
    expect(() => query.get(db, { id: 'adb-1' })).toThrow(/关联资料格式无效/);
  });
});
