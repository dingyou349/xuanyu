import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { tongSheFaChoices, tongSheFaPlan } from './technique-workbench-choices.mjs';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');

export async function withOriginalWorkbench(root, sourceRoot, entry, run, url = 'http://localhost/', observer = null) {
  const ui = path.join(sourceRoot, 'astrostudyui');
  const web = createRequire(path.join(root, 'web/package.json'));
  const original = createRequire(path.join(ui, 'package.json'));
  const { build } = createRequire(web.resolve('vite/package.json'))('esbuild');
  const bundle = await build({ absWorkingDir: ui,
    stdin: { contents: entry, resolveDir: ui },
    bundle: true, write: false, metafile: true, platform: 'node', packages: 'external', format: 'cjs',
    loader: { '.js': 'jsx', '.less': 'empty', '.css': 'empty', '.png': 'dataurl', '.svg': 'dataurl' } });
  const sourceFiles = [...Object.keys(bundle.metafile.inputs).filter(file => file !== '<stdin>'), 'package.json', 'package-lock.json'];
  const sources = Object.fromEntries(sourceFiles.map(file => {
    const absolute = path.resolve(ui, file);
    return [path.relative(sourceRoot, absolute).split(path.sep).join('/'), sha(readFileSync(absolute))];
  }));
  const { JSDOM } = original('jsdom');
  const dom = new JSDOM('<!doctype html><div id="root"></div>', { url, pretendToBeVisual: true });
  const { window } = dom;
  window.matchMedia = query => ({ matches: false, media: query, addListener() {}, removeListener() {},
    addEventListener() {}, removeEventListener() {} });
  const replacements = { window, document: window.document, navigator: window.navigator, HTMLElement: window.HTMLElement,
    Element: window.Element, SVGElement: window.SVGElement, ShadowRoot: window.ShadowRoot,
    getComputedStyle: window.getComputedStyle.bind(window), localStorage: window.localStorage, MessageChannel: undefined };
  const previous = Object.keys(replacements).map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]);
  for (const [key, value] of Object.entries(replacements)) Object.defineProperty(globalThis, key, { configurable: true, value });
  try {
    const React = original('react');
    const ReactDOM = original('react-dom');
    const { act } = original('react-dom/test-utils');
    const loaded = { exports: {} };
    const require = (id) => {
      const exports = original(id);
      return observer && id === 'dva' ? { ...exports, fetch: observer(exports.fetch) } : exports;
    };
    new Function('module', 'require', 'React', bundle.outputFiles[0].text)(loaded, require, React);
    const host = document.getElementById('root');
    const dispatch = (element, name) => {
      assert.ok(element, `Missing original workbench ${name} target`);
      act(() => { element.dispatchEvent(new window.MouseEvent(name, { bubbles: true, cancelable: true })); });
    };
    try {
      return { rows: await run({ React, ReactDOM, act, host, window, dispatch, ...loaded.exports }), sources };
    } finally {
      act(() => { ReactDOM.unmountComponentAtNode(host); });
    }
  } finally {
    window.close();
    for (const [key, descriptor] of previous) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  }
}

export async function captureOriginalTongSheFa(root, sourceRoot) {
  return await withOriginalWorkbench(root, sourceRoot, `export { default as Workbench } from './src/components/tongshefa/TongSheFaMain';
    export {loadModuleAISnapshot} from './src/utils/moduleAiSnapshot';`, ({ React, ReactDOM, act, Workbench, loadModuleAISnapshot, host, dispatch }) => {
    const controls = () => Object.fromEntries([...host.querySelectorAll('.xuanyu-tongshefa-pick')].map(node => {
      const label = node.querySelector('.xuanyu-tongshefa-pick-label').textContent.trim();
      const field = Object.keys(tongSheFaChoices).find(key => tongSheFaChoices[key] === label);
      const text = node.querySelector('.ant-select-selection-item').textContent.trim();
      const value = /（([^）]+)）$/.exec(text)?.[1];
      assert.ok(field && value, `Unidentified original control: ${label} ${text}`);
      return [field, { node, value }];
    }));
    const selection = () => Object.fromEntries(Object.entries(controls()).map(([key, { value }]) => [key, value]));
    const matrices = () => Object.fromEntries([...host.querySelectorAll('.xuanyu-tongshefa-left-col table')].map(table => {
      const parent = table.parentElement;
      const title = parent.firstElementChild.textContent.trim();
      const names = table.previousElementSibling.textContent.trim().slice(1, -1).split(' · ');
      const stacks = [1, 4].flatMap(index => [1, 2].map(column => {
        const stack = table.tBodies[0].rows[index].cells[column].firstElementChild.firstElementChild;
        assert.equal(stack.children.length, 3);
        return [...stack.children].map(line => {
          assert.ok(line.children.length === 0 || line.children.length === 2);
          return line.children.length === 2 ? '阴' : '阳';
        }).join('、');
      }));
      return [title, { names, stacks }];
    }));
    act(() => { ReactDOM.render(React.createElement(Workbench), host); });
    const rows = [];
    for (const item of tongSheFaPlan) {
      const before = selection();
      const field = controls()[item.field].node;
      dispatch(field.querySelector('.ant-select-selector'), 'mousedown');
      const popupId = field.querySelector('[role=combobox]').getAttribute('aria-controls');
      const popup = document.getElementById(popupId);
      assert.ok(popup, `Missing original select popup: ${item.id}`);
      const offered = [...(popup.closest('.ant-select-dropdown') ?? popup).querySelectorAll('.ant-select-item-option')];
      const option = offered.find(el => el.textContent.trim().endsWith(`（${item.value}）`));
      const choices = offered.map(el => el.textContent.trim());
      assert.ok(option, `Missing original option ${item.id}: ${JSON.stringify(choices)}`);
      dispatch(option, 'click');
      const snapshot = loadModuleAISnapshot('tongshefa')?.content;
      rows.push({ id: item.id, before, choices, selection: selection(), panels: matrices(), snapshot });
    }
    return rows;
  });
}
