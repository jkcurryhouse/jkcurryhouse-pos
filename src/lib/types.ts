export type Allergen =
  | "gluten"
  | "dairy"
  | "nuts"
  | "peanuts"
  | "shellfish"
  | "fish"
  | "egg"
  | "soy"
  | "mustard"
  | "sesame"
  | "sulphites"
  | "celery"
  | "lupin"
  | "molluscs";

export type SpiceLevel = "mild" | "medium" | "hot" | "extra-hot";

export interface ModifierOption {
  id: string;
  label: string;
  priceDelta: number; // in GBP, 0 for free options
}

export interface ModifierGroup {
  id: string;
  label: string;
  required: boolean;
  multiSelect: boolean;
  options: ModifierOption[];
}

export interface MenuItem {
  id: string;
  name: string;
  description: string;
  price: number; // GBP
  categoryId: string;
  allergens: Allergen[];
  isTodaysSpecial?: boolean;
  isOutOfStock?: boolean;
  modifierGroups?: ModifierGroup[];
  spiceLevelOptions?: SpiceLevel[];
  // Admin-managed fields (from the shared menu tables)
  dietary?: string[];
  sortOrder?: number;
  /** false = hidden from the POS grid (archived, or not sold in-restaurant) */
  active?: boolean;
  archived?: boolean;
  availablePos?: boolean;
  availableOnline?: boolean;
  calories?: number;
  vatRateBasisPoints?: number;
  imageUrl?: string;
}

export interface MenuCategory {
  id: string;
  name: string;
  sortOrder?: number;
  active?: boolean;
}

export type OrderType = "dine-in" | "takeaway" | "delivery";

export type OrderStatus = "pending" | "preparing" | "ready" | "served";

export interface SelectedModifier {
  groupId: string;
  groupLabel: string;
  optionId: string;
  optionLabel: string;
  priceDelta: number;
}

export interface OrderLineItem {
  lineId: string;
  menuItemId: string;
  name: string;
  unitPrice: number;
  quantity: number;
  spiceLevel?: SpiceLevel;
  modifiers: SelectedModifier[];
  notes?: string;
  allergens: Allergen[];
  status: OrderStatus;
  flaggedDelayed?: boolean;
  flaggedUnavailable?: boolean;
}

export interface Order {
  id: string;
  restaurantId: string;
  orderNumber: number;
  channel: "POS" | "online";
  orderType: OrderType;
  // Multiple tables can be combined onto a single bill for one large party
  // (e.g. tables 4 and 5 pushed together) — still always one order, one
  // total. Most dine-in orders will just have a single entry here.
  tableNumbers?: string[];
  customerNote?: string;
  items: OrderLineItem[];
  status: OrderStatus;
  createdAt: number;
  /** Server-side last-modified time (absent on orders not yet synced). */
  updatedAt?: number;
  /** Set when this ticket was merged into another — it's then hidden everywhere. */
  mergedIntoOrderId?: string;
  /** Website delivery charge (GBP), part of what the customer paid. */
  deliveryFee?: number;
  /** Website customer-facing status (PENDING … DELIVERED / CANCELLED) */
  webStatus?: string;
  staffName: string;
  staffId?: string;
  paymentStatus: PaymentStatus;
  payments: Payment[];
  tip: number;
  voidReason?: string;
  syncStatus: SyncStatus;
  discount?: OrderDiscount;
  // Whether this order has been pushed onto the Kitchen Display queue.
  // Temporarily defaults to false for all new orders (see
  // AUTO_SEND_TO_KITCHEN_DISPLAY in store.tsx) — flip that flag, or use the
  // manual "Send to kitchen" action, to route orders there again.
  sentToKitchen?: boolean;
  // Discretionary service charge, stored as a whole-number percentage (e.g.
  // 12.5 for 12.5%) applied to the net item subtotal at checkout — common
  // UK practice for larger dine-in parties. Optional and separate from tip.
  serviceChargePercent?: number;
  // Epoch ms for when this order should be ready — e.g. "customer collecting
  // at 7:30pm" or "deliver for 8pm". Orders with a future scheduledFor sit
  // in a separate "Waiting" queue on the KDS instead of the kitchen's active
  // Pending column, so the kitchen isn't asked to start it too early.
  scheduledFor?: number;
  // Set once staff pull a waiting order into the kitchen queue early (before
  // its scheduledFor time). Kept separate from scheduledFor so the
  // customer's original requested time still prints correctly on the
  // ticket/receipt even after the order has started.
  scheduleReleased?: boolean;
  // Number of diners at the table (dine-in). Informational — printed on the
  // kitchen ticket and receipt — the order is always billed as one single
  // bill for the table unless staff explicitly use Split Bill.
  guestCount?: number;
  // Links back to the Customer record (for order-history / offer eligibility lookups).
  customerId?: string;
  // Snapshot of name/phone/address at the time of the order, so receipts,
  // the KDS ticket and delivery drivers always show what was true then —
  // even if the customer's saved record is edited or deleted later.
  deliveryDetails?: CustomerContactSnapshot;
}

export interface CustomerContactSnapshot {
  name: string;
  phone: string;
  postcode: string;
  addressLine1: string; // house number/name
  street: string;
  town?: string;
}

// A saved customer record, shared with the website's customer table.
// Captured via POS for takeaway/delivery orders so repeat customers can be
// recognised for loyalty/regular-customer offers, and so delivery orders
// carry a verified UK address.
export interface Customer extends CustomerContactSnapshot {
  id: string;
  email?: string;
  anonymised?: boolean;
  notes?: string;
  // GDPR: explicit opt-in required before phone/details are used for
  // marketing offers rather than just this order's delivery.
  marketingOptIn: boolean;
  createdAt: number;
  updatedAt: number;
  orderCount: number;
  /** Paid, not voided/refunded orders across the POS and the website */
  completedOrders?: number;
  lastOrderAt?: number;
}

export interface OrderDiscount {
  id: string;
  kind: "promo" | "staff";
  code?: string;
  label: string;
  amount: number; // flat GBP amount taken off the subtotal
  appliedByStaffId: string;
  approvedByStaffId?: string; // manager who authorised a staff discount
  appliedAt: number;
}

export interface PromoCode {
  id?: string;
  code: string;
  label: string;
  /** Percentage off, or — when isPercent is false — a fixed £ amount off */
  percentOff: number;
  isPercent?: boolean;
  minSpend?: number;
  /** Applied without a code to collection orders that reach minSpend */
  autoApply?: boolean;
  /** Subtotal from which the "spend £X more" popup shows */
  nudgeAt?: number | null;
}

export type SyncStatus = "synced" | "queued";

export type StaffRole = "staff" | "manager" | "admin";

/** Managers and admins can authorise overrides; admins also manage staff and settings. */
export const isManagerRole = (role?: StaffRole | null) => role === "manager" || role === "admin";

export interface StaffAccount {
  id: string;
  name: string;
  role: StaffRole;
  initials: string;
  /** Sign-in email (present for the signed-in user). Passwords never leave the server. */
  email?: string;
  /** True after an admin issues a temporary password — the user must set their own. */
  mustChangePassword?: boolean;
}

export type PaymentStatus = "unpaid" | "partial" | "paid" | "refunded" | "void";

export type PaymentMethod = "card" | "cash";

export interface Payment {
  id: string;
  method: PaymentMethod;
  amount: number;
  cashTendered?: number;
  changeGiven?: number;
  takenAt: number;
  takenByStaffId: string;
}

export interface CashMovement {
  id: string;
  type: "in" | "out";
  amount: number;
  reason: string;
  at: number;
  staffId: string;
}

export interface TillSession {
  id: string;
  restaurantId: string;
  openingFloat: number;
  openedAt: number;
  openedByStaffId: string;
  closedAt?: number;
  countedCash?: number;
  expectedCash?: number;
  notes?: string;
  closedByStaffId?: string;
  cashMovements: CashMovement[];
}

export type AuditActionType =
  | "reservation"
  | "refund"
  | "void"
  | "staff-discount"
  | "manager-override"
  | "login"
  | "login-failed"
  | "pin-lockout"
  | "menu-change"
  | "staff-change"
  | "settings-change"
  | "promo-change"
  | "customer-change"
  | "till-open"
  | "till-close"
  | "data-export";

export interface AuditLogEntry {
  id: string;
  type: AuditActionType;
  orderId?: string;
  orderNumber?: number;
  amount?: number;
  reason: string;
  performedByStaffId: string;
  approvedByStaffId?: string;
  at: number;
  meta?: Record<string, unknown>;
}



/** A table booking made on the website (shared `Reservation` table). */
export type ReservationStatus = "PENDING" | "CONFIRMED" | "CANCELLED";

export interface Reservation {
  id: string;
  name: string;
  email: string;
  phone: string;
  /** Booking day in the restaurant's local calendar, "YYYY-MM-DD" */
  dateKey: string;
  /** Slot time, "HH:MM" (24h) */
  time: string;
  partySize: number;
  specialRequest?: string;
  status: ReservationStatus;
  createdAt: number;
  updatedAt: number;
}
