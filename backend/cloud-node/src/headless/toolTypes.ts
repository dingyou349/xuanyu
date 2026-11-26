import type { LocalStore } from "./store.js";

export type ToolArgs = Record<string, unknown>;
export type HeadlessTechnique = {
  key: string;
  label: string;
  chart: boolean;
  case: boolean;
  compute: boolean;
  requiresSaved?: boolean;
  timepoint?: boolean;
  settings?: number;
};

export type ToolContext = {
  store: LocalStore;
  signal: AbortSignal;
  now(): Date;
  progress(message: string, done?: number, total?: number): void;
  core<T = unknown>(operation: string, params: ToolArgs): Promise<T>;
  requestCore<T = unknown>(path: string, body?: ToolArgs): Promise<T>;
  web<T = unknown>(operation: string, args: ToolArgs): Promise<T>;
  invokeTool<T = unknown>(name: string, args: ToolArgs): Promise<T>;
  source(input: unknown): ToolArgs;
  techniques(): readonly HeadlessTechnique[];
  privateRead: boolean;
  exportDocuments: boolean;
  schedulerEnabled: boolean;
  goalTasksEnabled: boolean;
  clientName: string;
};

export type LocalTool = {
  name: string;
  title: string;
  description?: string;
  inputSchema: ToolArgs;
  outputSchema?: ToolArgs;
  timeoutMs?: number;
  private?: boolean | ((args: ToolArgs) => boolean);
  openWorld?: boolean;
  approval?: boolean;
  level?: "read" | "additive";
  enabled?: (context: ToolContext) => boolean;
  run(args: ToolArgs, context: ToolContext): unknown | Promise<unknown>;
};

export class HeadlessError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly data?: unknown,
  ) {
    super(message);
  }
}
