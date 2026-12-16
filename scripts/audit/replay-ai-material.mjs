/** Start pinned isolated services and run this replay with python -B scripts/audit/reference-ai-material.py --help. */
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { Buffer } from 'node:buffer';
import { fileURLToPath } from 'node:url';
const requireWeb = createRequire(fileURLToPath(new URL('../../web/package.json', import.meta.url)));
const { Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell } = requireWeb('docx');
import { parseArgs } from 'node:util';
import { createReferenceClient } from './lib/reference-client.mjs';

const { values } = parseArgs({ options: {
  source: { type: 'string' }, reference: { type: 'string' }, candidate: { type: 'string' },
} });
const endpoint = '/aianalysis/materials/extract';
function localOrigin(value) {
  const u = new URL(value);
  assert.equal(u.protocol, 'http:');
  assert.equal(u.hostname, '127.0.0.1');
  assert.ok(u.port && !u.username && !u.password && u.href === u.origin + '/');
  return u.origin;
}
const source = await createReferenceClient(values.source, localOrigin(values.reference));
const candidate = localOrigin(values.candidate);
const token = process.env.XUANYU_HEADLESS_TOKEN;
assert.ok(token, 'Set XUANYU_HEADLESS_TOKEN for the local candidate');
async function post(params, key) {
  const headers = { 'Content-Type': 'application/json' };
  if (key) headers.Authorization = 'Bearer ' + key;
  const r = await fetch(candidate + endpoint, {
    method: 'POST', headers, body: JSON.stringify(params), redirect: 'error', signal: AbortSignal.timeout(20000),
  });
  return { status: r.status, data: await r.json() };
}

function paragraph(text) {
  return new Paragraph({ children: [new TextRun(text)] });
}
function row(cells) {
  return new TableRow({ children: cells.map(children => new TableCell({ children })) });
}
async function docx(name, children) {
  const document = new Document({ creator: 'Synthetic QA', lastModifiedBy: 'Synthetic QA', sections: [{ children }] });
  const bytes = await Packer.toBuffer(document);
  return { fileName: name + '.docx', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    base64Data: bytes.toString('base64') };
}
const docxCases = [
  ['docx-single', [paragraph('DOCX 测试正文')], 'DOCX 测试正文', 1],
  ['docx-structured', [
    paragraph('甲 & A'), new Paragraph({ children: [new TextRun('乙'), new TextRun({ text: 'B', break: 1 })] }),
    new Table({ rows: [row([[paragraph('左')], [paragraph('右')]])] }), paragraph('尾段'),
  ], '甲 & A\n乙\nB\n左\t右\n\n尾段', 3],
  ['docx-empty-paragraph', [paragraph('前'), paragraph(''), paragraph('后')], '前\n\n后', 3],
  ['docx-two-rows', [new Table({ rows: [
    row([[paragraph('左一'), paragraph('左二')], [paragraph('右')]]),
    row([[paragraph('三')], [paragraph('四')]]),
  ] })], '左一\t左二\t右\n三\t四', 0],
];

const corpus = [
  ['utf8', { fileName: ' UTF8.TXT ', mimeType: ' text/plain ', base64Data: '5Lit5paH' }],
  ['gbk', { fileName: 'fixture.txt', mimeType: 'text/plain', base64Data: '1tDOxA==' }],
  ['broken', { mimeType: 'text/plain', base64Data: 'Qf/DQg==' }],
  ['surrogate', { mimeType: 'text/plain', base64Data: '7aCA' }],
  ['surrogate-truncated', { mimeType: 'text/plain', base64Data: '7aA=' }],
  ['bom', { fileName: 'fixture.md', base64Data: '77u/5Lit5paH' }],
  ['embedded-nul', { fileName: 'fixture.txt', base64Data: 'QQBC' }],
  ['java-trim', { fileName: 'notes', mimeType: 'text/plain', base64Data: 'AB9BIGIgDQ==' }],
  ['unpadded', { fileName: 'T.MD', base64Data: 'QQ' }],
  ['padded', { fileName: 'T.MD', base64Data: 'QQ==' }],
  ['unused-bits', { base64Data: 'Qh==' }],
  ['upper-mime', { fileName: 'plain.txt', mimeType: 'application/PDF', base64Data: 'QQBC' }],
  ['missing', {}], ['empty', { base64Data: ' ' }], ['bad-character', { base64Data: '@@' }],
  ['bad-padding', { base64Data: 'QQ===' }], ['short-padding', { base64Data: 'QQ=' }],
  ['one-byte', { base64Data: 'Q' }], ['space', { base64Data: 'Q Q=' }],
  ['unknown-doc', { fileName: 'fixture.doc', mimeType: 'application/msword', base64Data: 'QQBC' }],
  ['unknown-docx', { fileName: 'fixture.docx', base64Data: 'QQBC' }],
  ['unknown-pdf', { fileName: 'fixture.pdf', base64Data: 'QQBC' }],
  ['pdf-by-mime', { fileName: 'fixture.txt', mimeType: 'application/pdf', base64Data: 'QQBC' }],
];

function fixture(id, path, mimeType) {
  return [id, { fileName: id, mimeType,
    base64Data: readFileSync(new URL(path, import.meta.url)).toString('base64') }];
}
corpus.push(fixture('sample.pdf', '../../web/tests/fixtures/ai-material-test.pdf', 'application/pdf'));
corpus.push(fixture('sample.doc', '../../rust/xuanyu-service/test-data/ai-material-synthetic.doc', 'application/msword'));
const [, pdfWithoutMime] = fixture('sample.pdf', '../../web/tests/fixtures/ai-material-test.pdf');
const [, docWithoutMime] = fixture('sample.doc', '../../rust/xuanyu-service/test-data/ai-material-synthetic.doc');
corpus.push(['pdf-detected-mime', pdfWithoutMime], ['doc-detected-mime', docWithoutMime]);

function pageCapPdf() {
  function stream(text) {
    const contents = `BT /F1 12 Tf 15 35 Td (${text}) Tj ET\n`;
    return `<< /Length ${contents.length} >>\nstream\n${contents}endstream`;
  }
  const count = 501;
  const pages = Array.from({ length: count }, (_, index) => {
    const contents = index === 0 ? ' /Contents 4 0 R' : index === count - 1 ? ' /Contents 5 0 R' : '';
    return `<< /Type /Page /Parent 2 0 R${contents} >>`;
  });
  const kids = pages.map((_, index) => `${index + 6} 0 R`).join(' ');
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Count ${count} /Kids [${kids}] /MediaBox [0 0 200 100] /Resources << /Font << /F1 3 0 R >> >> >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    stream('First page'), stream('Beyond the PDF page cap'), ...pages,
  ];
  let pdf = '%PDF-1.4\n';
  const xref = ['0000000000 65535 f '];
  for (const [index, object] of objects.entries()) {
    xref.push(`${String(pdf.length).padStart(10, '0')} 00000 n `);
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  }
  const startXref = pdf.length;
  pdf += `xref\n0 ${xref.length}\n${xref.join('\n')}\ntrailer\n<< /Size ${xref.length} /Root 1 0 R >>\nstartxref\n${startXref}\n%%EOF\n`;
  return Buffer.from(pdf, 'ascii').toString('base64');
}
corpus.push(['pdf-page-cap', { fileName: 'page-cap.pdf', mimeType: 'application/pdf', base64Data: pageCapPdf() }]);
const requireDocx = createRequire(requireWeb.resolve('docx'));
const Zip = requireDocx('jszip');
async function archiveCase(id, entries) {
  const zip = new Zip();
  for (const [name, text] of entries) zip.file(name, text);
  const bytes = await zip.generateAsync({ type: 'nodebuffer' });
  return [id, { fileName: id + '.docx', base64Data: bytes.toString('base64') }];
}
corpus.push(await archiveCase('zip-not-word', [['note.txt', 'Synthetic QA']]));
corpus.push(await archiveCase('missing-content-types', [['[Content_Types].xml', '<Types/>'], ['_rels/.rels', '<Relationships/>']]));
corpus.push(['truncated-docx', { fileName: 'truncated.docx', base64Data: Buffer.from('PK truncated; not a ZIP').toString('base64') }]);
const docxExpected = new Map();
for (const [id, children, text, paragraphs] of docxCases) {
  corpus.push([id, await docx(id, children)]);
  docxExpected.set(id, { text, paragraphs });
}
let failures = 0;
const outcomes = [];
for (const [id, params] of corpus) {
  const expected = await source(endpoint, params);
  const actual = await post(params, token);
  outcomes.push({ id, input: params, inputSha256: createHash('sha256').update(JSON.stringify(params)).digest('hex'),
    inputBytes: params.base64Data ? Buffer.from(params.base64Data, 'base64').length : 0,
    reference: expected, candidate: actual });
  try {
    if (docxExpected.has(id)) {
      const oracle = docxExpected.get(id);
      assert.equal(expected.status, 200);
      assert.equal(expected.data.ResultCode, 0);
      const result = expected.data.Result.Result;
      assert.equal(result.extractedText, oracle.text);
      assert.deepEqual(result.extractMeta, { extractor: 'poi-xwpf', paragraphCount: oracle.paragraphs });
    }
    if (id === 'pdf-page-cap') {
      assert.equal(expected.status, 200);
      const result = expected.data.Result.Result;
      assert.equal(result.extractedText, 'First page');
      assert.deepEqual(result.extractMeta, { extractor: 'pdfbox', pageCount: 501, pagesTruncated: true, pageCap: 500 });
    }
    assert.deepEqual(actual, expected);
  }
  catch (e) { console.error(id, e.message); failures++; }
}
const denied = { anonymous: (await post({}, '')).status, invalid: (await post({}, 'unrecognized')).status };
console.log(JSON.stringify({ endpoint, matched: corpus.length - failures, failed: failures, denied, outcomes }));
assert.deepEqual(denied, { anonymous: 403, invalid: 403 });
assert.equal(failures, 0);
