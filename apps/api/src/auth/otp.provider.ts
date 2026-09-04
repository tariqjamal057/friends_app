import { Injectable, Logger } from '@nestjs/common';

export interface OtpProvider {
  send(destination: string, code: string, purpose: string): Promise<void>;
}

/**
 * Development OTP provider: logs the code instead of sending email/SMS.
 * In production this is replaced by an email/SMS provider via DI.
 */
@Injectable()
export class ConsoleOtpProvider implements OtpProvider {
  private readonly logger = new Logger(ConsoleOtpProvider.name);

  async send(destination: string, code: string, purpose: string): Promise<void> {
    this.logger.warn(`[OTP] ${purpose} code for ${destination}: ${code}`);
  }
}
