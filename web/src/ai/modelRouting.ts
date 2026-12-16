/** Model routes contain model IDs and parameters only; endpoints and credentials stay in the current API configuration. */
import type { ThinkingLevel } from '../aiModelService';
export const MODEL_ROUTING_KEY = 'horosa.ai.mobile-model-routing.v1';
export const MODEL_ROUTING_EVENT = 'xuanyu:mobile-model-routing-changed';
export const MODEL_ROUTE_SLOTS = ['final', 'judge', 'review', 'utility', 'planner', 'subagent'] as const;
export type ModelRouteSlot = typeof MODEL_ROUTE_SLOTS[number];
export type ModelRoute = { model?: string; temperature?: number; maxTokens?: number; thinkingLevel?: ThinkingLevel };
export type ModelRoutes = Partial<Record<ModelRouteSlot, ModelRoute>>;
export interface ModelRoutingState { version: 1; routes: ModelRoutes; profiles: Record<string, ModelRoutes>; active: string }

const empty = (): ModelRoutingState => ({ version: 1, routes: {}, profiles: {}, active: '' });
const own = (value: object, key: string) => Object.prototype.hasOwnProperty.call(value, key);
const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);

function normalizeRoute(value: unknown): ModelRoute {
  if (!record(value)) throw Error('模型路由格式无效');
  const route: ModelRoute = {};
  if (value.model !== undefined && value.model !== null && value.model !== '') {
    if (typeof value.model !== 'string' || value.model.length > 160 || /\s|:\/\//.test(value.model)) throw Error('模型名称无效');
    route.model = value.model;
  }
  if (value.temperature !== undefined && value.temperature !== null && value.temperature !== '') {
    if (typeof value.temperature !== 'number' || !Number.isFinite(value.temperature) || value.temperature < 0 || value.temperature > 2) throw Error('温度须在 0–2 之间');
    route.temperature = value.temperature;
  }
  if (value.maxTokens !== undefined && value.maxTokens !== null && value.maxTokens !== '') {
    if (typeof value.maxTokens !== 'number' || !Number.isInteger(value.maxTokens) || value.maxTokens < 1 || value.maxTokens > 200000) throw Error('输出上限须在 1–200000 之间');
    route.maxTokens = value.maxTokens;
  }
  if (value.thinkingLevel !== undefined && value.thinkingLevel !== null && value.thinkingLevel !== '') {
    if (typeof value.thinkingLevel !== 'string' || !['off', 'default', 'low', 'medium', 'high', 'xhigh', 'max'].includes(value.thinkingLevel)) throw Error('思考档无效');
    route.thinkingLevel = value.thinkingLevel as ThinkingLevel;
  }
  return route;
}
function normalizeRoutes(value: unknown): ModelRoutes {
  if (!record(value)) throw Error('模型路由格式无效');
  const routes: ModelRoutes = {};
  for (const slot of MODEL_ROUTE_SLOTS) if (own(value, slot)) {
    const route = normalizeRoute(value[slot]);
    if (Object.keys(route).length) routes[slot] = route;
  }
  return routes;
}
function validName(input: string): string {
  const name = input.trim();
  if (!name || name.length > 32 || ['__proto__','constructor','prototype','现状','none','__current__'].includes(name)) throw Error('方案名须为 1–32 个字符，且不能使用保留名称');
  return name;
}
function normalizeState(value: unknown): ModelRoutingState {
  if (!record(value) || value.version !== 1 || !record(value.profiles) || typeof value.active !== 'string') throw Error('模型方案格式无效');
  const names = Object.keys(value.profiles);
  if (names.length > 12) throw Error('模型方案数量超出上限');
  const profiles: Record<string, ModelRoutes> = Object.create(null);
  for (const name of names) { if (validName(name) !== name) throw Error('模型方案名称无效'); profiles[name] = normalizeRoutes(value.profiles[name]); }
  if (value.active && !own(profiles, value.active)) throw Error('当前模型方案不存在');
  return { version: 1, routes: normalizeRoutes(value.routes), profiles, active: value.active };
}
export function readModelRouting(): { valid: boolean; state: ModelRoutingState } {
  try {
    const stored = localStorage.getItem(MODEL_ROUTING_KEY);
    return { valid: true, state: stored ? normalizeState(JSON.parse(stored)) : empty() };
  } catch { return { valid: false, state: empty() }; }
}
function mutate(fn: (state: ModelRoutingState) => void): ModelRoutingState {
  const read = readModelRouting();
  if (!read.valid) throw Error('模型方案数据损坏，原数据已保留；请检查本机存储。');
  fn(read.state);
  const next = normalizeState(read.state);
  try { localStorage.setItem(MODEL_ROUTING_KEY, JSON.stringify(next)); }
  catch { throw Error('模型方案保存失败，请检查本机存储。'); }
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(MODEL_ROUTING_EVENT));
  return next;
}
export function updateModelRoute(slot: ModelRouteSlot, patch: Partial<Record<keyof ModelRoute, string | number | null>>): ModelRoutingState {
  return mutate(state => {
    const route = normalizeRoute({ ...state.routes[slot], ...patch });
    if (Object.keys(route).length) state.routes[slot] = route; else delete state.routes[slot];
  });
}
export function saveModelProfile(input: string): ModelRoutingState {
  const name = validName(input);
  return mutate(state => {
    if (!own(state.profiles, name) && Object.keys(state.profiles).length >= 12) throw Error('最多保存 12 个模型方案');
    state.profiles[name] = normalizeRoutes(state.routes);
    state.active = name;
  });
}
export function applyModelProfile(input: string): boolean {
  const name = input.trim();
  const read = readModelRouting();
  if (!read.valid) throw Error('模型方案数据损坏，原数据已保留；请检查本机存储。');
  if (!own(read.state.profiles, name)) return false;
  mutate(state => { state.routes = normalizeRoutes(state.profiles[name]); state.active = name; });
  return true;
}
export function clearActiveModelProfile(): ModelRoutingState { return mutate(state => { state.active = ''; }); }
export function removeModelProfile(name: string): ModelRoutingState {
  return mutate(state => { delete state.profiles[name]; if (state.active === name) state.active = ''; });
}
export function clearModelRoutes(): ModelRoutingState { return mutate(state => { state.routes = {}; state.active = ''; }); }
export function routeForTask(slot: ModelRouteSlot): ModelRoute {
  const read = readModelRouting();
  if (!read.valid) throw Error('模型方案数据损坏，请先检查本机存储。');
  return read.state.routes[slot] || {};
}
export function modelProfileDirty(state: ModelRoutingState): boolean {
  return !!state.active && JSON.stringify(state.routes) !== JSON.stringify(state.profiles[state.active]);
}
