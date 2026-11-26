import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import fixture from '../../../pc-contract/fixtures/complete-natal.json';
import type { PcChart } from '../../../pc-contract/types';
import { PcDirectHost } from '../../src/pc/PcDirectHost';
import '../../src/styles/entry';

function Fixture() {
  const [chart,setChart] = useState(() => structuredClone(fixture) as unknown as PcChart);
  const [saved,setSaved] = useState<PcChart|null>(null);
  const [theme,setTheme] = useState<'paper'|'ink'>('paper');
  const [feedback,setFeedback] = useState('');
  useEffect(() => {
    for (const node of [document.documentElement,document.body]) {
      node.setAttribute('data-theme',theme);
      node.setAttribute('data-horosa-appearance',theme === 'ink' ? 'dark' : 'light');
    }
  },[theme]);
  return <div className="app" data-theme={theme}>
    <nav style={{display:'flex',gap:8,padding:8}} aria-label="验证工具">
      <button type="button" onClick={() => setTheme(theme === 'paper' ? 'ink' : 'paper')}>切换主题</button>
      <button type="button" disabled={!saved} onClick={() => { if (saved) { setChart(structuredClone(saved)); setFeedback('已重开快照'); } }}>重开快照</button>
      <span role="status">{feedback}</span>
    </nav>
    <PcDirectHost init={{mode:'restore',chart}} onView={() => {}} onNavigate={({target}) => setFeedback('导航：'+target)}
      onError={setFeedback} onSave={value => {setSaved(value);setFeedback('快照已保存');}}/>
  </div>;
}
createRoot(document.getElementById('root')!).render(<StrictMode><Fixture/></StrictMode>);
