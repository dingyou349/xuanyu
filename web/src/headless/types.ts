type Input = Record<string, unknown>;

export type HeadlessWebContext = {
  signal: AbortSignal;
  now(): Date;
  progress(message: string, done?: number, total?: number): void;
  core<T = unknown>(operation: string, params: Input): Promise<T>;
  requestCore<T = unknown>(path: string, body?: Input): Promise<T>;
  readRecord(id: string): Input | undefined;
};
