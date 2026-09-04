let razorpayScriptPromise: Promise<boolean> | null = null;

declare global {
  interface Window {
    Razorpay?: new (options: RazorpayOptions) => RazorpayInstance;
  }
}

export interface RazorpayOptions {
  key: string;
  amount: number;
  currency: string;
  name: string;
  description?: string;
  order_id: string;
  handler: (response: { razorpay_payment_id: string; razorpay_order_id: string; razorpay_signature: string }) => void;
  modal?: { ondismiss?: () => void };
}

export interface RazorpayInstance {
  open: () => void;
}

/** Loads the Razorpay checkout script exactly once. */
export function loadRazorpay(): Promise<boolean> {
  if (!razorpayScriptPromise) {
    razorpayScriptPromise = new Promise((resolve) => {
      if (window.Razorpay) {
        resolve(true);
        return;
      }
      const script = document.createElement('script');
      script.src = 'https://checkout.razorpay.com/v1/checkout.js';
      script.onload = () => resolve(true);
      script.onerror = () => resolve(false);
      document.body.appendChild(script);
    });
  }
  return razorpayScriptPromise;
}

/**
 * Opens the Razorpay checkout modal. Resolves with the payment response on
 * success, or rejects if the modal is dismissed / fails to load.
 */
export function openRazorpayCheckout(
  order: { razorpayOrderId: string; amountInr: number; keyId: string },
): Promise<{ razorpay_payment_id: string; razorpay_order_id: string; razorpay_signature: string }> {
  return new Promise((resolve, reject) => {
    loadRazorpay().then((loaded) => {
      if (!loaded || !window.Razorpay) {
        reject(new Error('Razorpay checkout failed to load.'));
        return;
      }
      const rzp = new window.Razorpay({
        key: order.keyId,
        amount: order.amountInr * 100,
        currency: 'INR',
        name: 'Friend Live',
        description: 'Token purchase',
        order_id: order.razorpayOrderId,
        handler: (response) => resolve(response),
        modal: {
          ondismiss: () => reject(new Error('Payment cancelled.')),
        },
      });
      rzp.open();
    });
  });
}
