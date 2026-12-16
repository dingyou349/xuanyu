import fs from 'node:fs';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { setTimeout as delay } from 'node:timers/promises';
import { createMountReferenceRuntime } from './ai-mount-reference-runtime.mjs';

const entry = `
export { setKentangRootOverride } from './src/integrations/kentang/serviceRoot';
export { default as ZhufangMain } from './src/components/zhufang/ZhufangMain';
export { default as DateTime } from './src/components/comp/DateTime';
export { loadModuleAISnapshot } from './src/utils/moduleAiSnapshot';
export { decryptResponse } from './src/utils/request';`;

function* elements(node) {
  if (Array.isArray(node)) yield* node.flatMap(child => [...elements(child)]);
  else if (node?.props) {
    yield node;
    yield* elements(node.props.children);
  }
}

function select(page, { label, value }) {
  const field = [...elements(page.renderInputPanel())].find(node => node.props.className === 'xuanyu-side-field' &&
    node.props.children.some(child => child?.props?.className === 'xuanyu-side-field-label' && child.props.children === label));
  const control = field?.props.children.find(child => typeof child?.props?.onChange === 'function');
  if (!control || ![...elements(control.props.children)].some(option => option.props.value === value)) {
    throw Error(`Original page has no selectable ${label}=${value}`);
  }
  control.props.onChange(value);
}

async function rendered(page, api, settings, previousSnapshot) {
  const deadline = performance.now() + 35_000;
  while (performance.now() < deadline) {
    if (page.state.loadError) throw Error(`Original normal page failed: ${page.state.loadError}`);
    const snapshot = api.loadModuleAISnapshot('zhufang')?.content;
    if (!page.state.loading && page.state.remoteKey && page.state.remoteKey === page.requestKey() && snapshot && snapshot !== previousSnapshot) {
      const board = [...elements(page.render())].find(node => node.props.local?.mayan && node.props.remote && 'tab' in node.props);
      if (!board?.props.remote.humanDesign || !board.props.remote.spiritNames || !isDeepStrictEqual(page.settings(), settings)) {
        throw Error('Original normal page did not consume both complete native sections with the selected settings');
      }
      return { model: { local: board.props.local, remote: board.props.remote }, snapshot };
    }
    await delay(40);
  }
  throw Error('Original page did not save its current snapshot');
}

const plan = JSON.parse(fs.readFileSync(0, 'utf8'));
const runtime = await createMountReferenceRuntime({ ui: path.join(plan.referenceProject, 'astrostudyui'),
  javaOrigin: plan.referenceJavaOrigin, pythonOrigin: plan.referencePythonOrigin, assetsOrigin: plan.referenceJavaOrigin,
  now: plan.clock, entry, captureWire: true });
try {
  const { api } = runtime;
  const { date: civilDate, time: civilTime, ...birth } = plan.birth;
  const [year, month, date] = civilDate.split(/[/-]/).map(Number);
  const [hour, minute, second] = civilTime.split(':').map(Number);
  const time = new api.DateTime({ year, month, date, hour, minute, second, zone: birth.zone, ad: birth.ad });
  const fields = Object.fromEntries(Object.entries({ ...birth, date: time, time }).map(([key, value]) => [key, { value }]));
  const page = new api.ZhufangMain({ fields });
  // This headless renderer schedules the original class lifecycle after each committed state update.
  page.setState = (patch, callback) => {
    const previous = page.state;
    page.state = { ...previous, ...(typeof patch === 'function' ? patch(previous, page.props) : patch) };
    page.componentDidUpdate(page.props, previous);
    callback?.();
  };
  const steps = [];
  try {
    page.componentDidMount();
    for (const step of plan.steps) {
      if (step.change) select(page, step.change);
      const observation = await rendered(page, api, step.settings, steps.at(-1)?.snapshot);
      const requests = runtime.takeTrace();
      if (requests.length !== Number(step.request) && !(step.referenceReuse && requests.length === 0)) {
        throw Error(`Original request count changed for ${step.id}`);
      }
      for (const req of requests) {
        const response = new Response(null, { headers: { Encrypted: req.encryption } });
        if (req.server !== 'java' || req.endpoint !== '/astroextra/zhufang' || req.status !== 200 || !req.decodedText ||
            !isDeepStrictEqual(JSON.parse(req.decodedText).Result, observation.model.remote) ||
            await api.decryptResponse(Buffer.from(req.responseBodyBase64, 'base64').toString('utf8'), response) !== req.decodedText) {
          throw Error(`Original Java response did not feed the visible page for ${step.id}`);
        }
      }
      steps.push({ id: step.id, settings: page.settings(), requests, ...observation });
    }
  } finally { page.componentWillUnmount(); }
  fs.writeFileSync(plan.referenceOutput, JSON.stringify({ runId: plan.runId, bundleSha256: runtime.bundleSha256, steps }), { flag: 'wx' });
} finally { runtime.close(); }
// The reference page caches schedule maintenance timers beyond this measurement.
process.exit(0);
