import { preparePlanData, parseReadOnlyPlan, type PlanDataSource, type PlanToolData, type ReadOnlyPlan } from './actionPlan';
import { buildMaterialContext } from './aiSendContext';
import type { AiLocalMaterial } from './aiWorkspaceStore';
import { budgetMountSource, type MountBudgetSource } from './mountBudget';
import { isPlaceDate } from './readOnlyTools';

export type PlanScenario = 'pair' | 'multi' | 'election';
type Election = { start: string; end: string; event: string };
export interface ComplexPlanSource {
  scenario: PlanScenario;
  techniques: MountBudgetSource['layers'];
  materials: AiLocalMaterial[];
  chartBudget: number;
  materialBudget: number;
  materialLimit: number;
}
export interface ComplexPlanChoice {
  techniques: string[];
  materials: string[];
  election: Election;
}
export interface PlanPreparation {
  plan: ReadOnlyPlan;
  data: PlanToolData[];
  techniques: string[];
  materialIds: string[];
}

const labels = { pair: '合盘研判', multi: '多技法合参', election: '黄历择日' } as const;
const ELECTION_EVENTS = ['嫁娶', '出行', '开市', '迁徙', '入宅', '动土', '交易'];

export function planScenario(goal: string): PlanScenario | undefined {
  if (/择日|選日|选日/.test(goal)) return 'election';
  if (/合盘|合盤|双盘|雙盤/.test(goal)) return 'pair';
  if (/合参|合參|多技法/.test(goal)) return 'multi';
  return undefined;
}

export function createComplexPlan(scenario: PlanScenario): ReadOnlyPlan {
  return {
    summary: labels[scenario],
    steps: [
      { purpose: scenario === 'election' ? '读取时间范围内符合用事条件的黄历日期' : '读取本机已计算的所选技法结果',
        tool: scenario === 'election' ? 'search_zeri' : 'get_current_context', writes: false },
      { purpose: '核对适用条件、缺失和分歧，综合回答', tool: null, writes: false },
    ],
    risks: [], questions: [],
  };
}

export function defaultPlanChoice(goal: string, source: ComplexPlanSource): ComplexPlanChoice {
  const dates = (goal.match(/\b\d{4}-\d{2}-\d{2}\b/g) || []).filter(isPlaceDate);
  return {
    techniques: source.scenario === 'election' ? [] : source.techniques.map(item => item.key),
    materials: [],
    election: { start: dates[0] ?? '', end: dates[1] ?? dates[0] ?? '', event: ELECTION_EVENTS.find(item => goal.includes(item)) ?? '' },
  };
}

export async function prepareComplexPlan(plan: ReadOnlyPlan, source: ComplexPlanSource, choice: ComplexPlanChoice,
  signal: AbortSignal): Promise<PlanPreparation> {
  const validated = parseReadOnlyPlan(JSON.stringify(plan), source.scenario === 'election');
  const uses = (name: string) => validated.steps.some(step => step.tool === name);
  const selected = source.techniques.filter(item => choice.techniques.includes(item.key));
  const selectedMaterials = source.materials.filter(item => choice.materials.includes(item.id));
  if (uses('list_records')) throw Error('研判计划只能使用本轮选定的数据。');
  if (uses('get_current_context') && !selected.length) throw Error('请为读取盘面步骤选择至少一项技法。');
  if (uses('read_enabled_materials') && !selectedMaterials.length) throw Error('请为读取资料步骤勾选要发送的资料。');
  const computed = budgetMountSource({ prefix: '', layers: selected }, '', source.chartBudget);
  const injected = buildMaterialContext(selectedMaterials, {
    enabled: uses('read_enabled_materials'), budgetChars: source.materialBudget, maxMaterials: source.materialLimit,
  });
  const dataSource: PlanDataSource = { sourceText: computed.text, sourceEnabled: uses('get_current_context'),
    materialsText: injected.text, materialsEnabled: uses('read_enabled_materials'), records: [] };
  const data = preparePlanData(validated, dataSource);
  if (uses('search_zeri')) {
    const { start, end, event } = choice.election;
    if (!isPlaceDate(start) || !isPlaceDate(end) || !ELECTION_EVENTS.includes(event)) throw Error('请选择黄历用事，并填写有效的起止日期。');
    const { readZeriToolData } = await import('./zeriReadTools');
    const [result] = await readZeriToolData([{ id: 'plan-election', name: 'search_zeri', args: {
      school: 'huangli', start, end, conditions: { type: 'yi_has', params: { values: [event], matchMode: 'any' } },
    } }], signal);
    if (!result) throw Error('黄历择日未返回数据。');
    data.push({ tool: 'search_zeri', label: result.label, content: result.content });
  }
  return { plan: validated, data, techniques: uses('get_current_context')
    ? selected.filter(item => !computed.omitted.includes(item.title)).map(item => item.key) : [],
    materialIds: injected.items.filter(item => item.injectedChars > 0).map(item => item.id) };
}
