import { readFile } from 'node:fs/promises';

const focusModule = /[/\\]@base-ui[/\\]react[/\\]floating-ui-react[/\\]components[/\\]FloatingFocusManager\.(?:mjs|js)$/;
const original = 'previouslyFocusedElements.push(new WeakRef(element));';
const replacement = 'previouslyFocusedElements.push(typeof WeakRef === "function" ? new WeakRef(element) : {deref: () => element});';

// Base UI keeps at most 20 focus targets and removes disconnected targets on
// every access. On older WebViews, a bounded strong reference preserves focus
// restoration without inventing a global WeakRef implementation.
export function transformBaseUiFocus(source) {
  if (source.split(original).length !== 2 || !source.includes('const LIST_LIMIT = 20;') ||
      !source.includes('clearDisconnectedPreviouslyFocusedElements')) {
    throw new Error('Base UI focus history changed; review the WebView fallback');
  }
  return source.replace(original, replacement);
}

export function baseUiFocusVitePlugin() {
  return {
    name: 'base-ui-focus-webview-compat',
    enforce: 'pre',
    transform(code, id) {
      if (!focusModule.test(id.split('?')[0])) return null;
      return {code: transformBaseUiFocus(code), map: null};
    },
  };
}

// Vite prebundles dependencies before normal transforms in dev mode.
export function baseUiFocusOptimizePlugin() {
  return {
    name: 'base-ui-focus-webview-compat',
    async load(id) {
      const file = id.split('?')[0];
      if (!focusModule.test(file)) return null;
      return transformBaseUiFocus(await readFile(file, 'utf8'));
    },
  };
}
