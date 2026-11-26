export interface ResumePreferences { enabled: boolean; lastId: string }

export function resumePreferenceKey(ownerId?: string | null) {
  return `horosa.ai.resume.v1.${ownerId ? `account.${encodeURIComponent(ownerId)}` : 'anonymous'}`;
}

export function loadResumePreferences(ownerId?: string | null): ResumePreferences {
  try {
    const value = JSON.parse(localStorage.getItem(resumePreferenceKey(ownerId)) || 'null');
    if (value && value.enabled === true && typeof value.lastId === 'string')
      return { enabled: true, lastId: value.lastId };
  } catch { /* Unreadable settings cannot select an unintended conversation. */ }
  return { enabled: false, lastId: '' };
}

export function saveResumePreferences(ownerId: string | null | undefined, preferences: ResumePreferences): boolean {
  try {
    localStorage.setItem(resumePreferenceKey(ownerId), JSON.stringify({
      enabled: preferences.enabled, lastId: preferences.enabled ? preferences.lastId : '',
    }));
    return true;
  } catch { return false; }
}
