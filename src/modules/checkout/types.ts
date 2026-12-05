import type { CustomerAddress } from '@/modules/auth/types';
import type { CartSummary } from '@/modules/cart/types';

export interface StoreCheckoutSettings {
  flatShippingPaise: number;
  freeShippingThresholdPaise: number;
  codEnabled: boolean;
  codFeePaise: number;
  codMaxOrderPaise: number;
  reservationTtlMinutes: number;
}

export interface CheckoutPreview {
  cart: CartSummary;
  addresses: CustomerAddress[];
  settings: StoreCheckoutSettings;
  razorpayConfigured: boolean;
}

export interface PlaceOrderResult {
  idempotentReplay: boolean;
  orderId: string;
  orderNumber: string;
  status: string;
  paymentMethod: 'razorpay' | 'cod';
  paymentStatus: string;
  totalPaise: number;
  reservationExpiresAt: string | null;
  razorpay?: {
    orderId: string;
    amountPaise: number;
    currency: 'INR';
    keyId: string;
  };
}
