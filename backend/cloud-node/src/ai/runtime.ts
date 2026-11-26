// AI 分析域运行时（B8-4）：对齐 AiService.java（backend/src/main/java/com/horosa/mobile/AiService.java）。
//
// 语义要点（与 Java 逐条对齐，改动前先读源码）：
// - 全部 6 条端点都要鉴权（@RequestHeader required=false → 缺失即 401）；
// - POST /analyses 返回 **202**，响应体是 job view；提交在 admission 互斥内串行；
// - 校验顺序：closed → 配置 → 鉴权 → 账号 ACTIVE → 字段白名单 → ids → question/template →
//   shareConfirmed → previewHash → 事实重算比对 → parentId → 配置检查 → 节流 → 建作业；
// - 事实摘要（sourceSummaries）与 previewHash 由 AiFacts 计算；作业异步执行，失败只写 errorCode；
// - 节流：未完成 ≥2 或 60s 内提交 ≥3 或工作池满 → 429 AI_THROTTLED。
import { apiErrors, ApiError } from "../errors.js";
import { inputFields, inputText } from "../catalog/input.js";
import { readJsonBody, rawJsonRoute } from "../http/jsonBody.js";
import { hasOwn } from "../lib/jsonTree.js";
import { respondJson, serializeWithRaw } from "../lib/rawJson.js";
import type { PrincipalResolver } from "../auth/principal.js";
import { unauthorized, unauthenticatedPrincipal } from "../auth/principal.js";
import type { FactsPreview } from "../services/aiFacts.js";
import type { AiFacts } from "../services/aiFacts.js";
import type { AiProvider } from "../services/aiProvider.js";
import { boundedText } from "../services/aiFacts.js";
import type { AiJobRecord, AiJobRepository } from "../repositories/aiJobs.js";
import { newAiJobId } from "../repositories/aiJobs.js";
import type { ChartRepository, SavedChartRecord } from "../repositories/charts.js";
import type { RawBodyRouteHandler, RouteHandler } from "../routes/contract.js";
import { javaInstantFromMs } from "../lib/javaTime.js";
import type { AiConfig } from "./config.js";
import type { ModelCatalog } from "./modelCatalog.js";
import type { ManagedModelPolicy } from './managedModelPolicy.js';
import type { ProviderRegistry } from './providerRegistry.js';
import type { PgTransactionalDriver } from '../repos/pg/driver.js';
import { query } from '../repos/pg/driver.js';
import { lockAiAdmissionSwitch } from './admissionSwitch.js';
import type { createAnalysisSources } from './analysisSources.js';

export const AI_ROUTE_KEYS = [
  "GET /api/v1/ai/status",
  "POST /api/v1/ai/preview",
  "POST /api/v1/ai/analyses",
  "GET /api/v1/ai/analyses",
  "GET /api/v1/ai/analyses/{id}",
  "DELETE /api/v1/ai/analyses/{id}",
] as const;

export const AI_POOL_SIZE = 2;
export const AI_QUEUE_CAPACITY = 16;
export const AI_UNFINISHED_LIMIT = 2;
export const AI_RECENT_LIMIT = 3;
export const AI_ADMISSION_WINDOW_MS = 60_000;
const UUID_PATTERN = /^[a-fA-F0-9]{8}-[a-fA-F0-9]{4}-[a-fA-F0-9]{4}-[a-fA-F0-9]{4}-[a-fA-F0-9]{12}$/;
const TEMPLATES = new Set(["general", "focus"]);

export interface AiRuntimeOptions {
  readonly charts: ChartRepository;
  readonly jobs: AiJobRepository;
  readonly facts: AiFacts;
  readonly provider: AiProvider;
  readonly chatConfiguration?: () => AiConfig | null;
  readonly modelCatalog?: ModelCatalog;
  readonly modelPolicy?: ManagedModelPolicy;
  readonly providerRegistry?: Pick<ProviderRegistry, 'resolve'>;
  readonly providerCatalog?: ModelCatalog;
  /** When present, the legacy admission holds the shared activation fence. */
  readonly admissionDriver?: PgTransactionalDriver;
  readonly persistentSources?: ReturnType<typeof createAnalysisSources>;
  readonly requirePersistentSources?: boolean;
  /** 服务端主体解析（生产注入 createAuthRuntime().resolvePrincipal） */
  readonly resolvePrincipal?: PrincipalResolver;
  /** Entities.Account.status === "ACTIVE" 检查；默认恒 true（见 docs 的已知偏差） */
  readonly isAccountActive?: (userId: string) => boolean | Promise<boolean>;
  readonly now?: () => number;
  readonly newJobId?: () => string;
  readonly closed?: boolean;
  readonly poolSize?: number;
  readonly queueCapacity?: number;
}

export interface AiRuntime {
  readonly handlers: Readonly<Record<string, RouteHandler | RawBodyRouteHandler>>;
  readonly jobs: AiJobRepository;
  /** 测试用：等待工作池空闲（生产不用） */
  whenIdle(): Promise<void>;
}

interface Pool {
  enqueue(task: () => Promise<void>): boolean;
  readonly active: number;
  readonly queued: number;
  readonly full: boolean;
  whenIdle(): Promise<void>;
}

function createPool(poolSize: number, capacity: number): Pool {
  let active = 0;
  const queue: (() => Promise<void>)[] = [];
  let idleWaiters: (() => void)[] = [];

  const notifyIdle = (): void => {
    if (active === 0 && queue.length === 0) {
      const waiters = idleWaiters;
      idleWaiters = [];
      for (const waiter of waiters) waiter();
    }
  };

  const drain = (): void => {
    while (active < poolSize && queue.length > 0) {
      const task = queue.shift();
      if (task === undefined) return;
      active += 1;
      void task()
        .catch(() => undefined)
        .finally(() => {
          active -= 1;
          drain();
          notifyIdle();
        });
    }
    notifyIdle();
  };

  return {
    enqueue(task: () => Promise<void>): boolean {
      if (active < poolSize) {
        active += 1;
        void task()
          .catch(() => undefined)
          .finally(() => {
            active -= 1;
            drain();
            notifyIdle();
          });
        return true;
      }
      if (queue.length >= capacity) return false;
      queue.push(task);
      return true;
    },
    get active(): number {
      return active;
    },
    get queued(): number {
      return queue.length;
    },
    get full(): boolean {
      return active >= poolSize && queue.length >= capacity;
    },
    whenIdle(): Promise<void> {
      if (active === 0 && queue.length === 0) return Promise.resolve();
      return new Promise<void>((resolve) => {
        idleWaiters.push(resolve);
      });
    },
  };
}

/** AiService.java:160-168 —— 提交串行化（Java 用 synchronized(admission)）。 */
function createMutex(): <T>(work: () => Promise<T> | T) => Promise<T> {
  let tail: Promise<unknown> = Promise.resolve();
  return <T>(work: () => Promise<T> | T): Promise<T> => {
    const run = tail.then(work, work);
    tail = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  };
}

function uuidOrBad(value: string): string {
  if (!UUID_PATTERN.test(value)) throw apiErrors.invalidInput();
  return value.toLowerCase();
}

function parseIds(node: Record<string, unknown>): string[] {
  const list = node.sourceChartIds;
  if (!Array.isArray(list) || list.length === 0 || list.length > 4) throw apiErrors.invalidInput();
  const ids: string[] = [];
  for (const item of list) {
    if (typeof item !== "string") throw apiErrors.invalidInput();
    ids.push(uuidOrBad(item));
  }
  if (new Set(ids).size !== ids.length) throw apiErrors.invalidInput();
  return ids;
}

export function createAiRuntime(options: AiRuntimeOptions): AiRuntime {
  const charts = options.charts;
  const jobs = options.jobs;
  const facts = options.facts;
  const provider = options.provider;
  const resolvePrincipal = options.resolvePrincipal ?? unauthenticatedPrincipal;
  const isAccountActive = options.isAccountActive ?? ((): boolean => true);
  const now = options.now ?? ((): number => Date.now());
  const newJobId = options.newJobId ?? newAiJobId;
  const closed = options.closed === true;
  const pool = createPool(options.poolSize ?? AI_POOL_SIZE, options.queueCapacity ?? AI_QUEUE_CAPACITY);
  const mutex = createMutex();

  const view = (job: AiJobRecord): Record<string, unknown> => {
    const out: Record<string, unknown> = {
      id: job.id,
      status: job.status,
      sourceChartIds: JSON.parse(job.sourceIdsJson) as unknown,
      sourceSummaries: JSON.parse(job.summariesJson) as unknown,
      question: job.question,
      template: job.template,
      providerLabel: job.providerLabel,
      model: job.model,
      promptVersion: job.promptVersion,
      createdAt: javaInstantFromMs(job.createdAt),
    };
    if (job.parentId !== undefined) out.parentId = job.parentId;
    if (job.output !== undefined && job.output !== null) out.output = job.output;
    if (job.errorCode !== undefined && job.errorCode !== null) out.errorCode = job.errorCode;
    if (job.startedAt !== undefined && job.startedAt !== null) out.startedAt = javaInstantFromMs(job.startedAt);
    if (job.finishedAt !== undefined && job.finishedAt !== null) out.finishedAt = javaInstantFromMs(job.finishedAt);
    return out;
  };

  const ownJob = (userId: string, id: string): AiJobRecord => {
    const job = jobs.get(id);
    if (job === undefined || job.userId !== userId) throw apiErrors.notFound();
    return job;
  };

  const sources = (owner: string, ids: readonly string[]): SavedChartRecord[] =>
    ids.map((id) => {
      const chart = charts.get(id);
      if (chart === undefined || chart.userId !== owner) throw apiErrors.notFound();
      return chart;
    });

  const fail = (job: AiJobRecord, code: string): void => {
    job.status = "FAILED";
    job.output = null;
    job.errorCode = code;
    job.finishedAt = now();
    job.version += 1;
    jobs.save(job);
  };

  const run = async (id: string, config: NonNullable<ReturnType<AiProvider["configuration"]>>): Promise<void> => {
    const queued = jobs.get(id);
    if (queued === undefined || queued.status !== "QUEUED") return;
    let active: boolean;
    try {
      active = await isAccountActive(queued.userId);
    } catch {
      const current = jobs.get(id);
      if (current?.status === "QUEUED") fail(current, "AI_UNAVAILABLE");
      return;
    }
    const job = jobs.get(id);
    if (job === undefined || job.status !== "QUEUED") return;
    if (!active) {
      fail(job, "AI_OWNER_DISABLED");
      return;
    }
    job.status = "RUNNING";
    job.startedAt = now();
    job.version += 1;
    jobs.save(job);
    let output: string | null = null;
    let error: string | null = null;
    try {
      output = await provider.analyze(config, {
        template: job.template,
        question: job.question,
        summariesJson: job.summariesJson,
        parentId: job.parentId ?? null,
        parentQuestion: job.parentQuestion ?? null,
        parentOutput: job.parentOutput ?? null,
      });
    } catch (failure) {
      if (failure instanceof ApiError) error = failure.code;
      else error = "AI_UNAVAILABLE";
    }
    const current = jobs.get(id);
    if (current === undefined) return;
    if (current.status !== "RUNNING") return;
    try {
      active = await isAccountActive(current.userId);
    } catch {
      const latest = jobs.get(id);
      if (latest?.status === "RUNNING") fail(latest, "AI_UNAVAILABLE");
      return;
    }
    const latest = jobs.get(id);
    if (latest === undefined || latest.status !== "RUNNING") return;
    if (!active) {
      fail(latest, "AI_OWNER_DISABLED");
      return;
    }
    if (error !== null) {
      fail(latest, error);
      return;
    }
    latest.status = "SUCCEEDED";
    latest.output = output;
    latest.errorCode = null;
    latest.finishedAt = now();
    latest.version += 1;
    jobs.save(latest);
  };

  /** AiService.java:48-53 */
  const status: RouteHandler = async (request, reply) => {
    await resolvePrincipal(request);
    const includeModels = (request.query as { includeModels?: unknown } | undefined)?.includeModels === "1";
    const registered = options.providerRegistry ? await options.providerRegistry.resolve({}) : undefined;
    const config = registered?.config ?? (includeModels && options.chatConfiguration ? options.chatConfiguration() : provider.configuration());
    const resolved = registered ?? (config && options.modelPolicy ? await options.modelPolicy.resolve(config,{}) : undefined);
    if (config && resolved?.mode === 'managed') {
      respondJson(reply, { configured:true, providerLabel:resolved.config.label, model:resolved.config.model, ...(includeModels ? {models:resolved.models} : {}) });
      return;
    }
    const catalog = config?.registered ? options.providerCatalog : options.modelCatalog;
    if (includeModels && config && catalog) {
      const refresh = (request.query as { refresh?: unknown } | undefined)?.refresh === '1';
      const models = await catalog.list(config, refresh);
      respondJson(reply, { configured: true, providerLabel: config.label, model: config.model, models });
      return;
    }
    respondJson(reply, config === null
      ? { configured: false }
      : { configured: true, providerLabel: config.label, model: config.model });
  };

  /** AiService.java:54-60 */
  const preview: RouteHandler = async (request, reply) => {
    const principal = await resolvePrincipal(request);
    const body = inputFields(readJsonBody(request), ["sourceChartIds"]);
    const ids=parseIds(body);
    if(options.requirePersistentSources && !options.persistentSources) throw new ApiError(503,'AI_UNAVAILABLE','已保存命盘暂不可用');
    const result: FactsPreview = options.persistentSources
      ? await options.persistentSources.preview(principal.userId,ids)
      : facts.preview(sources(principal.userId, ids));
    respondJson(reply, {
      sourceSummaries: result.sourceSummaries,
      promptVersion: result.promptVersion,
      previewHash: result.previewHash,
      truncated: result.truncated,
    });
  };

  /** AiService.java:61-121 */
  const submit: RouteHandler = async (request, reply) => {
    const body = readJsonBody(request);
    const accepted = await mutex(async (): Promise<Record<string, unknown>> => {
      let staged: { job: AiJobRecord; timestamp: number } | undefined;
      const admit = async (commitGate?:Promise<boolean>): Promise<Record<string, unknown>> => {
      if (closed) throw new ApiError(503, "AI_UNAVAILABLE", "AI 服务正在停止");
      const legacyConfig = provider.configuration();
      const principal = await resolvePrincipal(request);
      if (!await isAccountActive(principal.userId)) throw unauthorized();
      const fields = inputFields(body, ["sourceChartIds", "question", "template", "parentId", "previewHash", "shareConfirmed"]);
      const sourceIds = parseIds(fields);
      const question = inputText(fields, "question", 1, 2000);
      const template = inputText(fields, "template", 1, 20);
      if (question.trim() === "" || !TEMPLATES.has(template)) throw apiErrors.invalidInput();
      const shareConfirmed = fields.shareConfirmed;
      if (typeof shareConfirmed !== "boolean" || !shareConfirmed) throw apiErrors.aiShareRequired();
      const previewHash = inputText(fields, "previewHash", 64, 64);
      const result = facts.preview(sources(principal.userId, sourceIds));
      if (result.previewHash !== previewHash) throw apiErrors.aiPreviewChanged();
      let parent: AiJobRecord | undefined;
      if (hasOwn(fields, "parentId")) {
        parent = ownJob(principal.userId, uuidOrBad(inputText(fields, "parentId", 36, 36)));
        if (parent.status !== "SUCCEEDED") throw apiErrors.invalidInput();
      }
      const registered = options.providerRegistry ? await options.providerRegistry.resolve({}) : undefined;
      const config = registered?.config ?? legacyConfig;
      if (config === null) throw apiErrors.aiNotConfigured();
      const acceptedConfig = registered?.config ?? (options.modelPolicy ? (await options.modelPolicy.resolve(config,{})).config : config);
      const timestamp = now();
      jobs.cleanAdmissions(timestamp - AI_ADMISSION_WINDOW_MS);
      const unfinished = jobs.countUnfinished(principal.userId);
      const recent = jobs.countRecentAdmissions(principal.userId, timestamp - AI_ADMISSION_WINDOW_MS);
      if (unfinished >= AI_UNFINISHED_LIMIT || recent >= AI_RECENT_LIMIT || pool.full) throw apiErrors.aiThrottled();
      const job: AiJobRecord = {
        id: newJobId(),
        userId: principal.userId,
        sourceIdsJson: JSON.stringify(sourceIds),
        summariesJson: JSON.stringify(result.sourceSummaries),
        question,
        template,
        providerLabel: acceptedConfig.label,
        model: acceptedConfig.model,
        promptVersion: result.promptVersion,
        ...(parent === undefined ? {} : {
          parentId: parent.id,
          parentQuestion: boundedText(parent.question, 2000),
          parentOutput: boundedText(parent.output ?? "", 8000),
        }),
        createdAt: timestamp,
        status: "QUEUED",
        output: null,
        errorCode: null,
        startedAt: null,
        finishedAt: null,
        version: 0,
      };
      if (commitGate) staged={job,timestamp};
      else { jobs.insert(job); jobs.recordAdmission(principal.userId, timestamp); }
      const acceptedView = view(job);
      const enqueued = pool.enqueue(async () => {
        if (!commitGate || await commitGate) await run(job.id, acceptedConfig);
      });
      if (!enqueued) {
        const current = jobs.get(job.id);
        if (current !== undefined && current.status === "QUEUED") fail(current, "AI_QUEUE_FULL");
        throw apiErrors.aiThrottled();
      }
      return acceptedView;
      };
      if (!options.admissionDriver) return admit();
      let release!:(committed:boolean)=>void;
      const commitGate=new Promise<boolean>(resolve=>{release=resolve;});
      try {
        const result=await options.admissionDriver.withTransaction(async tx => {
          await tx.query(query("SELECT set_config('lock_timeout','3s',true),set_config('statement_timeout','5s',true)"));
          let state;
          try { state = await lockAiAdmissionSwitch(tx); }
          catch { throw new ApiError(503,'AI_UNAVAILABLE','AI 准入暂不可用'); }
          // Until a durable upgraded worker is connected, never send an enabled
          // request through the legacy process-local queue/provider.
          if (state?.enabled) throw new ApiError(503,'AI_UNAVAILABLE','AI 分析服务暂不可用');
          return admit(commitGate);
        });
        if(!staged)throw new ApiError(503,'AI_UNAVAILABLE','AI 准入暂不可用');
        jobs.insert(staged.job);
        jobs.recordAdmission(staged.job.userId,staged.timestamp);
        release(true);
        return result;
      } catch(error) {
        release(false);
        if(staged)jobs.remove(staged.job.id);
        throw error;
      }
    });
    reply.code(202).type("application/json; charset=utf-8").send(serializeWithRaw(accepted));
  };

  /** AiService.java:176-185 */
  const list: RouteHandler = async (request, reply) => {
    const principal = await resolvePrincipal(request);
    respondJson(reply, jobs.listByUser(principal.userId).map((job) => view(job)));
  };

  /** AiService.java:186-188 */
  const get: RouteHandler = async (request, reply) => {
    const principal = await resolvePrincipal(request);
    const params = request.params as Record<string, unknown>;
    const id = typeof params.id === "string" ? params.id : "";
    respondJson(reply, view(ownJob(principal.userId, uuidOrBad(id))));
  };

  /** AiService.java:189-206 */
  const remove: RouteHandler = async (request, reply) => {
    const principal = await resolvePrincipal(request);
    const params = request.params as Record<string, unknown>;
    const id = uuidOrBad(typeof params.id === "string" ? params.id : "");
    await mutex(async () => {
      const job = ownJob(principal.userId, id);
      if (job.status === "QUEUED" || job.status === "RUNNING") {
        job.status = "CANCELLED";
        job.output = null;
        job.errorCode = null;
        job.finishedAt = now();
        job.version += 1;
        jobs.save(job);
        return;
      }
      jobs.remove(id);
    });
    respondJson(reply, { ok: true });
  };

  return {
    handlers: {
      "GET /api/v1/ai/status": status,
      "POST /api/v1/ai/preview": rawJsonRoute(preview),
      "POST /api/v1/ai/analyses": rawJsonRoute(submit),
      "GET /api/v1/ai/analyses": list,
      "GET /api/v1/ai/analyses/{id}": get,
      "DELETE /api/v1/ai/analyses/{id}": remove,
    },
    jobs,
    whenIdle: (): Promise<void> => pool.whenIdle(),
  };
}
