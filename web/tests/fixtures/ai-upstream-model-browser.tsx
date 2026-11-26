import { createRoot } from 'react-dom/client';
import { AIPanel } from '../../src/AIPanel';
import { archiveRepository } from '../../src/archive/repository';
import { applyThemeCssVariables } from '../../src/theme';
import '../../src/styles/entry';

// A synthetic browser fixture: it never reads or writes real browser storage.
const store = new Map<string, string>();
Object.defineProperty(window, 'localStorage', { value: {
  getItem: (key: string) => store.get(key) ?? null,
  setItem: (key: string, value: string) => { store.set(key, String(value)); },
  removeItem: (key: string) => { store.delete(key); },
  clear: () => store.clear(),
  key: (index: number) => [...store.keys()][index] ?? null,
  get length() { return store.size; },
} });
archiveRepository.listLocal = async () => [];
archiveRepository.getLocal = async () => undefined;
applyThemeCssVariables(new URLSearchParams(location.search).get('theme') || 'paper');
createRoot(document.getElementById('root')!).render(<AIPanel currentChart={null} />);
