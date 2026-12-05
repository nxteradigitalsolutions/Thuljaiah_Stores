'use client';

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  useTransition,
  type ReactNode,
} from 'react';
import {
  addToCartAction,
  applyCouponAction,
  removeCartItemAction,
  removeCouponAction,
  updateCartItemAction,
} from '@/modules/cart/actions';
import type { CartLineItem, CartSummary } from '@/modules/cart/types';

export type CartItemUI = Omit<
  CartLineItem,
  'id' | 'lineTotalPaise' | 'isAvailable' | 'quantity'
>;

interface CartContextValue {
  cart: CartSummary;
  items: CartLineItem[];
  isDrawerOpen: boolean;
  isUpdating: boolean;
  cartError: string | null;
  clearError: () => void;
  openDrawer: () => void;
  closeDrawer: () => void;
  addItem: (item: CartItemUI, quantity?: number) => void;
  updateQuantity: (variantId: string, quantity: number) => void;
  removeItem: (variantId: string) => void;
  applyCoupon: (code: string) => Promise<{ ok: boolean; message: string }>;
  removeCoupon: () => Promise<void>;
  totalItems: number;
  subtotalPaise: number;
  mrpTotalPaise: number;
  shippingPaise: number;
  freeShippingRemainingPaise: number;
}

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({
  initialCart,
  children,
}: {
  initialCart: CartSummary;
  children: ReactNode;
}) {
  const [cart, setCart] = useState<CartSummary>(initialCart);
  const [prevInitialCart, setPrevInitialCart] =
    useState<CartSummary>(initialCart);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [cartError, setCartError] = useState<string | null>(null);
  const [isUpdating, startTransition] = useTransition();

  if (initialCart !== prevInitialCart) {
    setPrevInitialCart(initialCart);
    setCart(initialCart);
  }

  const openDrawer = useCallback(() => setIsDrawerOpen(true), []);
  const closeDrawer = useCallback(() => setIsDrawerOpen(false), []);
  const clearError = useCallback(() => setCartError(null), []);

  const addItem = useCallback((incoming: CartItemUI, quantity = 1) => {
    setCartError(null);
    setIsDrawerOpen(true);
    startTransition(async () => {
      const result = await addToCartAction({
        variantId: incoming.variantId,
        quantity,
      });
      if (!result.success) {
        setCartError(result.error.message);
        return;
      }
      setCart(result.data);
    });
  }, []);

  const updateQuantity = useCallback((variantId: string, quantity: number) => {
    setCartError(null);
    startTransition(async () => {
      const result = await updateCartItemAction({ variantId, quantity });
      if (!result.success) {
        setCartError(result.error.message);
        return;
      }
      setCart(result.data);
    });
  }, []);

  const removeItem = useCallback((variantId: string) => {
    setCartError(null);
    startTransition(async () => {
      const result = await removeCartItemAction({ variantId });
      if (!result.success) {
        setCartError(result.error.message);
        return;
      }
      setCart(result.data);
    });
  }, []);

  const applyCoupon = useCallback(async (code: string) => {
    setCartError(null);
    const result = await applyCouponAction({ code });
    if (!result.success) {
      return { ok: false, message: result.error.message };
    }
    setCart(result.data);
    return {
      ok: true,
      message: result.data.couponMessage ?? `Coupon ${code} applied.`,
    };
  }, []);

  const removeCoupon = useCallback(async () => {
    setCartError(null);
    const result = await removeCouponAction();
    if (result.success) {
      setCart(result.data);
    }
  }, []);

  const value = useMemo<CartContextValue>(
    () => ({
      cart,
      items: cart.items,
      isDrawerOpen,
      isUpdating,
      cartError,
      clearError,
      openDrawer,
      closeDrawer,
      addItem,
      updateQuantity,
      removeItem,
      applyCoupon,
      removeCoupon,
      totalItems: cart.totalItems,
      subtotalPaise: cart.subtotalPaise,
      mrpTotalPaise: cart.mrpTotalPaise,
      shippingPaise: cart.shippingPaise,
      freeShippingRemainingPaise: cart.freeShippingRemainingPaise,
    }),
    [
      cart,
      isDrawerOpen,
      isUpdating,
      cartError,
      clearError,
      openDrawer,
      closeDrawer,
      addItem,
      updateQuantity,
      removeItem,
      applyCoupon,
      removeCoupon,
    ],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) {
    throw new Error('useCart must be used within CartProvider');
  }
  return ctx;
}
