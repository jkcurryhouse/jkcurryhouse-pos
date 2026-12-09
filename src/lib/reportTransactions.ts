import type { Order, Payment } from "./types";
import { netSubtotal, serviceChargeAmount } from "./billing";

/** One payment or refund as it appears on a report. Refunds have a negative amount. */
export interface ReportTransaction {
  id: string;
  orderId: string;
  orderNumber: number;
  channel: Order["channel"];
  orderType: Order["orderType"];
  method: Payment["method"];
  amount: number;
  takenAt: number;
  takenByStaffId: string;
  staffName: string;
}

/**
 * The payments that settled an order. Website orders written by older website code
 * can be marked paid without a payment row (Stripe settled them online); for those a
 * single card payment for the order total, timed at checkout, stands in so the money
 * still reaches the report.
 */
export function orderPayments(o: Order): Payment[] {
  if (o.payments.length > 0) return o.payments;
  if (o.channel === "online" && (o.paymentStatus === "paid" || o.paymentStatus === "refunded"))
    return [
      {
        id: `web-${o.id}`,
        method: "card",
        amount: +(netSubtotal(o) + serviceChargeAmount(o)).toFixed(2),
        takenAt: o.createdAt,
        takenByStaffId: "online",
      },
    ];
  return [];
}

/** When an order was fully settled: its last payment, or checkout time for website orders. */
export function completedAt(o: Order): number {
  const taken = orderPayments(o)
    .filter((p) => p.amount > 0)
    .map((p) => p.takenAt);
  return taken.length ? Math.max(...taken) : o.createdAt;
}

/** Every payment and refund taken in [from, to), oldest first. */
export function transactionsInRange(orders: Order[], from: number, to = Infinity): ReportTransaction[] {
  const list: ReportTransaction[] = [];
  for (const o of orders) {
    if (o.paymentStatus === "void" && o.payments.length === 0) continue;
    for (const p of orderPayments(o)) {
      if (p.takenAt < from || p.takenAt >= to) continue;
      list.push({
        id: p.id,
        orderId: o.id,
        orderNumber: o.orderNumber,
        channel: o.channel,
        orderType: o.orderType,
        method: p.method,
        amount: p.amount,
        takenAt: p.takenAt,
        takenByStaffId: p.takenByStaffId,
        staffName: o.staffName,
      });
    }
  }
  return list.sort((a, b) => a.takenAt - b.takenAt);
}
