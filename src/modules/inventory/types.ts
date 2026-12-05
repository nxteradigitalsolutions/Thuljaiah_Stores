export type AdminMovementType = 'restock' | 'adjustment' | 'return';

export interface AdminInventoryRow {
  inventoryId: string;
  variantId: string;
  productId: string;
  productName: string;
  productSlug: string;
  sku: string;
  variantTitle: string;
  pricePaise: number;
  stockQty: number;
  reservedQty: number;
  availableQty: number;
  lowStockThreshold: number;
  isLowStock: boolean;
  updatedAt: string;
}

export interface InventoryMovementRow {
  id: string;
  variantId: string;
  sku: string;
  productName: string;
  variantTitle: string;
  orderId: string | null;
  movementType: string;
  qtyDelta: number;
  stockAfter: number;
  reservedAfter: number;
  reason: string | null;
  createdBy: string | null;
  createdAt: string;
}
