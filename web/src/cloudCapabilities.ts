/** Build-time capabilities of the configured deployment / OSS Community Edition. */

export const isOssEdition = () => import.meta.env.VITE_XUANYU_EDITION === "oss";

export const cloudAccountEnabled = () =>
  !isOssEdition() && import.meta.env.VITE_CLOUD_ACCOUNT_ENABLED !== "false";

export const communityEnabled = () =>
  !isOssEdition() && import.meta.env.VITE_COMMUNITY_ENABLED !== "false";

export const commercialFeaturesEnabled = () =>
  !isOssEdition() && import.meta.env.VITE_COMMERCIAL_ENABLED !== "false";

export const hostedCloudAiEnabled = () =>
  !isOssEdition() && import.meta.env.VITE_HOSTED_CLOUD_AI_ENABLED !== "false";

export const cloudArchivesEnabled = () =>
  !isOssEdition() && import.meta.env.VITE_CLOUD_ARCHIVES_ENABLED !== "false";

export const cloudConversationSyncEnabled = () => {
  if (isOssEdition()) return false;
  const configured = import.meta.env.VITE_CLOUD_CONVERSATION_SYNC_ENABLED;
  return configured === undefined
    ? !import.meta.env.PROD && cloudArchivesEnabled()
    : configured === "true";
};

export const legacyAiJobsEnabled = () =>
  !isOssEdition() && import.meta.env.VITE_CLOUD_LEGACY_JOBS_ENABLED !== "false";
