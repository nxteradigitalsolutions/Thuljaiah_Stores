export interface CartLineItem {
  id: string;
  variantId: string;
  productId: string;
  productSlug: string;
  productName: string;
  variantTitle: string;
  sku: string;
  imageUrl: string;
  unitMrpPaise: number;
  unitPricePaise: number;
  availableQty: number;
  quantity: number;
  lineTotalPaise: number;
  isAvailable: boolean;
}

export interface CartSummary {
  cartId: string | null;
  ownerType: 'user' | 'guest' | 'none';
  items: CartLineItem[];
  totalItems: number;
  subtotalPaise: number;
  mrpTotalPaise: number;
  savingsPaise: number;
  shippingPaise: number;
  freeShippingThresholdPaise: number;
  freeShippingRemainingPaise: number;
  appliedCouponCode: string | null;
  estimatedDiscountPaise: number;
  couponMessage: string | null;
  warnings: string[];
}
