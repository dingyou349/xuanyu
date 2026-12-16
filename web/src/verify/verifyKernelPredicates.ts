/**
 * 3-valued predicate compiler for Verify cases (true / false / null=unknown).
 */

import { fail } from "./verifyKernelMath";

const UNKNOWN_FIELD_WORDS = ["unknown", "unk", "n/a", "na", "none_known", "null", "?"];
const PRED_KEYS = ["technique", "field", "category", "event", "all", "any", "not", "const", "ref"] as const;
const CMP: Record<string, (x: number, y: number) => boolean> = {
  ">": (x, y) => x > y,
  ">=": (x, y) => x >= y,
  "<": (x, y) => x < y,
  "<=": (x, y) => x <= y,
  "==": (x, y) => x === y,
  "!=": (x, y) => x !== y,
};

export interface VerifyTechniqueOutput {
  ok: boolean;
  content?: string;
  sections?: Array<{ title: string; text: string }>;
  truncated?: boolean;
  code?: string;
}

export interface VerifyCaseRecord {
  key: string;
  fields?: Record<string, unknown>;
  categories?: string[];
  events?: Array<{ type?: string }>;
  results?: Record<string, VerifyTechniqueOutput>;
  leaf?: Array<boolean | null>;
  leafSnip?: string[];
}

export interface CompiledPredicate {
  test: (c: VerifyCaseRecord) => boolean | null;
  explain?: (c: VerifyCaseRecord) => string;
  techniques: Set<string>;
}

export interface PredicateLeafSink {
  leaves: Array<(c: VerifyCaseRecord) => boolean | null>;
  leafSnips: Array<(c: VerifyCaseRecord) => string>;
}

const SNIP_MAX = 90;

function compileRegex(src: unknown, flags: unknown, where: string): RegExp {
  if (typeof src !== "string" || !src) fail(`${where}:regex 要非空字符串`);
  const f = flags === undefined ? "" : `${flags}`;
  if (!/^[imsu]*$/.test(f)) fail(`${where}:regex 的 flags 只认 i / m / s / u(不认 g / y:判据不带状态)`);
  try {
    return new RegExp(src, f.includes("u") ? f : `${f}u`);
  } catch (e) {
    fail(`${where}:regex 写错了(${e instanceof Error ? e.message : String(e)})`);
  }
}

function cpClip(str: string, max: number): string {
  const cps = Array.from(`${str || ""}`);
  return cps.length <= max ? cps.join("") : `${cps.slice(0, max).join("")}…`;
}

function lineExcerpt(text: string, pos: number, len: number): string {
  if (typeof text !== "string" || pos < 0) return "";
  const ls = text.lastIndexOf("\n", pos - 1) + 1;
  let le = text.indexOf("\n", pos + len);
  if (le < 0) le = text.length;
  const norm = (x: string) => x.replace(/\s+/g, " ");
  const before = norm(text.slice(ls, pos)).replace(/^ /, "");
  const line = norm(`${before}${text.slice(pos, le)}`).trim();
  const cps = Array.from(line);
  if (cps.length <= SNIP_MAX) return line;
  const p = Array.from(before).length;
  const start = Math.max(0, Math.min(p - 30, cps.length - SNIP_MAX));
  const end = Math.min(cps.length, start + SNIP_MAX);
  return `${start > 0 ? "…" : ""}${cps.slice(start, end).join("")}${end < cps.length ? "…" : ""}`;
}

function compileTechniquePredicate(
  obj: Record<string, unknown>,
  at: string,
  techniques: Set<string>,
  sink?: PredicateLeafSink,
): CompiledPredicate {
  if (typeof obj.technique !== "string" || !obj.technique) fail(`${at}:technique 要技法键`);
  const techKey = obj.technique;
  techniques.add(techKey);
  const modes = ["contains", "regex", "number"].filter((k) => obj[k] !== undefined);
  if (modes.length !== 1) fail(`${at}:看技法正文的判据要 contains / regex / number 三选一`);
  if (obj.section !== undefined && (typeof obj.section !== "string" || !obj.section)) {
    fail(`${at}:section 要段名(按段名里含这几个字找)`);
  }
  const wantSection = obj.section as string | undefined;
  let match: (text: string) => boolean;
  let locate: (text: string) => string = () => "";

  if (obj.contains !== undefined) {
    const needles = Array.isArray(obj.contains) ? obj.contains : [obj.contains];
    if (!needles.length || needles.some((x) => typeof x !== "string" || !x)) {
      fail(`${at}:contains 要非空字符串(或字符串数组 = 都要含)`);
    }
    const strs = needles as string[];
    match = (text) => strs.every((x) => text.includes(x));
    locate = (text) => {
      const parts: string[] = [];
      for (const x of strs) {
        if (parts.length >= 2 || parts.some((q) => q.includes(x))) continue;
        const at0 = text.indexOf(x);
        if (at0 >= 0) parts.push(lineExcerpt(text, at0, x.length));
      }
      return parts.join(" … ");
    };
  } else if (obj.regex !== undefined) {
    const re = compileRegex(obj.regex, obj.flags, at);
    match = (text) => re.test(text);
    locate = (text) => {
      const m = re.exec(text);
      return m ? lineExcerpt(text, m.index, m[0].length) : "";
    };
  } else {
    const nu = obj.number as Record<string, unknown> | null;
    if (!nu || typeof nu !== "object") fail(`${at}:number 要 { regex, op, value }`);
    for (const k of Object.keys(nu)) {
      if (!["regex", "flags", "op", "value"].includes(k)) fail(`${at}:number 里不认识的键「${k}」`);
    }
    const re = compileRegex(nu.regex, nu.flags, `${at}.number`);
    const opFn = typeof nu.op === "string" ? CMP[nu.op] : undefined;
    if (!opFn) fail(`${at}:number.op 只认 ${Object.keys(CMP).join(" ")}`);
    if (typeof nu.value !== "number" || !Number.isFinite(nu.value)) fail(`${at}:number.value 要一个数`);
    const targetVal = nu.value;
    match = (text) => {
      const m = re.exec(text);
      if (!m || m[1] === undefined) return false;
      const x = Number(`${m[1]}`.replace(/,/g, ""));
      return Number.isFinite(x) && opFn(x, targetVal);
    };
    locate = (text) => {
      const m = re.exec(text);
      return m ? lineExcerpt(text, m.index, m[0].length) : "";
    };
  }

  const textOf = (r: VerifyTechniqueOutput): string | null => {
    if (wantSection === undefined) return r.content ?? "";
    const secs = (r.sections || []).filter((s) => `${s.title}`.includes(wantSection));
    return secs.length ? secs.map((s) => s.text).join("\n") : null;
  };
  const raw = (c: VerifyCaseRecord): boolean | null => {
    const r = c.results?.[techKey];
    if (!r || !r.ok || typeof r.content !== "string") return null;
    const text = textOf(r);
    const v = text === null ? false : match(text);
    return v === false && r.truncated ? null : v;
  };
  const snip = (c: VerifyCaseRecord): string => {
    const r = c.results?.[techKey];
    if (!r || !r.ok || typeof r.content !== "string") return "";
    const text = textOf(r);
    return text === null ? "" : cpClip(locate(text), SNIP_MAX * 2 + 8);
  };
  if (!sink) return { test: raw, explain: (c) => (raw(c) === true ? snip(c) : ""), techniques };
  const idx = sink.leaves.length;
  sink.leaves.push(raw);
  sink.leafSnips.push(snip);
  return {
    test: (c) => (c.leaf && c.leaf.length > idx ? c.leaf[idx] : raw(c)),
    explain: (c) => (c.leafSnip && c.leafSnip.length > idx ? c.leafSnip[idx] : raw(c) === true ? snip(c) : ""),
    techniques,
  };
}

function compileFieldPredicate(
  obj: Record<string, unknown>,
  at: string,
  techniques: Set<string>,
): CompiledPredicate {
  if (typeof obj.field !== "string" || !obj.field) fail(`${at}:field 要字段名`);
  const fieldName = obj.field;
  const ops = ["eq", "in", "regex", "gte", "lte", "exists"].filter((k) => obj[k] !== undefined);
  if (!ops.length) fail(`${at}:field 判据要 eq / in / regex / gte / lte / exists 至少一个`);
  const re = obj.regex !== undefined ? compileRegex(obj.regex, obj.flags, at) : null;
  if (obj.in !== undefined && !Array.isArray(obj.in)) fail(`${at}:in 要数组`);
  for (const k of ["gte", "lte"] as const) {
    if (obj[k] !== undefined && (typeof obj[k] !== "number" || !Number.isFinite(obj[k]))) fail(`${at}:${k} 要一个数`);
  }
  if (obj.exists !== undefined && typeof obj.exists !== "boolean") fail(`${at}:exists 要 true / false`);
  const norm = (v: unknown) => (v === null || v === undefined ? "" : `${v}`.trim());
  let unknownWords: Set<string> | null = null;
  if (obj.unknown === true) unknownWords = new Set(UNKNOWN_FIELD_WORDS);
  else if (Array.isArray(obj.unknown) && obj.unknown.every((x) => typeof x === "string" || typeof x === "number")) {
    unknownWords = new Set(obj.unknown.map((x) => norm(x).toLowerCase()));
  } else if (obj.unknown !== undefined && obj.unknown !== false) {
    fail(`${at}:unknown 要 true 或一组词`);
  }
  const inList = Array.isArray(obj.in) ? obj.in.map(norm) : null;
  const gteVal = typeof obj.gte === "number" ? obj.gte : undefined;
  const lteVal = typeof obj.lte === "number" ? obj.lte : undefined;
  return {
    test: (c) => {
      const raw = c.fields ? c.fields[fieldName] : undefined;
      const has = norm(raw) !== "" && !(unknownWords && unknownWords.has(norm(raw).toLowerCase()));
      if (obj.exists !== undefined && has !== obj.exists) return false;
      if (ops.length === 1 && obj.exists !== undefined) return true;
      if (!has) return unknownWords ? null : false;
      if (obj.eq !== undefined && norm(raw) !== norm(obj.eq)) return false;
      if (inList && !inList.includes(norm(raw))) return false;
      if (re && !re.test(norm(raw))) return false;
      if (gteVal !== undefined || lteVal !== undefined) {
        const x = Number(norm(raw));
        if (!Number.isFinite(x)) return false;
        if (gteVal !== undefined && !(x >= gteVal)) return false;
        if (lteVal !== undefined && !(x <= lteVal)) return false;
      }
      return true;
    },
    techniques,
  };
}

export function compilePredicate(
  spec: unknown,
  defs?: Record<string, unknown>,
  where?: string,
  seen?: string[],
  sink?: PredicateLeafSink,
): CompiledPredicate {
  const at = where || "判据";
  if (typeof spec === "string") {
    if (!defs || !Object.prototype.hasOwnProperty.call(defs, spec)) {
      fail(`${at}:没有名为「${spec}」的判据(define 里没定义)`);
    }
    const chain = seen || [];
    if (chain.includes(spec)) fail(`${at}:判据「${spec}」绕回了自己(${chain.concat(spec).join(" → ")})`);
    return compilePredicate(defs[spec], defs, `define.${spec}`, chain.concat(spec), sink);
  }
  if (!spec || typeof spec !== "object" || Array.isArray(spec)) {
    fail(`${at}:判据要写成对象,或 define 里的名字`);
  }
  const obj = spec as Record<string, unknown>;
  const kinds = PRED_KEYS.filter((k) => Object.prototype.hasOwnProperty.call(obj, k));
  if (kinds.length !== 1) {
    fail(`${at}:一个判据只能是 ${PRED_KEYS.join(" / ")} 其中一种(这里有 ${kinds.length ? kinds.join("、") : "零种"})`);
  }
  const kind = kinds[0];
  const techniques = new Set<string>();
  const only = (allowed: readonly string[]) => {
    for (const k of Object.keys(obj)) {
      if (!allowed.includes(k)) fail(`${at}:不认识的键「${k}」(这种判据只认 ${allowed.join(" / ")})`);
    }
  };

  if (kind === "const") {
    only(["const"]);
    if (typeof obj.const !== "boolean") fail(`${at}:const 要 true / false`);
    const val = obj.const;
    return { test: () => val, techniques };
  }
  if (kind === "ref") {
    only(["ref"]);
    return compilePredicate(`${obj.ref}`, defs, at, seen, sink);
  }
  if (kind === "not") {
    only(["not"]);
    const p = compilePredicate(obj.not, defs, `${at}.not`, seen, sink);
    return {
      test: (c) => {
        const v = p.test(c);
        return v === null ? null : !v;
      },
      explain: () => "",
      techniques: p.techniques,
    };
  }
  if (kind === "all" || kind === "any") {
    only([kind]);
    const list = obj[kind];
    if (!Array.isArray(list) || !list.length) fail(`${at}:${kind} 要非空数组`);
    const ps = list.map((x, i) => compilePredicate(x, defs, `${at}.${kind}[${i}]`, seen, sink));
    for (const p of ps) p.techniques.forEach((t) => techniques.add(t));
    const stop = kind === "any";
    const explain = (c: VerifyCaseRecord) => {
      if (stop) {
        const hit = ps.find((p) => p.test(c) === true);
        return hit?.explain ? hit.explain(c) : "";
      }
      const parts: string[] = [];
      for (const p of ps) {
        if (parts.length < 2 && p.test(c) === true && p.explain) {
          const x = p.explain(c);
          if (x && !parts.includes(x)) parts.push(x);
        }
      }
      return cpClip(parts.join(" · "), SNIP_MAX * 2 + 8);
    };
    return {
      test: (c) => {
        let unknown = false;
        for (const p of ps) {
          const v = p.test(c);
          if (v === stop) return stop;
          if (v === null) unknown = true;
        }
        return unknown ? null : !stop;
      },
      explain,
      techniques,
    };
  }
  if (kind === "technique") {
    only(["technique", "section", "contains", "regex", "flags", "number"]);
    return compileTechniquePredicate(obj, at, techniques, sink);
  }
  if (kind === "field") {
    only(["field", "eq", "in", "regex", "flags", "gte", "lte", "exists", "unknown"]);
    return compileFieldPredicate(obj, at, techniques);
  }
  if (kind === "category") {
    only(["category", "prefix", "regex", "flags"]);
    if (obj.regex !== undefined) {
      const re = compileRegex(obj.regex, obj.flags, at);
      return { test: (c) => (c.categories || []).some((x) => re.test(`${x}`)), techniques };
    }
    if (typeof obj.category !== "string" || !obj.category) fail(`${at}:category 要分类名(或用 { category: true, regex })`);
    const want = obj.category;
    const prefix = obj.prefix === true;
    return {
      test: (c) => (c.categories || []).some((x) => (prefix ? `${x}`.startsWith(want) : `${x}` === want)),
      techniques,
    };
  }
  only(["event"]);
  const ev = obj.event as Record<string, unknown> | null;
  if (!ev || typeof ev !== "object") fail(`${at}:event 要 { type: 正则 }(可加 flags)`);
  for (const k of Object.keys(ev)) {
    if (!["type", "flags"].includes(k)) fail(`${at}:event 里不认识的键「${k}」`);
  }
  const re = compileRegex(ev.type, ev.flags, `${at}.event`);
  return { test: (c) => (c.events || []).some((x) => re.test(`${x?.type || ""}`)), techniques };
}
