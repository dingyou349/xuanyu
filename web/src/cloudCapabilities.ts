/** Build-time capabilities of the configured cloud deployment. */
export const cloudArchivesEnabled = () => import.meta.env.VITE_CLOUD_ARCHIVES_ENABLED !== 'false';
export const cloudConversationSyncEnabled = () => {
  const configured = import.meta.env.VITE_CLOUD_CONVERSATION_SYNC_ENABLED;
  return configured === undefined ? !import.meta.env.PROD && cloudArchivesEnabled() : configured === 'true';
};
export const legacyAiJobsEnabled = () => import.meta.env.VITE_CLOUD_LEGACY_JOBS_ENABLED !== 'false';
