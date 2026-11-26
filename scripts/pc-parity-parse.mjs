// AST extraction only. Never import, evaluate or execute a PC product module.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const repo = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const parserArg = process.argv.indexOf('--parser');
let parser;
try {
  parser = require(parserArg >= 0 ? process.argv[parserArg + 1] : path.join(repo, 'web/node_modules/@babel/parser'));
} catch (error) {
  process.stderr.write(`PC inventory requires Node and locked @babel/parser: run npm --prefix web ci in the new repository. ${error.message}\n`);
  process.exit(2);
}
const request = JSON.parse(fs.readFileSync(0, 'utf8'));
const interesting = /tab|menu|nav|route|option|param|spec|default|seed|setting|restore|registry|manifest|field|schema|preset|school|method/i;
const parameterKeys = ['default', 'defaultValue', 'def', 'options', 'min', 'max', 'step', 'range', 'check', 'valueType', 'seed', 'send', 'enabledWhen'];

function extract(file, text) {
  const rows = new Map();
  const imports = [];
  const errors = [];
  const snippet = n => text.slice(n.start, n.end);
  const location = n => ({line:n.loc?.start.line || 1, column:n.loc?.start.column || 0, endLine:n.loc?.end.line || 1});
  const name = n => n?.name ?? n?.value ?? (n ? snippet(n) : 'unknown');
  const properties = n => n.type === 'ObjectExpression' ? n.properties.filter(p => p.type === 'ObjectProperty') : [];
  function literal(n) {
    if (!n) return {expression:'<missing>', dynamic:true};
    if (['StringLiteral', 'NumericLiteral', 'BooleanLiteral', 'NullLiteral'].includes(n.type)) return n.value ?? null;
    if (n.type === 'UnaryExpression' && n.operator === '-' && n.argument.type === 'NumericLiteral') return -n.argument.value;
    if (n.type === 'TemplateLiteral' && !n.expressions.length) return n.quasis[0].value.cooked;
    if (n.type === 'ArrayExpression') return n.elements.map(literal);
    if (n.type === 'ObjectExpression' && n.properties.every(p => p.type === 'ObjectProperty' && !p.computed)) {
      return Object.fromEntries(n.properties.map(p => [name(p.key), literal(p.value)]));
    }
    return {expression:snippet(n), dynamic:true};
  }
  function shallow(n) {
    if (n.type !== 'ObjectExpression') return n.type === 'ArrayExpression' ? {length:n.elements.length} : literal(n);
    return Object.fromEntries(properties(n).map(p => [name(p.key),
      p.value.type === 'ArrayExpression' || p.value.type === 'ObjectExpression'
        ? {container:p.value.type, expression:snippet(p.key)} : literal(p.value)]));
  }
  function add(n, kind, symbol, astPath, parentKey=null, value=shallow(n), expression=null) {
    const key = `${kind}:${n.start}:${n.end}`;
    if (!rows.has(key)) rows.set(key, {key,kind,symbol,astPath,parentKey,value,
      expression:expression ?? snippet(n), ...location(n)});
    return key;
  }
  function collect(n, symbol, astPath, parentKey=null, role='registry') {
    if (!n) return;
    if (n.type === 'ArrayExpression') {
      const key = add(n, role, symbol, astPath, parentKey, {length:n.elements.length}, symbol);
      n.elements.forEach((e, i) => collect(e, `${symbol}[${i}]`, `${astPath}[${i}]`, key, role));
    } else if (n.type === 'ObjectExpression') {
      const props = properties(n);
      const keys = props.map(p => name(p.key));
      const isParameter = keys.some(k => parameterKeys.includes(k));
      const kind = isParameter ? 'parameter' : role;
      const values = shallow(n);
      if (isParameter) for (const p of props.filter(p => parameterKeys.includes(name(p.key)))) values[name(p.key)] = literal(p.value);
      const key = add(n, kind, symbol, astPath, parentKey, values, symbol);
      for (const p of n.properties) {
        if (p.type !== 'ObjectProperty' || p.computed) {
          add(p, 'dynamic', symbol, `${astPath}.spread[${n.properties.indexOf(p)}]`, key, literal(p));
          continue;
        }
        const childSymbol = `${symbol}.${name(p.key)}`;
        const childPath = `${astPath}.${name(p.key)}`;
        if (p.value.type === 'ObjectExpression' || p.value.type === 'ArrayExpression') collect(p.value, childSymbol, childPath, key, role);
        else if (literal(p.value)?.dynamic) add(p.value, 'dynamic', childSymbol, childPath, key, literal(p.value));
        else if (role === 'restore' || ['fields', 'exempt'].includes(name(p.key))) add(p.value, 'registry-value', childSymbol, childPath, key);
      }
    } else if (['StringLiteral', 'NumericLiteral', 'BooleanLiteral', 'NullLiteral'].includes(n.type)) {
      add(n, 'registry-value', symbol, astPath, parentKey);
    } else {
      add(n, 'dynamic', symbol, astPath, parentKey, literal(n));
    }
  }
  function importRow(n, source, kind, symbol) {
    const value = literal(source);
    imports.push({kind,symbol,specifier:typeof value === 'string' ? value : null,
      expression:source ? snippet(source) : '<missing>',...location(source || n)});
    if (typeof value !== 'string') add(source || n, 'dynamic', symbol, `import[${imports.length - 1}]`, null, value);
  }
  function walk(n, astPath='program', symbol='module', registryParent=null) {
    if (!n || typeof n !== 'object') return;
    if (n.type === 'ImportDeclaration' || ((n.type === 'ExportNamedDeclaration' || n.type === 'ExportAllDeclaration') && n.source)) {
      importRow(n, n.source, n.type === 'ImportDeclaration' ? 'import' : 'reexport', n.specifiers?.map(s => name(s.local || s.exported)).join(',') || 'side-effect');
    }
    if (n.type === 'CallExpression' && (n.callee.type === 'Import' || (n.callee.type === 'Identifier' && n.callee.name === 'require'))) {
      importRow(n, n.arguments[0], n.callee.type === 'Import' ? 'dynamic-import' : 'require', symbol);
    }
    if (n.type === 'VariableDeclarator' && n.init) {
      symbol = name(n.id);
      if (interesting.test(symbol)) collect(n.init, symbol, `symbol:${symbol}@${astPath}`, null, /restore/i.test(symbol) ? 'restore' : 'registry');
      if (n.init.type === 'CallExpression' && /lazyPreloadable/.test(snippet(n.init.callee))) {
        add(n.init, 'lazy-root', symbol, `symbol:${symbol}@${astPath}`, null,
          {...(n.init.arguments[1] ? literal(n.init.arguments[1]) : {}), factory:snippet(n.init.arguments[0])}, symbol);
      }
    }
    if (n.type === 'CallExpression' && /definePageSettings/.test(snippet(n.callee))) {
      n.arguments.forEach((a,i) => collect(a, symbol, `symbol:${symbol}@${astPath}.settings[${i}]`, null, 'parameter'));
    }
    if (n.type === 'AssignmentExpression' && /(?:state|fields|settings|defaults)$/.test(snippet(n.left))) {
      collect(n.right, snippet(n.left), `${astPath}.assigned`, null, 'parameter');
    }
    if (n.type === 'ObjectExpression') {
      const keys = properties(n).map(p => name(p.key));
      if ((keys.includes('key') && keys.some(k => ['label','tab','default','parse','options'].includes(k)))
          || keys.includes('def') || (keys.includes('label') && keys.includes('value'))
          || keys.includes('page') && keys.includes('fields')) collect(n, symbol, astPath, registryParent, keys.includes('parse') ? 'restore' : 'registry');
    }
    if (n.type === 'JSXElement') {
      const tag = snippet(n.openingElement.name);
      if (/TabPane$|(?:^|\.)(?:Tabs|Option|Select|Menu|Item|Route|Radio|Switch|InputNumber|Button)$/.test(tag)) {
        const attrs = {};
        for (const [ordinal,a] of n.openingElement.attributes.entries()) {
          if (a.type === 'JSXAttribute') attrs[name(a.name)] = a.value?.type === 'JSXExpressionContainer' ? literal(a.value.expression) : a.value ? literal(a.value) : true;
          else attrs[`spread[${ordinal}]`] = literal(a.argument);
        }
        attrs.text = n.children.filter(c => c.type === 'JSXText').map(c => c.value.trim()).filter(Boolean).join(' ');
        const key = add(n.openingElement, /TabPane|Route|Menu/.test(tag) ? 'navigation' : 'control', `${symbol}:${tag}`, astPath, registryParent, attrs);
        for (const [ordinal,a] of n.openingElement.attributes.entries()) {
          const v = a.type === 'JSXSpreadAttribute' ? a.argument : a.value?.type === 'JSXExpressionContainer' ? a.value.expression : null;
          const attribute = a.type === 'JSXSpreadAttribute' ? `spread[${ordinal}]` : name(a.name);
          if (v && literal(v)?.dynamic) add(v, 'dynamic', `${symbol}:${tag}.${attribute}`, `${astPath}.attr:${attribute}`, key, literal(v));
        }
        registryParent = key;
      }
    }
    if (['FunctionDeclaration','ClassMethod','ObjectMethod'].includes(n.type)) {
      const functionName = name(n.id || n.key);
      if (/render|restore|save|seed|capture|normaliz|applyRecord/i.test(functionName)) {
        add(n, 'behavior', `${symbol}.${functionName}`, astPath, null, {function:functionName}, functionName);
      }
    }
    for (const [k, v] of Object.entries(n)) {
      if (['loc','start','end','comments','tokens','errors','extra'].includes(k)) continue;
      if (Array.isArray(v)) v.forEach((c,i) => { if (c?.type) walk(c, `${astPath}.${k}[${i}]`, symbol, registryParent); });
      else if (v?.type) walk(v, `${astPath}.${k}`, symbol, registryParent);
    }
  }
  try {
    let ast;
    if (file.endsWith('.json')) {
      JSON.parse(text); // Validate data; no product code execution.
      ast = parser.parseExpression(text, {plugins:['jsx']});
      if (interesting.test(path.basename(file))) collect(ast, path.basename(file), 'json');
    } else {
      ast = parser.parse(text, {sourceType:'unambiguous', errorRecovery:true,
        plugins:['jsx','decorators-legacy', ...( /\.[cm]?tsx?$/.test(file) ? ['typescript'] : [])]});
      for (const e of ast.errors || []) errors.push({message:e.message,line:e.loc?.line || 1,column:e.loc?.column || 0});
      walk(ast);
    }
  } catch (error) {
    errors.push({message:error.message,line:error.loc?.line || 1,column:error.loc?.column || 0});
  }
  return {file,rows:[...rows.values()],imports,errors};
}

const results = (request.files || []).map(file => extract(file, fs.readFileSync(path.join(request.root, file), 'utf8')));
process.stdout.write(JSON.stringify({parser:{name:'@babel/parser',version:require(path.join(repo,'web/node_modules/@babel/parser/package.json')).version},files:results}));
