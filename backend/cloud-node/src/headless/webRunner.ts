import { existsSync } from "node:fs";
import { fork, type ChildProcess } from "node:child_process";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { HeadlessError, type ToolArgs } from "./toolTypes.js";
import type { Progress } from "./execution.js";

type WebConfig = { coreOrigin: string; assetsPath: string; bundle: string };
type WebOptions = {
  signal: AbortSignal;
  clock?: Date;
  timezone?: string;
  records?: Record<string, ToolArgs>;
  progress?: (event: Progress) => void;
};
type Reply = { id: string; type: "progress"; event: Progress } |
  { id: string; type: "result"; value: unknown } |
  { id: string; type: "error"; message: string; status?: number; code?: string };

export function createWebRunner(config: WebConfig) {
  let worker: ChildProcess | undefined;
  let closed = false;
  const pending = new Map<string, { resolve(value: unknown): void; reject(error: unknown): void; progress?: WebOptions["progress"] }>();
  function getWorker() {
    if (closed) throw new HeadlessError(503, "NOT_READY", "本机无界面计算已关闭");
    if (worker) return worker;
    if (!existsSync(config.bundle)) throw new HeadlessError(503, "NOT_READY", "请先构建本机无界面计算包");
    // A separate Node process keeps request-specific time zones out of the HTTP and scheduler process.
    const started = fork(fileURLToPath(new URL("./webWorker.js", import.meta.url)), [JSON.stringify(config)], {
      env: { TZ: "Asia/Shanghai" }, execArgv: [], serialization: "advanced", stdio: ["ignore", "ignore", "ignore", "ipc"],
      windowsHide: true,
    });
    worker = started;
    const failed = () => {
      if (worker !== started) return;
      worker = undefined;
      for (const item of pending.values()) item.reject(new HeadlessError(503, "NOT_READY", "本机无界面计算进程已停止"));
      pending.clear();
    };
    started.on("error", failed).on("exit", failed).on("disconnect", failed);
    started.on("message", (message: unknown) => {
      const response = message as Reply;
      const slot = pending.get(response.id);
      if (!slot) return;
      if (response.type === "progress") return slot.progress?.(response.event);
      pending.delete(response.id);
      if (response.type === "error") return slot.reject(new HeadlessError(response.status ?? 422, response.code ?? "E_CAST_FAILED", response.message));
      slot.resolve(response.value);
    });
    return started;
  }
  return {
    run<T>(operation: string, args: ToolArgs, options: WebOptions): Promise<T> {
      options.signal.throwIfAborted();
      const child = getWorker();
      const id = randomUUID();
      return new Promise<T>((resolve, reject) => {
        const finished = () => options.signal.removeEventListener("abort", cancel);
        const cancel = () => {
          pending.delete(id);
          if (child.connected) child.send({ id, type: "cancel" }, () => {});
          finished();
          reject(options.signal.reason);
        };
        pending.set(id, {
          progress: options.progress,
          resolve: value => { finished(); resolve(value as T); },
          reject: error => { finished(); reject(error); },
        });
        options.signal.addEventListener("abort", cancel, { once: true });
        child.send({ id, operation, args, clock: options.clock?.toISOString(), timezone: options.timezone,
          records: options.records ?? {} }, error => {
          if (!error) return;
          pending.delete(id);
          finished();
          reject(new HeadlessError(503, "NOT_READY", "本机无界面计算进程不可达"));
        });
      });
    },
    async close() {
      closed = true;
      const child = worker;
      if (child && child.exitCode === null && child.signalCode === null) {
        await new Promise<void>(resolve => {
          child.once("close", () => resolve());
          if (!child.kill()) resolve();
        });
      }
      worker = undefined;
    },
  };
}
