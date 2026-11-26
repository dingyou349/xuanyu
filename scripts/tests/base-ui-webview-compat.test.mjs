import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import { transformBaseUiFocus } from '../../web/scripts/baseUiFocusCompat.mjs';

const requireWeb = createRequire(path.resolve('web/package.json'));
const packageDirectory = path.dirname(requireWeb.resolve('@base-ui/react/package.json'));
const focusSource = readFileSync(path.join(packageDirectory, 'floating-ui-react/components/FloatingFocusManager.mjs'), 'utf8');

function focusHistory(WeakRefConstructor) {
  const transformed = transformBaseUiFocus(focusSource);
  const start = transformed.indexOf('const LIST_LIMIT = 20;');
  const end = transformed.indexOf('function getFirstTabbableElement', start);
  assert.ok(start >= 0 && end > start, 'expected Base UI focus-history implementation');
  const context = { WeakRef: WeakRefConstructor, getNodeName: element => element.tagName };
  vm.runInNewContext(`${transformed.slice(start, end)}\n` +
    'globalThis.api = {add: addPreviouslyFocusedElement, get: getPreviouslyFocusedElement, size: () => previouslyFocusedElements.length};', context);
  return context.api;
}

test('focus history remains bounded and restores connected elements without WeakRef', () => {
  const history = focusHistory(undefined);
  const elements = Array.from({length: 25}, (_, id) => ({id, tagName: 'button', isConnected: true}));
  elements.forEach(history.add);
  assert.equal(history.size(), 20);
  assert.equal(history.get(), elements[24]);
  elements[24].isConnected = false;
  assert.equal(history.get(), elements[23]);
  assert.equal(history.size(), 19);
});

test('native WeakRef remains in use when the runtime supports it', () => {
  let constructed = 0;
  class NativeWeakRef {
    constructor(target) { constructed++; this.target = target; }
    deref() { return this.target; }
  }
  const history = focusHistory(NativeWeakRef);
  const element = {tagName:'button', isConnected:true};
  history.add(element);
  assert.equal(constructed, 1);
  assert.equal(history.get(), element);
});
