"use client";

import { History } from "lucide-react";
import { useStore } from "@/lib/store";
import type { Customer, Order } from "@/lib/types";

/** Completed orders before this one: an already-completed order isn't counted as "previous". */
export function previousOrderCount(customer: Customer, order?: Order): number {
  const completed = customer.completedOrders ?? 0;
  const thisOneCounted = order && order.paymentStatus === "paid" && order.customerId === customer.id;
  return Math.max(0, completed - (thisOneCounted ? 1 : 0));
}

/**
 * "Priya Shah · 8 previous orders" — lets staff recognise regulars at a glance.
 * Counts completed orders from both the till and the website (one profile per phone number).
 * Pass `order` when showing an existing order, or `phone` for a new one being taken.
 */
export function CustomerHistoryBadge({
  order,
  phone,
  className = "",
}: {
  order?: Order;
  phone?: string;
  className?: string;
}) {
  const { customers, findCustomerByPhone } = useStore();
  const customer =
    (order?.customerId ? customers.find((c) => c.id === order.customerId) : undefined) ??
    (order?.deliveryDetails?.phone ? findCustomerByPhone(order.deliveryDetails.phone) : undefined) ??
    (phone ? findCustomerByPhone(phone) : undefined);
  if (!customer) return null;

  const previous = previousOrderCount(customer, order);
  const regular = previous >= 5;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
        previous === 0 ? "bg-cardamom/10 text-cardamom/60" : regular ? "bg-gold/20 text-gold-dark" : "bg-jade/10 text-jade-dark"
      } ${className}`}
      title="Completed orders on the till and the website, matched by phone number"
    >
      <History size={11} />
      {customer.name} · {previous === 0 ? "first order" : `${previous} previous order${previous === 1 ? "" : "s"}`}
    </span>
  );
}
