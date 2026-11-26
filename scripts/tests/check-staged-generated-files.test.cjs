const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const {spawnSync} = require('node:child_process');

const root = path.resolve(__dirname, '../..');
const checker = path.join(root, 'scripts/check-staged-generated-files.cjs');

// Feed controlled staged records to the real CLI. All other Git calls, including
// check-ignore against the repository's actual .gitignore, remain real.
const bootstrap = `
  const cp = require('node:child_process');
  const original = cp.execFileSync;
  cp.execFileSync = function(command, args, options) {
    if (command === 'git' && args[0] === 'diff') {
      const records = JSON.parse(process.env.HOROSA_TEST_STAGED_RECORDS);
      return records.flat().join('\\0') + (records.length ? '\\0' : '');
    }
    return original.apply(this, arguments);
  };
  require(process.argv[1]);
`;

function check(records, cwd = root) {
  return spawnSync(process.execPath, ['-e', bootstrap, checker], {
    cwd,
    env: {...process.env, HOROSA_TEST_STAGED_RECORDS: JSON.stringify(records)},
    encoding: 'utf8',
  });
}

function expectAccepted(result) {
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
}

function expectRejected(result, files) {
  assert.equal(result.status, 1, `${result.stdout}\n${result.stderr}`);
  for (const file of files) assert.ok(result.stderr.includes(file), `Missing ${file}: ${result.stderr}`);
}

test('allows added and modified handwritten docs', () => {
  expectAccepted(check([['M', 'docs/existing.md'], ['A', 'docs/verification/new note.md']]));
});

test('allows modifications to tracked frozen fixtures', () => {
  expectAccepted(check([
    ['M', 'web/src-tauri/test-data/frozen.json'],
    ['M', 'web/tests/fixtures/frozen.json'],
    ['M', 'rust/horosa-shusuan/test-data/frozen.json'],
  ]));
});

test('allows explicitly unignored root fixtures and ordinary nested JSON', () => {
  const exception = 'web/tests/fixtures/civil-calendar-v312.json';
  assert.equal(spawnSync('git', ['check-ignore', '-q', '--no-index', '--', exception], {cwd: root}).status, 1);
  expectAccepted(check([
    ['A', exception],
    ['A', 'web/tests/fixtures/samples/example.json'],
    ['A', 'web/src-tauri/test-data/samples/example.json'],
  ]));
});

test('rejects force-added ignored root fixture goldens', () => {
  const files = ['web/tests/fixtures/new-golden.json', 'web/src-tauri/test-data/new-golden.json'];
  for (const file of files) {
    assert.equal(spawnSync('git', ['check-ignore', '-q', '--no-index', '--', file], {cwd: root}).status, 0);
  }
  expectRejected(check(files.map((file) => ['A', file])), files);
});

test('rejects ignored root fixture goldens when run from a subdirectory', () => {
  const file = 'web/tests/fixtures/new-golden.json';
  expectRejected(check([['A', file]], path.join(root, 'web')), [file]);
});

test('rejects generated and test output directories for additions and modifications', () => {
  const records = [
    ['M', 'web/tests/generated/old.txt'],
    ['A', 'web/tests/test-results/report.txt'],
    ['A', 'web/tests/test-output/trace.md'],
    ['A', 'web/tests/__test_generated__/case.json'],
  ];
  expectRejected(check(records), records.map((record) => record[1]));
});

test('rejects generated result filename suffixes for additions and modifications', () => {
  const records = [['M', 'docs/example.test-generated.json'], ['A', 'web/tests/example-test-results.json']];
  expectRejected(check(records), records.map((record) => record[1]));
});

test('rejects build and artifact directories for additions and modifications', () => {
  const records = [
    ['M', '.artifacts/env/existing.txt'],
    ['A', '.artifacts/new.json'],
    ['A', 'artifacts/0.3.0/build.zip'],
    ['A', 'node_modules/dependency/index.js'],
    ['A', 'rust/target/debug/output'],
    ['A', 'web/dist/index.html'],
    ['A', 'web/build/index.html'],
  ];
  expectRejected(check(records), records.map((record) => record[1]));
});

test('allows staged deletions including ignored and generated paths', () => {
  expectAccepted(check([
    ['D', 'docs/existing.md'],
    ['D', 'web/tests/fixtures/frozen.json'],
    ['D', 'web/tests/generated/old.txt'],
    ['D', 'artifacts/0.3.0/build.zip'],
  ]));
});
