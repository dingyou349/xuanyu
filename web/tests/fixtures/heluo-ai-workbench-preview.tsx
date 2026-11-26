import { useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { AIPanel } from '../../src/AIPanel';
import { ShuSuanBoard } from '../../src/renderers/ShuSuanBoard';
import { archiveRepository } from '../../src/archive/repository';
import { applyThemeCssVariables } from '../../src/theme';
import type { Chart } from '../../src/types';
import '../../src/styles/entry';

// Synthetic, in-memory source; this fixture never reads or writes real archives.
applyThemeCssVariables('paper');
archiveRepository.listLocal = async () => [];
archiveRepository.getLocal = async () => undefined;
const base: Chart = { id: 'heluo-preview', kind: 'heluo', name: '合成河洛命盘', coreVersion: 'fixture', calculatedAt: '',
  params: { date: '1990-05-18', time: '23:30:00', zone: '+08:00', latitude: 39.9, longitude: 116.4, gender: 'male' }, result: {} };

function Preview() {
  const options = useRef<Record<string, string | number | boolean>>({});
  const [chart, setChart] = useState(base);
  const [panel, setPanel] = useState<'board' | 'ai'>('board');
  const navigate = (next: 'board' | 'ai') => {
    setChart({ ...base, params: { ...base.params, options: { ...options.current } } });
    setPanel(next);
  };
  return <>
    <header style={{ display: 'flex', gap: 8, padding: 12 }}>
      <button type="button" onClick={() => navigate('board')}>河洛工作台</button>
      <button type="button" onClick={() => navigate('ai')}>查看 AI 挂载</button>
    </header>
    {panel === 'board' ? <ShuSuanBoard chart={chart} onWorkspaceOptionsChange={value => { options.current = value; }} />
      : <AIPanel currentChart={chart} />}
  </>;
}

createRoot(document.getElementById('root')!).render(<Preview />);
