/**
 * Spend-more nudge + automatic discount for collection (takeaway) orders.
 *
 * SAME FILE in both repos — keep them identical:
 *   jkcurryhouse-web/lib/auto-offers.ts
 *   jkcurryhouse-pos/src/lib/autoOffers.ts
 *
 * An offer marked "Apply automatically" in POS Admin → Promotions is applied, without
 * a code, once the food subtotal reaches its minimum spend. From its "popup from"
 * amount (nudgeAt) up to the minimum spend, the website and the POS show
 * "Spend £X more to get …". Example: nudgeAt £35, minSpend £50, 10% off.
 */

/** Order types the automatic discount and popup apply to. */
export const AUTO_OFFER_ORDER_TYPES = ["takeaway"] as const;

export function autoOffersApplyTo(orderType: string): boolean {
  return (AUTO_OFFER_ORDER_TYPES as readonly string[]).includes(orderType);
}

export interface AutoOffer {
  code: string;
  /** Short customer-facing name, e.g. "10% off orders over £50" */
  label: string;
  /** Percentage, or £ amount when isPercent is false */
  discount: number;
  isPercent: boolean;
  minSpend: number;
  nudgeAt?: number | null;
}

/** £ taken off a food subtotal by this offer (ignores minSpend). */
export function autoOfferAmount(offer: AutoOffer, subtotal: number): number {
  const raw = offer.isPercent ? subtotal * (offer.discount / 100) : offer.discount;
  return Math.max(0, Math.min(subtotal, Math.round(raw * 100) / 100));
}

/** "10% off" / "£5.00 off" */
export function autoOfferBenefit(offer: AutoOffer): string {
  return offer.isPercent ? `${+offer.discount.toFixed(2)}% off` : `£${offer.discount.toFixed(2)} off`;
}

/** The best automatic offer the subtotal already qualifies for, if any. */
export function bestAutoOffer(
  offers: AutoOffer[],
  subtotal: number
): { offer: AutoOffer; amount: number } | null {
  let best: { offer: AutoOffer; amount: number } | null = null;
  for (const offer of offers) {
    if (subtotal + 0.001 < offer.minSpend) continue;
    const amount = autoOfferAmount(offer, subtotal);
    if (amount > 0 && (!best || amount > best.amount)) best = { offer, amount };
  }
  return best;
}

/**
 * The next automatic offer to nudge towards: subtotal is at or above its "popup from"
 * amount but still below its minimum spend. Picks the nearest one.
 */
export function nextAutoOffer(
  offers: AutoOffer[],
  subtotal: number
): { offer: AutoOffer; spendMore: number } | null {
  let next: { offer: AutoOffer; spendMore: number } | null = null;
  for (const offer of offers) {
    if (offer.nudgeAt == null || offer.nudgeAt <= 0) continue;
    if (subtotal + 0.001 < offer.nudgeAt || subtotal + 0.001 >= offer.minSpend) continue;
    const spendMore = Math.round((offer.minSpend - subtotal) * 100) / 100;
    if (!next || offer.minSpend < next.offer.minSpend) next = { offer, spendMore };
  }
  return next;
}
