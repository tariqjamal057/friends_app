import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HttpStatus } from '@nestjs/common';
import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.module';
import { LedgerService } from '../wallet/ledger.service';
import { AppError } from '../common/app-error';
import { ErrorCode } from '../common/error-codes';
import type { PaymentConfig } from '@friend-live/contracts';

export interface CreateOrderResult {
  id: string;
  razorpayOrderId: string;
  amountInr: number;
  tokens: number;
  bonusTokens: number;
  status: string;
  mode: 'razorpay' | 'mock';
  keyId?: string;
}

@Injectable()
export class PaymentsService {
  private readonly enabled: boolean;
  private readonly keyId: string;
  private readonly keySecret: string;
  private readonly webhookSecret: string;

  constructor(
    config: ConfigService,
    private readonly prisma: PrismaService,
    private readonly ledger: LedgerService,
  ) {
    this.enabled = (config.get<string>('PAYMENT_ENABLED') ?? 'true') === 'true';
    this.keyId = config.get<string>('RAZORPAY_KEY_ID') ?? '';
    this.keySecret = config.get<string>('RAZORPAY_KEY_SECRET') ?? '';
    this.webhookSecret = config.get<string>('RAZORPAY_WEBHOOK_SECRET') ?? '';
  }

  async packages() {
    return this.prisma.tokenPackage.findMany({
      where: { active: true },
      orderBy: { sortOrder: 'asc' },
    });
  }

  /**
   * Which gateways the client may offer. The API is the single source of truth
   * here — the web app never guesses the payment mode from its own environment,
   * so a misconfigured deploy cannot present a dead checkout.
   */
  config(): PaymentConfig {
    const mode: PaymentConfig['mode'] = this.enabled ? 'razorpay' : 'mock';
    return {
      enabled: this.enabled,
      mode,
      methods: [
        this.enabled
          ? {
              id: 'razorpay',
              label: 'Credit / Debit card or UPI',
              description: 'Visa, Mastercard, RuPay, GPay, PhonePe',
            }
          : {
              id: 'mock',
              label: 'Test payment',
              description: 'Payments are disabled — no real charge will be made',
            },
      ],
      currency: 'INR',
      minTopUpInr: 1,
    };
  }

  async createOrder(userId: string, packageId: string): Promise<CreateOrderResult> {
    const pkg = await this.prisma.tokenPackage.findUnique({ where: { id: packageId } });
    if (!pkg || !pkg.active) {
      throw new AppError({
        status: HttpStatus.NOT_FOUND,
        code: ErrorCode.PACKAGE_NOT_FOUND,
        detail: 'Token package not found.',
      });
    }

    const razorpayOrderId = await this.createRazorpayOrder(pkg.priceInr);

    const order = await this.prisma.paymentOrder.create({
      data: {
        userId,
        packageId: pkg.id,
        razorpayOrderId,
        amountInr: pkg.priceInr,
        tokens: pkg.tokens,
        bonusTokens: pkg.bonusTokens,
        status: 'created',
      },
    });

    return {
      id: order.id,
      razorpayOrderId: order.razorpayOrderId,
      amountInr: order.amountInr,
      tokens: order.tokens,
      bonusTokens: order.bonusTokens,
      status: order.status,
      mode: this.enabled ? 'razorpay' : 'mock',
      keyId: this.enabled ? this.keyId : undefined,
    };
  }

  async confirmOrder(
    userId: string,
    orderId: string,
    input: { razorpayOrderId: string; razorpayPaymentId: string; razorpaySignature?: string },
  ) {
    const order = await this.prisma.paymentOrder.findFirst({
      where: { id: orderId, userId },
    });
    if (!order) {
      throw new AppError({
        status: HttpStatus.NOT_FOUND,
        code: ErrorCode.ORDER_NOT_FOUND,
        detail: 'Order not found.',
      });
    }
    if (order.status === 'paid') {
      return { orderId: order.id, status: order.status, creditedTokens: 0, balance: await this.ledger.balance(userId) };
    }

    if (!this.verifySignature(input.razorpayOrderId, input.razorpayPaymentId, input.razorpaySignature)) {
      await this.prisma.paymentOrder.update({ where: { id: order.id }, data: { status: 'failed' } });
      throw new AppError({
        status: HttpStatus.BAD_REQUEST,
        code: ErrorCode.PAYMENT_FAILED,
        detail: 'Payment signature verification failed.',
      });
    }

    const creditedTokens = order.tokens + order.bonusTokens;
    await this.prisma.paymentOrder.update({
      where: { id: order.id },
      data: { status: 'paid', paidAt: new Date(), razorpayPaymentId: input.razorpayPaymentId },
    });
    await this.ledger.credit(userId, creditedTokens, {
      reason: 'purchase',
      refType: 'order',
      refId: order.id,
      idempotencyKey: `order:${order.id}`,
    });

    return { orderId: order.id, status: 'paid' as const, creditedTokens, balance: await this.ledger.balance(userId) };
  }

  async handleWebhook(rawBody: string, signature: string) {
    if (!this.verifyWebhook(rawBody, signature)) {
      throw new AppError({
        status: HttpStatus.BAD_REQUEST,
        code: ErrorCode.PAYMENT_FAILED,
        detail: 'Invalid webhook signature.',
      });
    }
    // Real mode: parse Razorpay `payment.capture` event and credit the ledger.
    // Mock mode: webhook is a no-op (client calls `confirm` directly).
    return { ok: true };
  }

  private async createRazorpayOrder(amountInr: number): Promise<string> {
    if (!this.enabled) {
      return `mock_order_${randomUUID()}`;
    }
    const res = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Basic ${Buffer.from(`${this.keyId}:${this.keySecret}`).toString('base64')}`,
      },
      body: JSON.stringify({ amount: amountInr * 100, currency: 'INR', receipt: `rcpt_${randomUUID()}` }),
    });
    const data = (await res.json().catch(() => null)) as { id?: string; error?: { description?: string } } | null;
    if (!res.ok || !data?.id) {
      throw new AppError({
        status: HttpStatus.BAD_GATEWAY,
        code: ErrorCode.PAYMENT_FAILED,
        detail: data?.error?.description ?? 'Could not create Razorpay order.',
      });
    }
    return data.id;
  }

  private verifySignature(orderId: string, paymentId: string, signature?: string): boolean {
    if (!this.enabled) return true;
    if (!signature) return false;
    const expected = createHmac('sha256', this.keySecret).update(`${orderId}|${paymentId}`).digest('hex');
    return safeEqual(expected, signature);
  }

  private verifyWebhook(rawBody: string, signature: string): boolean {
    if (!this.enabled) return true;
    if (!signature) return false;
    const expected = createHmac('sha256', this.webhookSecret).update(rawBody).digest('hex');
    return safeEqual(expected, signature);
  }
}

function safeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ba.length !== bb.length) return false;
  return timingSafeEqual(ba, bb);
}
