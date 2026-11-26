import Fastify from 'fastify';
import cors from '@fastify/cors';
import { randomBytes } from 'node:crypto';
import type { PersistentAuthRuntime } from '../auth/persistent.js';
import { createPgAuthThrottle, type AuthThrottle } from '../auth/throttle.js';
import type { PgTransactionalDriver } from '../repos/pg/driver.js';
import { query } from '../repos/pg/driver.js';
import { registerConsoleRoutes } from './routes.js';
import { installConsoleErrorHandler } from './http.js';
import { assertConsoleEmailMfaStorage, type ConsoleEmailMfaOptions } from './emailMfa.js';
import { registerQualityRoutes } from '../quality/routes.js';
import { createPersistentOrderRuntime, type PersistentOrderRuntime } from '../orders/persistent.js';
import type { ProviderRegistry } from '../ai/providerRegistry.js';
import type { ProviderCatalogTestResult, ProviderModelTest } from '../ai/internalModelChannel.js';
import type { AiGatewayAdmin } from '../ai/gateway.js';
import type { GatewayActivation } from '../ai/gatewayActivation.js';
import type { createAiUsageAdmin } from '../ai/usageViews.js';

export interface ConsoleServerOptions {
  driver:PgTransactionalDriver;
  auth:PersistentAuthRuntime;
  origins:readonly string[];
  secureCookies?:boolean;
  now?:()=>Date;
  authThrottle?:AuthThrottle;
  emailMfa?:ConsoleEmailMfaOptions;
  logger?:boolean|Record<string,unknown>;
  orders?:PersistentOrderRuntime;
  modelRefresh?:()=>Promise<{configured:boolean;snapshotId?:string}>;
  modelVerify?:(snapshotId:string)=>Promise<{configured:boolean;snapshotId?:string}>;
  providerRegistry?:ProviderRegistry;
  providerTest?:(connectionId:string)=>Promise<ProviderCatalogTestResult>;
  providerModelTest?:ProviderModelTest;
  gatewayAdmin?:AiGatewayAdmin;
  gatewayActivation?:GatewayActivation;
  usageAdmin?:ReturnType<typeof createAiUsageAdmin>;
  quality?:{workerCredentialHash:string;evidenceDirectory:string;artifactDirectory:string};
}

/** A management-only listener in the existing business backend. Public-route policy stays separate. */
export async function createConsoleServer(options:ConsoleServerOptions) {
  if(options.origins.length===0||options.origins.some(origin=>{
    try{const parsed=new URL(origin);return !['http:','https:'].includes(parsed.protocol)||parsed.origin!==origin;}catch{return true;}
  }))throw new Error('Console origins must be explicit HTTP origins');
  await options.driver.query(query('SELECT id,previous_access_hash,previous_refresh_hash FROM admin_console_sessions LIMIT 0'));
  await options.driver.query(query('SELECT admin_version,membership_revision FROM accounts LIMIT 0'));
  await options.driver.query(query('SELECT scope,bucket,subject,attempts FROM auth_rate_usage LIMIT 0'));
  if(options.emailMfa)await assertConsoleEmailMfaStorage(options.driver);
  const app=Fastify({logger:options.logger??false,bodyLimit:1024*1024,exposeHeadRoutes:false,return503OnClosing:true});
  await app.register(cors,{origin:[...options.origins],credentials:true,methods:['GET','POST','PATCH','OPTIONS'],
    allowedHeaders:['Authorization','Content-Type','Idempotency-Key'],maxAge:600});
  installConsoleErrorHandler(app);
  app.addHook('onSend',async(_request,reply,payload)=>{
    reply.header('cache-control','no-store');reply.header('x-content-type-options','nosniff');reply.header('referrer-policy','same-origin');return payload;
  });
  const secret=options.auth.config.jwt.secret?.toString('hex')??randomBytes(32).toString('hex');
  const authThrottle=options.authThrottle??createPgAuthThrottle(options.driver,secret,undefined,options.emailMfa?.dailyLimit);
  const orders=options.orders??createPersistentOrderRuntime({driver:options.driver,resolvePrincipal:options.auth.resolvePrincipal});
  const {authorizeConsole}=registerConsoleRoutes(app,{...options,orders,authThrottle});
  if(options.quality)await registerQualityRoutes(app,{driver:options.driver,authorizeConsole,...options.quality});
  app.get('/healthz',async()=>{
    await options.driver.query(query('SELECT 1'));
    return {ok:true,service:'horosa-admin',persistence:'postgresql'};
  });
  await app.ready();
  return app;
}
