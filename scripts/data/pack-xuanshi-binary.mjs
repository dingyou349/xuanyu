#!/usr/bin/env node
/**
 * 将中国玄学史大型 JSON 数据集（all_celestial.json 28.8MB / all_events.json 27.9MB）
 * 预编译为 Rust WASM 列式二进制索引包（.xybin + .xybin.gz）。
 *
 * 格式 v1 优化：
 * - 低基数字符串全部驻留字典（u16 ID），消除重复枚举与键名扫描
 * - 天象微年表与玄学事件在构建期完成 1:1 规范排序，运行时 O(N) 扫描零排序
 * - 不重复存 microJson / titleOrigSearch：单份 search 文本采用前缀长度切分，rawJson 仅在命中页按需切片返回
 *
 * 用法：node scripts/data/pack-xuanshi-binary.mjs
 */

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { gzipSync } from "node:zlib";

const REPO_ROOT = resolve(import.meta.dirname, "..", "..");
const SRC_DIR = join(REPO_ROOT, "web", "public", "data", "xuanshi");
const OUT_DIR = join(SRC_DIR, "bin");
const MAGIC = Buffer.from("XYB1", "ascii");
const I32_NULL = -2147483648;
const U16_NULL = 0xffff;

class BinaryWriter {
  constructor() {
    this.chunks = [];
    this.length = 0;
  }
  push(buf) {
    this.chunks.push(buf);
    this.length += buf.length;
  }
  u32(v) {
    const b = Buffer.allocUnsafe(4);
    b.writeUInt32LE(v >>> 0, 0);
    this.push(b);
  }
  u16Array(arr) {
    const b = Buffer.allocUnsafe(arr.length * 2);
    for (let i = 0; i < arr.length; i++) b.writeUInt16LE(arr[i], i * 2);
    this.push(b);
  }
  u32Array(arr) {
    const b = Buffer.allocUnsafe(arr.length * 4);
    for (let i = 0; i < arr.length; i++) b.writeUInt32LE(arr[i] >>> 0, i * 4);
    this.push(b);
  }
  i32Array(arr) {
    const b = Buffer.allocUnsafe(arr.length * 4);
    for (let i = 0; i < arr.length; i++) b.writeInt32LE(arr[i], i * 4);
    this.push(b);
  }
  u8Array(arr) {
    this.push(Buffer.from(arr));
  }
  stringDict(list) {
    this.u32(list.length);
    for (const s of list) {
      const utf8 = Buffer.from(s, "utf8");
      this.u32(utf8.length);
      this.push(utf8);
    }
  }
  stringColumn(strings) {
    const offsets = new Uint32Array(strings.length + 1);
    const bufs = new Array(strings.length);
    let cursor = 0;
    for (let i = 0; i < strings.length; i++) {
      offsets[i] = cursor;
      const b = Buffer.from(strings[i], "utf8");
      bufs[i] = b;
      cursor += b.length;
    }
    offsets[strings.length] = cursor;
    this.u32Array(offsets);
    this.u32(cursor);
    for (const b of bufs) this.push(b);
  }
  pairedStringColumn(aList, bList) {
    // 紧邻交错存放每行的 (search, rawJson)，让 gzip 32KB LZ77 窗口命中 100% 反向引用，消除双倍压缩体积
    const n = aList.length;
    const aOffsets = new Uint32Array(n);
    const aLens = new Uint32Array(n);
    const bOffsets = new Uint32Array(n);
    const bLens = new Uint32Array(n);
    const bufs = new Array(n * 2);
    let cursor = 0;
    for (let i = 0; i < n; i++) {
      const ba = Buffer.from(aList[i], "utf8");
      const bb = Buffer.from(bList[i], "utf8");
      aOffsets[i] = cursor;
      aLens[i] = ba.length;
      bufs[i * 2] = ba;
      cursor += ba.length;
      bOffsets[i] = cursor;
      bLens[i] = bb.length;
      bufs[i * 2 + 1] = bb;
      cursor += bb.length;
    }
    this.u32Array(aOffsets);
    this.u32Array(aLens);
    this.u32Array(bOffsets);
    this.u32Array(bLens);
    this.u32(cursor);
    for (const b of bufs) this.push(b);
  }
  finish() {
    return Buffer.concat(this.chunks, this.length);
  }
}

class StringInterner {
  constructor() {
    this.map = new Map();
    this.list = [];
  }
  intern(value) {
    const s = value == null ? "" : String(value);
    if (!s) return U16_NULL;
    let id = this.map.get(s);
    if (id === undefined) {
      id = this.list.length;
      if (id >= U16_NULL) throw new Error("Dictionary overflow (> 65534 entries)");
      this.map.set(s, id);
      this.list.push(s);
    }
    return id;
  }
}

function parseIntStrict(v) {
  if (typeof v === "number" && Number.isFinite(v)) return Math.trunc(v);
  if (typeof v === "string" && v.trim() !== "") {
    const n = parseInt(v, 10);
    if (!Number.isNaN(n)) return n;
  }
  return null;
}

function extractModernYear(md) {
  if (!md) return null;
  const m = String(md).match(/^(-?\d{1,5})-/);
  if (!m) return null;
  const y = parseInt(m[1], 10);
  return Number.isNaN(y) ? null : y;
}

function getEffectiveYear(c) {
  const y = parseIntStrict(c.year);
  if (y !== null) return y;
  return extractModernYear(c.modern_date);
}

function packCelestial() {
  const raw = JSON.parse(readFileSync(join(SRC_DIR, "all_celestial.json"), "utf8"));
  const n = raw.length;

  const dynDict = new StringInterner();
  const omenDict = new StringInterner();
  const histDict = new StringInterner();
  const srcDict = new StringInterner();
  const srcLabelDict = new StringInterner();

  const years = new Int32Array(n);
  const effYears = new Int32Array(n);
  const dynIds = new Uint16Array(n);
  const omenIds = new Uint16Array(n);
  const histIds = new Uint16Array(n);
  const srcIds = new Uint16Array(n);
  const srcLabelIds = new Uint16Array(n);
  const flags = new Uint8Array(n);

  const eventIds = new Array(n);
  const searchStrings = new Array(n);
  const microPrefixBytes = new Uint32Array(n);
  const origOmenPrefixBytes = new Uint32Array(n);
  const rawJson = new Array(n);
  const sortIndices = new Array(n);

  for (let i = 0; i < n; i++) {
    const r = raw[i];
    sortIndices[i] = i;

    const yr = parseIntStrict(r.year);
    const ey = getEffectiveYear(r);
    years[i] = yr === null ? I32_NULL : yr;
    effYears[i] = ey === null ? I32_NULL : ey;

    dynIds[i] = dynDict.intern(r.dynasty || "");
    omenIds[i] = omenDict.intern(r.omen || "");
    histIds[i] = histDict.intern(r.history || "");
    srcIds[i] = srcDict.intern(r.source || "");
    srcLabelIds[i] = srcLabelDict.intern(r.source_label || "");

    let f = 0;
    if (r.has_crosswalk) f |= 1;
    if (r.in_chapter) f |= 2;
    flags[i] = f;

    eventIds[i] = r.event_id || "";

    // 分段打包检索文本：[original + omen] + [subject + date_phrase] + [interpretation + action + target + omen_raw]
    // 这样一份文本同时服务：统一搜索（前段）、微年表征兆搜索（前两段）、星象大典全文搜索（全三段）
    const p1 = [r.original, r.omen].filter(Boolean).join(" ").toLowerCase();
    const p2 = [r.subject, r.date_phrase].filter(Boolean).join(" ").toLowerCase();
    const p3 = [r.interpretation, r.action, r.target, r.omen_raw].filter(Boolean).join(" ").toLowerCase();
    const part12 = [p1, p2].filter(Boolean).join(" ");
    const full = [part12, p3].filter(Boolean).join(" ");

    origOmenPrefixBytes[i] = Buffer.byteLength(p1, "utf8");
    microPrefixBytes[i] = Buffer.byteLength(part12, "utf8");
    searchStrings[i] = full;
    rawJson[i] = JSON.stringify(r);
  }

  sortIndices.sort((ia, ib) => {
    const aNull = effYears[ia] === I32_NULL;
    const bNull = effYears[ib] === I32_NULL;
    if (aNull !== bNull) return aNull ? 1 : -1;
    if (!aNull && !bNull && effYears[ia] !== effYears[ib]) return effYears[ia] - effYears[ib];
    const a = raw[ia];
    const b = raw[ib];
    const mdA = a.modern_date || "";
    const mdB = b.modern_date || "";
    if (mdA !== mdB) return mdA.localeCompare(mdB);
    const hA = a.history || "";
    const hB = b.history || "";
    if (hA !== hB) return hA.localeCompare(hB);
    const rA = a.row_index !== undefined ? a.row_index : 0;
    const rB = b.row_index !== undefined ? b.row_index : 0;
    if (rA !== rB) return rA - rB;
    return (a.event_id || "").localeCompare(b.event_id || "");
  });

  const w = new BinaryWriter();
  w.push(MAGIC);
  w.u32(1);
  w.u32(n);
  w.stringDict(dynDict.list);
  w.stringDict(omenDict.list);
  w.stringDict(histDict.list);
  w.stringDict(srcDict.list);
  w.stringDict(srcLabelDict.list);
  w.i32Array(years);
  w.i32Array(effYears);
  w.u16Array(dynIds);
  w.u16Array(omenIds);
  w.u16Array(histIds);
  w.u16Array(srcIds);
  w.u16Array(srcLabelIds);
  w.u8Array(flags);
  w.u32Array(sortIndices);
  w.u32Array(origOmenPrefixBytes);
  w.u32Array(microPrefixBytes);
  w.stringColumn(eventIds);
  w.pairedStringColumn(searchStrings, rawJson);

  const buf = w.finish();
  const gz = gzipSync(buf, { level: 9 });
  writeFileSync(join(OUT_DIR, "celestial.xybin"), buf);
  writeFileSync(join(OUT_DIR, "celestial.xybin.gz"), gz);
  return { rows: n, rawBytes: buf.length, gzBytes: gz.length };
}

function compareXuanxueEvents(a, b) {
  const tradA = a.tradition === "正史" ? 0 : 1;
  const tradB = b.tradition === "正史" ? 0 : 1;
  if (tradA !== tradB) return tradA - tradB;
  const histA = a.history || "";
  const histB = b.history || "";
  if (histA !== histB) return histA < histB ? -1 : 1;
  const volA = String(a.volume_no ?? "");
  const volB = String(b.volume_no ?? "");
  if (volA !== volB) return volA < volB ? -1 : 1;
  const idA = a.event_id || "";
  const idB = b.event_id || "";
  if (idA !== idB) return idA < idB ? -1 : 1;
  return 0;
}

function packEvents() {
  const rawUnsorted = JSON.parse(readFileSync(join(SRC_DIR, "all_events.json"), "utf8"));
  const raw = rawUnsorted.slice().sort(compareXuanxueEvents);
  const n = raw.length;

  const tradDict = new StringInterner();
  const dynDict = new StringInterner();
  const histDict = new StringInterner();
  const evDict = new StringInterner();
  const volDict = new StringInterner();
  const techDict = new StringInterner();

  const tradIds = new Uint16Array(n);
  const dynIds = new Uint16Array(n);
  const histIds = new Uint16Array(n);
  const evIds = new Uint16Array(n);
  const volIds = new Uint16Array(n);
  const flags = new Uint8Array(n);
  const techOffsets = new Uint32Array(n + 1);
  const techIdsFlat = [];

  const eventIds = new Array(n);
  const crossRefs = new Array(n);
  const titleOrigPrefixBytes = new Uint32Array(n);
  const eventSearch = new Array(n);
  const rawJson = new Array(n);

  for (let i = 0; i < n; i++) {
    const e = raw[i];
    tradIds[i] = tradDict.intern(e.tradition || "正史");
    dynIds[i] = dynDict.intern((e.dynasty || "").trim());
    histIds[i] = histDict.intern(e.history || "");
    evIds[i] = evDict.intern(e.evidence || "");
    volIds[i] = volDict.intern(e.volume_no == null ? "" : String(e.volume_no));

    let f = 0;
    if ((e.modern_text || "").trim().length > 0) f |= 1;
    flags[i] = f;

    techOffsets[i] = techIdsFlat.length;
    const techs = (e.techniques || "")
      .split(";")
      .map((t) => t.trim())
      .filter(Boolean);
    for (const t of techs) {
      const tid = techDict.intern(t);
      if (tid !== U16_NULL) techIdsFlat.push(tid);
    }

    eventIds[i] = e.event_id || "";
    crossRefs[i] = e.cross_ref || "";
    const p1 = [e.title || "", e.original_text || ""].join(" ").toLowerCase();
    const p2 = [
      e.modern_text || "",
      e.reading || "",
      e.operators || "",
      e.targets || "",
      e.techniques || "",
      e.history || "",
    ]
      .join(" ")
      .toLowerCase();
    titleOrigPrefixBytes[i] = Buffer.byteLength(p1, "utf8");
    eventSearch[i] = `${p1} ${p2}`;
    rawJson[i] = JSON.stringify(e);
  }
  techOffsets[n] = techIdsFlat.length;

  const w = new BinaryWriter();
  w.push(MAGIC);
  w.u32(2);
  w.u32(n);
  w.stringDict(tradDict.list);
  w.stringDict(dynDict.list);
  w.stringDict(histDict.list);
  w.stringDict(evDict.list);
  w.stringDict(volDict.list);
  w.stringDict(techDict.list);
  w.u16Array(tradIds);
  w.u16Array(dynIds);
  w.u16Array(histIds);
  w.u16Array(evIds);
  w.u16Array(volIds);
  w.u8Array(flags);
  w.u32Array(techOffsets);
  w.u32(techIdsFlat.length);
  w.u16Array(techIdsFlat);
  w.u32Array(titleOrigPrefixBytes);
  w.stringColumn(eventIds);
  w.stringColumn(crossRefs);
  w.pairedStringColumn(eventSearch, rawJson);

  const buf = w.finish();
  const gz = gzipSync(buf, { level: 9 });
  writeFileSync(join(OUT_DIR, "events.xybin"), buf);
  writeFileSync(join(OUT_DIR, "events.xybin.gz"), gz);
  return { rows: n, rawBytes: buf.length, gzBytes: gz.length };
}

mkdirSync(OUT_DIR, { recursive: true });
const t0 = performance.now();
const cel = packCelestial();
const ev = packEvents();
const elapsed = Math.round(performance.now() - t0);
console.log(
  `[pack-xuanshi-binary] done in ${elapsed}ms\n` +
    `  celestial.xybin: ${cel.rows} rows · ${(cel.rawBytes / 1048576).toFixed(2)} MB (gz ${(cel.gzBytes / 1048576).toFixed(2)} MB)\n` +
    `  events.xybin:    ${ev.rows} rows · ${(ev.rawBytes / 1048576).toFixed(2)} MB (gz ${(ev.gzBytes / 1048576).toFixed(2)} MB)`,
);
