import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { AiPairMountPanel } from '../../src/ai/AiPairMountPanel';
import { pairSourceOptions } from '../../src/ai/pairSources';
import { archiveRepository } from '../../src/archive/repository';
import { createArchiveRecord } from '../../src/archive/types';
import '../../src/styles/entry';

const current: any = { id: 'demo-current', name: '测试甲', kind: 'astrology', params: { date: '2000-01-01', time: '12:00:00', zone: '+08:00', latitude: 39.9, longitude: 116.4, gender: 'male', cityName: '测试地点' }, result: {} };
const other: any = { id: 'demo-other', name: '测试乙', kind: 'astrology', params: { date: '2001-01-01' }, result: {} };
const caseChart: any = { id: 'demo-case', name: '测试事盘', kind: 'guazhan', params: { date: '2026-10-17' }, result: { guaName: '测试卦' } };
const rows: any[] = [other, caseChart].map(chart => ({ id: chart.id, name: chart.name, recordType: chart === caseChart ? 'case' : 'chart', chart, settings: {} }));
archiveRepository.getLocal = async id => rows.find(row => row.id === id);
archiveRepository.saveLocal = async (chart, metadata) => { const record = createArchiveRecord(chart, metadata); rows.push(record); return record; };
function Preview() {
  const [self, setSelf] = useState<any>(current), [partner, setPartner] = useState<any>(null), [loading, setLoading] = useState(false);
  const [, setRevision] = useState(0);
  return <div style={{ maxWidth: 760, margin: '2rem auto', padding: 16 }}><h1>AI 档案挂载（合成测试）</h1>
    <AiPairMountPanel currentChart={current} activeChart={self} partnerChart={partner} choices={pairSourceOptions(current, rows, [])} disabled={false}
      onSelf={setSelf} onPartner={setPartner} onRefresh={() => setRevision(value => value + 1)} onLoadingChange={setLoading} />
    <p>当前主体：{self?.name || '未选择'}；对方：{partner?.name || '未选择'}；{loading ? '读取中' : '读取完成'}</p>
    <p>测试存档：{rows.length - 2}；星体：{rows.at(-1)?.chart?.result?.chart?.objects?.length || 0}；六壬结果：{rows.at(-1)?.chart?.result?.liureng ? '有' : '无'}</p>
  </div>;
}
createRoot(document.getElementById('root')!).render(<Preview />);
