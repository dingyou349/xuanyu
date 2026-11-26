#!/usr/bin/env node
/**
 * Compare the maintained cloud schema baseline with the SQL migrations offline.
 * The baseline was frozen from the former service before its retirement. Keep it
 * in sync with intentional schema changes and review changes independently.
 * --json and --emit-expected are read-only; --write-report explicitly writes an
 * optional .artifacts report. --baseline accepts an alternate baseline file.
 */
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import process from 'node:process';

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(SCRIPT_DIR, '..', '..');
const MIGRATIONS_DIR = join(ROOT, 'backend', 'cloud-node', 'migrations');
const ARTIFACT_PATH = join(ROOT, '.artifacts', 'schema-parity.json');
const BASELINE_PATH = join(MIGRATIONS_DIR, 'schema-baseline.json');

// 设计稿 §4.7 明确要求的查询索引（不在实体注解里，故只能作 warning 级提示）
const SPEC_EXTRA_INDEXES = {
  'sessions(user_id)': 'AccountService 吊销/刷新按 user_id 找会话',
  'saved_charts(user_id,updated_at)': '列表页按用户倒序取图表（SQL 里带 DESC）',
  'purchase_orders(user_id,created_at)': '订单列表倒序（SQL 里带 DESC）',
  'purchase_orders(status)': '对账扫描待支付/退款单',
  'entitlements(user_id)': '权益查询按用户',
  'ai_jobs(status,created_at)': 'AI worker 取队首任务',
};

const MODE = process.argv.includes('--emit-expected')
  ? 'expected'
  : process.argv.includes('--json')
    ? 'json'
    : 'check';

function rel(p) {
  return relative(ROOT, p).split('\\').join('/');
}

function camelToSnake(name) {
  return name.replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1_$2').toLowerCase();
}

function lineStartsOf(text) {
  const starts = [0];
  for (let i = 0; i < text.length; i += 1) if (text.charCodeAt(i) === 10) starts.push(i + 1);
  return starts;
}

function lineAt(starts, offset) {
  let lo = 0;
  let hi = starts.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (starts[mid] <= offset) lo = mid;
    else hi = mid - 1;
  }
  return lo + 1;
}

function skipString(text, quoteIndex) {
  for (let j = quoteIndex + 1; j < text.length; j += 1) {
    if (text[j] === '\\') {
      j += 1;
      continue;
    }
    if (text[j] === '"') return j;
  }
  return text.length - 1;
}

function extractParens(text, openIndex) {
  let depth = 0;
  for (let i = openIndex; i < text.length; i += 1) {
    const ch = text[i];
    if (ch === '"') {
      i = skipString(text, i);
      continue;
    }
    if (ch === '(') depth += 1;
    else if (ch === ')') {
      depth -= 1;
      if (depth === 0) return { body: text.slice(openIndex + 1, i), start: openIndex + 1, end: i };
    }
  }
  throw new Error('unbalanced parens starting at offset ' + openIndex);
}

// ---------- SQL 侧 ----------

function normalizeSqlType(raw) {
  let t = String(raw).toLowerCase().replace(/\s+/g, ' ').trim();
  t = t.replace(/\bcharacter varying\s*\(/g, 'varchar(');
  t = t.replace(/\bvarchar\s*\(/g, 'varchar(');
  t = t.replace(/\btimestamp\s*\((\d+)\)\s+without\s+time\s+zone\b/g, 'timestamp($1)');
  t = t.replace(/\btimestamp\s*\((\d+)\)\s+with\s+time\s+zone\b/g, 'timestamptz($1)');
  t = t.replace(/\btimestamptz\s*\((\d+)\)/g, 'timestamptz($1)');
  t = t.replace(/\btimestamp\s+with\s+time\s+zone\b/g, 'timestamptz(6)');
  t = t.replace(/\btimestamp\s+without\s+time\s+zone\b/g, 'timestamp');
  t = t.replace(/\bint4\b|\binteger\b|\bint\b/g, 'integer');
  t = t.replace(/\bint8\b|\bbigint\b/g, 'bigint');
  t = t.replace(/\bbool\b|\bboolean\b/g, 'boolean');
  t = t.replace(/\bfloat8\b|\bdouble precision\b/g, 'double precision');
  return t;
}

function stripComments(sql) {
  return sql.replace(/--[^\n]*/g, '');
}

function splitTopLevel(body) {
  const items = [];
  let depth = 0;
  let current = '';
  for (const ch of body) {
    if (ch === '(') depth += 1;
    if (ch === ')') depth -= 1;
    if (ch === ',' && depth === 0) {
      items.push(current);
      current = '';
      continue;
    }
    current += ch;
  }
  if (current.trim()) items.push(current);
  return items.map((s) => s.trim()).filter(Boolean);
}

function unquoteColumns(list) {
  return list
    .split(',')
    .map((s) => s.trim().replace(/^"|"$/g, ''))
    .filter(Boolean)
    .map((s) => camelToSnake(s));
}

function parseColumnItem(item) {
  const upper = item.replace(/\s+/g, ' ');
  const constraint = /^CONSTRAINT\s+(\S+)\s+(PRIMARY\s+KEY|UNIQUE|CHECK|FOREIGN\s+KEY)\b/i.exec(upper)
    || /^(PRIMARY\s+KEY|UNIQUE|CHECK|FOREIGN\s+KEY)\b/i.exec(upper);
  if (constraint) {
    const name = constraint.length === 3 ? constraint[1] : null;
    const kind = (constraint.length === 3 ? constraint[2] : constraint[1]).toUpperCase().replace(/\s+/g, ' ');
    const colsMatch = /\(([^)]*)\)/.exec(upper);
    return {
      kind: kind === 'PRIMARY KEY' ? 'primaryKey' : kind === 'UNIQUE' ? 'unique' : 'other',
      name,
      columns: colsMatch ? unquoteColumns(colsMatch[1]) : [],
    };
  }
  const tokens = upper.split(' ');
  const name = tokens[0].replace(/^"|"$/g, '');
  let i = 1;
  const typeTokens = [];
  const stops = /^(not|null|default|unique|primary|references|check|generated|collate)$/i;
  for (; i < tokens.length; i += 1) {
    if (stops.test(tokens[i])) break;
    typeTokens.push(tokens[i]);
  }
  const rest = tokens.slice(i).join(' ');
  const primaryKey = /primary\s+key/i.test(rest);
  const nullable = primaryKey ? false : !/not\s+null/i.test(rest);
  const unique = /(^|\s)unique(\s|$)/i.test(rest) || /(^|\s)unique\(/i.test(rest);
  return {
    kind: 'column',
    name,
    type: normalizeSqlType(typeTokens.join(' ')),
    nullable,
    primaryKey,
    unique,
  };
}

function parseMigrations() {
  const files = readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith('.sql'))
    .sort();
  if (files.length === 0) throw new Error('migrations 目录没有 .sql 文件: ' + rel(MIGRATIONS_DIR));
  const tables = Object.create(null);
  const sources = [];
  const warnings = [];
  const statements = [];

  for (const file of files) {
    const path = join(MIGRATIONS_DIR, file);
    const raw = readFileSync(path, 'utf8');
    const starts = lineStartsOf(raw);
    const relPath = rel(path);
    sources.push(relPath);
    const upMatch = /^--\s*Up Migration\s*$([\s\S]*?)^--\s*Down Migration\s*$/m.exec(raw);
    if (!upMatch) throw new Error(relPath + ' 缺少 "-- Up Migration" / "-- Down Migration" 分段');
    const upRaw = upMatch[1];
    const upStart = upMatch.index + upMatch[0].indexOf(upMatch[1]);
    const upClean = stripComments(upRaw);

    for (const piece of upClean.split(';')) {
      const stmt = piece.trim();
      if (!stmt) continue;
      const offset = upStart + Math.max(0, upRaw.indexOf(stmt.slice(0, Math.min(stmt.length, 60))));
      const line = lineAt(starts, offset);
      statements.push({ file: relPath, line, head: stmt.split('\n')[0].trim().slice(0, 80) });

      const createTable = /^CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?"?([a-z_][\w]*)"?\s*\(/i.exec(stmt);
      if (createTable) {
        const tableName = createTable[1];
        if (tables[tableName]) throw new Error('重复 CREATE TABLE: ' + tableName + '（' + relPath + '）');
        const openIndex = stmt.indexOf('(', createTable[0].length - 1);
        const parens = extractParens(stmt, openIndex);
        const columns = Object.create(null);
        const uniques = [];
        for (const item of splitTopLevel(parens.body)) {
          const parsed = parseColumnItem(item);
          if (parsed.kind === 'column') {
            if (columns[parsed.name]) throw new Error('重复列: ' + tableName + '.' + parsed.name);
            columns[parsed.name] = { type: parsed.type, nullable: parsed.nullable, primaryKey: parsed.primaryKey };
            if (parsed.unique) uniques.push({ name: null, columns: [parsed.name] });
          } else if (parsed.kind === 'unique') {
            uniques.push({ name: parsed.name, columns: parsed.columns });
          } else if (parsed.kind === 'primaryKey') {
            for (const col of parsed.columns) {
              if (!columns[col]) throw new Error(tableName + ' 主键列不存在: ' + col);
              columns[col].primaryKey = true;
              columns[col].nullable = false;
            }
          }
        }
        tables[tableName] = { source: relPath + ':' + line, columns, uniques, indexes: [] };
        continue;
      }

      const createIndex = /^CREATE\s+(UNIQUE\s+)?INDEX\s+(?:IF\s+NOT\s+EXISTS\s+)?"?([a-z_][\w]*)"?\s+ON\s+"?([a-z_][\w]*)"?\s*(?:USING\s+\w+\s*)?\(([^)]*)\)/i.exec(stmt);
      if (createIndex) {
        const tableName = createIndex[3];
        if (!tables[tableName]) {
          warnings.push({ code: 'INDEX_TABLE_UNKNOWN', detail: tableName + ' 在此迁移之前未创建（' + relPath + ':' + line + '）' });
          continue;
        }
        tables[tableName].indexes.push({
          name: createIndex[2],
          unique: Boolean(createIndex[1]),
          columns: createIndex[4].split(',').map((s) => s.trim().replace(/\s+(asc|desc)$/i, '')).map(camelToSnake),
        });
        continue;
      }

      const alter = /^ALTER\s+TABLE\s+"?([a-z_][\w]*)"?\s+ADD\s+(?:CONSTRAINT\s+"?([a-z_][\w]*)"?\s+)?UNIQUE\s*\(([^)]*)\)/i.exec(stmt);
      if (alter) {
        const tableName = alter[1];
        if (tables[tableName]) {
          tables[tableName].uniques.push({ name: alter[2] || null, columns: unquoteColumns(alter[3]) });
        } else {
          warnings.push({ code: 'ALTER_TABLE_UNKNOWN', detail: tableName + '（' + relPath + ':' + line + '）' });
        }
        continue;
      }

      if (/^DROP\s+/i.test(stmt) || /^ALTER\s+TABLE/i.test(stmt)) continue;
      warnings.push({ code: 'UNPARSED_STATEMENT', detail: relPath + ':' + line + ' ' + stmt.split('\n')[0].slice(0, 60) });
    }
  }
  return { tables, sources, warnings, statements };
}

// ---------- 对拍 ----------

function canonicalUnique(unique) {
  return unique.columns.join(',');
}

function compare(expected, actual) {
  const errors = [];
  const warnings = [];
  const expTables = Object.keys(expected.tables).sort();
  const actTables = Object.keys(actual.tables).sort();

  for (const t of expTables) {
    if (!actual.tables[t]) {
      errors.push({
        code: 'TABLE_MISSING',
        table: t,
        detail: '迁移里没有这张表；期望来自 ' + expected.tables[t].source,
      });
    }
  }
  for (const t of actTables) {
    if (!expected.tables[t]) {
      errors.push({
        code: 'TABLE_UNEXPECTED',
        table: t,
        detail: '基线里没有这张表；迁移 ' + actual.tables[t].source,
      });
    }
  }

  for (const t of expTables) {
    if (!actual.tables[t]) continue;
    const exp = expected.tables[t];
    const act = actual.tables[t];
    const expCols = Object.keys(exp.columns).sort();
    const actCols = Object.keys(act.columns).sort();

    for (const c of expCols) {
      if (!act.columns[c]) {
        errors.push({
          code: 'COLUMN_MISSING',
          table: t,
          column: c,
          detail: '迁移缺少列 ' + t + '.' + c + '（' + exp.columns[c].type + (exp.columns[c].nullable ? '' : ' NOT NULL') + '），期望来自 ' + exp.columns[c].evidence,
        });
      }
    }
    for (const c of actCols) {
      if (!exp.columns[c]) {
        errors.push({
          code: 'COLUMN_UNEXPECTED',
          table: t,
          column: c,
          detail: '迁移多出列 ' + t + '.' + c + '（' + act.columns[c].type + '），实体 ' + exp.source + ' 没有该字段',
        });
      }
    }
    for (const c of expCols) {
      if (!act.columns[c]) continue;
      const e = exp.columns[c];
      const a = act.columns[c];
      if (e.type !== a.type) {
        errors.push({
          code: 'TYPE_MISMATCH',
          table: t,
          column: c,
          detail: t + '.' + c + '：基线 ' + e.type + '（' + e.evidence + '）vs SQL ' + a.type,
          expected: e.type,
          actual: a.type,
        });
      }
      if (e.nullable !== a.nullable) {
        errors.push({
          code: 'NULLABILITY_MISMATCH',
          table: t,
          column: c,
          detail: t + '.' + c + '：基线 ' + (e.nullable ? 'NULL' : 'NOT NULL') + '（' + e.evidence + '）vs SQL ' + (a.nullable ? 'NULL' : 'NOT NULL'),
        });
      }
    }

    const expPk = expCols.filter((c) => exp.columns[c].primaryKey).sort();
    const actPk = actCols.filter((c) => act.columns[c].primaryKey).sort();
    if (expPk.join(',') !== actPk.join(',')) {
      errors.push({
        code: 'PRIMARY_KEY_MISMATCH',
        table: t,
        detail: t + ' 主键：基线 [' + expPk.join(', ') + '] vs SQL [' + actPk.join(', ') + ']',
      });
    }

    const expU = new Map();
    for (const u of exp.uniques) expU.set(canonicalUnique(u), u);
    const actU = new Map();
    for (const u of act.uniques) actU.set(canonicalUnique(u), u);
    for (const [key, u] of expU) {
      if (!actU.has(key)) {
        errors.push({
          code: 'UNIQUE_MISSING',
          table: t,
          detail: t + ' 缺少唯一约束 (' + key + ')，期望来自 ' + u.evidence,
        });
      } else {
        const a = actU.get(key);
        if (u.name && a.name && u.name !== a.name) {
          warnings.push({
            code: 'UNIQUE_NAME_DIFF',
            table: t,
            detail: t + ' 唯一约束名：基线 ' + u.name + ' vs SQL ' + a.name,
          });
        }
      }
    }
    for (const key of actU.keys()) {
      if (!expU.has(key)) {
        errors.push({
          code: 'UNIQUE_UNEXPECTED',
          table: t,
          detail: t + ' 多出唯一约束 (' + key + ')：可能改变写入约束（' + act.source + '）',
        });
      }
    }

    const actIdx = new Map();
    for (const idx of act.indexes) actIdx.set(idx.columns.join(','), idx);
    for (const idx of exp.indexes) {
      const key = idx.columns.join(',');
      if (!actIdx.has(key)) {
        errors.push({
          code: 'INDEX_MISSING',
          table: t,
          detail: t + ' 缺基线索引 ' + idx.name + ' (' + key + ')，期望来自 ' + idx.evidence,
        });
      }
    }
    const expIdxKeys = new Set(exp.indexes.map((idx) => idx.columns.join(',')));
    for (const [key, idx] of actIdx) {
      if (expIdxKeys.has(key)) continue;
      const specKey = t + '(' + idx.columns.join(',') + ')';
      warnings.push({
        code: 'INDEX_EXTRA',
        table: t,
        detail: t + ' 额外索引 ' + idx.name + ' (' + key + ')：' + (SPEC_EXTRA_INDEXES[specKey] || '未在 spec §4.7 列出，需确认'),
      });
    }
  }

  return { errors, warnings };
}

function summarize(model) {
  const tables = Object.keys(model.tables).length;
  let columns = 0;
  let uniques = 0;
  let indexes = 0;
  for (const t of Object.values(model.tables)) {
    columns += Object.keys(t.columns).length;
    uniques += t.uniques.length;
    indexes += t.indexes.length;
  }
  return { tables, columns, uniques, indexes };
}

function main() {
  const baselineFlag = process.argv.indexOf('--baseline');
  if (baselineFlag !== -1 && (!process.argv[baselineFlag + 1] || process.argv[baselineFlag + 1].startsWith('--'))) {
    throw new Error('--baseline requires a path');
  }
  const baselinePath = baselineFlag === -1 ? BASELINE_PATH : resolve(process.cwd(), process.argv[baselineFlag + 1]);
  const expected = JSON.parse(readFileSync(baselinePath, 'utf8'));
  if (!expected || !expected.tables || !Array.isArray(expected.sources)) throw new Error('invalid schema baseline');
  const actual = parseMigrations();
  const result = compare(expected, actual);
  const ok = result.errors.length === 0;
  const report = {
    generatedAt: new Date().toISOString(),
    ok,
    source: {
      expected: expected.sources,
      actual: actual.sources,
      migrations: actual.statements,
      extraIndexesSpec: SPEC_EXTRA_INDEXES,
    },
    summary: {
      expected: summarize(expected),
      actual: summarize({ tables: actual.tables }),
      errors: result.errors.length,
      warnings: result.warnings.length,
    },
    expected: expected.tables,
    actual: {
      tables: Object.fromEntries(
        Object.entries(actual.tables).map(([name, t]) => [
          name,
          {
            source: t.source,
            columns: t.columns,
            uniques: t.uniques,
            indexes: t.indexes,
          },
        ]),
      ),
    },
    errors: result.errors,
    warnings: [...actual.warnings, ...result.warnings],
  };

  if (MODE === 'expected') {
    process.stdout.write(JSON.stringify({ tables: expected.tables, sources: expected.sources }, null, 2) + '\n');
    return;
  }

  if (process.argv.includes('--write-report')) {
    mkdirSync(dirname(ARTIFACT_PATH), { recursive: true });
    writeFileSync(ARTIFACT_PATH, JSON.stringify(report, null, 2) + '\n', 'utf8');
  }

  if (MODE === 'json') {
    process.stdout.write(JSON.stringify(report, null, 2) + '\n');
  } else {
    const s = report.summary;
    console.log('schema-parity: 基线 ' + s.expected.tables + ' 表 / ' + s.expected.columns + ' 列 / '
      + s.expected.uniques + ' 唯一约束 / ' + s.expected.indexes + ' 实体索引');
    console.log('schema-parity: 迁移 ' + s.actual.tables + ' 表 / ' + s.actual.columns + ' 列 / '
      + s.actual.uniques + ' 唯一约束 / ' + s.actual.indexes + ' 索引');
    console.log('schema-parity: 源文件 ' + expected.sources.concat(actual.sources).join(', '));
    if (report.warnings.length > 0) {
      console.log('schema-parity: warning ' + report.warnings.length + ' 条');
      for (const w of report.warnings) console.log('  [warn] ' + w.code + ' ' + (w.detail || w.table));
    }
    if (ok) {
      console.log('schema-parity: OK（错误 0 条）' + (process.argv.includes('--write-report') ? '，报告写入 ' + rel(ARTIFACT_PATH) : ''));
    } else {
      console.error('schema-parity: FAILED（错误 ' + report.errors.length + ' 条）');
      for (const e of report.errors) console.error('  [error] ' + e.code + ' ' + e.detail);
      process.exitCode = 1;
    }
  }
  if (!ok) process.exitCode = 1;
}

main();
