"use client";

import { useEffect, useRef, useState } from "react";
import { Gift, X } from "lucide-react";
import { useStore } from "@/lib/store";
import { autoOfferBenefit } from "@/lib/autoOffers";

/**
 * Collection orders on the till: once the food subtotal reaches an automatic offer's
 * "popup from" amount (e.g. £35), pop up a prompt for staff to tell the customer
 * "make it £50 and get 10% off". The discount applies by itself at £50.
 */
export function SpendMoreNudge() {
  const { draftNextOffer, draftAutoApplied, draftDiscount } = useStore();
  const [open, setOpen] = useState(false);
  const shownFor = useRef<string | null>(null);
  const code = draftNextOffer?.offer.code ?? null;

  useEffect(() => {
    if (code && shownFor.current !== code) {
      shownFor.current = code;
      setOpen(true);
    }
    if (!code) {
      setOpen(false);
      shownFor.current = null;
    }
  }, [code]);

  return (
    <>
      {draftNextOffer && (
        <div className="mb-2 rounded-lg border border-gold/40 bg-gold/10 px-3 py-2 text-xs text-gold-dark flex items-center gap-2">
          <Gift size={14} className="shrink-0" />
          <span>
            <strong>£{draftNextOffer.spendMore.toFixed(2)} more</strong> for {autoOfferBenefit(draftNextOffer.offer)} (orders over £
            {draftNextOffer.offer.minSpend.toFixed(2)})
          </span>
        </div>
      )}
      {draftAutoApplied && draftDiscount && (
        <p className="mb-2 text-xs text-jade-dark flex items-center gap-1.5">
          <Gift size={13} /> Applied automatically: {draftDiscount.label}
        </p>
      )}

      {open && draftNextOffer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <button className="absolute inset-0 bg-cardamom/50" onClick={() => setOpen(false)} aria-label="Close" />
          <div className="relative w-full max-w-sm rounded-2xl bg-ivory shadow-ticket p-6 text-center">
            <button onClick={() => setOpen(false)} className="absolute top-3 right-3 p-1.5 rounded-full hover:bg-cardamom/5" aria-label="Close">
              <X size={18} />
            </button>
            <Gift size={36} className="mx-auto text-gold-dark mb-3" />
            <h2 className="font-display text-xl mb-2">Tell the customer</h2>
            <p className="text-sm text-cardamom/80 leading-relaxed">
              &ldquo;If you make it <strong>£{draftNextOffer.offer.minSpend.toFixed(2)}</strong>, you&rsquo;ll get{" "}
              <strong>{autoOfferBenefit(draftNextOffer.offer)}</strong>.&rdquo;
            </p>
            <p className="text-xs text-cardamom/50 mt-2">
              Only £{draftNextOffer.spendMore.toFixed(2)} more. The discount is added automatically.
            </p>
            <button
              onClick={() => setOpen(false)}
              className="mt-5 w-full rounded-lg bg-onyx text-ivory py-2.5 text-sm font-semibold"
            >
              OK
            </button>
          </div>
        </div>
      )}
    </>
  );
}
