import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus } from '@nestjs/common';
import type { Response } from 'express';

/**
 * Serializes every thrown exception as RFC-7807 problem details:
 * `{ error: { type, title, status, code, detail } }`.
 * Never leaks raw stack traces or internal error messages.
 */
@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let body: Record<string, unknown>;

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const resp = exception.getResponse();
      if (typeof resp === 'object' && resp !== null && 'code' in resp) {
        body = resp as Record<string, unknown>;
      } else {
        const message =
          typeof resp === 'string'
            ? resp
            : ((resp as { message?: string | string[] }).message ?? 'Request failed');
        body = {
          type: 'about:blank',
          title: HttpStatus[status] ?? 'Error',
          status,
          code: 'HTTP_' + status,
          detail: Array.isArray(message) ? message[0] : message,
        };
      }
    } else {
      // Unknown error — log it, return a generic message.
      console.error('Unhandled error:', exception);
      body = {
        type: 'about:blank',
        title: 'Internal Server Error',
        status,
        code: 'INTERNAL',
        detail: 'An unexpected error occurred.',
      };
    }

    res.status(status).json({ error: body });
  }
}
