import { HttpException, HttpStatus } from '@nestjs/common';
import type { ErrorCode } from './error-codes';

export interface AppErrorOptions {
  status: HttpStatus;
  code: ErrorCode;
  detail: string;
  title?: string;
  errors?: Record<string, string[]>;
}

/** Exception carrying a stable `code`; serialized as RFC-7807 problem details. */
export class AppError extends HttpException {
  readonly code: ErrorCode;
  readonly errors?: Record<string, string[]>;

  constructor(options: AppErrorOptions) {
    const body = {
      type: 'about:blank',
      title: options.title ?? HttpStatus[options.status] ?? 'Error',
      status: options.status,
      code: options.code,
      detail: options.detail,
      ...(options.errors ? { errors: options.errors } : {}),
    };
    super(body, options.status);
    this.code = options.code;
    this.errors = options.errors;
  }
}
