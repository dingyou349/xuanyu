import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { closeSync, openSync } from 'node:fs';
import { join } from 'node:path';

// The Windows supervisor owns the complete job before child code starts.
// On POSIX, the child gets a dedicated process group for bounded cleanup.
export async function runProcess({ root, executable, args, cwd, env, timeoutMs, outputDir }) {
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs <= 0 || !Array.isArray(args) || args.some(arg => typeof arg !== 'string')) {
    throw new Error('进程参数无效');
  }
  const stdout = join(outputDir, 'stdout.log'), stderr = join(outputDir, 'stderr.log');
  const out = openSync(stdout, 'wx');
  let err;
  try { err = openSync(stderr, 'wx'); } catch (error) { closeSync(out); throw error; }
  const startedAt = new Date().toISOString(), start = Date.now();
  const managed = process.platform === 'win32';
  // A unique owned-runner role lets a timeout ask its own supervisor to stop
  // and confirm its job is empty instead of abruptly killing that supervisor.
  const role = `reference-test-${randomUUID()}`;
  const command = managed ? 'python.exe' : executable;
  const commandArgs = managed ? ['-X', 'utf8', join(root, 'scripts/run-owned.py'), '--replace', role, '--', executable, ...args] : args;
  return await new Promise((resolvePromise) => {
    let timedOut = false, error = null, settled = false, killer, mainClosed = false, mainExit, mainSignal;
    let cleanupFinished = true, cleanupConfirmed = null, cleanupError = '';
    const child = spawn(command, commandArgs, { cwd, env, stdio: ['ignore', out, err], windowsHide: true, detached: !managed });
    const finish = () => {
      if (settled || !mainClosed || !cleanupFinished) return;
      settled = true;
      clearTimeout(timer);
      if (killer) clearTimeout(killer);
      closeSync(out); closeSync(err);
      resolvePromise({ exitCode: mainExit, signal: mainSignal, timedOut,
        finished: !timedOut && !mainSignal && mainExit !== null && cleanupConfirmed !== false,
        error: error?.message ?? null, startedAt, finishedAt: new Date().toISOString(), durationMs: Date.now() - start,
        stdout, stderr, command: [executable, ...args], cwd, supervisorPid: child.pid ?? null, cleanupConfirmed,
        ...(cleanupError ? { cleanupError } : {}) });
    };
    child.once('error', value => { error = value; });
    child.once('close', (exitCode, signal) => { mainClosed = true; mainExit = exitCode; mainSignal = signal; finish(); });
    const timer = setTimeout(() => {
      timedOut = true;
      if (managed) {
        cleanupFinished = false;
        const replacement = spawn('python.exe', ['-X', 'utf8', join(root, 'scripts/run-owned.py'), '--replace', role,
          '--', process.execPath, '-e', ''], { cwd, env, stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true });
        replacement.stderr.on('data', chunk => { cleanupError = (cleanupError + chunk.toString()).slice(0, 4096); });
        replacement.once('error', value => { cleanupError = value.message; });
        killer = setTimeout(() => { try { replacement.kill(); } catch { /* Already exited. */ } }, 30000);
        replacement.once('close', code => {
          clearTimeout(killer); killer = null;
          cleanupConfirmed = code === 0; cleanupFinished = true;
          if (!cleanupConfirmed && !mainClosed) { try { child.kill(); } catch { /* Already exited. */ } }
          finish();
        });
      } else {
        try { process.kill(-child.pid, 'SIGTERM'); } catch { /* Already exited. */ }
        killer = setTimeout(() => { try { process.kill(-child.pid, 'SIGKILL'); } catch { /* Already exited. */ } }, 1000);
      }
    }, timeoutMs);
  });
}
