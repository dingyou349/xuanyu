export interface PersonalStyleLayers { bySubject: Record<string, string>; byTechnique: Record<string, string> }
export interface PersonalStyleLayersRead { layers: PersonalStyleLayers; valid: boolean }
export const PERSONAL_STYLE_LAYERS_KEY = 'xuanyu.ai.personalStyle.layers.v1';
export const PERSONAL_STYLE_LAYERS_EVENT = 'xuanyu:ai-personal-style-layers-changed';
export const PERSONAL_LAYER_LIMIT = 2000;
export const PERSONAL_SESSION_LIMIT = 1000;
const COMPOSED_LIMIT = 6000;
const empty = (): PersonalStyleLayers => ({ bySubject: {}, byTechnique: {} });

function validMap(map: unknown): map is Record<string, string> {
  if (!map || typeof map !== 'object' || Array.isArray(map)) return false;
  const entries = Object.entries(map);
  return entries.length <= 200 && entries.every(([key, value]) => key.length > 0 && key.length <= 320 &&
    !['__proto__', 'constructor', 'prototype'].includes(key) && typeof value === 'string' && value.length <= PERSONAL_LAYER_LIMIT);
}
export function loadPersonalStyleLayers(): PersonalStyleLayersRead {
  try {
    const raw = localStorage.getItem(PERSONAL_STYLE_LAYERS_KEY);
    if (raw === null) return { layers: empty(), valid: true };
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== 'object' || !('bySubject' in value) || !('byTechnique' in value) ||
      !validMap(value.bySubject) || !validMap(value.byTechnique)) throw Error('invalid');
    return { layers: { bySubject: value.bySubject, byTechnique: value.byTechnique }, valid: true };
  } catch { return { layers: empty(), valid: false }; }
}
export function savePersonalStyleLayer(scope: 'subject' | 'technique', id: string, text: string): PersonalStyleLayers {
  const current = loadPersonalStyleLayers();
  if (!current.valid) throw Error('本机分层口径无法读取');
  if (!id || id.length > 320 || ['__proto__', 'constructor', 'prototype'].includes(id)) throw Error('口径目标无效');
  const name = scope === 'subject' ? 'bySubject' : 'byTechnique';
  const map = { ...current.layers[name] };
  const clean = text.trim().slice(0, PERSONAL_LAYER_LIMIT);
  if (clean) map[id] = clean; else delete map[id];
  if (!validMap(map)) throw Error('分层口径已达上限');
  const layers = { ...current.layers, [name]: map };
  localStorage.setItem(PERSONAL_STYLE_LAYERS_KEY, JSON.stringify(layers));
  window.dispatchEvent(new Event(PERSONAL_STYLE_LAYERS_EVENT));
  return layers;
}
export function styleSubjectKey(id: string, type: 'chart' | 'case'): string { return id ? `${type}:${id}` : ''; }

/** Global, current subject, selected techniques and current conversation, in that order. */
export function composePersonalStyle(globalText: string, layers: PersonalStyleLayers, context: {
  subjectKey: string; subjectTitle: string; techniques: Array<{ key: string; name: string }>; sessionText: string;
}): string {
  const parts: string[] = [];
  const global = globalText.trim();
  if (global) parts.push(global);
  const subject = context.subjectKey && Object.hasOwn(layers.bySubject, context.subjectKey) ? layers.bySubject[context.subjectKey] : '';
  if (subject?.trim()) parts.push(`## 命主口径${context.subjectTitle ? `（${context.subjectTitle.slice(0, 40)}）` : ''}\n${subject.trim()}`);
  const seen = new Set<string>();
  for (const technique of context.techniques) {
    if (seen.has(technique.key)) continue;
    seen.add(technique.key);
    const text = Object.hasOwn(layers.byTechnique, technique.key) ? layers.byTechnique[technique.key] : '';
    if (text?.trim()) parts.push(`## 技法口径 · ${technique.name.slice(0, 80)}\n${text.trim()}`);
  }
  if (context.sessionText.trim()) parts.push(`## 本会话口径\n${context.sessionText.trim().slice(0, PERSONAL_SESSION_LIMIT)}`);
  return parts.join('\n\n').slice(0, COMPOSED_LIMIT);
}
