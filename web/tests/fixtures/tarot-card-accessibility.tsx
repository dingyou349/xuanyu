import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { TarotCardsStage } from '../../src/renderers/tarot/TarotCardsStage';
import '../../src/styles/entry';
import '../../src/renderers/tarot/tarot-parity.css';

function Fixture() {
  const [reversed, setReversed] = useState(false);
  const [selected, setSelected] = useState(0);
  const [fallbackSelections, setFallbackSelections] = useState(0);
  const [nativeSelections, setNativeSelections] = useState(0);
  const [nativeDetails, setNativeDetails] = useState(0);
  const card = { id: 'fixture', nameZh: '测试月亮', nameEn: 'Fixture Moon', numeral: 'I', symbol: '☽', uprightKeywords: [], reversedKeywords: [] };
  const draw = { cardId: 1, card: { id: 1, name_cn: '测试太阳', name_en: 'Fixture Sun', number: 1, keywords: ['合成'] },
    position: { label: '当前位置' }, isReversed: false };
  return <main style={{ padding: 16 }}>
    <h1>塔罗牌面控件验证（合成数据）</h1>
    <section aria-label="兼容合成牌面"><h2>兼容牌面</h2>
      <output aria-label="兼容操作状态">选择 {fallbackSelections} 次 · {reversed ? '逆位' : '正位'}</output>
      <TarotCardsStage spread={[{ card, isReversed: reversed, positionLabel: '过去' } as any]} selectedIdx={selected}
        setSelectedIdx={index => { setSelected(index); setFallbackSelections(count => count + 1); }} school="RWS" cardStyle="symbol"
        handleToggleCardOrientation={() => setReversed(value => !value)} />
    </section>
    <section aria-label="原生合成牌面"><h2>原生牌面</h2>
      <output aria-label="原生操作状态">选择 {nativeSelections} 次 · 详情 {nativeDetails} 次</output>
      <TarotCardsStage spread={[]} selectedIdx={0} setSelectedIdx={() => setNativeSelections(count => count + 1)}
        school="rws" cardStyle="symbol" handleToggleCardOrientation={() => {}}
        native={{ reading: { seed: 'fixture', draws: [draw] }, deckId: 'rws', spreadId: 'single',
          onUnsupportedOrientation: () => {}, onOpenCardDetail: () => setNativeDetails(count => count + 1) }} />
    </section>
  </main>;
}

createRoot(document.getElementById('root')!).render(<Fixture />);