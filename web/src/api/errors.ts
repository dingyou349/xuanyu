export type PublicTransportFailure = "unreachable" | "invalid-data" | "timeout" | "cancelled" | "unexpected";

export class PublicTransportError extends Error {
  constructor(message: string, readonly failure: PublicTransportFailure) {
    super(message);
    this.name = "PublicTransportError";
  }
}

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public code?: string,
    public retryAfter?: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export interface ApiErrorPayload {
  message?: string;
  code?: string;
}

export function readApiErrorPayload(data: unknown): ApiErrorPayload {
  if (!data || typeof data !== "object") return {};
  const record = data as Record<string, unknown>;
  return {
    message: typeof record.message === "string" && record.message ? record.message : undefined,
    code: typeof record.code === "string" ? record.code : undefined,
  };
}

export interface NativeDebugWindow extends Window {
  XUANYU_NATIVE_DEBUG?: unknown;
}

export function isNativeDebugEnabled(): boolean {
  return typeof window !== "undefined" && Boolean((window as NativeDebugWindow).XUANYU_NATIVE_DEBUG);
}
