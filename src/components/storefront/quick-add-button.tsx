'use client';

import { useState } from 'react';
import { Check, ShoppingCart } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useCart } from '@/components/storefront/cart-provider';

interface QuickAddButtonProps {
  productId: string;
  productSlug: string;
  productName: string;
  variantId: string;
  variantTitle: string;
  sku: string;
  imageUrl: string;
  unitPricePaise: number;
  unitMrpPaise: number;
  availableQty: number;
}

export function QuickAddButton(props: QuickAddButtonProps) {
  const { addItem } = useCart();
  const [justAdded, setJustAdded] = useState(false);
  const isOutOfStock = props.availableQty <= 0;

  function handleAdd() {
    addItem(props, 1);
    setJustAdded(true);
    setTimeout(() => setJustAdded(false), 1200);
  }

  return (
    <Button
      type="button"
      size="sm"
      disabled={isOutOfStock}
      onClick={handleAdd}
      className="h-10 w-full rounded-full bg-primary font-semibold text-primary-foreground shadow-xs transition-all hover:bg-primary-container active:scale-95"
    >
      {justAdded ? (
        <>
          <Check className="size-4" />
          <span>Added to Cart</span>
        </>
      ) : (
        <>
          <ShoppingCart className="size-4" />
          <span>{isOutOfStock ? 'Out of Stock' : 'Add to Cart'}</span>
        </>
      )}
    </Button>
  );
}
