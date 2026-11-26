import { describe, expect, it, vi } from 'vitest';
import { runOrchestration, type OrchestrationCandidate } from '../src/ai/orchestration';

const candidates: OrchestrationCandidate[] = [
  { key: 'natal', label: '本命', context: '本人星盘真实结果' },
  { key: 'bazi', label: '八字', context: '本人八字真实结果' },
  { key: 'ziwei', label: '紫微', context: '本人紫微真实结果' },
  { key: 'vedic', label: '印度', context: '本人印度真实结果' },
];
const plan = JSON.stringify({ note: '分别分析', subtasks: candidates.map(c => ({ technique: c.key, question: `看${c.label}`, why: '有对应结果' })) });
const synthesis = JSON.stringify({ answer: '综合结论', confidence: 'medium', disagreements: [
  { topic: '时机', technique: 'bazi', claim: '偏早', basis: '依据一', note: '需核实' },
  { topic: '时机', technique: 'natal', claim: '偏晚', basis: '依据二', note: '需核实' },
] });

describe('多技法编排', () => {
  it('最多三个子任务并行，子任务只收到各自的数据，综合只收到子回答', async () => {
    let active = 0, peak = 0;
    const stages: string[] = [];
    const io = {
      plan: vi.fn(async () => plan),
      subtask: vi.fn(async (candidate: OrchestrationCandidate) => {
        active++; peak = Math.max(peak, active);
        await new Promise(resolve => setTimeout(resolve, 4));
        active--; return `${candidate.label}的分析`;
      }),
      synthesize: vi.fn(async () => synthesis),
    };
    const result = await runOrchestration({ question: '一个问题', candidates, io, signal: new AbortController().signal,
      onProgress: value => stages.push(value.status) });
    expect(peak).toBe(3);
    expect(io.subtask).toHaveBeenCalledTimes(4);
    for (const call of io.subtask.mock.calls) {
      const candidate = call[0];
      expect(candidate.context).toBe(candidates.find(item => item.key === candidate.key)?.context);
      expect(candidates.filter(item => item.key !== candidate.key).every(item => !candidate.context.includes(item.context))).toBe(true);
    }
    expect(JSON.stringify(io.plan.mock.calls)).not.toContain('本人星盘真实结果');
    expect(JSON.stringify(io.synthesize.mock.calls)).not.toContain('本人八字真实结果');
    expect(result.status).toBe('done');
    expect(result.content).toContain('综合结论');
    expect(result.content).toContain('分歧标注');
    expect(result.content).toContain('八字');
    expect(stages).toContain('planning');
    expect(stages).toContain('running');
    expect(stages).toContain('synthesizing');
  });

  it('规划只接受已选技法，重复和未知项不执行；无效综合保留已完成的子结果', async () => {
    const io = { plan: vi.fn(async () => JSON.stringify({ subtasks: [
      { technique:'evil', question:'未知' }, { technique:'bazi', question:'合法' },
      { technique:'bazi', question:'重复' },
    ] })), subtask: vi.fn(async (_candidate: OrchestrationCandidate) => '八字结论'), synthesize: vi.fn(async () => 'invalid JSON') };
    const result = await runOrchestration({ question:'问题', candidates, io, signal:new AbortController().signal });
    expect(io.subtask).toHaveBeenCalledTimes(1);
    expect(io.subtask.mock.calls[0][0].key).toBe('bazi');
    expect(result.content).toContain('八字结论');
    expect(result.synthesis?.fallback).toBe(true);
  });

  it('规划失败回落；部分子任务失败不阻止其他任务和综合', async () => {
    const io = { plan: vi.fn(async () => { throw Error('planning failed'); }),
      subtask: vi.fn(async (candidate: OrchestrationCandidate) => { if(candidate.key==='bazi') throw Error('no'); return candidate.label + '结果'; }),
      synthesize: vi.fn(async () => synthesis) };
    const result = await runOrchestration({ question:'问题', candidates, io, signal:new AbortController().signal });
    expect(result.plan?.fallback).toBe(true);
    expect(result.subtasks.find(item => item.technique==='bazi')?.status).toBe('error');
    expect(io.synthesize).toHaveBeenCalledTimes(1);
    expect(result.status).toBe('done');
  });

  it('停止后不启动排队任务或综合，保留已经收到的部分结果', async () => {
    const controller = new AbortController();
    const io = { plan: vi.fn(async () => plan),
      subtask: vi.fn(async (_candidate: OrchestrationCandidate, _question: string, onChunk: (delta:string)=>void) => {
        onChunk('部分结果'); controller.abort(); return '迟到内容';
      }), synthesize: vi.fn(async () => synthesis) };
    const result = await runOrchestration({ question:'问题', candidates, io, signal:controller.signal });
    expect(io.subtask).toHaveBeenCalledTimes(1);
    expect(io.synthesize).not.toHaveBeenCalled();
    expect(result.status).toBe('stopped');
    expect(result.subtasks[0].text).toBe('部分结果');
    expect(result.subtasks[0].status).toBe('stopped');
  });
});
