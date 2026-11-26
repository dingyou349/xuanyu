import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { AIPanel } from '../../src/AIPanel';
import { archiveRepository } from '../../src/archive/repository';
import { applyThemeCssVariables } from '../../src/theme';
import '../../src/styles/entry';

// A browser-only fixture: charts are synthetic and no real archive is read.
applyThemeCssVariables(new URLSearchParams(window.location.search).get('theme') || 'paper');
const charts = [
  { id: 'preview-a', name: '合成甲', kind: 'astrology', params: { date: '2000-01-01', time: '12:34:56', zone: '+08:00', latitude: 26.0764, longitude: 119.3152, gender: 'male' }, result: {}, coreVersion: 'fixture', calculatedAt: '' },
  { id: 'preview-b', name: '合成乙', kind: 'astrology', params: { date: '2001-02-03', time: '10:15:00', zone: '+08:00', latitude: 31.23, longitude: 121.47, gender: 'female' }, result: {}, coreVersion: 'fixture', calculatedAt: '' },
] as const;
archiveRepository.listLocal = async () => [];
archiveRepository.getLocal = async () => undefined;

function Preview() {
  const [chart, setChart] = useState<(typeof charts)[number]>(charts[0]);
  return <>
    <header style={{ display: 'flex', gap: 8, padding: 12 }}>
      <button type="button" onClick={() => setChart(charts[0])}>合成甲盘</button>
      <button type="button" onClick={() => setChart(charts[1])}>合成乙盘</button>
    </header>
    <AIPanel currentChart={chart} />
  </>;
}

createRoot(document.getElementById('root')!).render(<Preview />);
