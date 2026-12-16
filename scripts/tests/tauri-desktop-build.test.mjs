import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import { buildDesktop } from '../../web/scripts/tauri-desktop-build.mjs';

const webRoot = path.resolve('web');
const workspace = path.resolve('.');

function fixture({ buildStatus = 0, aclStatus = 0, platform = 'win32', args = [], env = {} } = {}) {
  const calls = [];
  const run = (program, argv, options) => {
    calls.push({ program, argv, options });
    if (calls.length === 1) return { status: buildStatus };
    if (program === 'cargo') return { status: 0, stdout: JSON.stringify({ target_directory: path.join(workspace, 'target') }) };
    return { status: aclStatus };
  };
  const result = buildDesktop({ args, env, platform, webRoot, run, fileIsRegular: () => true, log: () => {} });
  return { result, calls };
}

test('a successful standard Windows build labels only the built executable', () => {
  const { result, calls } = fixture({ args: ['--no-bundle', '--ci'] });
  assert.equal(result, 0);
  assert.deepEqual(calls[0].argv.slice(1), ['build', '--no-bundle', '--ci']);
  assert.equal(calls[2].program, 'icacls.exe');
  assert.deepEqual(calls[2].argv, [path.join(workspace, 'target', 'release', 'xuanyu.exe'), '/setintegritylevel', 'M']);
});

test('desktop build and artifact lookup use the workspace target', () => {
  const oldTarget = path.join(workspace, '.artifacts', 'previous-target');
  const { result, calls } = fixture({ env: { CARGO_TARGET_DIR: oldTarget, CARGO_BUILD_BUILD_DIR: oldTarget } });
  assert.equal(result, 0);
  for (const call of calls.slice(0, 2)) {
    assert.equal(call.options.env.CARGO_TARGET_DIR, path.join(workspace, 'target'));
    assert.equal(call.options.env.CARGO_BUILD_BUILD_DIR, path.join(workspace, 'target'));
  }
});

test('a failed build never changes an existing executable', () => {
  const { result, calls } = fixture({ buildStatus: 7 });
  assert.equal(result, 7);
  assert.equal(calls.length, 1);
});

test('other operating systems do not invoke Windows ACL tools', () => {
  const { result, calls } = fixture({ platform: 'linux' });
  assert.equal(result, 0);
  assert.equal(calls.length, 1);
});

test('target triple and custom cargo profile select the corresponding executable', () => {
  const { result, calls } = fixture({ args: ['--target', 'aarch64-pc-windows-msvc', '--', '--profile', 'profiling'] });
  assert.equal(result, 0);
  assert.equal(calls[2].argv[0], path.join(workspace, 'target', 'aarch64-pc-windows-msvc', 'profiling', 'xuanyu.exe'));
});

test('ACL failure is reported as a failed build rather than a usable artifact', () => {
  const { result, calls } = fixture({ aclStatus: 5 });
  assert.equal(result, 5);
  assert.equal(calls.length, 3);
});

test('help and non-Windows cross-compiles leave existing Windows artifacts alone', () => {
  for (const args of [['--help'], ['--target', 'x86_64-unknown-linux-gnu']]) {
    const { result, calls } = fixture({ args });
    assert.equal(result, 0);
    assert.equal(calls.length, 1);
  }
});

test('an unidentifiable output is reported without touching any file', () => {
  const calls = [];
  const run = (program, argv) => {
    calls.push({ program, argv });
    return calls.length === 1 ? { status: 0 } : { status: 0, stdout: '{}' };
  };
  const result = buildDesktop({ platform: 'win32', webRoot, run, log: () => {} });
  assert.equal(result, 1);
  assert.equal(calls.length, 2);
});

test('debug builds select the debug artifact', () => {
  const { result, calls } = fixture({ args: ['--debug'] });
  assert.equal(result, 0);
  assert.equal(calls[2].argv[0], path.join(workspace, 'target', 'debug', 'xuanyu.exe'));
});

test('debug builds use the Cargo profile unless the caller overrides incremental compilation', () => {
  const byProfile = fixture({ args: ['--debug'] });
  assert.equal(Object.hasOwn(byProfile.calls[0].options.env, 'CARGO_INCREMENTAL'), false);

  for (const override of ['0', '1']) {
    const { calls } = fixture({ args: ['--debug'], env: { CARGO_INCREMENTAL: override } });
    assert.equal(calls[0].options.env.CARGO_INCREMENTAL, override);
  }
});
