import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import '../../src/styles/entry';
import '../../src/ai/aiChatLayout.css';
import { applyThemeCssVariables } from '../../src/theme/themeConfig';
import { AiComposerModelControls } from '../../src/ai/AiComposerModelControls';
import type { ThinkingLevel } from '../../src/aiModelService';

function Fixture() {
  const [thinking, setThinking] = useState<ThinkingLevel>('high');
  return <main style={{ minHeight: '100vh', padding: 24, background: 'var(--xy-bg)', color: 'var(--xy-text)' }}>
    <h1>共享滑块验证</h1>
    <p>示例数据，不会发送模型请求。</p>
    <div style={{ width: 'min(100%, 360px)', paddingTop: 160 }}>
      <AiComposerModelControls mode="custom" model="o3" models={['o3']} thinkingLevel={thinking}
        reasoningAvailable disabled={false} onModelChange={() => {}} onThinkingChange={setThinking} />
    </div>
    <p>当前：{thinking}</p>
  </main>;
}
applyThemeCssVariables('ink');
createRoot(document.getElementById('fixture')!).render(<Fixture />);
