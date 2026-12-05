export type ListRequestStatus =
  | 'submitted'
  | 'reviewing'
  | 'quoted'
  | 'confirmed'
  | 'packed'
  | 'dispatched'
  | 'delivered'
  | 'cancelled';

export type ListPaymentMethod = 'cod' | 'upi' | 'online' | 'pending';

export interface ListDeliveryAddress {
  recipientName: string;
  phone: string;
  line1: string;
  line2?: string | null;
  city: string;
  state: string;
  postalCode: string;
}

export interface ListRequestItemRecord {
  id: string;
  listRequestId: string;
  variantId: string | null;
  itemName: string;
  quantityText: string;
  unitPricePaise: number;
  lineTotalPaise: number;
  isAvailable: boolean;
  sortOrder: number;
}

export interface ListRequestSummary {
  id: string;
  requestNumber: string;
  userId: string | null;
  customerName: string;
  customerPhone: string;
  customerEmail: string | null;
  deliveryAddress: ListDeliveryAddress;
  customerNotes: string | null;
  imageStoragePath: string | null;
  imageSignedUrl: string | null;
  status: ListRequestStatus;
  adminNotes: string | null;
  quotedTotalPaise: number;
  paymentMethod: ListPaymentMethod;
  itemCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface ListRequestDetail extends ListRequestSummary {
  items: ListRequestItemRecord[];
}

export interface CatalogPickerVariant {
  variantId: string;
  label: string;
  sku: string;
  pricePaise: number;
  availableQty: number;
}
