/** Older custom-model fingerprints did not include every request setting. */
export function isLegacyCustomModelIdentity(mode: string, identity: string): boolean {
  return mode === 'custom' && /^[a-f0-9]{64}$/i.test(identity);
}

export function isCurrentCustomModelIdentity(identity: string): boolean {
  return /^v2:[a-f0-9]{64}$/i.test(identity);
}

export const LEGACY_TASK_MODEL_MESSAGE = '旧版任务未记录完整模型设置，请确认当前模型后手动继续。';
