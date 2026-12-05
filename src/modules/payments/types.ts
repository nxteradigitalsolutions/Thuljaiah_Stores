export interface RazorpayPaymentEntity {
  id: string;
  entity: 'payment';
  amount: number;
  currency: string;
  status: 'created' | 'authorized' | 'captured' | 'refunded' | 'failed';
  order_id: string | null;
  method?: string;
  error_code?: string | null;
  error_description?: string | null;
}

export interface RazorpayRefundEntity {
  id: string;
  entity: 'refund';
  amount: number;
  currency: string;
  payment_id: string;
  status: 'pending' | 'processed' | 'failed';
}

export interface RazorpayWebhookPayload {
  entity: 'event';
  account_id?: string;
  event: string;
  contains?: string[];
  created_at?: number;
  payload: {
    payment?: { entity: RazorpayPaymentEntity };
    refund?: { entity: RazorpayRefundEntity };
  };
}

export interface VerifyPaymentResult {
  orderId: string;
  status: string;
  alreadyPaid: boolean;
  needsRefund: boolean;
}

export interface RetryPaymentResult {
  paymentId: string;
  attemptNumber: number;
  razorpayOrderId: string;
  amountPaise: number;
  currency: 'INR';
  keyId: string;
}

export interface RefundResult {
  refundId: string;
  razorpayRefundId: string | null;
  amountPaise: number;
  status: string;
}
