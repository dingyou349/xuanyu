import { buildServer } from "./app.js";
import { loadConfig, requireProductionSettings } from "./config.js";
import { describeContract } from "./contract.js";
import { ApiError } from "./errors.js";
import { resolveAiDatabaseConfig } from "./ai/database.js";
import { createPgConversationStore } from "./ai/conversations.js";
import { createPgChatQuota, resolveChatQuotaLimits } from "./ai/chatQuota.js";
import { createPgTrialQuota, createTrialGuard, createTurnstileVerifier } from "./ai/trial.js";
import { resolveTrialConfig } from "./ai/trialConfig.js";
import { createPersistentAuthRuntime } from "./auth/persistent.js";
import { createPgAuthThrottle } from "./auth/throttle.js";
import { pruneExpiredAuthData } from "./auth/maintenance.js";
import { assertDiscordOAuthStorage, assertLinuxDoOAuthStorage, assertOAuthStorage, assertQqOAuthStorage,
  createDiscordOAuth, createGitHubOAuth, createGoogleOAuth, createLinuxDoOAuth, createQqOAuth, pruneExpiredOAuth } from "./auth/oauthService.js";
import { assertAccountAvatarStorage, createAccountAvatarRuntime, recordProviderAvatar, type AccountAvatarRuntime } from "./auth/accountAvatar.js";
import { loadDiscordOAuthConfig, loadGitHubOAuthConfig, loadGoogleOAuthConfig, loadLinuxDoOAuthConfig,
  loadOAuthBrowserOrigin, loadQqOAuthConfig } from "./auth/oauthConfig.js";
import { assertEmailAuthenticationStorage, createEmailAuthentication, pruneExpiredEmailChallenges, recordVerifiedEmail } from "./auth/email.js";
import { createEmailCodeSender, loadEmailDeliveryConfig } from "./auth/emailDelivery.js";
import { assertAccountMergeStorage, createAccountMerge } from "./auth/accountMerge.js";
import { resolveUserMemberships } from "./memberships/resolver.js";
import { createPersistentOrderRuntime } from "./orders/persistent.js";
import { createNodePgDriver, createNodePgPool } from "./repos/pg/nodeDriver.js";
import { assertPgChartStorage } from "./repos/pg/charts.js";
import { createInternalModelServer } from './ai/internalModelChannel.js';
import { createProviderChatProbe } from './ai/providerChatStream.js';
import { assertModelPolicyStorage } from './ai/managedModelPolicy.js';
import { loadProviderCrypto } from './ai/providerKeyring.js';
import { createProviderRegistry } from './ai/providerRegistry.js';
import { createProviderNetwork } from './ai/providerNetwork.js';
import { createModelCatalog } from './ai/modelCatalog.js';
import { resolveAiConfig } from './ai/config.js';
import { createLegacyGatewayPreview } from './ai/gatewayActivation.js';
import { createAiGateway } from './ai/gateway.js';

/**
 * 进程入口：config（fail fast）→ buildServer（装配 + 契约断言）→ listen。
 * 默认 127.0.0.1:8091（PORT / HOROSA_PORT 可覆盖），避开 Spring 8088 与 Rust 本地服务 8090。
 */
requireProductionSettings(); // B8-13 生产 fail-fast：缺 JWT 密钥 / 核心地址 / 签名密钥就拒绝启动
const config = loadConfig();
const githubConfig = loadGitHubOAuthConfig(process.env, config.nodeEnv);
const googleConfig = loadGoogleOAuthConfig(process.env, config.nodeEnv);
const discordConfig = loadDiscordOAuthConfig(process.env, config.nodeEnv);
const qqConfig = loadQqOAuthConfig(process.env, config.nodeEnv);
const linuxDoConfig = loadLinuxDoOAuthConfig(process.env, config.nodeEnv);
const emailConfig = loadEmailDeliveryConfig();
const trialConfig = resolveTrialConfig(process.env);
const databaseConfig = resolveAiDatabaseConfig(process.env);
const providerCrypto = loadProviderCrypto(process.env);
if (config.nodeEnv === "production" && !databaseConfig) throw new Error("Production AI PostgreSQL is not configured");
const pool = databaseConfig ? createNodePgPool(databaseConfig, console.warn) : undefined;
if (pool) {
  try {
    // Fail before listening if this database has not been initialized.
    await pool.query("SELECT id FROM accounts LIMIT 0");
    await pool.query("SELECT id FROM sessions LIMIT 0");
    await pool.query("SELECT membership_revision, admin_version FROM accounts LIMIT 0");
    await pool.query("SELECT id FROM products LIMIT 0");
    await pool.query("SELECT id FROM purchase_orders LIMIT 0");
    await pool.query("SELECT id, admin_version FROM entitlements LIMIT 0");
    await pool.query("SELECT id FROM audits LIMIT 0");
    await pool.query("SELECT id FROM admin_membership_grants LIMIT 0");
    await pool.query("SELECT id FROM admin_console_sessions LIMIT 0");
    await pool.query("SELECT id FROM admin_audit_events LIMIT 0");
    await pool.query("SELECT owner_id FROM ai_chat_conversations LIMIT 0");
    if (config.nodeEnv === "production") await pool.query("SELECT quota_day, owner_id, request_count FROM ai_chat_daily_usage LIMIT 0");
    if (config.nodeEnv === "production") await pool.query("SELECT scope, bucket, subject, attempts FROM auth_rate_usage LIMIT 0");
    if (trialConfig) await pool.query("SELECT scope, subject, request_count FROM ai_trial_usage LIMIT 0");
    await assertModelPolicyStorage(createNodePgDriver(pool));
    const registry = await pool.query('SELECT enabled,active_connection_id,active_policy_id FROM admin_ai_provider_registry WHERE singleton=true');
    if (registry.rows.length !== 1 || (registry.rows[0].enabled && (!providerCrypto || !registry.rows[0].active_connection_id || !registry.rows[0].active_policy_id))) throw new Error('Provider registry unavailable');
  } catch {
    await pool.end();
    throw new Error("PostgreSQL, provider keyring, or required management migrations are unavailable");
  }
}
const driver = pool ? createNodePgDriver(pool) : undefined;
let chartDriver: typeof driver;
if (driver) {
  try {
    await assertPgChartStorage(driver);
    chartDriver = driver;
  } catch {
    // Older account databases can still serve authentication before the
    // additive archive schema is installed.
  }
}
if (trialConfig && !driver) throw new Error("Trial requires persistent PostgreSQL");
const quotaLimits = driver ? resolveChatQuotaLimits(process.env) : null;
// Every DB-backed instance must observe the same activation fence. Development
// retains its old unmetered legacy behavior while the switch remains disabled.
const chatQuota = driver ? createPgChatQuota(driver, quotaLimits!, { enforceLegacyDaily: config.nodeEnv === 'production' }) : undefined;
const trialGuard = trialConfig && driver ? createTrialGuard({
  verify: createTurnstileVerifier({ secret: trialConfig.secret, hostnames: trialConfig.hostnames }),
  quota: createPgTrialQuota(driver, trialConfig.hmacSecret, { globalDailyLimit: quotaLimits!.globalDailyLimit,
    globalTrialLimit: trialConfig.globalTrialLimit, identityLimit: 5 }),
}) : undefined;
const authThrottle = (config.nodeEnv === "production" || emailConfig) && driver
  ? createPgAuthThrottle(driver, process.env.HOROSA_JWT_SECRET ?? "", undefined, emailConfig?.provider === "resend" ? 90 : undefined) : undefined;
const auth = driver ? createPersistentAuthRuntime({ driver, consoleAdministration: true }) : undefined;
if (emailConfig && (!driver || !auth || !authThrottle)) throw new Error("Email verification requires persistent PostgreSQL");
let emailStorageReady = false;
if (driver) {
  try { await assertEmailAuthenticationStorage(driver); emailStorageReady = true; }
  catch { /* Additive schema can be applied separately from serving password sign-in. */ }
}
let logEmailDeliveryError = () => {};
const emailAuth = emailConfig && driver && auth && authThrottle && emailStorageReady ? createEmailAuthentication({
  driver, auth, throttle: authThrottle, secret: emailConfig.secret, send: createEmailCodeSender(emailConfig),
  onDeliveryError: () => logEmailDeliveryError(),
  rejectReservedRegistrationEmail: config.nodeEnv === "production",
}) : undefined;
let accountMerge: ReturnType<typeof createAccountMerge> | undefined;
if (emailConfig && emailAuth && driver && auth && chartDriver) {
  try {
    await assertAccountMergeStorage(driver);
    accountMerge = createAccountMerge({ driver, auth, secret: emailConfig.secret });
  } catch {
    // Existing login continues while the account consolidation migration rolls out.
  }
}
let oauthStorageReady = false;
if (driver) {
  try {
    await assertOAuthStorage(driver);
    oauthStorageReady = true;
  } catch {
    // Keep the existing account service available during a database rollout.
  }
}
async function hasProviderStorage(enabled: boolean, validate: typeof assertQqOAuthStorage) {
  if (!enabled || !driver || !auth || !oauthStorageReady) return false;
  try { await validate(driver); return true; }
  catch { return false; }
}
const [discordStorageReady, qqStorageReady, linuxDoStorageReady] = await Promise.all([
  hasProviderStorage(Boolean(discordConfig), assertDiscordOAuthStorage),
  hasProviderStorage(Boolean(qqConfig), assertQqOAuthStorage),
  hasProviderStorage(Boolean(linuxDoConfig), assertLinuxDoOAuthStorage),
]);
let accountAvatar: AccountAvatarRuntime | undefined;
if (driver && auth && oauthStorageReady) {
  try {
    await assertAccountAvatarStorage(driver);
    accountAvatar = createAccountAvatarRuntime(driver, auth.resolvePrincipal);
  } catch {
    // Avatar storage is an additive migration so earlier account databases can still serve sign-in.
  }
}
const oauthPersistence = driver && auth && oauthStorageReady ? {
  driver, auth,
  rejectReservedRegistrationEmail: config.nodeEnv === "production",
  ...(emailStorageReady ? { recordVerifiedEmail } : {}),
  ...(accountAvatar ? { recordProviderAvatar } : {}),
  ...(authThrottle ? {
    admitRegistration: async (ip: string, mailbox: string) => {
      try { await authThrottle.check("register", ip, mailbox); }
      catch (error) {
        if (error instanceof ApiError && error.status === 429) throw error;
        throw new ApiError(503, "AUTH_THROTTLE_UNAVAILABLE", "账号服务暂不可用，请稍后重试");
      }
    },
  } : {}),
} : undefined;
const githubOAuth = githubConfig && oauthPersistence ? createGitHubOAuth({ ...githubConfig, ...oauthPersistence }) : undefined;
const googleOAuth = googleConfig && oauthPersistence ? createGoogleOAuth({ ...googleConfig, ...oauthPersistence }) : undefined;
const discordOAuth = discordConfig && discordStorageReady && oauthPersistence ? createDiscordOAuth({ ...discordConfig, ...oauthPersistence }) : undefined;
const qqOAuth = qqConfig && qqStorageReady && oauthPersistence && emailAuth
  ? createQqOAuth({ ...qqConfig, ...oauthPersistence, registerWithEmailProof: emailAuth.registerWithProof, allowWithoutEmail: Boolean(accountMerge) })
  : undefined;
const linuxDoOAuth = linuxDoConfig && linuxDoStorageReady && oauthPersistence && emailAuth
  ? createLinuxDoOAuth({ ...linuxDoConfig, ...oauthPersistence, registerWithEmailProof: emailAuth.registerWithProof, allowWithoutEmail: Boolean(accountMerge) })
  : undefined;
const orderRuntime = driver && auth ? createPersistentOrderRuntime({ driver, resolvePrincipal: auth.resolvePrincipal }) : undefined;
const providerFetch: typeof fetch = createProviderNetwork().fetch;
const providerCatalog = createModelCatalog(providerFetch);
const providerRegistry = driver && providerCrypto ? createProviderRegistry({ driver, crypto: providerCrypto, catalog: providerCatalog }) : undefined;
const legacyAiConfig = resolveAiConfig(process.env);
if (providerRegistry && legacyAiConfig) await providerRegistry.importLegacy(legacyAiConfig,{skipIfCommerceEnabled:true});
const commerceSecret=process.env.HOROSA_AI_COMMERCE_HMAC_SECRET;
const publicAiGateway=driver && commerceSecret && Buffer.byteLength(commerceSecret,'utf8')>=32
  ? createAiGateway({driver,consentSecret:commerceSecret,
    ...(providerRegistry ? {refreshCandidate:async connectionId=>{const snapshot=await providerRegistry.testConnection(connectionId,providerCatalog);return {connectionId,snapshotId:snapshot.snapshotId};}} : {})})
  : undefined;
const app = await buildServer({ config, logger: { level: config.logLevel },
  ...(driver && auth && orderRuntime ? { auth, orderRuntime, chatStore: createPgConversationStore(driver),
    membershipResolver: (userId: string) => resolveUserMemberships(driver, userId, new Date()),
    modelPolicyStore:{driver,secret:process.env.HOROSA_AI_POLICY_HMAC_SECRET} } : {}),
  ...(chartDriver ? { chartDriver } : {}),
  ...(githubOAuth ? { githubOAuth } : {}),
  ...(googleOAuth ? { googleOAuth } : {}),
  ...(discordOAuth ? { discordOAuth } : {}),
  ...(qqOAuth ? { qqOAuth } : {}),
  ...(linuxDoOAuth ? { linuxDoOAuth } : {}),
  oauthBrowserOrigin: githubOAuth || googleOAuth || discordOAuth || qqOAuth || linuxDoOAuth ? loadOAuthBrowserOrigin() : undefined,
  ...(emailAuth ? { emailAuth } : {}),
  ...(accountMerge ? { accountMerge } : {}),
  ...(accountAvatar ? { accountAvatar } : {}),
  emailRegistrationRequired: Boolean(emailConfig),
  ...(providerRegistry ? { providerRegistry, providerFetch, providerCatalog } : {}),
  ...(publicAiGateway ? { publicAiGateway } : {}),
  ...(chatQuota ? { chatQuota } : {}), ...(trialGuard ? { trialGuard } : {}), ...(authThrottle ? { authThrottle } : {}) });
if (driver && !chartDriver) app.log.warn("Cloud archives are disabled until the PostgreSQL archive schema is ready");
if (githubConfig && !githubOAuth) app.log.warn("GitHub sign-in is disabled until the PostgreSQL OAuth schema is ready");
if (googleConfig && !googleOAuth) app.log.warn("Google sign-in is disabled until the PostgreSQL OAuth schema is ready");
if (discordConfig && !discordOAuth) app.log.warn("Discord sign-in is disabled until the PostgreSQL Discord OAuth schema is ready");
if (qqConfig && !qqOAuth) app.log.warn("QQ sign-in requires the QQ OAuth migration and working email verification");
if (linuxDoConfig && !linuxDoOAuth) app.log.warn("LINUX DO sign-in requires the LINUX DO OAuth migration and working email verification");
if (driver && !accountAvatar) app.log.warn("Account avatars are unavailable until the PostgreSQL avatar schema is ready");
if (emailConfig && !emailAuth) app.log.warn("Email registration is unavailable until its PostgreSQL schema is ready");
logEmailDeliveryError = () => app.log.warn("Email verification delivery failed");
const internalPortRaw=process.env.HOROSA_AI_INTERNAL_PORT, internalSecret=process.env.HOROSA_AI_INTERNAL_SECRET;
if (internalPortRaw || internalSecret) {
  const port=Number(internalPortRaw);
  if (!internalPortRaw || !/^\d+$/.test(internalPortRaw) || !Number.isInteger(port) || port<1024 || port>65535 || !internalSecret || !app.horosa.modelPolicy)
    throw new Error('Internal model channel configuration is incomplete');
  const probeProviderChat=createProviderChatProbe(providerFetch);
  const internal=createInternalModelServer({secret:internalSecret,
    refresh:async()=>{
      const active=providerRegistry ? await providerRegistry.binding() : undefined;
      if (!active?.enabled) return await app.horosa.modelPolicy!.refresh({allowRotation:true});
      if (!active.connectionId) throw new Error('Provider unavailable');
      const snapshot=await providerRegistry!.testConnection(active.connectionId,providerCatalog);
      return {configured:true,snapshotId:snapshot.snapshotId};
    },
    verify:async id=>{
      const active=providerRegistry ? await providerRegistry.binding() : undefined;
      if (!active?.enabled) return await app.horosa.modelPolicy!.verify(id);
      if (!active.connectionId || active.snapshotId!==id) throw new Error('Provider unavailable');
      await providerRegistry!.verifySnapshot(active.connectionId,id);
      return {configured:true,snapshotId:id};
    },
    ...(providerRegistry ? {
      candidateTest:(connectionId,includeModelDetails)=>providerRegistry.testConnection(connectionId,providerCatalog,includeModelDetails),
      candidateVerify:(connectionId,snapshotId)=>providerRegistry.verifySnapshot(connectionId,snapshotId),
      candidateProbe:(connectionId,snapshotId,model)=>providerRegistry.testModel(connectionId,snapshotId,model,probeProviderChat),
      legacyPreview:createLegacyGatewayPreview({driver:driver!,registry:providerRegistry,configuration:()=>resolveAiConfig(process.env),
        catalog:providerCatalog,limits:quotaLimits,quotaEnforced:config.nodeEnv === 'production' && !!chatQuota,
        trial:trialConfig?{enabled:true,globalTrialLimit:trialConfig.globalTrialLimit,identityLimit:5}:{enabled:false},
        verifyLegacyPolicy:id=>app.horosa.modelPolicy!.verify(id)}),
      ...(legacyAiConfig ? {adopt:(expectedPolicyVersion:number)=>providerRegistry.adoptImported(legacyAiConfig,expectedPolicyVersion)} : {}),
    } : {}),
  });
  await new Promise<void>((resolve,reject)=>{internal.once('error',reject);internal.listen(port,'127.0.0.1',()=>resolve());});
  app.addHook('onClose',()=>new Promise<void>((resolve,reject)=>internal.close(error=>error?reject(error):resolve())));
}
let maintenance: Promise<void> | undefined;
let maintenanceTimer: NodeJS.Timeout | undefined;
if (config.nodeEnv === "production" && driver) {
  const runMaintenance = () => {
    if (maintenance) return;
    maintenance = Promise.all([
      pruneExpiredAuthData(driver).catch(() => app.log.warn("Expired authentication data cleanup failed")),
      ...(oauthStorageReady ? [pruneExpiredOAuth(driver).catch(() => app.log.warn("Expired OAuth request cleanup failed"))] : []),
      ...(emailStorageReady ? [pruneExpiredEmailChallenges(driver).catch(() => app.log.warn("Expired email verification cleanup failed"))] : []),
    ]).then(() => undefined)
      .finally(() => { maintenance = undefined; });
  };
  runMaintenance();
  maintenanceTimer = setInterval(runMaintenance, 30 * 60 * 1000);
  maintenanceTimer.unref();
}
if (pool) app.addHook("onClose", async () => {
  if (maintenanceTimer) clearInterval(maintenanceTimer);
  if (maintenance) await maintenance;
  await pool.end();
});

let closing = false;
const shutdown = async (signal: NodeJS.Signals): Promise<void> => {
  if (closing) return;
  closing = true;
  app.log.info({ signal }, "[cloud-node] 收到退出信号，开始优雅停机");
  try {
    await app.close();
    process.exitCode = 0;
  } catch (error) {
    app.log.error({ err: error }, "[cloud-node] 优雅停机失败");
    process.exitCode = 1;
  }
};
process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("SIGINT", () => void shutdown("SIGINT"));

await app.listen({ port: config.port, host: config.host });
const runtime = app.horosa;
app.log.info(
  `[cloud-node] 已监听 http://${config.host}:${config.port}（${describeContract(runtime.contract)}；` +
    `已实现 ${runtime.routes.filter((route) => route.implemented).length}，` +
    `501 桩 ${runtime.routes.filter((route) => !route.implemented).length}，非契约探针 ${runtime.extraRoutes.length}）`,
);
