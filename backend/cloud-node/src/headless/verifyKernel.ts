import { createHash } from "node:crypto";
import { object, usageError, type BatchCase, type JsonObject } from "./batch.js";

export function sha256(text: string) {
  return createHash("sha256").update(text).digest("hex");
}

export function canonical(value: unknown): string {
  if (value == null) return "null";
  if (typeof value === "number" && !Number.isFinite(value)) usageError("指纹内容必须使用有限数值。");
  if (Array.isArray(value)) return `[${Array.from(value, canonical).join(",")}]`;
  if (object(value)) {
    return `{${Object.keys(value).sort().filter(key => value[key] !== undefined)
      .map(key => `${JSON.stringify(key)}:${canonical(value[key])}`).join(",")}}`;
  }
  if (["number", "boolean", "string"].includes(typeof value)) return JSON.stringify(value);
  return usageError("指纹内容必须是 JSON 值。");
}

export function fingerprint(value: unknown): string {
  return sha256(canonical(value));
}

type Fraction = readonly [numerator: bigint, denominator: bigint];
type Direction = "greater" | "less" | "two-sided";
type Correction = "none" | "bonferroni" | "holm";

function fraction(value: unknown, label: string): Fraction {
  const input = typeof value === "string" ? value.trim() : "";
  const rational = /^(-?\d+)\/(\d+)$/.exec(input);
  const decimal = /^(-?\d+)(?:\.(\d+))?$/.exec(input);
  if (!rational && !decimal) usageError(`${label} 应为十进制小数或分数的字符串。`);
  const numerator = rational ? BigInt(rational[1]!) : BigInt(decimal![1]! + (decimal![2] ?? ""));
  const denominator = rational ? BigInt(rational[2]!) : 10n ** BigInt((decimal![2] ?? "").length);
  if (denominator === 0n) usageError(`${label} 的分母不能为零。`);
  let a = numerator < 0n ? -numerator : numerator, b = denominator;
  while (b) [a, b] = [b, a % b];
  return [numerator / a, denominator / a];
}

function compare([a, b]: Fraction, [c, d]: Fraction) {
  const difference = a * d - c * b;
  return difference === 0n ? 0 : difference < 0n ? -1 : 1;
}

function rounded(numerator: bigint, denominator: bigint, decimalPlaces: number) {
  const power = 10n ** BigInt(Math.abs(decimalPlaces));
  if (decimalPlaces >= 0) numerator *= power;
  else denominator *= power;
  return (2n * numerator + denominator) / (2n * denominator);
}

function scientific([numerator, denominator]: Fraction, digits: number): string {
  if (numerator === 0n) return "0";
  let exponent = numerator.toString().length - denominator.toString().length;
  const scale = 10n ** BigInt(Math.abs(exponent));
  if (exponent >= 0 ? numerator < denominator * scale : numerator * scale < denominator) exponent--;
  let significant = rounded(numerator, denominator, digits - 1 - exponent).toString();
  if (significant.length > digits) { significant = significant.slice(0, -1); exponent++; }
  return `${significant[0]}.${significant.slice(1)}e${exponent < 0 ? "-" : "+"}${String(Math.abs(exponent)).padStart(2, "0")}`;
}

function proportion(numerator: number | bigint, denominator: number | bigint) {
  const n = BigInt(numerator), d = BigInt(denominator);
  if (d === 0n) return "无定义";
  if (n === 0n) return "0";
  if (n * 10_000n < d || n > d * 1_000_000_000n) return scientific([n, d], 6);
  const digits = rounded(n, d, 6).toString().padStart(7, "0");
  return `${digits.slice(0, -6)}.${digits.slice(-6)}`;
}

function choose(n: number, k: number) {
  if (k < 0 || k > n) return 0n;
  const factors = Math.min(k, n - k);
  let value = 1n;
  for (let i = 1; i <= factors; i++) value = value * BigInt(n + 1 - i) / BigInt(i);
  return value;
}

function fisher(a: number, b: number, c: number, d: number, direction: Direction): Fraction {
  const total = a + b + c + d, firstRow = a + b, firstColumn = a + c;
  const lower = Math.max(0, firstRow + firstColumn - total), upper = Math.min(firstRow, firstColumn);
  const observedWeight = choose(firstColumn, a) * choose(total - firstColumn, b);
  let weight = choose(firstColumn, lower) * choose(total - firstColumn, firstRow - lower);
  let numerator = 0n;
  for (let x = lower; x <= upper; x++) {
    if (direction === "greater" ? x >= a : direction === "less" ? x <= a : weight <= observedWeight) numerator += weight;
    if (x < upper) {
      weight = weight * BigInt(firstColumn - x) * BigInt(firstRow - x) /
        (BigInt(x + 1) * BigInt(total - firstRow - firstColumn + x + 1));
    }
  }
  return [numerator, choose(total, firstRow)];
}

function binomial(hits: number, n: number, [success, scale]: Fraction, direction: Direction): Fraction {
  const failure = scale - success;
  if (!success) return [direction === "less" || hits === 0 ? 1n : 0n, 1n];
  if (!failure) return [direction === "greater" || hits === n ? 1n : 0n, 1n];
  const denominator = scale ** BigInt(n);
  let numerator = 0n;
  if (direction === "greater") {
    let weight = success ** BigInt(n);
    for (let x = n; x >= hits; x--) {
      numerator += weight;
      if (x > hits) weight = weight * BigInt(x) * failure / (BigInt(n - x + 1) * success);
    }
  } else {
    const observedWeight = direction === "two-sided" ? choose(n, hits) * success ** BigInt(hits) * failure ** BigInt(n - hits) : 0n;
    const end = direction === "two-sided" ? n : hits;
    let weight = failure ** BigInt(n);
    for (let x = 0; x <= end; x++) {
      if (direction === "less" || weight <= observedWeight) numerator += weight;
      if (x < end) weight = weight * BigInt(n - x) * success / (BigInt(x + 1) * failure);
    }
  }
  return [numerator, denominator];
}

type Truth = boolean | null;
export type VerifyText = { content: string; sections: { title: string; text: string }[]; truncated: boolean };
export type VerifyCase = Pick<BatchCase, "key" | "fields" | "categories" | "events"> & { judgments?: Truth[] };
type Predicate = (item: VerifyCase) => Truth;
type TextPredicate = (texts: ReadonlyMap<string, VerifyText>) => Truth;

export function allowedKeys(input: JsonObject, allowed: string[], label: string) {
  const unknown = Object.keys(input).find(key => !allowed.includes(key));
  if (unknown !== undefined) usageError(`${label} 不支持字段 ${unknown}。`);
}

function pattern(input: unknown, flags: unknown, label: string) {
  const modes = flags === undefined ? "" : String(flags);
  if (typeof input !== "string" || !input || !/^[imsu]*$/.test(modes)) usageError(`${label} 应使用非空正则表达式，flags 可用 i、m、s、u。`);
  try { return new RegExp(input, modes.includes("u") ? modes : modes + "u"); }
  catch { return usageError(`${label} 的正则表达式无效。`); }
}

function requiredString(input: unknown, label: string): string {
  if (typeof input !== "string" || !input) usageError(`${label} 应为非空字符串。`);
  return input;
}

function numeric(input: unknown, label: string): number {
  if (typeof input !== "number" || !Number.isFinite(input)) usageError(`${label} 应为有限数值。`);
  return input;
}

function count(input: unknown, defaultValue: number, label: string): number {
  if (input === undefined) return defaultValue;
  const value = numeric(input, label);
  if (!Number.isSafeInteger(value) || value < 0) usageError(`${label} 应为非负整数。`);
  return value;
}

const comparisons: Record<string, (first: number, second: number) => boolean> = {
  ">": (a, b) => a > b, ">=": (a, b) => a >= b, "<": (a, b) => a < b,
  "<=": (a, b) => a <= b, "==": (a, b) => a === b, "!=": (a, b) => a !== b,
};

function textPredicate(spec: JsonObject, label: string, technique: string): TextPredicate {
  allowedKeys(spec, ["technique", "section", "contains", "regex", "flags", "number"], label);
  if (["contains", "regex", "number"].filter(key => spec[key] !== undefined).length !== 1) {
    usageError(`${label} 需指定一种正文判据，即 contains、regex 或 number。`);
  }
  const section = spec.section === undefined ? undefined : requiredString(spec.section, label + ".section");
  let matches: (text: string) => boolean;
  if (spec.contains !== undefined) {
    const values: unknown[] = Array.isArray(spec.contains) ? spec.contains : [spec.contains];
    if (values.length === 0) usageError(`${label}.contains 不能为空。`);
    const needles = values.map(value => requiredString(value, label + ".contains"));
    matches = text => needles.every(needle => text.includes(needle));
  } else if (spec.regex !== undefined) {
    const regex = pattern(spec.regex, spec.flags, label + ".regex");
    matches = text => regex.test(text);
  } else {
    const input = spec.number;
    if (!object(input)) usageError(`${label}.number 应为对象。`);
    allowedKeys(input, ["regex", "flags", "op", "value"], label + ".number");
    const op = requiredString(input.op, label + ".number.op");
    if (!Object.hasOwn(comparisons, op)) usageError(`${label}.number.op 支持 >、>=、<、<=、==、!=。`);
    const compareNumber = comparisons[op]!;
    const target = numeric(input.value, label + ".number.value");
    const regex = pattern(input.regex, input.flags, label + ".number.regex");
    matches = text => {
      const capture = regex.exec(text)?.[1];
      if (capture === undefined) return false;
      const number = Number(capture.replaceAll(",", ""));
      return Number.isFinite(number) && compareNumber(number, target);
    };
  }
  return texts => {
    const value = texts.get(technique);
    if (!value) return null;
    const regions = section === undefined ? [value.content] : value.sections.filter(part => part.title.includes(section)).map(part => part.text);
    if (regions.length && matches(regions.join("\n"))) return true;
    return value.truncated ? null : false;
  };
}

const plain = (input: unknown) => input == null ? "" : String(input).trim();

function fieldPredicate(spec: JsonObject, label: string): Predicate {
  allowedKeys(spec, ["field", "eq", "in", "regex", "flags", "gte", "lte", "exists"], label);
  const field = requiredString(spec.field, label + ".field");
  const operators = ["eq", "in", "regex", "gte", "lte", "exists"].filter(key => spec[key] !== undefined);
  if (!operators.length) usageError(`${label} 需指定字段判据。`);
  if (spec.exists !== undefined && typeof spec.exists !== "boolean") usageError(`${label}.exists 应为布尔值。`);
  if (spec.in !== undefined && !Array.isArray(spec.in)) usageError(`${label}.in 应为数组。`);
  const all = Array.isArray(spec.in) ? new Set(spec.in.map(plain)) : undefined;
  const eq = spec.eq === undefined ? undefined : plain(spec.eq);
  const re = spec.regex === undefined ? undefined : pattern(spec.regex, spec.flags, label + ".regex");
  const gte = spec.gte === undefined ? undefined : numeric(spec.gte, label + ".gte");
  const lte = spec.lte === undefined ? undefined : numeric(spec.lte, label + ".lte");
  return item => {
    const value = plain(Object.hasOwn(item.fields, field) ? item.fields[field] : undefined);
    const exists = value !== "";
    if (spec.exists !== undefined && (exists !== spec.exists || operators.length === 1)) return exists === spec.exists;
    if (!exists || (eq !== undefined && value !== eq) || (all && !all.has(value)) || (re && !re.test(value))) return false;
    if (gte === undefined && lte === undefined) return true;
    const n = Number(value);
    return Number.isFinite(n) && (gte === undefined || n >= gte) && (lte === undefined || n <= lte);
  };
}

function predicates(input: JsonObject) {
  const names = new Map<string, Predicate>();
  const techniques = new Set<string>();
  const textual: TextPredicate[] = [];
  const visiting = new Set<string>();
  const resolve = (name: string, label: string): Predicate => {
    const prior = names.get(name);
    if (prior) return prior;
    if (!Object.hasOwn(input, name)) usageError(`${label} 引用了未定义的判据 ${name}。`);
    if (visiting.has(name)) usageError(`${label} 中的判据 ${name} 存在循环引用。`);
    visiting.add(name);
    const definition = compile(input[name], "define." + name);
    names.set(name, definition);
    visiting.delete(name);
    return definition;
  };
  function compile(spec: unknown, label: string): Predicate {
    if (typeof spec === "string") return resolve(spec, label);
    if (!object(spec)) usageError(`${label} 应为判据对象或已有判据名称。`);
    const kinds = ["ref", "const", "not", "all", "any", "technique", "field", "category", "event"].filter(key => Object.hasOwn(spec, key));
    if (kinds.length !== 1) usageError(`${label} 需指定一种判据。`);
    const kind = kinds[0]!;
    switch (kind) {
      case "ref":
        allowedKeys(spec, [kind], label);
        return resolve(String(spec.ref), label);
      case "const":
        allowedKeys(spec, [kind], label);
        if (typeof spec.const !== "boolean") usageError(`${label}.const 应为布尔值。`);
        return () => spec.const as boolean;
      case "not": {
        allowedKeys(spec, [kind], label);
        const negate = compile(spec.not, label + ".not");
        return item => { const value = negate(item); return value === null ? null : !value; };
      }
      case "all": case "any": {
        allowedKeys(spec, [kind], label);
        const values = spec[kind];
        if (!Array.isArray(values) || !values.length) usageError(`${label}.${kind} 应为非空数组。`);
        const group = values.map((value, index) => compile(value, `${label}.${kind}[${index}]`));
        const deciding = kind === "any";
        return item => {
          let unknown = false;
          for (const member of group) {
            const value = member(item);
            if (value === deciding) return deciding;
            if (value === null) unknown = true;
          }
          return unknown ? null : !deciding;
        };
      }
      case "technique": {
        const technique = requiredString(spec.technique, label + ".technique");
        techniques.add(technique);
        const slot = textual.push(textPredicate(spec, label, technique)) - 1;
        return item => item.judgments?.[slot] ?? null;
      }
      case "field": return fieldPredicate(spec, label);
      case "category": {
        allowedKeys(spec, ["category", "prefix", "regex", "flags"], label);
        if (spec.regex !== undefined) {
          const regex = pattern(spec.regex, spec.flags, label + ".regex");
          return item => (item.categories ?? []).some(category => regex.test(category));
        }
        const name = requiredString(spec.category, label + ".category");
        return item => (item.categories ?? []).some(category => spec.prefix === true ? category.startsWith(name) : category === name);
      }
      default: {
        allowedKeys(spec, ["event"], label);
        if (!object(spec.event)) usageError(`${label}.event 应为对象。`);
        allowedKeys(spec.event, ["type", "flags"], label + ".event");
        const regex = pattern(spec.event.type, spec.event.flags, label + ".event.type");
        return item => (item.events ?? []).some(event => regex.test(String(event.type || "")));
      }
    }
  }
  for (const name of Object.keys(input).sort()) resolve(name, "define");
  return { compile, names, techniques, evaluate: (texts: ReadonlyMap<string, VerifyText>) => textual.map(test => test(texts)) };
}

type Common = { id: string; title: string; where: Predicate };
type Statistical = Common & { direction: Direction; alphaText: string; alpha: Fraction; minCases: number; feature: Predicate };
type Statement = (Common & { kind: "implication"; premise: Predicate; conclusion: Predicate; minSupport: number }) |
  (Statistical & { kind: "association"; label: Predicate; minSupport: number; minLift?: Fraction; minLiftText: unknown }) |
  (Statistical & { kind: "rate"; p0: Fraction; p0Text: string });
type StatementKind = Statement["kind"];
export type Verdict = "holds" | "refuted" | "not_supported" | "insufficient";
export type StatementResult = JsonObject & { id: string; title: string; kind: StatementKind; verdict: Verdict };

function statement(spec: unknown, index: number, make: ReturnType<typeof predicates>["compile"]): Statement {
  const path = `statements[${index}]`;
  if (!object(spec)) usageError(`${path} 应为对象。`);
  const id = spec.id === undefined ? `s${index + 1}` : String(spec.id);
  if (!/^[A-Za-z0-9_.\-一-鿿]{1,60}$/u.test(id)) usageError(`${path}.id 含不支持的字符。`);
  const kind = spec.kind;
  if (kind !== "implication" && kind !== "association" && kind !== "rate") usageError(`${path}.kind 支持 implication、association、rate。`);
  const common = ["id", "kind", "title", "where"];
  const test = ["feature", "alternative", "alpha", "minCases"];
  allowedKeys(spec, common.concat(kind === "implication" ? ["if", "then", "minSupport"] :
    test.concat(kind === "association" ? ["label", "minLift", "minSupport"] : ["p0"])), path);
  const base = { id, title: spec.title === undefined ? "" : String(spec.title), where: spec.where === undefined ? () => true : make(spec.where, path + ".where") };
  if (kind === "implication") {
    return { ...base, kind, premise: make(spec.if, path + ".if"), conclusion: make(spec.then, path + ".then"), minSupport: count(spec.minSupport, 1, path + ".minSupport") };
  }
  const direction = spec.alternative === undefined ? (kind === "association" ? "greater" : "two-sided") : spec.alternative;
  if (direction !== "greater" && direction !== "less" && direction !== "two-sided") usageError(`${path}.alternative 应为 greater、less 或 two-sided。`);
  const alphaText = spec.alpha === undefined ? "0.01" : requiredString(spec.alpha, path + ".alpha");
  const alpha = fraction(alphaText, path + ".alpha");
  if (alpha[0] <= 0n || alpha[0] >= alpha[1]) usageError(`${path}.alpha 应大于 0 且小于 1。`);
  const options: Statistical = { ...base, direction, alphaText, alpha, minCases: count(spec.minCases, 30, path + ".minCases"), feature: make(spec.feature, path + ".feature") };
  if (kind === "rate") {
    const p0Text = requiredString(spec.p0, path + ".p0"), p0 = fraction(p0Text, path + ".p0");
    if (p0[0] < 0n || p0[0] > p0[1]) usageError(`${path}.p0 应在 0 到 1 之间。`);
    return { ...options, kind, p0Text, p0 };
  }
  const minLift = spec.minLift === undefined ? undefined : fraction(spec.minLift, path + ".minLift");
  if (minLift && minLift[0] <= 0n) usageError(`${path}.minLift 应大于 0。`);
  return { ...options, kind, label: make(spec.label, path + ".label"), minLift,
    minLiftText: spec.minLift ?? null, minSupport: count(spec.minSupport, 5, path + ".minSupport") };
}

type Evaluation = { result: StatementResult; test?: { p: Fraction; alpha: Fraction; liftOk?: boolean } };

function evaluate(statement: Statement, cases: VerifyCase[]): Evaluation {
  const group: VerifyCase[] = [];
  let whereUnknown = 0;
  for (const item of cases) {
    const value = statement.where(item);
    if (value === null) whereUnknown++;
    else if (value) group.push(item);
  }
  const { id, kind, title } = statement;
  const base = { id, kind, title, population: group.length, whereUnknown };
  let unknown = 0;
  if (statement.kind === "implication") {
    const counterexampleKeys: string[] = [];
    let support = 0, counterexamples = 0;
    for (const item of group) {
      const premise = statement.premise(item);
      if (premise === false) continue;
      const conclusion = premise === true ? statement.conclusion(item) : null;
      if (conclusion === null) { unknown++; continue; }
      support++;
      if (!conclusion) {
        counterexamples++;
        if (counterexampleKeys.length < 50) counterexampleKeys.push(item.key);
      }
    }
    const verdict = counterexamples ? "refuted" : support < statement.minSupport ? "insufficient" : "holds";
    return { result: { ...base, params: { minSupport: statement.minSupport }, unknown, support, counterexamples, counterexampleKeys, verdict } };
  }
  const { direction, alphaText, alpha, minCases } = statement;
  const params = { alternative: direction, alpha: alphaText, minCases };
  if (statement.kind === "rate") {
    let hits = 0;
    for (const item of group) {
      const feature = statement.feature(item);
      if (feature === null) unknown++;
      else if (feature) hits++;
    }
    const n = group.length - unknown;
    const p = binomial(hits, n, statement.p0, direction);
    return { result: { ...base, params: { ...params, p0: statement.p0Text }, unknown, n, hits, rate: proportion(hits, n),
      p0: proportion(...statement.p0), p: scientific(p, 8), verdict: "insufficient" }, ...(n >= minCases ? { test: { p, alpha } } : {}) };
  }
  let a = 0, b = 0, c = 0, d = 0;
  for (const item of group) {
    const feature = statement.feature(item), label = statement.label(item);
    if (feature === null || label === null) unknown++;
    else if (feature && label) a++;
    else if (feature) b++;
    else if (label) c++;
    else d++;
  }
  const n = a + b + c + d;
  const lift: Fraction = [BigInt(a) * BigInt(n), BigInt(a + b) * BigInt(a + c)];
  const liftOk = statement.minLift && (lift[1] !== 0n && compare(lift, statement.minLift) * (direction === "less" ? -1 : 1) >= 0);
  const p = fisher(a, b, c, d, direction);
  const sufficient = n >= minCases && a + b > 0 && c + d > 0 && a + c > 0 && b + d > 0 && (direction === "less" || a >= statement.minSupport);
  return { result: { ...base, params: { ...params, minSupport: statement.minSupport, minLift: statement.minLiftText }, unknown, n,
    table: { featureAndLabel: a, featureOnly: b, labelOnly: c, neither: d }, rateWithFeature: proportion(a, a + b),
    rateWithoutFeature: proportion(c, c + d), baseRate: proportion(a + c, n), lift: proportion(...lift),
    oddsRatio: proportion(BigInt(a) * BigInt(d), BigInt(b) * BigInt(c)), p: scientific(p, 8), verdict: "insufficient" },
  ...(sufficient ? { test: { p, alpha, liftOk } } : {}) };
}

function correct(evaluations: Evaluation[], correction: Correction) {
  const total = evaluations.filter(item => item.result.kind !== "implication").length;
  const tested = evaluations.flatMap(item => item.test ? [{ result: item.result, test: item.test }] : []);
  if (correction === "holm") tested.sort((a, b) => compare(a.test.p, b.test.p));
  let stopped = false;
  for (const [rank, { result, test }] of tested.entries()) {
    const divisor = correction === "none" ? 1 : correction === "holm" ? total - rank : total;
    const threshold: Fraction = [test.alpha[0], test.alpha[1] * BigInt(divisor)];
    const significant = !stopped && compare(test.p, threshold) <= 0;
    if (correction === "holm" && !significant) stopped = true;
    result.threshold = scientific(threshold, 8);
    result.significant = significant;
    if (test.liftOk !== undefined) result.liftOk = test.liftOk;
    result.verdict = significant && test.liftOk !== false ? "holds" : "not_supported";
  }
  return evaluations.map(item => item.result);
}

export function compileClaim(define: unknown, statements: unknown, correction: unknown) {
  if (!object(define)) usageError("define 应为判据对象。");
  if (!Array.isArray(statements) || !statements.length) usageError("statements 应为非空命题数组。");
  if (correction !== "none" && correction !== "bonferroni" && correction !== "holm") usageError("correction 支持 none、bonferroni 或 holm。");
  const rules = predicates(define);
  const compiled = statements.map((spec, index) => statement(spec, index, rules.compile));
  if (new Set(compiled.map(item => item.id)).size !== compiled.length) usageError("statements 含重复的命题 ID。");
  return {
    techniques: rules.techniques,
    judge: (item: VerifyCase, texts: ReadonlyMap<string, VerifyText>) => { item.judgments = rules.evaluate(texts); },
    evaluate(cases: VerifyCase[]) {
      const definitions = [...rules.names.keys()].sort().map(name => {
        const predicate = rules.names.get(name)!;
        const result = { name, yes: 0, no: 0, unknown: 0 };
        for (const item of cases) {
          const value = predicate(item);
          if (value === null) result.unknown++;
          else if (value) result.yes++;
          else result.no++;
        }
        return result;
      });
      return { definitions, statements: correct(compiled.map(spec => evaluate(spec, cases)), correction) };
    },
  };
}
