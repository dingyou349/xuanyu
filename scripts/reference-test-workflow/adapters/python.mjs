import { existsSync, readFileSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import { runProcess } from '../process.mjs';

export async function runPythonSuite({ root, cwd, outputDir, files, timeoutMs }) {
  if (!Array.isArray(files) || !files.length || files.some(path => typeof path !== 'string' || !path || path.startsWith('-') ||
      isAbsolute(path) || path.split(/[\\/]/).includes('..'))) throw new Error('Python 测试文件无效');
  const report = join(outputDir, 'unittest.json');
  const executable = process.platform === 'win32' ? 'python.exe' : 'python3';
  const args = ['-X', 'utf8', '-B', join(root, 'scripts/reference-test-workflow/adapters/unittest-json.py'), '--output', report, ...files];
  const processResult = await runProcess({ root, executable, args, cwd,
    env: { ...process.env, PYTHONUTF8: '1', PYTHONIOENCODING: 'utf-8', PYTHONDONTWRITEBYTECODE: '1' }, timeoutMs, outputDir });
  let counts = null, cases = [], status = processResult.timedOut ? 'timeout' : 'invalid';
  const diagnostics = [];
  try {
    if (!existsSync(report)) throw new Error('unittest 未产生报告');
    const data = JSON.parse(readFileSync(report, 'utf8'));
    if (data.version !== 1 || data.complete !== true || !Array.isArray(data.cases) || typeof data.success !== 'boolean') throw new Error('unittest 报告不完整');
    counts = data.counts; cases = data.cases;
    const fields = ['collected', 'passed', 'failed', 'skipped', 'todo', 'cancelled'];
    if (!counts || fields.some(key => !Number.isSafeInteger(counts[key]) || counts[key] < 0) ||
        data.testsRun !== counts.collected || cases.length !== counts.collected ||
        counts.collected !== counts.passed + counts.failed + counts.skipped + counts.todo + counts.cancelled ||
        fields.slice(1).some(key => cases.filter(item => item.status === key).length !== counts[key])) throw new Error('unittest 收集与结果不一致');
    diagnostics.push(...(data.loaderErrors ?? []));
    status = processResult.timedOut ? 'timeout' : processResult.exitCode !== 0 || !data.success || counts.failed ? 'failed'
      : counts.collected === 0 || counts.passed === 0 ? 'invalid' : 'passed';
  } catch (error) { diagnostics.push(error.message); }
  return { status, counts, cases, diagnostics, process: processResult, report };
}
