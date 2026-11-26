import type { FastifyInstance, FastifyRequest } from 'fastify';
import { ApiError } from '../errors.js';

export class ConsoleError extends Error {
  constructor(readonly status: number, readonly code: string, message: string) { super(message); }
}

export function objectBody(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new ConsoleError(400, 'INVALID_INPUT', '请求参数不正确');
  return value as Record<string, unknown>;
}

export function idOf(request: FastifyRequest): string {
  const id = (request.params as {id?: unknown})?.id;
  if (typeof id !== 'string' || id.length < 1 || id.length > 264 || /[\x00-\x1f]/.test(id)) throw new ConsoleError(400, 'INVALID_INPUT', '记录标识无效');
  return id;
}

export function commandKey(request: FastifyRequest): string {
  const key = request.headers['idempotency-key'];
  if (typeof key !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,199}$/.test(key)) throw new ConsoleError(400, 'IDEMPOTENCY_REQUIRED', '请为变更提供幂等请求标识');
  return key;
}

export function installConsoleErrorHandler(app: FastifyInstance): void {
  app.setErrorHandler((error, request, reply) => {
    if (error instanceof ConsoleError || error instanceof ApiError) {
      if (error.status >= 500) request.log.error({code: error.code}, 'Management operation failed');
      return reply.code(error.status).send({code:error.code,message:error.message});
    }
    const structured = error as {statusCode?:number;code?:string;message?:string};
    if (typeof structured.statusCode === 'number' && structured.statusCode >= 400 && structured.statusCode < 500) {
      const safeCode = typeof structured.code === 'string' && /^[A-Z][A-Z0-9_]{0,79}$/.test(structured.code) ? structured.code : 'INVALID_INPUT';
      const safeMessage = safeCode.startsWith('FST_') ? '请求格式不正确' : structured.message ?? '请求未完成';
      return reply.code(structured.statusCode).send({code:safeCode,message:safeMessage});
    }
    request.log.error({code:'CONSOLE_OPERATION_FAILED'}, 'Management operation failed');
    return reply.code(500).send({code:'CONSOLE_OPERATION_FAILED',message:'操作暂未完成，请稍后重试'});
  });
  app.setNotFoundHandler((_request,reply) => reply.code(404).send({code:'NOT_FOUND',message:'记录不存在'}));
}
