#!/usr/bin/env node
// Migrate JSX native controls without reprinting or overwriting unrelated source.
// Default is a dry run. Use --write, optionally followed by paths relative to web/.
const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "..");
const web = path.join(root, "web");
const ts = require(path.join(web, "node_modules", "typescript"));
const write = process.argv.includes("--write");
const selected = process.argv.slice(2).filter((arg) => arg !== "--write");
const controls = {
  button: ["Button", "button"],
  input: ["Input", "input"],
  select: ["NativeSelect", "native-select"],
  textarea: ["Textarea", "textarea"],
};

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const absolute = path.join(dir, entry.name);
    if (entry.isDirectory()) return walk(absolute);
    return /\.(?:tsx|jsx)$/.test(entry.name) ? [absolute] : [];
  });
}

function transform(file) {
  const text = fs.readFileSync(file, "utf8");
  if (!/<(?:button|input|select|textarea)\b/.test(text)) return null;
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true,
    file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.JSX);
  if (source.parseDiagnostics.length) throw new Error(`Cannot parse ${file}`);
  const identifiers = new Set();
  const candidates = [];
  function visit(node) {
    if (ts.isIdentifier(node)) identifiers.add(node.text);
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      const tag = node.tagName.getText(source);
      if (Object.hasOwn(controls, tag)) {
        // A render={<button />} element is already owned by a Base UI primitive.
        let parent = node.parent;
        let isRenderElement = false;
        while (parent && !ts.isJsxElement(parent)) {
          if (ts.isJsxAttribute(parent) && parent.name.getText(source) === "render") {
            isRenderElement = true;
            break;
          }
          parent = parent.parent;
        }
        if (!isRenderElement) candidates.push({ node, tag });
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
  if (!candidates.length) return null;

  const aliases = {};
  for (const { tag } of candidates) {
    if (aliases[tag]) continue;
    const base = `Shadcn${controls[tag][0]}`;
    let alias = base;
    for (let suffix = 2; identifiers.has(alias); suffix++) alias = `${base}${suffix}`;
    identifiers.add(alias);
    aliases[tag] = alias;
  }
  const edits = [];
  for (const { node, tag } of candidates) {
    const alias = aliases[tag];
    edits.push({ start: node.tagName.getStart(source), end: node.tagName.end, text: alias });
    let props = " unstyled";
    // Unlike Base UI Button, an HTML button without a type submits its form.
    // Place the default before a spread so an explicit spread type still wins.
    if (tag === "button" && !node.attributes.properties.some(
      (prop) => ts.isJsxAttribute(prop) && prop.name.getText(source) === "type",
    )) props += ' type="submit"';
    edits.push({ start: node.tagName.end, end: node.tagName.end, text: props });
    if (ts.isJsxOpeningElement(node)) {
      const closing = node.parent.closingElement.tagName;
      edits.push({ start: closing.getStart(source), end: closing.end, text: alias });
    }
  }
  const eol = text.includes("\r\n") ? "\r\n" : "\n";
  const imports = Object.entries(aliases).map(([tag, alias]) =>
    `import { ${controls[tag][0]} as ${alias} } from "@/components/ui/${controls[tag][1]}";`,
  ).join(eol) + eol;
  // Keep a leading React/Next directive as the first statement.
  let position = text.charCodeAt(0) === 0xfeff ? 1 : 0;
  let prefix = "";
  const marker = /^\/\/ ── vendored-body-begin ──\r?\n/m.exec(text);
  if (marker) {
    // Keep provenance headers first; register this import as a reversible normalization.
    position = marker.index + marker[0].length;
  } else {
    for (const statement of source.statements) {
      if (!ts.isExpressionStatement(statement) || !ts.isStringLiteral(statement.expression)) break;
      position = statement.end;
      prefix = eol;
    }
  }
  edits.push({ start: position, end: position, text: prefix + imports });
  edits.sort((a, b) => b.start - a.start || b.end - a.end);
  let result = text;
  for (const edit of edits) result = result.slice(0, edit.start) + edit.text + result.slice(edit.end);
  const parsed = ts.createSourceFile(file, result, ts.ScriptTarget.Latest, true,
    file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.JSX);
  if (parsed.parseDiagnostics.length) throw new Error(`Migration output is invalid: ${file}`);
  return { file, original: text, result, counts: candidates.reduce((acc, { tag }) => {
    acc[tag] = (acc[tag] || 0) + 1;
    return acc;
  }, {}) };
}

const files = (selected.length ? selected.map((file) => path.resolve(web, file)) : walk(path.join(web, "src")))
  .filter((file) => !file.startsWith(path.join(web, "src", "components", "ui") + path.sep));
const changes = files.map(transform).filter(Boolean);
const totals = {};
for (const change of changes) for (const [tag, count] of Object.entries(change.counts)) totals[tag] = (totals[tag] || 0) + count;
if (write) {
  // Verify every file can be opened before touching any, and update each file in place.
  for (const { file } of changes) fs.closeSync(fs.openSync(file, "r+"));
  for (const { file, original, result } of changes) {
    const handle = fs.openSync(file, "r+");
    try {
      const bytes = Buffer.from(result);
      fs.writeFileSync(handle, bytes);
      fs.ftruncateSync(handle, bytes.length);
    } catch (error) {
      const bytes = Buffer.from(original);
      fs.writeSync(handle, bytes, 0, bytes.length, 0);
      fs.ftruncateSync(handle, bytes.length);
      throw error;
    } finally { fs.closeSync(handle); }
  }
}
console.log(JSON.stringify({ mode: write ? "written" : "dry-run", files: changes.length, totals }, null, 2));
