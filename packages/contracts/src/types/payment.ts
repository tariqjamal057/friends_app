import type { PaymentOrderStatus } from '../enums';

export interface TokenPackage {
  id: string;
  name: string;
  tokens: number;
  bonusTokens: number;
  priceInr: number;
  currency: string;
  active: boolean;
  popular: boolean;
  sortOrder: number;
}

export interface PaymentOrder {
  id: string;
  razorpayOrderId: string;
  amountInr: number;
  tokens: number;
  bonusTokens: number;
  status: PaymentOrderStatus;
  /** Present only in mock mode; drives the front-end checkout branch. */
  mode: 'razorpay' | 'mock';
  keyId?: string;
}

export interface ConfirmOrderInput {
  razorpayPaymentId: string;
  razorpayOrderId: string;
  razorpaySignature?: string;
}

export interface PaymentResult {
  orderId: string;
  status: PaymentOrderStatus;
  balance: number;
  creditedTokens: number;
}
