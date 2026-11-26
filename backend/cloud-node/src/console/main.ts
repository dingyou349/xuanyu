import { createHash, randomBytes } from 'node:crypto';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createPersistentAuthRuntime } from '../auth/persistent.js';
import { createEmailCodeSender, loadEmailDeliveryConfig } from '../auth/emailDelivery.js';
import { resolveConsoleDatabaseConfig, resolveConsoleOrigins, resolveConsoleProjectRoot } from './config.js';
import { createNodePgDriver, createNodePgPool } from '../repos/pg/nodeDriver.js';
import { createConsoleServer } from './server.js';
import { createInternalModelRefresh, createInternalModelVerify, createInternalProviderTest, createInternalProviderVerify, createInternalLegacyPreview, createInternalProviderChatProbe } from '../ai/internalModelChannel.js';
import { loadProviderCrypto } from '../ai/providerKeyring.js';
import { createProviderRegistry } from '../ai/providerRegistry.js';
import { createAiGatewayAdmin } from '../ai/gateway.js';
import { createGatewayActivation } from '../ai/gatewayActivation.js';
import { verifyActivationStorage } from './cli.js';
import { createAiUsageAdmin } from '../ai/usageViews.js';

const production=process.env.NODE_ENV==='production';
const database=resolveConsoleDatabaseConfig(process.env);
const secureCookies=production||process.env.HOROSA_ADMIN_SECURE_COOKIES==='true';
const origins=resolveConsoleOrigins(process.env);
const rawPort=process.env.HOROSA_ADMIN_PORT??'8093',port=Number(rawPort);
if(!/^\d+$/.test(rawPort)||!Number.isInteger(port)||port<1024||port>65535)throw new Error('Invalid management port');
const adminRoot=resolveConsoleProjectRoot(process.env,resolve(dirname(fileURLToPath(import.meta.url)),'../../../../..'));
const workerToken=process.env.HOROSA_QUALITY_WORKER_TOKEN;
if(workerToken!==undefined&&Buffer.byteLength(workerToken)<32)throw new Error('Quality worker credential must be at least 32 bytes');
const pool=createNodePgPool(database,console.warn);
const driver=createNodePgDriver(pool);
const auth=createPersistentAuthRuntime({driver,consoleAdministration:true});
const modelOrigin=process.env.HOROSA_AI_INTERNAL_ORIGIN,modelChannelSecret=process.env.HOROSA_AI_INTERNAL_SECRET;
const modelRefresh=modelOrigin&&modelChannelSecret?createInternalModelRefresh({origin:modelOrigin,secret:modelChannelSecret}):undefined;
const modelVerify=modelOrigin&&modelChannelSecret?createInternalModelVerify({origin:modelOrigin,secret:modelChannelSecret}):undefined;
const providerTest=modelOrigin&&modelChannelSecret?createInternalProviderTest({origin:modelOrigin,secret:modelChannelSecret}):undefined;
const providerVerify=modelOrigin&&modelChannelSecret?createInternalProviderVerify({origin:modelOrigin,secret:modelChannelSecret}):undefined;
const providerModelTest=modelOrigin&&modelChannelSecret?createInternalProviderChatProbe({origin:modelOrigin,secret:modelChannelSecret}):undefined;
const legacyPreview=modelOrigin&&modelChannelSecret?createInternalLegacyPreview({origin:modelOrigin,secret:modelChannelSecret}):undefined;
const providerCrypto=loadProviderCrypto(process.env);
const providerRegistry=providerCrypto?createProviderRegistry({driver,crypto:providerCrypto,verifyCandidate:providerVerify,
  allowInitialActivation:process.env.HOROSA_AI_ALLOW_INITIAL_PROVIDER==='1'}):undefined;
const gatewayAdmin=providerCrypto?createAiGatewayAdmin({driver,crypto:providerCrypto,verifyCandidate:providerVerify}):undefined;
const gatewayActivation=createGatewayActivation({driver,crypto:providerCrypto,legacyPreview,verifyStorage:verifyActivationStorage});
const commerceSecret=process.env.HOROSA_AI_COMMERCE_HMAC_SECRET;
const usageAdmin=commerceSecret&&Buffer.byteLength(commerceSecret,'utf8')>=32?createAiUsageAdmin({driver,secret:commerceSecret}):undefined;
let app;
try {
  const emailConfig=loadEmailDeliveryConfig();
  const providerState=await driver.query({text:'SELECT enabled FROM admin_ai_provider_registry WHERE singleton=true'});
  const state=providerState.rows[0];
  if(providerState.rows.length!==1 || !state || ((state.enabled===true||state.enabled==='t')&&!providerRegistry))throw new Error('Provider keyring unavailable');
  app=await createConsoleServer({driver,auth,origins,secureCookies,logger:{level:process.env.LOG_LEVEL??'info',redact:['req.headers.authorization','req.headers.cookie','res.headers.set-cookie']},
    emailMfa:emailConfig?{secret:emailConfig.secret,send:createEmailCodeSender(emailConfig),dailyLimit:emailConfig.provider==='resend'?90:undefined}:{},
    ...(modelRefresh&&modelVerify?{modelRefresh,modelVerify}:{}),
    ...(providerRegistry ? {providerRegistry,providerTest,providerModelTest} : {}),
    ...(gatewayAdmin ? {gatewayAdmin} : {}),
    gatewayActivation,
    ...(usageAdmin?{usageAdmin}:{}),
    quality:{workerCredentialHash:createHash('sha256').update(workerToken??randomBytes(48).toString('base64url')).digest('hex'),
      evidenceDirectory:resolve(adminRoot,'docs/design/evidence'),artifactDirectory:resolve(adminRoot,'.runtime/quality-artifacts')}});
  app.addHook('onClose',()=>pool.end());
  await app.listen({host:'127.0.0.1',port});
} catch {
  await pool.end();
  throw new Error('Management startup failed: verify database schema, explicit origins, and runtime configuration');
}
let closing=false;
const stop=async()=>{if(closing)return;closing=true;await app.close();};
process.on('SIGINT',()=>void stop());
process.on('SIGTERM',()=>void stop());
