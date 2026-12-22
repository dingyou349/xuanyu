/* Pure-Web / PWA read-only fallback Worker for the 186-book DianJi classical library.
 * Reuses bundled sql-wasm + fflate from ../astrodata/vendor/ and single-source /dianji/dianji.sqlite.
 */
'use strict';
if (typeof self.initSqlJs !== 'function' || typeof self.fflate !== 'object') {
  importScripts('../astrodata/vendor/sql-wasm.js', '../astrodata/vendor/fflate.min.js');
}

const NOTE_OPEN = '\u2985';
const NOTE_CLOSE = '\u2986';
const SNIPPET_BEFORE = 36;
const SNIPPET_AFTER = 60;
const ALSO_MAX = 4;
const TEXTS_MAX = 800;
const TEXT_WINDOW = 1200;
const IS_CLAUSE_EDGE = /^[，。；：！？、,.;:!?\n「」『』“”‘’（）()【】〔〕\s\u3000\u2985\u2986]$/;
const LICENSE_URL = 'https://creativecommons.org/licenses/by-sa/4.0/deed.zh-hans';
const COMPLETENESS_LABEL = {
  complete: '足本',
  'complete-as-source': '据来源底本足本',
  'complete-as-anthology-witness': '选本节录',
  partial: '残本',
  fragment: '残卷',
  'scan-only': '影印本(无文字)',
};
const ERAS = ['先秦两汉', '魏晋南北朝', '隋唐五代', '宋辽金元', '明', '清', '年代待考'];
const PROVIDERS = {
  kanripo: {
    key: 'kanripo',
    name: '漢籍リポジトリ (Kanripo)',
    url: 'https://www.kanripo.org/',
    license: 'CC BY-SA 4.0',
    note: '数字文本依「署名—相同方式共享 4.0」使用与再分发。',
  },
  wikisource: {
    key: 'wikisource',
    name: '中文维基文库 (Wikisource)',
    url: 'https://zh.wikisource.org/',
    license: 'CC BY-SA 4.0',
    note: '数字文本依「署名—相同方式共享 4.0」使用与再分发。',
  },
  commons: {
    key: 'commons',
    name: '维基共享资源 (Wikimedia Commons)',
    url: 'https://commons.wikimedia.org/',
    license: '公有领域',
    note: '古籍原书影印本(扫描件),按页联网取图后缓存在本机。',
  },
};

const utf8 = new TextDecoder('utf-8');
let dbPromise = null;
let textCache = null;

const OFFLINE_CACHE_NAME = (self.__DIANJI_OFFLINE_CONFIG__ && self.__DIANJI_OFFLINE_CONFIG__.cacheName) || 'xuanyu-dianji-offline-v1';

async function loadBinaryAsset(url) {
  if (typeof self.caches !== 'undefined') {
    try {
      const cache = await self.caches.open(OFFLINE_CACHE_NAME);
      const cached = await cache.match(url);
      if (cached) {
        return new Uint8Array(await cached.arrayBuffer());
      }
    } catch (_) {
      // Fall through to network fetch.
    }
  }
  const resp = await fetch(url);
  if (!resp.ok) throw new Error('dianji.data.missing');
  return new Uint8Array(await resp.arrayBuffer());
}

async function getDb() {
  if (!dbPromise) {
    dbPromise = (async () => {
      const cfg = self.__DIANJI_OFFLINE_CONFIG__ || null;
      const workerParams = (() => {
        try {
          return new URL(self.location.href).searchParams;
        } catch (_) {
          return null;
        }
      })();
      const paramDb = workerParams ? workerParams.get('db') : null;
      const safeParamDb = paramDb && /^[a-zA-Z0-9_.-]+\.sqlite$/.test(paramDb) ? paramDb : null;
      const dbUrl = cfg && cfg.dbUrl
        ? cfg.dbUrl
        : new URL(safeParamDb || 'dianji.sqlite', self.location.href).href;
      const wasmUrl = cfg && cfg.sqlWasmUrl ? cfg.sqlWasmUrl : new URL('../astrodata/vendor/sql-wasm.wasm', self.location.href).href;
      const bytes = await loadBinaryAsset(dbUrl);
      let wasmBinary = null;
      if (typeof self.caches !== 'undefined') {
        try {
          const cache = await self.caches.open(OFFLINE_CACHE_NAME);
          const cachedWasm = await cache.match(wasmUrl);
          if (cachedWasm) {
            wasmBinary = await cachedWasm.arrayBuffer();
          }
        } catch (_) {
          wasmBinary = null;
        }
      }
      const SQL = await self.initSqlJs(
        wasmBinary
          ? { wasmBinary }
          : { locateFile: (file) => (cfg && cfg.sqlWasmUrl ? cfg.sqlWasmUrl : new URL('../astrodata/vendor/' + file, self.location.href).href) },
      );
      return new SQL.Database(bytes);
    })().catch((err) => {
      dbPromise = null;
      throw err;
    });
  }
  return dbPromise;
}

function queryRows(db, sql, params = []) {
  const stmt = db.prepare(sql);
  try {
    if (params.length) stmt.bind(params);
    const out = [];
    while (stmt.step()) out.push(stmt.getAsObject());
    return out;
  } finally {
    stmt.free();
  }
}

function inflateJson(blob) {
  if (!blob || !(blob instanceof Uint8Array) || blob.length === 0) return [];
  const raw = self.fflate.unzlibSync(blob);
  return JSON.parse(utf8.decode(raw));
}

function parseJson(raw, fallback) {
  if (!raw || typeof raw !== 'string') return fallback;
  try { return JSON.parse(raw); } catch (_) { return fallback; }
}

function loadMeta(db) {
  const out = {};
  for (const r of queryRows(db, 'SELECT key, value FROM meta')) out[r.key] = r.value;
  return out;
}

function notesToParen(text) {
  return String(text || '').replace(/\u2985/g, '（').replace(/\u2986/g, '）');
}

function stripNotes(text) {
  const s = String(text || '');
  let out = '';
  let depth = 0;
  for (let i = 0; i < s.length; i += 1) {
    const ch = s[i];
    if (ch === NOTE_OPEN) depth += 1;
    else if (ch === NOTE_CLOSE) depth = Math.max(0, depth - 1);
    else if (depth === 0) out += ch;
  }
  return out;
}

function blockText(blk) {
  const k = blk && blk.k;
  if (k === 'p') return notesToParen(blk.t || '');
  if (k === 'h') return `${'#'.repeat(Math.max(3, Math.min(6, Number(blk.lv) || 3)))} ${notesToParen(blk.t || '')}`;
  if (k === 'n') return `（${blk.t || ''}）`;
  if (k === 'v') return notesToParen((blk.lines || []).join('\n'));
  if (k === 'f' || k === 'fig') return `〔图:${blk.t || '原书图'}〕`;
  if (k === 'tbl') return (blk.rows || []).map((row) => `| ${row.join(' | ')} |`).join('\n');
  return String((blk && blk.t) || '');
}

function bookSummary(r) {
  const prov = PROVIDERS[r.provider] || {};
  const scans = parseJson(r.scans, []);
  const scanPages = Array.isArray(scans) ? scans.reduce((acc, s) => acc + (Number(s && s.pages) || 0), 0) : 0;
  return {
    id: r.id,
    title: r.title,
    author: r.author || null,
    dynasty: r.dynasty || null,
    era: r.era,
    category: r.category,
    completeness: r.completeness || null,
    completenessLabel: COMPLETENESS_LABEL[r.completeness] || r.completeness || '',
    charCount: Number(r.char_count) || 0,
    chapterCount: Number(r.chapter_count) || 0,
    provider: r.provider || null,
    source: {
      provider: r.provider || null,
      name: prov.name || r.provider || '',
      url: r.source_url || null,
      license: r.license || null,
      licenseUrl: r.license_url || LICENSE_URL,
      retrieved: r.retrieved || null,
    },
    edition: r.edition || null,
    editionNote: r.edition_note || null,
    caveats: parseJson(r.caveats, []),
    readingStatus: r.reading_status || null,
    punctuationStatus: r.punctuation_status || null,
    figureCount: Number(r.figure_count) || 0,
    missingFigureCount: Number(r.missing_figure_count) || 0,
    layout: r.layout || 'reflow',
    headCount: Number(r.head_count) || 0,
    scanPages,
    ...(r.layout === 'scan' ? { scans } : {}),
  };
}

function handleCatalog(db) {
  const rows = queryRows(
    db,
    'SELECT id, sort, title, author, dynasty, era, category, completeness, char_count, chapter_count, ' +
    'provider, source_url, license, license_url, retrieved, edition, edition_note, caveats, ' +
    'reading_status, punctuation_status, figure_count, missing_figure_count, layout, scans, head_count ' +
    'FROM book ORDER BY sort',
  );
  const books = [];
  const catOrder = [];
  const catCount = Object.create(null);
  for (const r of rows) {
    const b = bookSummary(r);
    books.push(b);
    if (!(b.category in catCount)) {
      catOrder.push(b.category);
      catCount[b.category] = 0;
    }
    catCount[b.category] += 1;
  }
  const m = loadMeta(db);
  return {
    categories: catOrder.map((name) => ({ name, count: catCount[name] })),
    books,
    totals: {
      books: Number(m.book_count) || books.length,
      chapters: Number(m.chapter_count) || 0,
      chars: Number(m.char_count) || 0,
    },
    generated: m.generated || '',
  };
}

function handleBook(db, id) {
  const bid = String(id || '').trim();
  if (!bid) return { err: 'dianji.id.required' };
  const rows = queryRows(db, 'SELECT * FROM book WHERE id = ?', [bid]);
  if (!rows.length) return { err: 'dianji.book.not_found' };
  const out = bookSummary(rows[0]);
  const chs = queryRows(db, 'SELECT idx, title, char_count, heads FROM chapter WHERE book_id = ? ORDER BY idx', [bid]);
  out.chapters = chs.map((c) => {
    const heads = parseJson(c.heads, []);
    const item = { idx: Number(c.idx), title: c.title, charCount: Number(c.char_count) || 0 };
    if (Array.isArray(heads) && heads.length) item.heads = heads;
    return item;
  });
  return out;
}

function baseTexts(rawBase) {
  if (Array.isArray(rawBase)) return rawBase.map((s) => (typeof s === 'string' ? s : ''));
  if (!rawBase || typeof rawBase !== 'object') return [];
  if (Array.isArray(rawBase.pages)) {
    return rawBase.pages.map((p) => {
      if (!p || !Array.isArray(p.lines)) return '';
      return p.lines
        .filter((ln) => typeof ln === 'string' && !ln.startsWith('* '))
        .map((ln) => ln.replace(/^[\u3000 ]+|[\u3000 ]+$/g, ''))
        .join('');
    });
  }
  if (Array.isArray(rawBase.paras)) {
    return rawBase.paras.map((p) => (typeof p === 'string' ? p : ''));
  }
  return [];
}

function handleChapter(db, id, idx, layer) {
  const bid = String(id || '').trim();
  if (!bid) return { err: 'dianji.id.required' };
  const ci = Number.isInteger(idx) ? idx : Number(idx);
  const rows = queryRows(
    db,
    'SELECT title, char_count, reading, base, first_page, heads FROM chapter WHERE book_id = ? AND idx = ?',
    [bid, ci],
  );
  if (!rows.length) return { err: 'dianji.chapter.not_found' };
  const r = rows[0];
  const want = layer === 'base' || layer === 'both' ? layer : 'reading';
  const out = {
    bookId: bid,
    idx: ci,
    title: r.title,
    charCount: Number(r.char_count) || 0,
    layer: want,
    firstPage: r.first_page || '',
    outline: parseJson(r.heads, []),
  };
  if (want === 'reading' || want === 'both') {
    const rawReading = inflateJson(r.reading);
    const data = Array.isArray(rawReading)
      ? rawReading
      : rawReading && typeof rawReading === 'object' && Array.isArray(rawReading.paras)
        ? rawReading.paras
        : [];
    if (data.length && typeof data[0] === 'object' && data[0] !== null) {
      out.blocks = data;
      out.reading = data.map(blockText);
    } else {
      out.reading = data;
    }
  }
  if (want === 'base' || want === 'both') {
    const rawBase = inflateJson(r.base);
    out.base = baseTexts(rawBase);
    if (rawBase && typeof rawBase === 'object' && Array.isArray(rawBase.pages)) {
      out.basePages = rawBase.pages;
    }
  }
  return out;
}

function ensureTextCache(db) {
  if (textCache) return textCache;
  const rows = queryRows(
    db,
    'SELECT c.book_id, c.idx, c.title, c.reading, c.first_page FROM chapter c JOIN book b ON b.id = c.book_id ORDER BY b.sort, c.idx',
  );
  const cache = [];
  for (const r of rows) {
    const data = inflateJson(r.reading);
    const paras = [];
    const body = [];
    const kinds = [];
    const nums = [];
    const pages = [];
    const pbs = [];
    const heads = [];
    const marked = [];
    let no = 0;
    let page = r.first_page || '';
    let head = '';
    const list = Array.isArray(data) ? data : [];
    for (const item of list) {
      if (typeof item === 'string') {
        paras.push(item);
        body.push(item);
        kinds.push('p');
        no += 1;
        nums.push(no);
        pages.push(page);
        pbs.push([]);
        heads.push(head);
        marked.push(item);
        continue;
      }
      const blk = item || {};
      let pb = Array.isArray(blk.pb) ? blk.pb.map((x) => [Number(x[0]) || 0, String(x[1] || '')]) : [];
      if (pb.length && pb[0][0] === 0) page = pb[0][1];
      const k = blk.k || '';
      let t = blockText(blk);
      let mk;
      if (k === 'h') {
        t = notesToParen(blk.t || '');
        head = t;
        mk = blk.t || '';
      } else if (k === 'n') {
        mk = NOTE_OPEN + (blk.t || '') + NOTE_CLOSE;
        pb = pb.map(([off, pid]) => [off + 1, pid]);
      } else if (k === 'v') {
        const lines = Array.isArray(blk.lines) ? blk.lines : [];
        mk = lines.join('\n');
        const starts = [];
        let acc = 0;
        for (const line of lines) { starts.push(acc); acc += line.length + 1; }
        pb = pb.map(([li, pid]) => [li < starts.length ? starts[li] : acc, pid]);
      } else if (k === 'p') {
        mk = blk.t || '';
      } else {
        mk = t;
      }
      paras.push(t);
      body.push(stripNotes(mk).replace(/\u2985|\u2986/g, ''));
      kinds.push(k);
      if (k !== 'h' && k !== 'by' && k !== 'f') {
        no += 1;
        nums.push(no);
      } else {
        nums.push(0);
      }
      pages.push(page);
      pbs.push(pb);
      heads.push(head);
      marked.push(mk);
      if (pb.length) page = pb[pb.length - 1][1];
    }
    cache.push({ book: r.book_id, idx: Number(r.idx), title: r.title, paras, body, kinds, nums, pages, pbs, heads, marked });
  }
  textCache = cache;
  return cache;
}

function inNote(marked, pos) {
  if (!marked || pos >= marked.length) return false;
  let open = 0;
  let close = 0;
  for (let i = 0; i <= pos; i += 1) {
    const ch = marked[i];
    if (ch === NOTE_OPEN) open += 1;
    else if (ch === NOTE_CLOSE) close += 1;
  }
  return open > close;
}

function bodyToMarked(marked, pos) {
  let depth = 0;
  let seen = 0;
  for (let i = 0; i < marked.length; i += 1) {
    const ch = marked[i];
    if (ch === NOTE_OPEN) { depth += 1; continue; }
    if (ch === NOTE_CLOSE) { depth = Math.max(0, depth - 1); continue; }
    if (depth === 0) {
      if (seen === pos) return i;
      seen += 1;
    }
  }
  return marked.length;
}

function pageAt(ch, i, pos) {
  let page = ch.pages[i];
  for (const [off, pid] of ch.pbs[i]) {
    if (off <= pos) page = pid;
  }
  return page;
}

function escapeRegExp(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function normalizeQueries(q, qAny) {
  const out = [];
  const all = [q].concat(Array.isArray(qAny) ? qAny : []);
  for (const v of all) {
    const s = Array.from(String(v || '').replace(/\s+/g, '')).slice(0, 60).join('');
    if (s && !out.includes(s)) out.push(s);
    if (out.length >= 8) break;
  }
  return out;
}

function normalizeAlso(also) {
  const groups = Array.isArray(also) ? also : (also ? [also] : []);
  const out = [];
  for (const g of groups) {
    if (out.length >= ALSO_MAX) break;
    const words = Array.isArray(g) ? g : [g];
    const qs = normalizeQueries(words[0] || '', words.slice(1));
    if (qs.length && !out.some((prev) => prev.length === qs.length && prev.every((w, idx) => w === qs[idx]))) {
      out.push(qs);
    }
  }
  return out;
}

function buildWordPattern(words, flags) {
  const src = words.slice().sort((a, b) => Array.from(b).length - Array.from(a).length)
    .map((x) => Array.from(x).map(escapeRegExp).join('\u3000?')).join('|');
  return new RegExp(src, flags);
}

function sliceCodePointsBefore(str, endUtf16, maxCp) {
  if (endUtf16 <= 0) return '';
  let lo = Math.max(0, endUtf16 - maxCp * 2 - 2);
  if (lo > 0) {
    const cu = str.charCodeAt(lo);
    if (cu >= 0xDC00 && cu <= 0xDFFF) lo += 1;
  }
  const chars = Array.from(str.slice(lo, endUtf16));
  return chars.length > maxCp ? chars.slice(chars.length - maxCp).join('') : chars.join('');
}

function sliceCodePointsAfter(str, startUtf16, maxCp) {
  if (startUtf16 >= str.length) return '';
  let hi = Math.min(str.length, startUtf16 + maxCp * 2 + 2);
  if (hi < str.length) {
    const cu = str.charCodeAt(hi - 1);
    if (cu >= 0xD800 && cu <= 0xDBFF) hi -= 1;
  }
  const chars = Array.from(str.slice(startUtf16, hi));
  return chars.length > maxCp ? chars.slice(0, maxCp).join('') : chars.join('');
}

function textWindow(t, atUtf16) {
  const chars = Array.from(String(t || ''));
  if (chars.length <= TEXT_WINDOW) return chars.join('');
  const at = Array.from(String(t || '').slice(0, Math.max(0, atUtf16))).length;
  const a = Math.max(0, Math.min(chars.length - TEXT_WINDOW, at - Math.floor(TEXT_WINDOW / 2)));
  let seg = chars.slice(a, a + TEXT_WINDOW);
  const edge = Math.floor(TEXT_WINDOW / 4);
  if (a > 0) {
    const lim = Math.min(edge, seg.length);
    let firstEnd = -1;
    for (let i = 0; i < lim; i += 1) {
      if (IS_CLAUSE_EDGE.test(seg[i])) {
        let end = i + 1;
        while (end < lim && IS_CLAUSE_EDGE.test(seg[end])) end += 1;
        firstEnd = end;
        break;
      }
    }
    seg = seg.slice(firstEnd >= 0 ? firstEnd : lim);
  }
  if (a + TEXT_WINDOW < chars.length) {
    const searchStart = Math.max(0, seg.length - edge);
    let lastStart = -1;
    for (let i = searchStart; i < seg.length;) {
      if (IS_CLAUSE_EDGE.test(seg[i])) {
        lastStart = i;
        while (i < seg.length && IS_CLAUSE_EDGE.test(seg[i])) i += 1;
      } else {
        i += 1;
      }
    }
    seg = seg.slice(0, lastStart >= 0 ? lastStart : searchStart);
  }
  return seg.join('');
}

function handleSearch(db, p) {
  const t0 = performance.now();
  const queries = normalizeQueries(p.q, p.q_any);
  const limit = Math.max(1, Math.min(200, Number(p.limit) || 60));
  const offset = Math.max(0, Number(p.offset) || 0);
  const perBook = Math.max(1, Math.min(50, Number(p.per_book || p.perBook) || 5));
  const sort = ['relevance', 'era', 'book'].includes(p.sort) ? p.sort : 'relevance';
  const bodyOnly = Boolean(p.body_only || p.bodyOnly);
  const wantTexts = Math.max(0, Math.min(TEXTS_MAX, Number(p.texts) || 0));
  if (!queries.length) {
    return {
      queries: [], totalHits: 0, bookHits: 0, books: [], hits: [],
      facets: { category: [], era: [], book: [] }, titleHits: [], truncated: false, offset: 0, elapsedMs: 0,
    };
  }
  const metaRows = Object.create(null);
  const metaList = queryRows(db, 'SELECT id, sort, title, category, era, dynasty, author FROM book ORDER BY sort');
  for (const r of metaList) metaRows[r.id] = r;

  const asList = (v) => (Array.isArray(v) ? v.map(String).filter(Boolean) : v ? [String(v)] : []);
  const wantCat = new Set([...asList(p.categories), ...asList(p.category)]);
  const wantEra = new Set(asList(p.eras));
  const wantBook = new Set([...asList(p.books), ...asList(p.book)]);

  const pattern = buildWordPattern(queries, 'g');
  const alsoGroups = normalizeAlso(p.also);
  const alsoPats = alsoGroups.map((g) => buildWordPattern(g, ''));
  const primary = queries[0];
  const texts = ensureTextCache(db);
  const raw = [];
  for (let ci = 0; ci < texts.length; ci += 1) {
    const ch = texts[ci];
    const b = metaRows[ch.book];
    if (!b) continue;
    const src = bodyOnly ? ch.body : ch.paras;
    for (let pi = 0; pi < src.length; pi += 1) {
      const t = src[pi];
      if (!t) continue;
      pattern.lastIndex = 0;
      const first = pattern.exec(t);
      if (!first) continue;
      if (alsoPats.length && !alsoPats.every((ap) => ap.test(t))) continue;
      let m = first;
      while (m !== null) {
        let score = 1.0;
        if (ch.kinds[pi] === 'h' && (bodyOnly || !inNote(ch.marked[pi], m.index))) score += 3.0;
        if (m[0] === primary) score += 0.5;
        score += Math.min(1.0, 40.0 / Math.max(40, t.length));
        raw.push([ch.book, b.category, b.era, ci, pi, m.index, m.index + m[0].length, score, Number(b.sort)]);
        if (m[0].length === 0) pattern.lastIndex += 1;
        m = pattern.exec(t);
      }
    }
  }

  const keep = (x, skip = '') =>
    (skip === 'category' || !wantCat.size || wantCat.has(x[1])) &&
    (skip === 'era' || !wantEra.size || wantEra.has(x[2])) &&
    (skip === 'book' || !wantBook.size || wantBook.has(x[0]));

  const paraMap = new Map();
  const praw = [];
  for (const x of raw) {
    const key = `${x[3]}:${x[4]}`;
    const prev = paraMap.get(key);
    if (prev) {
      prev[1] += 1;
      if (x[7] > prev[2]) prev[2] = x[7];
    } else {
      const rec = [x, 1, x[7]];
      paraMap.set(key, rec);
      praw.push(rec);
    }
  }

  const fc = new Map();
  const fe = new Map();
  const fb = new Map();
  for (const item of praw) {
    const x = item[0];
    if (keep(x, 'category')) fc.set(x[1], (fc.get(x[1]) || 0) + 1);
    if (keep(x, 'era')) fe.set(x[2], (fe.get(x[2]) || 0) + 1);
    if (keep(x, 'book')) fb.set(x[0], (fb.get(x[0]) || 0) + 1);
  }

  const hits = raw.filter((x) => keep(x));
  let plist = praw.filter((item) => keep(item[0]));
  if (sort === 'relevance') {
    plist.sort((a, b) =>
      (b[2] + 0.3 * Math.min(5, b[1])) - (a[2] + 0.3 * Math.min(5, a[1])) ||
      a[0][8] - b[0][8] || a[0][3] - b[0][3] || a[0][4] - b[0][4]
    );
    const head = plist.slice(0, 600);
    const tail = plist.slice(600);
    const seen = new Map();
    const adj = head.map((item) => {
      const x = item[0];
      const ch = texts[x[3]];
      const pos = bodyOnly ? bodyToMarked(ch.marked[x[4]], x[5]) : x[5];
      const pg = pageAt(ch, x[4], pos) || `#${x[4]}`;
      const k = `${x[3]}:${pg}`;
      const n = seen.get(k) || 0;
      seen.set(k, n + 1);
      return [item[2] + 0.3 * Math.min(5, item[1]) - 1.0 * n, item];
    });
    adj.sort((a, b) =>
      b[0] - a[0] || a[1][0][8] - b[1][0][8] || a[1][0][3] - b[1][0][3] || a[1][0][4] - b[1][0][4]
    );
    plist = adj.map((pair) => pair[1]).concat(tail);
  } else if (sort === 'era') {
    const eraIdx = (e) => { const idx = ERAS.indexOf(e); return idx >= 0 ? idx : 99; };
    plist.sort((a, b) =>
      eraIdx(a[0][2]) - eraIdx(b[0][2]) || a[0][8] - b[0][8] || a[0][3] - b[0][3] || a[0][4] - b[0][4]
    );
  } else {
    plist.sort((a, b) => a[0][8] - b[0][8] || a[0][3] - b[0][3] || a[0][4] - b[0][4]);
  }

  const makeItem = (x) => {
    const ch = texts[x[3]];
    const t = (bodyOnly ? ch.body : ch.paras)[x[4]];
    const s = x[5];
    const e = x[6];
    const b = metaRows[x[0]];
    const mpos = bodyOnly ? bodyToMarked(ch.marked[x[4]], s) : s;
    return {
      bookId: x[0], bookTitle: b.title, category: b.category, era: b.era,
      dynasty: b.dynasty || null, author: b.author || null,
      chapter: ch.idx, chapterTitle: ch.title, paragraph: x[4],
      head: ch.kinds[x[4]] !== 'h' ? ch.heads[x[4]] : '',
      page: pageAt(ch, x[4], mpos),
      inNote: !bodyOnly && (ch.kinds[x[4]] === 'n' || inNote(ch.marked[x[4]], s)),
      inHeading: ch.kinds[x[4]] === 'h',
      before: sliceCodePointsBefore(t, s, SNIPPET_BEFORE).replace(/\n/g, ' '),
      match: t.slice(s, e),
      after: sliceCodePointsAfter(t, e, SNIPPET_AFTER).replace(/\n/g, ' '),
    };
  };

  const pageItems = plist.slice(offset, offset + limit).map((item) => ({ ...makeItem(item[0]), count: item[1] }));
  hits.sort((a, b) => a[8] - b[8] || a[3] - b[3] || a[4] - b[4] || a[5] - b[5]);
  const groups = new Map();
  let returned = 0;
  for (const x of hits) {
    let g = groups.get(x[0]);
    if (!g) {
      const b = metaRows[x[0]];
      g = { id: x[0], title: b.title, category: b.category, era: b.era, dynasty: b.dynasty || null, author: b.author || null, hits: 0, items: [] };
      groups.set(x[0], g);
    }
    g.hits += 1;
    if (g.items.length < perBook && returned < limit) {
      const it = makeItem(x);
      g.items.push({
        chapter: it.chapter, chapterTitle: it.chapterTitle, paragraph: it.paragraph, page: it.page,
        head: it.head, inNote: it.inNote, before: it.before, match: it.match, after: it.after,
      });
      returned += 1;
    }
  }

  const titleHits = metaList
    .filter((r) => queries.some((qq) => (r.title || '').includes(qq) || (r.author || '').includes(qq)))
    .map((r) => ({ id: r.id, title: r.title, author: r.author || null, dynasty: r.dynasty || null, category: r.category }));

  const catFacet = Array.from(fc.entries()).sort((a, b) => b[1] - a[1]).map(([name, count]) => ({ name, count }));
  const eraFacet = ERAS.filter((e) => fe.has(e)).map((name) => ({ name, count: fe.get(name) }));
  const bookFacet = Array.from(fb.entries())
    .sort((a, b) => b[1] - a[1] || Number(metaRows[a[0]].sort) - Number(metaRows[b[0]].sort))
    .map(([id, count]) => ({ id, title: metaRows[id].title, count }));

  const extra = {};
  if (wantTexts > 0) {
    const byRel = plist.slice().sort((a, b) =>
      (b[2] + 0.3 * Math.min(5, b[1])) - (a[2] + 0.3 * Math.min(5, a[1])) ||
      a[0][8] - b[0][8] || a[0][3] - b[0][3] || a[0][4] - b[0][4]
    );
    const paraTexts = byRel.slice(0, wantTexts).map((item) => {
      const x = item[0];
      const ch = texts[x[3]];
      const t = (bodyOnly ? ch.body : ch.paras)[x[4]];
      return {
        bookId: x[0],
        chapter: ch.idx,
        chapterTitle: ch.title,
        paragraph: x[4],
        no: ch.nums[x[4]] || 0,
        kind: ch.kinds[x[4]] || '',
        head: ch.kinds[x[4]] !== 'h' ? ch.heads[x[4]] : '',
        text: textWindow(t, x[5]),
      };
    });
    extra.paraTexts = paraTexts;
    extra.textsTruncated = plist.length > paraTexts.length;
  }

  return {
    queries,
    totalHits: hits.length,
    totalParas: plist.length,
    bookHits: groups.size,
    offset,
    sort,
    bodyOnly,
    hits: pageItems,
    books: Array.from(groups.values()),
    facets: { category: catFacet, era: eraFacet, book: bookFacet },
    titleHits,
    also: alsoGroups,
    truncated: offset + pageItems.length < plist.length,
    elapsedMs: Math.round(performance.now() - t0),
    ...extra,
  };
}

function handleAbout(db) {
  const counts = Object.create(null);
  for (const r of queryRows(db, 'SELECT provider, COUNT(*) AS n FROM book GROUP BY provider')) {
    counts[r.provider] = Number(r.n) || 0;
  }
  const m = loadMeta(db);
  const providers = Object.values(PROVIDERS)
    .filter((p) => (counts[p.key] || 0) > 0 || p.key === 'kanripo' || p.key === 'wikisource')
    .map((p) => ({ ...p, books: counts[p.key] || 0 }));
  return {
    license: 'CC BY-SA 4.0',
    licenseUrl: LICENSE_URL,
    statement: '古籍原作属公版;本库的数字文本取自下列开放来源,按「署名—相同方式共享 4.0」许可使用:转载或再加工这些文本时须署名来源,并以同样的许可共享。这一许可只针对这些文本,不涉及软件本身。影印本取自公有领域的扫描件。',
    providers,
    readingLayerNote: '阅读层在底本上整理了版式:按原书行款转录的书还原了篇名、段落与双行小注。句读各书不同:来源自带标点的照原样按段落重排;来源没有标点的,一部分由机器初步插入句读(只加标点、不改字),一部分仍是白文;只有影印本的书正文尚未录入。每本书是哪一种,见该书详情。未经逐字人工校对,引用时请对照底本层。',
    totals: {
      books: Number(m.book_count) || 0,
      chapters: Number(m.chapter_count) || 0,
      chars: Number(m.char_count) || 0,
    },
    generated: m.generated || '',
  };
}

self.onmessage = async (event) => {
  const { id, action, payload } = event.data || {};
  try {
    const db = await getDb();
    let result;
    if (action === 'catalog') result = handleCatalog(db);
    else if (action === 'book') result = handleBook(db, payload && payload.id);
    else if (action === 'chapter') result = handleChapter(db, payload && payload.id, payload && payload.idx, payload && payload.layer);
    else if (action === 'search') result = handleSearch(db, payload || {});
    else if (action === 'about') result = handleAbout(db);
    else result = { err: 'dianji.action.unknown' };
    self.postMessage({ id, result });
  } catch (err) {
    self.postMessage({ id, error: err && err.message ? err.message : 'dianji.fetch.failed' });
  }
};
