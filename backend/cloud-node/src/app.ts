import { registerAiCommerceRoutes } from "./ai/commerce.js";
import { createAiUsageViews } from './ai/usageViews.js';
import { createAnalysisSources } from './ai/analysisSources.js';
import { createAiUserModels } from './ai/userModels.js';
import { lockAiAdmissionSwitch } from './ai/admissionSwitch.js';
import type { AiGateway } from './ai/gateway.js';
import cors from "@fastify/cors";
import { publicCloudV2Route } from "../../../shared/api/public-cloud-v2.mjs";
import { registerPublicResponsePolicy } from "./http/publicBoundary.js";
import Fastify, { LogController, type FastifyInstance, type FastifyReply, type FastifyRequest } from "fastify";

import { createAiRuntime } from "./ai/runtime.js";
import { createChatHandlers } from "./ai/chatRoutes.js";
import { createModelCatalog, type ModelCatalog } from "./ai/modelCatalog.js";
import { createManagedModelPolicy, type ManagedModelPolicy } from './ai/managedModelPolicy.js';
import { query, type PgTransactionalDriver } from './repos/pg/driver.js';
import type { AiConfig } from "./ai/config.js";
import type { ConversationStore } from "./ai/conversations.js";
import type { ChatQuota } from "./ai/chatQuota.js";
import type { TrialGuard } from "./ai/trial.js";
import type { PersistentAuthRuntime } from "./auth/persistent.js";
import type { AuthThrottle, AuthThrottleAction } from "./auth/throttle.js";
import type { AccountAvatarRuntime } from "./auth/accountAvatar.js";
import { asObject, emailField } from "./auth/input.js";
import { registrationMailbox } from "./auth/registrationEmail.js";
import { createAuthRuntime } from "./auth/runtime.js";
import { CLOUD_ARCHIVE_ROUTE_KEYS, archiveStorageUnavailable, cloudArchiveRouteAllowed, createChartsRuntime } from "./charts/runtime.js";
import { createPersistentChartArchive, type ChartArchiveLimits } from "./charts/persistent.js";
import { loadConfig, type CloudConfig } from "./config.js";
import { describeContract, loadContract, type ContractSummary, type HttpMethod } from "./contract.js";
import { ApiError, apiErrors, fromFastifyError } from "./errors.js";
import { resolvePaymentBodyLimitBytes } from "./lib/paymentBodyLimit.js";
import { respondJson } from "./lib/rawJson.js";
import type { Membership } from "./memberships/resolver.js";
import type { PersistentOrderRuntime } from "./orders/persistent.js";
import { createOrderRuntime, type OrderRuntime } from "./orders/runtime.js";
import { createPcRuntime } from "./pc/runtime.js";
import { createPcSchema } from "./pc/schema.js";
import { loadPaymentsSettings, type PaymentsSettings } from "./payments/config.js";
import { createAlipayNotifyHandler, createWechatNotifyHandler } from "./payments/handlers.js";
import type { PaymentSink } from "./payments/types.js";
import { createPredictRuntime } from "./predict/runtime.js";
import { createMemoryAiJobRepository } from "./repositories/aiJobs.js";
import { createMemoryChartRepository } from "./repositories/charts.js";
import { createAdminHandlers, createAdminStores } from "./routes/admin.js";
import { ACCOUNT_AVATAR_ROUTE_KEYS, createAccountAvatarHandlers, isAccountAvatarRoute } from "./routes/accountAvatar.js";
import {
  registerContractRoutes,
  type RawBodyRouteHandler,
  type RegisteredRoute,
  type RouteHandler,
} from "./routes/contract.js";
import { createHealthHandler, NON_CONTRACT_ROUTES, registerExtraRoutes, type RegisteredExtraRoute } from "./routes/health.js";
import { createOAuthHandlers, isBrowserOAuthRequest, isOAuthRoute, OAUTH_CALLBACK_CSP, OAUTH_ROUTE_KEYS, oauthProviderForPath, type OAuthRuntime } from "./routes/oauth.js";
import { createEmailAuthHandlers, EMAIL_AUTH_ROUTE_KEYS, isEmailAuthRoute } from "./routes/emailAuth.js";
import type { AccountMerge } from "./auth/accountMerge.js";
import type { EmailAuthentication } from "./auth/email.js";
import { createAiFacts } from "./services/aiFacts.js";
import { createAiProvider } from "./services/aiProvider.js";
import { createProviderNetwork } from "./ai/providerNetwork.js";
import type { ProviderRegistry } from "./ai/providerRegistry.js";
import { createCalculationAdmission } from "./services/admission.js";
import { createCoreProxy } from "./services/coreProxy.js";
import { loadCoreSettings } from "./services/coreSettings.js";
import { createPcSourceRelease } from "./services/pcSourceRelease.js";

/**
 * buildServer：进程内装配（不 listen），因此测试全部走 fastify.inject()（设计文档 §3.4 / §11.1）。
 * 装配顺序：config → contract（唯一真值）→ CORS → 契约派生路由 → 非契约探针 → 错误口径。
 */

export interface HorosaRuntime {
  readonly config: CloudConfig;
  readonly contract: ContractSummary;
  readonly routes: readonly RegisteredRoute[];
  readonly extraRoutes: readonly RegisteredExtraRoute[];
  readonly startedAt: number;
  readonly modelPolicy?: ManagedModelPolicy;
  readonly providerRegistry?: ProviderRegistry;
  readonly providerCatalog?: ModelCatalog;
}

declare module "fastify" {
  interface FastifyInstance {
    horosa: HorosaRuntime;
  }
}

export interface BuildServerOptions {
  /** Explicitly supplied PostgreSQL account/session runtime. */
  readonly auth?: PersistentAuthRuntime;
  readonly accountAvatar?: AccountAvatarRuntime;
  readonly githubOAuth?: OAuthRuntime;
  readonly googleOAuth?: OAuthRuntime;
  readonly discordOAuth?: OAuthRuntime;
  readonly qqOAuth?: OAuthRuntime;
  readonly linuxDoOAuth?: OAuthRuntime;
  readonly oauthBrowserOrigin?: string;
  readonly emailAuth?: EmailAuthentication;
  readonly accountMerge?: AccountMerge;
  readonly emailRegistrationRequired?: boolean;
  /** Database for cloud archives. A persistent principal resolver is also required. */
  readonly chartDriver?: PgTransactionalDriver;
  readonly chartLimits?: ChartArchiveLimits;
  /** The business order runtime and its callback sink must share one store. */
  readonly orderRuntime?: OrderRuntime | PersistentOrderRuntime;
  /** Explicit opt-in for the authenticated combined purchase/manual read model. */
  readonly membershipResolver?: (userId: string) => Promise<readonly Membership[]>;
  readonly chatStore?: ConversationStore;
  readonly chatQuota?: ChatQuota;
  readonly trialGuard?: TrialGuard;
  readonly authThrottle?: AuthThrottle;
  /** Restricted account/chat surface; production always enables it. */
  readonly publicApi?: boolean;
  readonly chatConfig?: () => AiConfig | null;
  readonly chatFetch?: typeof fetch;
  readonly providerRegistry?: ProviderRegistry;
  readonly providerFetch?: typeof fetch;
  readonly providerCatalog?: ModelCatalog;
  readonly modelPolicyStore?: { driver:PgTransactionalDriver; secret?:string };
  readonly publicAiGateway?: AiGateway;
  readonly config?: CloudConfig;
  readonly contract?: ContractSummary;
  readonly logger?: boolean | Record<string, unknown>;
  /** 测试可注入固定启动时间，避免 /healthz uptimeMs 抖动 */
  readonly startedAt?: number;
  /**
   * 各域已实现处理器（key = "<METHOD> <path>"）的注入覆盖层。
   * 目的：B8-2/B8-3 多域并行时，各域只新增自己的 handlers 模块 + 用本选项跑测试，
   * 默认表由 Lead 统一合并，避免多人同时改同一张字面量表产生写冲突。
   */
  readonly implemented?: Readonly<Record<string, RouteHandler | RawBodyRouteHandler>>;
  /** 支付渠道配置（默认从 HOROSA_WECHAT_* / HOROSA_ALIPAY_* 读取；配置不全时回调返回 503） */
  readonly payments?: PaymentsSettings;
  /**
   * 支付回调确认端口。默认 = 本进程订单服务（createOrderRuntime().sink，见 :100-104），
   * 因此回调确认的订单与 /api/v1/orders* 落在同一个仓储里；显式传入可替换（测试用假 sink，
   * 或 B8-4 之后切到别的落库实现）。
   */
  readonly paymentSink?: PaymentSink;
  /** 测试可注入固定时钟（秒），用于微信时间戳容差判定 */
  readonly nowSeconds?: () => number;
  /**
   * 支付回调路由级体限（字节）。默认由 HOROSA_PAYMENT_BODY_LIMIT_BYTES 决定（缺省 256KiB），
   * 非法环境变量在此抛 ConfigError 使启动失败；测试可显式注入绕过环境变量。
   */
  readonly paymentBodyLimitBytes?: number;
}

export async function buildServer(options: BuildServerOptions = {}): Promise<FastifyInstance> {
  const config = options.config ?? loadConfig();
  const publicApi = config.nodeEnv === "production" || options.publicApi === true;
  const chartDriver = options.auth ? options.chartDriver : undefined;
  const oauthRuntimes = {
    github: options.githubOAuth, google: options.googleOAuth, discord: options.discordOAuth,
    qq: options.qqOAuth, linuxdo: options.linuxDoOAuth,
  };
  const hasOAuth = Object.values(oauthRuntimes).some(Boolean);
  const oauthBrowserOrigin = hasOAuth ? options.oauthBrowserOrigin : undefined;
  if (oauthBrowserOrigin && !config.corsOrigins.includes(oauthBrowserOrigin)) {
    throw new Error("Browser OAuth origin must be allowed by CORS");
  }
  if (hasOAuth && !options.auth) throw new Error("OAuth requires persistent accounts");
  if (options.emailAuth && (!options.auth || !options.authThrottle)) throw new Error("Email verification requires persistent accounts and safeguards");
  if (options.accountAvatar && options.accountAvatar.resolvePrincipal !== options.auth?.resolvePrincipal) {
    throw new Error("Account avatar storage requires the persistent account principal resolver");
  }
  if (config.nodeEnv === "production" && !["127.0.0.1", "::1"].includes(config.host)) {
    throw new Error("Production public API must bind to a loopback address");
  }
  if (publicApi && (!options.chatQuota || !options.authThrottle)) {
    throw new Error("Public API requires persistent chat quota and authentication safeguards");
  }
  if (config.nodeEnv === "production" && (!options.auth || !options.chatStore)) {
    throw new Error("Production public API requires persistent accounts and conversation storage");
  }
  const contract = options.contract ?? loadContract({ repoRoot: config.repoRoot, specPath: config.specPath });
  const payments = options.payments ?? loadPaymentsSettings(process.env);
  // 体限在装配期解析：环境变量非法 → 直接启动失败，而不是等到第一个回调请求
  const paymentBodyLimitBytes = options.paymentBodyLimitBytes ?? resolvePaymentBodyLimitBytes(process.env);
  const startedAt = options.startedAt ?? Date.now();

  const app = Fastify({
    logger: options.logger ?? false,
    logController: new LogController({ disableRequestLogging: request => publicApi || Boolean(oauthProviderForPath(pathnameOf(request.url), "callback")) }),
    bodyLimit: config.bodyLimitBytes,
    exposeHeadRoutes: false,
    return503OnClosing: true,
    // Only the same-host reverse proxy may supply the client address. The
    // proxy must overwrite X-Forwarded-For and reject untrusted origins.
    ...(publicApi ? { trustProxy: ["127.0.0.1", "::1"] } : {}),
  });

  if (publicApi) registerPublicResponsePolicy(app);

  const corsOptions: cors.FastifyCorsOptions = {
    origin: config.corsOrigins.length > 0 ? [...config.corsOrigins] : false,
    methods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Authorization", "Content-Type"],
    credentials: false,
    maxAge: 600,
  };
  await app.register(cors, oauthBrowserOrigin ? {
    ...corsOptions,
    delegator: async (request: FastifyRequest) => ({
      ...corsOptions,
      credentials: isBrowserOAuthRequest(pathnameOf(request.url), request.headers.origin, oauthBrowserOrigin),
    }),
  } : corsOptions);

  // All domains use the same account and session stores to resolve the principal.
  const auth = options.auth ?? createAuthRuntime();
  const cloudArchiveUnavailable: RouteHandler = async (request, reply) => {
    reply.header("Cache-Control", "private, no-store");
    await auth.resolvePrincipal(request);
    throw archiveStorageUnavailable();
  };

  app.addHook("onRequest", async (request, reply) => {
    const path = pathnameOf(request.url);
    if (isOAuthRoute(request.method, path) || isEmailAuthRoute(request.method, path) || isAccountAvatarRoute(request.method, path)) {
      reply.header("Cache-Control", "private, no-store");
      reply.header("Referrer-Policy", "no-referrer");
      if (oauthProviderForPath(path, "callback")) {
        reply.header("Content-Security-Policy", OAUTH_CALLBACK_CSP);
        reply.header("X-Content-Type-Options", "nosniff");
        reply.header("X-Robots-Tag", "noindex");
      }
    }
  });

  if (options.emailAuth) {
    app.addHook("onClose", async () => { await options.emailAuth!.drain(); });
  }
  if (options.emailAuth || options.emailRegistrationRequired) {
    app.addHook("onRequest", async (request, reply) => {
      if (request.method === "POST" && pathnameOf(request.url) === "/api/v1/auth/register") {
        reply.header("Cache-Control", "no-store");
        if (!options.emailAuth) throw new ApiError(503, "EMAIL_AUTH_DISABLED", "邮箱验证暂不可用，请稍后再注册。");
        throw new ApiError(400, "EMAIL_CODE_REQUIRED", "请使用最新版本获取邮箱验证码后注册。");
      }
    });
  }

  if (publicApi) {
    app.addHook("onRequest", async (request, reply) => {
      const path = pathnameOf(request.url);
      if (options.auth && cloudArchiveRouteAllowed(request.method, path)) {
        if (!chartDriver) await cloudArchiveUnavailable(request, reply);
      } else if (!isOAuthRoute(request.method, path) && !isEmailAuthRoute(request.method, path) && !publicRouteAllowed(request.method, path)) {
        throw apiErrors.notFound();
      }
      if (isPublicCommerceRoute(request.method, path)) {
        // Public commerce must share the real account and order stores. An
        // in-memory fallback or a different principal resolver is unsafe.
        const orders = options.orderRuntime;
        if (!options.auth || !orders || !("kind" in orders) || orders.kind !== "persistent" ||
          orders.resolvePrincipal !== options.auth.resolvePrincipal ||
          (path === "/api/v1/me/memberships" && !options.membershipResolver)) {
          throw new ApiError(503, "ORDER_STORAGE_UNAVAILABLE", "订单服务暂不可用，请稍后重试");
        }
      }
    });
    app.addHook("preHandler", async (request) => {
      const path = pathnameOf(request.url);
      const oauthProvider = oauthProviderForPath(path, request.method === "POST" ? "start" : "callback");
      const oauthEnabled = oauthProvider !== undefined && oauthRuntimes[oauthProvider] !== undefined;
      const action: AuthThrottleAction | undefined = request.method === "POST"
        ? path === "/api/v1/auth/register" ? "register" : path === "/api/v1/auth/login" ? "login"
          : path === "/api/v1/auth/refresh" ? "refresh" : oauthEnabled ? "oauth-start" : undefined
        : request.method === "GET" && oauthEnabled &&
            ("state" in (request.query as Record<string, unknown>)) ? "oauth-callback" : undefined;
      if (action) {
        let account: string | undefined;
        let invalidRegistration: ApiError | undefined;
        if (action === "register") {
          try { account = registrationMailbox(emailField(asObject(request.body)), config.nodeEnv === "production"); }
          catch (error) {
            if (!(error instanceof ApiError)) throw error;
            invalidRegistration = error;
          }
        } else if (action === "login") {
          try { account = emailField(asObject(request.body)); } catch { /* Validation remains in the handler. */ }
        }
        try { await options.authThrottle!.check(action, request.ip, account); }
        catch (error) {
          if (error instanceof ApiError && error.status === 429) throw error;
          throw new ApiError(503, "AUTH_THROTTLE_UNAVAILABLE", "账号服务暂不可用，请稍后重试");
        }
        if (invalidRegistration) throw invalidRegistration;
      }
    });
  }

  // ---- B8-6 默认装配：38/38 契约端点全部真实实现（501 桩清零）----
  // 构造顺序：core 设置 → PC registry（核心白名单要它的 operations[].path）→ 其它域；
  // 全部是同步构造（唯一 I/O 是读一次 pc-contract/operations.v1.json），不阻塞健康检查。
  const coreSettings = loadCoreSettings(process.env);
  const pcSchema = createPcSchema(config.repoRoot);
  const core = createCoreProxy({ settings: coreSettings, pcOperationPaths: pcSchema.operationPaths() });
  // 计算准入（CalculationAdmission.java：60 次/60s/键、maxActive=8）：charts 与 predict 共用同一实例，
  // 与 Spring 单例 bean 的口径一致（设计文档 §9.4）。
  const admission = createCalculationAdmission();

  // 订单域（B8-3c）：handlers 与 sink 必须来自同一个 runtime 实例，
  // 否则回调确认写进 A 仓储、/orders 读的是 B 仓储（内存实现下必然对不上）。
  const orders = options.orderRuntime ?? createOrderRuntime({ resolvePrincipal: auth.resolvePrincipal });
  const memoryCharts = createMemoryChartRepository();
  const charts = createChartsRuntime({
    core,
    charts: chartDriver ? createPersistentChartArchive(chartDriver, options.chartLimits) : memoryCharts,
    admission,
    pcSchema,
    resolvePrincipal: auth.resolvePrincipal,
  });
  const predict = createPredictRuntime({ core, admission });
  // PC 域（B8-4）：/pc-source/release 读的是 horosa.pc-source.release-file（未配置时按 Spring 口径 503）。
  const pc = createPcRuntime({
    core,
    pcSchema,
    admission,
    release: createPcSourceRelease({
      releaseFile: coreSettings.pcSourceReleaseFile,
      coreVersion: () => core.version(),
    }),
  });
  // AI 域（B8-4）：作业池 2 + 队列 16、未完成 2 条上限、最近 3 条/60s；未配置 AI 时 /status 报 configured:false。
  const providerFetch: typeof fetch = options.providerFetch ?? createProviderNetwork().fetch;
  const providerCatalog = options.providerCatalog ?? createModelCatalog(providerFetch);
  const provider = createAiProvider({ env: process.env, providerFetch });
  const chatConfiguration = options.chatConfig ?? provider.configuration;
  const modelCatalog = createModelCatalog(options.chatFetch);
  const modelPolicy = options.modelPolicyStore ? createManagedModelPolicy({ ...options.modelPolicyStore, configuration:chatConfiguration, catalog:modelCatalog }) : undefined;
  const analysisSourceDriver = chartDriver ?? (publicApi ? options.modelPolicyStore?.driver : undefined);
  const ai = createAiRuntime({
    charts: memoryCharts,
    jobs: createMemoryAiJobRepository(),
    facts: createAiFacts(),
    provider,
    chatConfiguration,
    modelCatalog,
    ...(options.modelPolicyStore ? { admissionDriver: options.modelPolicyStore.driver } : {}),
    ...(analysisSourceDriver ? { persistentSources:createAnalysisSources({driver:analysisSourceDriver}) } : {}),
    requirePersistentSources:publicApi,
    modelPolicy,
    providerRegistry: options.providerRegistry,
    providerCatalog,
    resolvePrincipal: auth.resolvePrincipal,
    // Entities.Account.status（AccountService.java:102/117/128 同一口径）：非 ACTIVE 的作业直接失败。
    isAccountActive: async (userId: string): Promise<boolean> => (await auth.users.findById(userId))?.status === "ACTIVE",
  });
  // 管理台（B8-5）：鉴权复用同一解析器；requireAdmin 决定 403（AccountService.java:140-144）。
  // 注意 createAdminHandlers 直接返回 handlers 记录（不是 { handlers } 包装），展开时不要取 .handlers。
  // B8-10：数据面必须复用 auth/orders 的**现有实例**（createAdminStores 原样透传，不复制 Map）。
  // 修复前这里只传 resolvePrincipal → 管理台 falls back 到模块内自建的空仓储：
  //   GET /api/v1/admin/users、/api/v1/admin/orders 恒 []；POST /api/v1/admin/products 写进第二张商品表。
  const adminHandlers = createAdminHandlers({
    resolvePrincipal: auth.resolvePrincipal,
    stores: createAdminStores({
      users: auth.users,
      sessions: auth.sessions,
      orders: orders.stores.orders,
      products: orders.stores.products,
      audits: orders.stores.audits,
      ...('setUserStatus' in auth ? { setUserStatus: auth.setUserStatus } : {}),
    }),
  });

  const paymentHandlerOptions = {
    wechatSettings: payments.wechat,
    alipaySettings: payments.alipay,
    // 真实 sink：支付回调 → OrderService.confirm()（OrderService.java:144-219 状态机）
    sink: publicApi ? orders.sink : (options.paymentSink ?? orders.sink),
    nowSeconds: options.nowSeconds,
  };
  const implemented: Readonly<Record<string, RouteHandler | RawBodyRouteHandler>> = {
    // 健康探针（B8-1）
    "GET /api/v1/health": createHealthHandler(config),
    // 回调必须拿原始字节验签，且体限（默认 256KiB）先于验签（B8-2；见 src/http/paymentBody.ts）
    "POST /api/v1/payments/wechat/notify": {
      handler: createWechatNotifyHandler(paymentHandlerOptions),
      rawBodyLimitBytes: paymentBodyLimitBytes,
    },
    "POST /api/v1/payments/alipay/notify": {
      handler: createAlipayNotifyHandler(paymentHandlerOptions),
      rawBodyLimitBytes: paymentBodyLimitBytes,
    },
    // 订单域 8 条（B8-3）：商品列表/下单/订单列表/详情/pay/sync/权益/退款
    ...orders.handlers,
    // 鉴权 5 条（B8-3a）：register/login/refresh/logout/me
    ...auth.handlers,
    ...createAccountAvatarHandlers(auth.resolvePrincipal, options.accountAvatar),
    ...createOAuthHandlers(oauthRuntimes, oauthBrowserOrigin),
    ...createEmailAuthHandlers(options.emailAuth, options.accountMerge),
    // 图表 8 条（B8-4）：/charts* 7 条 + /modules
    ...charts.handlers,
    ...(chartDriver ? {} : {
      "POST /api/v1/charts": cloudArchiveUnavailable,
      "PATCH /api/v1/charts/{id}": cloudArchiveUnavailable,
      "DELETE /api/v1/charts/{id}": cloudArchiveUnavailable,
    }),
    // 预测 2 条（B8-4）：/predict/pd、/predict/native
    ...predict.handlers,
    // PC 2 条（B8-4）：/pc-source/release、/pc/operations
    ...pc.handlers,
    // AI 6 条（B8-4）：status/preview/analyses*
    ...ai.handlers,
    // 对话、同步和流式输出同样由版本化契约注册。
    ...createChatHandlers({ resolvePrincipal: auth.resolvePrincipal, store: options.chatStore, quota: options.chatQuota, trialGuard: options.trialGuard,
      configuration: chatConfiguration, modelCatalog, modelPolicy, fetch: options.chatFetch,
      providerRegistry: options.providerRegistry, providerCatalog, providerFetch }),
    // 管理台 4 条（B8-5）：users 列表/停用、orders 列表、products 上架
    ...adminHandlers,
    // Public account data and commerce must come from their configured runtimes.
    ...Object.fromEntries(Object.entries(options.implemented ?? {}).filter(([key]) =>
      !publicApi || !(PUBLIC_COMMERCE_CONTRACT_KEYS.has(key) || CLOUD_ARCHIVE_ROUTE_KEYS.has(key) || OAUTH_ROUTE_KEYS.has(key) ||
        EMAIL_AUTH_ROUTE_KEYS.has(key) || ACCOUNT_AVATAR_ROUTE_KEYS.has(key)))),
  };

  const routes = registerContractRoutes(app, { contract, implemented });
  if (routes.length !== contract.counts.operations) {
    throw new Error(
      `[cloud-node] 启动断言失败：注册路由 ${routes.length} != 契约 x-contract.counts.operations ${contract.counts.operations}`,
    );
  }

  // This opt-in read surface is separate from the legacy contract count.
  if (options.auth && options.orderRuntime && "kind" in options.orderRuntime &&
    options.orderRuntime.kind === "persistent" && options.membershipResolver) {
    const membershipResolver = options.membershipResolver;
    app.get("/api/v1/me/memberships", async (request, reply) => {
      const principal = await auth.resolvePrincipal(request);
      const memberships = await membershipResolver(principal.userId);
      respondJson(reply, memberships.map(({ id, productId, productName, source, orderId, startsAt, expiresAt, status }) =>
        ({ id, productId, productName, source, orderId, startsAt, expiresAt, status })));
    });
  }

  if ("kind" in orders && orders.kind === "persistent") {
    registerAiCommerceRoutes(app, orders.commerce, orders.resolvePrincipal);
  }
  if (options.modelPolicyStore) {
    const usage=createAiUsageViews({driver:options.modelPolicyStore.driver});
    const models=createAiUserModels({driver:options.modelPolicyStore.driver});
    app.get('/api/v2/me/ai-usage',async request=>{
      const principal=await auth.resolvePrincipal(request);
      return usage.user(principal.userId,request.query as Record<string,unknown>);
    });
    app.get('/api/v2/ai/models',async request=>{
      const principal=await auth.resolvePrincipal(request);
      return models.list(principal.userId,request.query as Record<string,unknown>);
    });
  }
  app.post('/api/v2/ai/consent',async request=>{
    const principal=await auth.resolvePrincipal(request),body=request.body;
    if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).some(key=>!['modelId','operation'].includes(key)))throw apiErrors.invalidInput();
    const value=body as Record<string,unknown>;
    if(typeof value.modelId!=='string'||(value.operation!=='chat'&&value.operation!=='analysis'))throw apiErrors.invalidInput();
    if(!options.publicAiGateway)throw new ApiError(503,'AI_MODEL_CATALOG_UNAVAILABLE','模型目录暂不可用');
    return options.publicAiGateway.previewConsent({userId:principal.userId,model:value.modelId,operation:value.operation});
  });
  // This non-identifying switch state also lets an anonymous trial decide
  // whether the legacy trial is available before presenting verification.
  app.get('/api/v2/ai/mode',async (_request,reply)=>{
    reply.header('Cache-Control','no-store');
    if(!options.modelPolicyStore)throw new ApiError(503,'AI_NOT_CONFIGURED','AI 准入存储暂不可用');
    try {
      return await options.modelPolicyStore.driver.withTransaction(async tx=>{
        await tx.query(query("SELECT set_config('lock_timeout','3s',true),set_config('statement_timeout','5s',true)"));
        const mode=await lockAiAdmissionSwitch(tx);
        if(mode?.enabled)return {mode:'commerce',paused:mode.paused};
        // Legacy serving reads this same policy, not the inactive commerce
        // pause flag. Missing policy is unknown rather than unpaused.
        const rows=(await tx.query(query('SELECT mode FROM admin_ai_model_policy WHERE singleton=true FOR SHARE'))).rows;
        if(rows.length!==1||!['legacy','managed','paused'].includes(String(rows[0]?.mode)))throw new Error('Legacy AI policy unavailable');
        return {mode:'legacy',paused:rows[0]!.mode==='paused'};
      });
    } catch { throw new ApiError(503,'AI_NOT_CONFIGURED','AI 准入存储暂不可用'); }
  });

  const extraRoutes = registerExtraRoutes(app, { config, contract, startedAt });
  assertExactExtraRoutes(extraRoutes);

  app.setErrorHandler((error, request: FastifyRequest, reply: FastifyReply) => {
    const apiError = error instanceof ApiError ? error : fromFastifyError(error);
    if (apiError.status >= 500 && apiError.code !== "NOT_IMPLEMENTED") {
      const path = pathnameOf(request.url);
      const privateAuth = isOAuthRoute(request.method, path) || isEmailAuthRoute(request.method, path) || isAccountAvatarRoute(request.method, path);
      request.log.error({ ...(publicApi || privateAuth ? {} : { err: error }), code: apiError.code }, "[cloud-node] 未处理异常");
    }
    reply
      .code(apiError.status)
      .type("application/json; charset=utf-8")
      .send(apiError.body());
  });

  app.setNotFoundHandler((request: FastifyRequest, reply: FastifyReply) => {
    const pathname = pathnameOf(request.url);
    const allowed = allowedMethodsFor(contract.operations, pathname);
    if (allowed.length > 0 && !allowed.includes(request.method.toUpperCase() as HttpMethod)) {
      // 与 ErrorAdvice.java:54-57 一致：同路径不同方法 → 405
      const error = apiErrors.methodNotAllowed();
      reply.code(error.status).type("application/json; charset=utf-8").send(error.body());
      return;
    }
    // 与 ErrorAdvice.java:49-52 一致：未知路径 → 404 {code:"NOT_FOUND",message:"记录不存在"}
    const error = apiErrors.notFound();
    reply.code(error.status).type("application/json; charset=utf-8").send(error.body());
  });

  app.decorate("horosa", { config, contract, routes, extraRoutes, startedAt, modelPolicy,
    providerRegistry: options.providerRegistry, providerCatalog });
  // 鉴权配置的非致命告警（例如非 production 缺 JWT 密钥时的一次性密钥）
  for (const warning of auth.config.warnings) app.log.warn("[cloud-node] " + warning);
  app.log.info(`[cloud-node] 装配完成：${describeContract(contract)}；已实现 ${routes.filter((route) => route.implemented).length}，` +
    `501 桩 ${routes.filter((route) => !route.implemented).length}，非契约探针 ${extraRoutes.length}`);
  return app;
}

const PUBLIC_COMMERCE_CONTRACT_KEYS = new Set([
  "GET /api/v1/products", "GET /api/v1/orders", "POST /api/v1/orders",
  "GET /api/v1/orders/{id}", "POST /api/v1/orders/{id}/pay", "POST /api/v1/orders/{id}/sync",
  "GET /api/v1/me/entitlements", "POST /api/v1/payments/wechat/notify", "POST /api/v1/payments/alipay/notify",
]);

function isPublicCommerceRoute(method: string, path: string): boolean {
  if (path.startsWith("/api/v2/")) return publicCloudV2Route(method, path) === "commerce";
  if (method === "GET") return ["/api/v1/products", "/api/v1/orders", "/api/v1/me/entitlements", "/api/v1/me/memberships"].includes(path) ||
    /^\/api\/v1\/orders\/[A-Za-z0-9_-]{1,128}$/.test(path);
  if (method === "POST") return ["/api/v1/orders", "/api/v1/payments/wechat/notify", "/api/v1/payments/alipay/notify"].includes(path) ||
    /^\/api\/v1\/orders\/[A-Za-z0-9_-]{1,128}\/(pay|sync)$/.test(path);
  return false;
}

function publicRouteAllowed(method: string, path: string): boolean {
  if (path.startsWith("/api/v2/")) return publicCloudV2Route(method, path) !== undefined;
  if (isPublicCommerceRoute(method, path)) return true;
  if (isAccountAvatarRoute(method, path)) return true;
  if (method === "GET") return ["/healthz", "/api/v1/health", "/api/v1/me", "/api/v1/ai/status", "/api/v1/ai/conversations"].includes(path);
  if (method === "POST") return ["/api/v1/auth/register", "/api/v1/auth/login", "/api/v1/auth/refresh", "/api/v1/auth/logout", "/api/v1/ai/chat/stream", "/api/v1/ai/preview"].includes(path)
    || /^\/api\/v1\/ai\/conversations\/[A-Za-z0-9_-]{1,128}$/.test(path);
  return false;
}

function assertExactExtraRoutes(registered: readonly RegisteredExtraRoute[]): void {
  const expected = NON_CONTRACT_ROUTES.map((route) => `${route.method} ${route.path}`).sort();
  const actual = registered.map((route) => `${route.method} ${route.path}`).sort();
  if (expected.length !== actual.length || expected.some((value, index) => value !== actual[index])) {
    throw new Error(`[cloud-node] 非契约路由与白名单不一致：期望 ${expected.join(",")}，实际 ${actual.join(",")}`);
  }
}

export function pathnameOf(url: string): string {
  const index = url.indexOf("?");
  const pathname = index === -1 ? url : url.slice(0, index);
  return pathname === "" ? "/" : pathname;
}

/** 模板匹配（用于 405 判定）：/api/v1/orders/{id}（或 Fastify 形式 :id）能匹配 /api/v1/orders/42。 */
export function matchRouteTemplate(template: string, pathname: string): boolean {
  const templateSegments = template.split("/");
  const pathSegments = pathname.split("/");
  if (templateSegments.length !== pathSegments.length) return false;
  for (let index = 0; index < templateSegments.length; index += 1) {
    const templateSegment = templateSegments[index] ?? "";
    const pathSegment = pathSegments[index] ?? "";
    // 契约里是 OpenAPI 模板 {id}，Fastify 里是 :id，两种都要认
    const isParameter =
      (templateSegment.startsWith("{") && templateSegment.endsWith("}")) || templateSegment.startsWith(":");
    if (isParameter) {
      if (pathSegment === "") return false;
      continue;
    }
    if (templateSegment !== pathSegment) return false;
  }
  return true;
}

export function allowedMethodsFor(
  operations: ContractSummary["operations"],
  pathname: string,
): readonly HttpMethod[] {
  const methods = new Set<HttpMethod>();
  for (const operation of operations) {
    if (matchRouteTemplate(operation.path, pathname)) methods.add(operation.method);
  }
  return [...methods];
}
