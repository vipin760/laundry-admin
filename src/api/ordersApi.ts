import { apiClient, BASE_URL } from './client';

import type { ClothType } from './clothTypesApi';



export type OrderStatus =

  | 'ORDER_PLACED'

  | 'PICKUP_ASSIGNED'

  | 'ITEMIZED'

  | 'PROCESSING'

  | 'OUT_FOR_DELIVERY'

  | 'READY_FOR_PICKUP'

  | 'COMPLETED'

  | 'CANCELLED';



export type DeliveryType = 'HOME_DELIVERY' | 'SELF_PICKUP';

export type PickupType = 'collect_from_home' | 'drop_at_shop' | 'home_reception';



export interface DeliveryAddress {
  houseNo?: string;
  buildingName?: string;
  street?: string;
  area?: string;
  landmark?: string;
  city?: string;
  state?: string;
  pincode?: string;
  lat?: number;
  lng?: number;
}



export type SortField = 'createdAt' | 'updatedAt' | 'billAmount' | 'totalAmount';

export type SortDir   = 'asc' | 'desc';



export interface OrderItem {

  serviceId: string;

  serviceName?: string;

  name?: string;

  price: number;

  quantity: number;

  category?: 'instant' | 'scheduled';

}



export type OrderPhotoType = 'damage' | 'weighing';



export interface OrderPhoto {

  _id: string;

  url: string;

  imageId?: string;

  /** Only present on damage/findings photos */

  note?: string;

  uploadedAt: string;

}



export interface Order {

  _id: string;

  userId: string;

  /** Customer's name, looked up server-side from Users — for admin display/printing. */

  customerName?: string;

  customerPhone?: string;

  orderNumber?: string;

  items: OrderItem[];

  totalAmount: number;

  status: OrderStatus;

  paymentStatus: string;

  // ── Payment completion details (additive — absent on orders paid before these existed) ──

  /** How the customer paid, e.g. 'UPI'. */
  paymentMethod?: string;

  /** Bank/UPI reference (RRN), or the gateway payment id as a fallback. */
  paymentTransactionId?: string;

  /** When the verified payment was recorded. */
  paymentCompletedAt?: string;

  /** 'ONLINE' = in-app checkout, 'QR' = delivery-time UPI QR. */
  paymentChannel?: 'ONLINE' | 'QR';

  /** Latest delivery-time QR state: QR_GENERATED | EXPIRED | CLOSED | PAID. Display hint only — paymentStatus is the source of truth. */
  paymentQrStatus?: 'QR_GENERATED' | 'EXPIRED' | 'CLOSED' | 'PAID';

  paymentQrExpiresAt?: string;

  address?: string;

  /** How the dirty laundry was collected from the customer. Absent on orders placed before this field existed. */

  pickupType?: PickupType;

  /** How the finished order gets back to the customer. Defaults to HOME_DELIVERY. */

  deliveryType?: DeliveryType;

  /** Return-delivery address — only set/used when deliveryType is HOME_DELIVERY. */

  deliveryAddress?: DeliveryAddress;

  pickupDate?: string;

  pickupSlot?: string;

  pickupTime?: string;

  deliverySlot?: string;

  // Tracking fields

  driverName?: string;

  driverPhone?: string;

  deliveryOtp?: string;

  deliveryPartnerId?: string;

  deliveryPartnerName?: string;

  weightKg?: number;

  itemCount?: number;

  billAmount?: number;

  /**
   * Snapshot of billAmount before the first-order discount was subtracted.
   * Only set when firstOrderDiscountAmount > 0.
   */
  originalBillAmount?: number;

  /** Amount knocked off billAmount because this was the customer's first order. */
  firstOrderDiscountAmount?: number;

  /** Coupon code applied at checkout, if any. */
  couponCode?: string;

  /** ₹ discount granted by the coupon, already subtracted from totalAmount. */
  couponDiscountAmount?: number;

  // ── Pricing engine breakdown (additive — absent on orders placed before
  // this rolled out; render the legacy totalAmount/billAmount-only view when
  // these are undefined) ──────────────────────────────────────────────────
  taxAmount?: number;
  deliveryFee?: number;
  platformFee?: number;
  convenienceFee?: number;
  packagingFee?: number;
  walletDeductionAmount?: number;
  /** True once an admin has overridden the engine-calculated bill amount. */
  isManuallyAdjusted?: boolean;
  latestPricingSnapshotId?: string;

  /** True when this order is a still-Pending (ORDER_PLACED) order whose scheduled pickup window has passed — eligible for admin cancellation. */
  canAdminCancel?: boolean;

  /** This admin has not opened the order yet (per admin, from the server). */
  isNew?: boolean;
  cancelledBy?: string;
  cancelledAt?: string;
  cancellationReason?: string;

  /** SLA countdown target for the current phase — server-computed, never recalculated client-side. Null once COMPLETED/CANCELLED. */
  slaMilestone?: 'PICKUP' | 'DELIVERY' | 'COMPLETION' | null;
  slaDeadline?: string | null;
  slaStatus?: 'ON_TIME' | 'DUE_SOON' | 'OVERDUE' | null;

  clothTypeBreakdown?: {
    clothTypeId: string;
    clothTypeName: string;
    quantity: number;
    rate: number;
    amount: number;
    serviceType?: 'instant' | 'scheduled';
    /** Service name (e.g. "Wash & Fold", "Dry Cleaning") snapshotted at itemization time — immutable, unaffected by later catalog changes. */
    serviceName?: string;
  }[];

  calculatedAmount?: number;

  /** Findings / damage evidence photos taken at collection */

  damagePhotos?: OrderPhoto[];

  /** Weighing scale / bill proof photos */

  weighingPhotos?: OrderPhoto[];

  createdAt: string;

  updatedAt: string;

}



export interface UpdateStatusPayload {

  status: OrderStatus;

  driverName?: string;

  driverPhone?: string;

  weightKg?: number;

  itemCount?: number;

  billAmount?: number;

  clothTypeBreakdown?: {
    clothTypeId: string;
    quantity: number;
    serviceType?: 'instant' | 'scheduled';
  }[];

  /**
   * Reason for a manual admin price override — required whenever billAmount
   * differs from the engine-calculated amount. Recorded in the
   * PriceAdjustmentLog audit trail alongside the admin's id/ip/timestamp.
   */
  overrideReason?: string;

  /** Optional reason recorded when an admin cancels an order — status = CANCELLED. */
  cancellationReason?: string;

  pickupTime?: string;

  /** Delivery partner assignment — set when advancing PROCESSING to OUT_FOR_DELIVERY */

  deliveryPartnerId?: string;

  deliveryPartnerName?: string;

  /** OTP required when advancing OUT_FOR_DELIVERY to COMPLETED */

  otp?: string;

}



export interface PricingLineItem {
  label: string;
  amount: number;
  kind: 'auto' | 'manual';
  category?: string;
}

export interface PricingDiscount {
  label: string;
  amount: number;
  source: string;
}

export interface PricingSnapshot {
  _id: string;
  reason: 'ORDER_ESTIMATE' | 'ITEMIZED' | 'ADMIN_OVERRIDE' | 'PAYMENT_CAPTURED';
  lineItems: PricingLineItem[];
  taxableSubtotal: number;
  taxRatePercent: number;
  taxAmount: number;
  deliveryFee: number;
  platformFee: number;
  convenienceFee: number;
  packagingFee: number;
  discounts: PricingDiscount[];
  walletDeductionAmount: number;
  payableTotal: number;
  isManualOverride: boolean;
  overrideReason?: string;
  createdBy?: string;
  createdAt: string;
}

export interface PriceAdjustment {
  _id: string;
  previousAmount: number;
  newAmount: number;
  diffAmount: number;
  reason: string;
  adminId: string;
  ipAddress?: string | null;
  createdAt: string;
}

export interface GetOrdersResponse {

  data: Order[];

  total: number;

  page: number;

  limit: number;

}



export interface GetOrdersParams {

  page?: number;

  limit?: number;

  status?: OrderStatus | '';

  sortField?: SortField;

  sortDir?: SortDir;

  /** Global search across order #, customer name, and registered mobile number. */

  search?: string;

}



export const STATUS_LABELS: Record<OrderStatus, string> = {

  ORDER_PLACED:     'Confirmed',

  PICKUP_ASSIGNED:  'Pickup',

  ITEMIZED:         'Itemized',

  PROCESSING:       'Brewing',

  OUT_FOR_DELIVERY: 'Out for Delivery',

  READY_FOR_PICKUP: 'Ready for Delivery',

  COMPLETED:        'Delivered',

  CANCELLED:        'Cancelled',

};

/** Human-friendly labels for PickupType — falls back to 'Unknown Pickup Type' for missing/unrecognized values. */
export const PICKUP_TYPE_LABELS: Record<PickupType, string> = {
  collect_from_home: 'Home Pickup',
  drop_at_shop:      'Drop at Shop',
  home_reception:    'Reception Pickup',
};

export function pickupTypeLabel(value?: string | null): string {
  return (value && PICKUP_TYPE_LABELS[value as PickupType]) || 'Unknown Pickup Type';
}



export const NEXT_STATUS: Partial<Record<OrderStatus, OrderStatus>> = {

  ORDER_PLACED:     'PICKUP_ASSIGNED',

  PICKUP_ASSIGNED:  'ITEMIZED',

  ITEMIZED:         'PROCESSING',

  PROCESSING:       'OUT_FOR_DELIVERY',

  OUT_FOR_DELIVERY: 'COMPLETED',

  READY_FOR_PICKUP: 'COMPLETED',

};



/**
 * Resolves the next status for an order, branching PROCESSING on the order's
 * deliveryType: SELF_PICKUP orders go to READY_FOR_PICKUP instead of
 * OUT_FOR_DELIVERY, so the admin never sees "Advance to: Out for Delivery"
 * for an order the customer intends to collect themselves.
 */
export function getNextStatus(order: Order): OrderStatus | undefined {
  if (order.status === 'PROCESSING') {
    return order.deliveryType === 'SELF_PICKUP' ? 'READY_FOR_PICKUP' : 'OUT_FOR_DELIVERY';
  }
  return NEXT_STATUS[order.status];
}



export const ordersApi = {

  getOrders: async (params?: GetOrdersParams): Promise<GetOrdersResponse> => {

    const query = new URLSearchParams();

    if (params?.page)      query.append('page',   params.page.toString());

    if (params?.limit)     query.append('limit',  params.limit.toString());

    if (params?.status)    query.append('status', params.status);

    if (params?.sortField) query.append('sortField', params.sortField);

    if (params?.sortDir)   query.append('sortDir',   params.sortDir);

    if (params?.search)    query.append('search',    params.search);

    const qs = query.toString();

    return apiClient(qs ? `/orders?${qs}` : '/orders');

  },



  getOrder: async (id: string): Promise<Order> => {

    return apiClient(`/orders/${id}`);

  },



  /** Admin edits the billed items of an unpaid, itemized order; prices are resolved server-side. */
  reviseBilling: async (
    id: string,
    payload: { clothTypeBreakdown: { clothTypeId: string; quantity: number; serviceType?: 'instant' | 'scheduled' }[]; reason?: string },
  ): Promise<Order> => {
    return apiClient(`/orders/${id}/billing`, { method: 'PATCH', body: JSON.stringify(payload) });
  },

  updateOrderStatus: async (id: string, payload: UpdateStatusPayload): Promise<Order> => {

    return apiClient(`/orders/${id}/status`, {

      method: 'PATCH',

      body: JSON.stringify(payload),

    });

  },



  getClothTypes: async (): Promise<ClothType[]> => {

    return apiClient('/cloth-types');

  },



  /**

   * Upload photos (multipart). type = 'damage' | 'weighing'.

   * notes - optional array aligned with files (damage only).

   */

  uploadOrderPhotos: async (

    id: string,

    type: OrderPhotoType,

    files: File[],

    notes?: (string | undefined)[],

  ): Promise<Order> => {

    const fd = new FormData();

    files.forEach((f) => fd.append('files', f));

    fd.append('type', type);

    if (notes?.some((n) => n?.trim())) {

      fd.append('notes', JSON.stringify(notes.map((n) => n ?? '')));

    }

    const token = localStorage.getItem('authToken');

    const res = await fetch(`${BASE_URL}/orders/${id}/photos`, {

      method: 'POST',

      credentials: 'include',

      headers: token ? { Authorization: `Bearer ${token}` } : undefined,

      body: fd, // browser sets multipart boundary automatically

    });

    if (!res.ok) {

      const err = await res.json().catch(() => ({}));

      throw new Error(err.message || 'Photo upload failed');

    }

    return res.json();

  },



  /** GET /orders/:id/pricing-snapshots — full pricing computation history for an order. */
  getPricingSnapshots: async (id: string): Promise<PricingSnapshot[]> => {
    return apiClient(`/orders/${id}/pricing-snapshots`);
  },

  /** GET /orders/:id/price-adjustments — admin price-override audit trail for an order. */
  getPriceAdjustments: async (id: string): Promise<PriceAdjustment[]> => {
    return apiClient(`/orders/${id}/price-adjustments`);
  },

  deleteOrderPhoto: async (

    id: string,

    photoId: string,

    type: OrderPhotoType,

  ): Promise<Order> => {

    return apiClient(`/orders/${id}/photos/${photoId}?type=${type}`, {

      method: 'DELETE',

    });

  },

};

