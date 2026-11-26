import type { FastifyInstance, FastifyRequest } from 'fastify';
import { createConsoleAuth, type ConsoleAuthOptions } from './auth.js';
import { createConsoleBusiness } from './business.js';
import { commandKey, idOf, ConsoleError, objectBody } from './http.js';
import { createConsoleRefunds } from './refunds.js';
import { createModelPolicyAdmin } from './modelPolicyAdmin.js';
import type { PersistentOrderRuntime } from '../orders/persistent.js';
import type { ProviderRegistry } from '../ai/providerRegistry.js';
import type { ProviderCatalogTestResult, ProviderModelTest } from '../ai/internalModelChannel.js';
import { validServerModel } from '../ai/modelCatalog.js';
import type { AiGatewayAdmin } from '../ai/gateway.js';
import type { GatewayActivation } from '../ai/gatewayActivation.js';
import { createAiUsageViews, type createAiUsageAdmin } from '../ai/usageViews.js';

export function registerConsoleRoutes(app:FastifyInstance,options:ConsoleAuthOptions&{orders:PersistentOrderRuntime;modelRefresh?:()=>Promise<{configured:boolean;snapshotId?:string}>;modelVerify?:(snapshotId:string)=>Promise<{configured:boolean;snapshotId?:string}>;
  providerRegistry?:ProviderRegistry;providerTest?:(connectionId:string)=>Promise<ProviderCatalogTestResult>;providerModelTest?:ProviderModelTest;gatewayAdmin?:AiGatewayAdmin;gatewayActivation?:GatewayActivation;
  usageAdmin?:ReturnType<typeof createAiUsageAdmin>}) {
  const auth=createConsoleAuth(options);
  const business=createConsoleBusiness({driver:options.driver,now:options.now});
  const refunds=createConsoleRefunds({driver:options.driver,orders:options.orders,now:options.now});
  const models=createModelPolicyAdmin({driver:options.driver,refresh:options.modelRefresh,verify:options.modelVerify});
  const usage=createAiUsageViews({driver:options.driver});
  const base='/api/v1/admin/console';
  const providers=()=>{if(!options.providerRegistry)throw new ConsoleError(503,'PROVIDER_UNAVAILABLE','提供方管理尚未配置');return options.providerRegistry;};
  const gateway=()=>{if(!options.gatewayAdmin)throw new ConsoleError(503,'AI_GATEWAY_UNAVAILABLE','模型管理尚未配置');return options.gatewayAdmin;};
  const activation=()=>{if(!options.gatewayActivation)throw new ConsoleError(503,'AI_GATEWAY_UNAVAILABLE','启用预览尚未配置');return options.gatewayActivation;};
  const params=(request:FastifyRequest)=>request.query as Record<string,unknown>;
  const command=async(request:FastifyRequest)=>{
    const actor=await auth.authorizeConsole(request);
    return {userId:actor.userId,requestId:request.id,idempotencyKey:commandKey(request)};
  };
  app.post(base+'/session/login',(request,reply)=>auth.login(request,reply));
  app.post(base+'/session/login/email',(request,reply)=>auth.completeEmailLogin(request,reply));
  app.post(base+'/session/recovery/code',request=>auth.requestPasswordRecovery(request));
  app.post(base+'/session/recovery/complete',(request,reply)=>auth.completePasswordRecovery(request,reply));
  app.addHook('preClose',auth.stopRecoveryDeliveries);
  app.post(base+'/session/refresh',(request,reply)=>auth.refresh(request,reply));
  app.post(base+'/session/logout',(request,reply)=>auth.logout(request,reply));
  app.post(base+'/session/password',(request,reply)=>auth.changePassword(request,reply));
  app.get(base+'/session/email-mfa',request=>auth.emailMfaStatus(request));
  app.post(base+'/session/email-mfa/code',request=>auth.requestEmailEnrollment(request));
  app.post(base+'/session/email-mfa/confirm',(request,reply)=>auth.confirmEmailEnrollment(request,reply));
  app.get(base+'/session',request=>auth.session(request));
  app.get(base+'/overview',async request=>{await auth.authorizeConsole(request);return business.overview();});
  app.get(base+'/users',async request=>{await auth.authorizeConsole(request);return business.listUsers(params(request));});
  app.get(base+'/users/:id',async request=>{await auth.authorizeConsole(request);return business.getUser(idOf(request));});
  app.patch(base+'/users/:id/status',async request=>{
    const actor=await command(request);return business.setUserStatus(idOf(request),request.body,actor);
  });
  app.post(base+'/users/:id/sessions/revoke',async request=>{
    const actor=await command(request);return business.revokeUserSessions(idOf(request),request.body,actor);
  });
  app.get(base+'/memberships',async request=>{await auth.authorizeConsole(request);return business.listMemberships(params(request));});
  app.get('/api/v2/admin/console/benefits',async request=>{await auth.authorizeConsole(request);return business.listBenefits(params(request));});
  app.post(base+'/memberships/preview',async request=>{await auth.authorizeConsole(request);return business.previewMembership(request.body);});
  app.post(base+'/memberships',async request=>{
    const actor=await command(request);return business.createMembership(request.body,actor);
  });
  app.post(base+'/memberships/:id/revoke',async request=>{
    const actor=await command(request);return business.revokeMembership(idOf(request),request.body,actor);
  });
  app.get(base+'/products',async request=>{await auth.authorizeConsole(request);return business.listProducts();});
  app.post(base+'/products',async request=>{const actor=await command(request);return business.createProduct(request.body,actor);});
  app.patch(base+'/products/:id',async request=>{const actor=await command(request);return business.updateProduct(idOf(request),request.body,actor);});
  app.get('/api/v2/admin/console/products/:id/ai-rule',async request=>{await auth.authorizeConsole(request);return business.getProductAiRule(idOf(request));});
  app.post('/api/v2/admin/console/products/:id/ai-rule',async request=>{const actor=await command(request);return business.publishProductRule(idOf(request),request.body,actor);});
  app.get(base+'/models',async request=>{await auth.authorizeConsole(request);return models.get();});
  app.post(base+'/models/refresh',async request=>{await auth.authorizeConsole(request);return models.refresh();});
  app.post(base+'/models/policy',async request=>{const actor=await command(request);return models.change(request.body,actor);});
  app.get(base+'/providers',async request=>{await auth.authorizeConsole(request);const registry=providers();return {items:await registry.list(),binding:await registry.binding()};});
  app.get(base+'/providers/:id/versions',async request=>{await auth.authorizeConsole(request);return providers().versions(idOf(request));});
  app.post(base+'/providers',async request=>{const actor=await command(request);return providers().save(request.body,actor);});
  app.post(base+'/providers/:id/delete',async request=>{const actor=await command(request);return providers().remove(idOf(request),request.body,actor);});
  app.post(base+'/providers/connections/:id/test',async request=>{
    await auth.authorizeConsole(request);const connectionId=idOf(request),registry=providers();
    if(!options.providerTest)throw new ConsoleError(503,'PROVIDER_UNAVAILABLE','可信 AI 服务暂不可用');
    let result:ProviderCatalogTestResult;try{result=await options.providerTest(connectionId);}catch{throw new ConsoleError(503,'PROVIDER_UNAVAILABLE','提供方连接测试未完成');}
    if(result.connectionId!==connectionId)throw new ConsoleError(503,'PROVIDER_UNAVAILABLE','提供方连接测试未完成');
    const snapshot=await registry.getSnapshot(connectionId,result.snapshotId);
    const available = new Set(snapshot.models);
    const modelDetails=result.modelDetails?.filter(model=>available.has(model.id));
    return {...snapshot,...(modelDetails?.length ? {modelDetails} : {})};
  });
  app.post(base+'/providers/connections/:id/test-model',async request=>{
    await auth.authorizeConsole(request);
    const connectionId=idOf(request), body=objectBody(request.body);
    const {snapshotId, model}=body;
    if(Object.keys(body).some(key=>key!=='snapshotId'&&key!=='model')||typeof snapshotId!=='string'||!/^[-a-f0-9]{36}$/i.test(snapshotId)||!validServerModel(model))
      throw new ConsoleError(400,'INVALID_INPUT','请选择上游目录中的模型');
    if(!options.providerModelTest) throw new ConsoleError(503,'PROVIDER_UNAVAILABLE','AI 服务尚未启用流式测试');
    const snapshot=await providers().getSnapshot(connectionId,snapshotId).catch(()=>null);
    if(!snapshot || !snapshot.models.includes(model)) throw new ConsoleError(409,'PROVIDER_CATALOG_CHANGED','请刷新上游目录后重新测试');
    try { return await options.providerModelTest(connectionId,snapshotId,model); }
    catch { throw new ConsoleError(503,'PROVIDER_UNAVAILABLE','可信 AI 服务未完成流式测试'); }
  });
  app.post(base+'/providers/policies',async request=>{const actor=await command(request);return providers().savePolicy(request.body,actor);});
  app.post(base+'/providers/activate',async request=>{const actor=await command(request);return providers().activate(request.body,actor);});
  app.post('/api/v2/admin/console/ai/models',async request=>{const actor=await command(request);return gateway().saveModel(request.body,actor);});
  app.get('/api/v2/admin/console/ai/models',async request=>{await auth.authorizeConsole(request);return gateway().listModels(params(request).after);});
  app.post('/api/v2/admin/console/ai/prices',async request=>{const actor=await command(request);return gateway().savePrice(request.body,actor);});
  app.get('/api/v2/admin/console/ai/prices',async request=>{await auth.authorizeConsole(request);return gateway().listPrices(params(request).after);});
  app.post('/api/v2/admin/console/ai/settings',async request=>{const actor=await command(request);return gateway().changeSettings(request.body,actor);});
  app.get('/api/v2/admin/console/ai/settings',async request=>{await auth.authorizeConsole(request);return gateway().getSettings();});
  app.get('/api/v2/admin/console/ai/activation/preview',async request=>{await auth.authorizeConsole(request);return activation().preview();});
  app.get('/api/v2/admin/console/ai/usage',async request=>{await auth.authorizeConsole(request);return usage.admin(params(request));});
  app.post('/api/v2/admin/console/ai/usage/:id/resolve',async request=>{
    const actor=await command(request);
    if(!options.usageAdmin)throw new ConsoleError(503,'AI_USAGE_UNAVAILABLE','用量核对尚未配置');
    return options.usageAdmin.resolve(idOf(request),request.body,actor);
  });
  app.post('/api/v2/admin/console/ai/activation/capabilities',async request=>{const actor=await command(request);return activation().confirmCapabilities(request.body,actor);});
  app.post('/api/v2/admin/console/ai/activation',async request=>{const actor=await command(request);return activation().enable(request.body,actor);});
  app.get(base+'/orders',async request=>{await auth.authorizeConsole(request);return business.listOrders(params(request));});
  app.post(base+'/orders/:id/refund',async request=>{
    const actor=await command(request);return refunds.requestRefund(idOf(request),request.body,actor);
  });
  app.get(base+'/audits',async request=>{await auth.authorizeConsole(request);return business.listAudits(params(request));});
  return {authorizeConsole:auth.authorizeConsole};
}
