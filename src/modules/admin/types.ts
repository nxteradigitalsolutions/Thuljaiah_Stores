export interface AdminDashboardRecentOrder {
  id: string;
  orderNumber: string;
  customerLabel: string;
  status: string;
  paymentMethod: string;
  paymentStatus: string;
  totalPaise: number;
  createdAt: string;
}

export interface AdminLowStockItem {
  variantId: string;
  productId: string;
  productName: string;
  variantTitle: string;
  sku: string;
  stockQty: number;
  reservedQty: number;
  availableQty: number;
  threshold: number;
}

export interface DailySalesPoint {
  date: string; // YYYY-MM-DD (IST)
  label: string;
  orderCount: number;
  revenuePaise: number;
}

export interface MonthlySalesPoint {
  month: string; // YYYY-MM (IST)
  label: string;
  orderCount: number;
  revenuePaise: number;
}

export interface AdminDashboardOverview {
  totalOrders: number;
  totalRevenuePaise: number;
  pendingOrders: number;
  completedOrders: number;
  cancelledOrExpiredOrders: number;
  lowStockCount: number;
  catalogProductCount: number;
  activeCouponCount: number;
  lowStockItems: AdminLowStockItem[];
  recentOrders: AdminDashboardRecentOrder[];
  dailyRevenueSeries: DailySalesPoint[];
}

export interface AdminOrderSummary {
  id: string;
  orderNumber: string;
  customerName: string;
  status: string;
  paymentMethod: string;
  paymentStatus: string;
  totalPaise: number;
  itemCount: number;
  createdAt: string;
}

export interface AdminOrderPaymentRecord {
  id: string;
  attemptNumber: number;
  provider: string;
  status: string;
  amountPaise: number;
  razorpayOrderId: string | null;
  razorpayPaymentId: string | null;
  methodDetail: string | null;
  failureCode: string | null;
  failureReason: string | null;
  paidAt: string | null;
  createdAt: string;
}

export interface AdminOrderRefundRecord {
  id: string;
  paymentId: string;
  amountPaise: number;
  status: string;
  razorpayRefundId: string | null;
  reason: string;
  restockItems: boolean;
  processedAt: string | null;
  createdAt: string;
}

export interface AdminOrderDetail {
  id: string;
  orderNumber: string;
  status: string;
  paymentMethod: string;
  paymentStatus: string;
  subtotalPaise: number;
  discountPaise: number;
  shippingPaise: number;
  codFeePaise: number;
  taxIncludedPaise: number;
  totalPaise: number;
  couponCode: string | null;
  customerNotes: string | null;
  trackingCarrier: string | null;
  trackingNumber: string | null;
  reservationExpiresAt: string | null;
  confirmedAt: string | null;
  shippedAt: string | null;
  deliveredAt: string | null;
  cancelledAt: string | null;
  createdAt: string;
  customer: {
    id: string;
    fullName: string;
    email: string;
    phone: string | null;
  } | null;
  shippingAddress: {
    recipientName: string;
    phone: string;
    line1: string;
    line2?: string;
    landmark?: string;
    city: string;
    state: string;
    postalCode: string;
  };
  items: Array<{
    id: string;
    productId: string | null;
    productName: string;
    variantTitle: string;
    sku: string;
    hsnCode: string | null;
    gstRateBps: number;
    imageUrl: string | null;
    quantity: number;
    unitPricePaise: number;
    lineTotalPaise: number;
  }>;
  payments: AdminOrderPaymentRecord[];
  refunds: AdminOrderRefundRecord[];
  shipment: {
    id: string;
    carrierName: string | null;
    trackingNumber: string | null;
    trackingUrl: string | null;
    status: string;
    dispatchedAt: string | null;
    deliveredAt: string | null;
  } | null;
  timeline: Array<{
    id: string;
    fromStatus: string | null;
    toStatus: string;
    note: string | null;
    createdAt: string;
  }>;
}

export interface AdminCustomerSummary {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  orderCount: number;
  totalSpentPaise: number;
  lastOrderAt: string | null;
  createdAt: string;
}

export interface AdminCoupon {
  id: string;
  code: string;
  description: string | null;
  discountType: 'percentage' | 'flat_paise';
  discountValue: number;
  maxDiscountPaise: number | null;
  minOrderPaise: number;
  usageLimit: number | null;
  usageCount: number;
  perUserLimit: number;
  startsAt: string;
  endsAt: string | null;
  isActive: boolean;
  createdAt: string;
}

export interface AdminStoreSettings {
  id: string;
  storeName: string;
  flatShippingPaise: number;
  freeShippingThresholdPaise: number;
  codEnabled: boolean;
  codFeePaise: number;
  codMaxOrderPaise: number;
  reservationTtlMinutes: number;
  updatedAt: string;
}

export interface AdminReportsData {
  dailySales: DailySalesPoint[];
  monthlySales: MonthlySalesPoint[];
  orderStatsByStatus: Array<{
    status: string;
    count: number;
    valuePaise: number;
  }>;
  paymentMethodBreakdown: Array<{
    method: string;
    orderCount: number;
    revenuePaise: number;
  }>;
  topProducts: Array<{
    productId: string | null;
    productName: string;
    sku: string;
    unitsSold: number;
    revenuePaise: number;
  }>;
  inventorySummary: {
    totalSkus: number;
    totalStockUnits: number;
    totalReservedUnits: number;
    totalAvailableUnits: number;
    lowStockSkus: number;
    outOfStockSkus: number;
    inventoryValuationPaise: number;
  };
}

export interface AdminPaginatedResult<T> {
  items: T[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
}
