export type AppRole = 'customer' | 'admin';

export interface AuthenticatedUser {
  id: string;
  email: string;
  emailConfirmedAt: string | null;
  roles: AppRole[];
  isAdmin: boolean;
}

export interface UserProfile {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  createdAt: string;
}

export interface CustomerAddress {
  id: string;
  userId: string;
  label: string;
  recipientName: string;
  phone: string;
  line1: string;
  line2: string | null;
  landmark: string | null;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  isDefault: boolean;
}

export interface CustomerOrderSummary {
  id: string;
  orderNumber: string;
  status: string;
  paymentMethod: string;
  paymentStatus: string;
  totalPaise: number;
  createdAt: string;
}

export interface ActionErrorPayload {
  code: string;
  message: string;
  fieldErrors?: Record<string, string[]>;
}

export type ActionResult<T = void> =
  | { success: true; data: T; message?: string }
  | { success: false; error: ActionErrorPayload };
