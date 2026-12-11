"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BellRing, Globe, Printer, Volume2 } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { useStore } from "@/lib/store";
import { amountDueForItems } from "@/lib/billing";
import {
  orderAlertAudioReady,
  orderSoundEnabled,
  playOrderChime,
  unlockOrderAlertAudio,
} from "@/lib/orderAlert";
import type { Order } from "@/lib/types";

/** Website orders this terminal has already acknowledged (kept on the device). */
const ACK_KEY = "jkpos-acked-web-orders-v1";
const ACK_KEEP = 300;
/** On start-up, unacknowledged website orders this recent still ring. */
const RECENT_MS = 30 * 60 * 1000;
/** The chime repeats until someone taps OK. */
const REPEAT_MS = 15 * 1000;

function loadAcked(): string[] {
  try {
    const raw = window.localStorage.getItem(ACK_KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

function saveAcked(ids: string[]) {
  try {
    window.localStorage.setItem(ACK_KEY, JSON.stringify(ids.slice(-ACK_KEEP)));
  } catch {}
}

function isLiveWebsiteOrder(o: Order) {
  return (
    o.channel === "online" &&
    !o.mergedIntoOrderId &&
    o.webStatus !== "CANCELLED" &&
    o.paymentStatus !== "void" &&
    o.paymentStatus !== "refunded"
  );
}

const money = (n: number) => `£${n.toFixed(2)}`;

function paymentLine(o: Order) {
  if (o.paymentStatus === "paid") return "Paid online";
  const due = money(amountDueForItems(o));
  return o.orderType === "delivery" ? `${due} to pay — driver collects` : `${due} to pay on collection`;
}

/**
 * Rings and shows a banner on every signed-in terminal when a website order arrives
 * (orders reach the till through the normal /api/sync poll, every 3 seconds). The chime
 * repeats every 15 seconds until someone taps OK on this terminal.
 */
export function NewOrderAlert() {
  const { currentStaff } = useAuth();
  const { orders, lastSyncedAt, printKitchenTicket } = useStore();
  const [alerting, setAlerting] = useState<string[]>([]);
  const [audioReady, setAudioReady] = useState(false);
  const seenRef = useRef<Set<string> | null>(null);
  const ackedRef = useRef<Set<string> | null>(null);
  const ackedListRef = useRef<string[]>([]);

  // Browsers keep sound off until the page is tapped; unlock on the first tap or key press.
  useEffect(() => {
    const unlock = () => {
      unlockOrderAlertAudio();
      setTimeout(() => setAudioReady(orderAlertAudioReady()), 50);
    };
    window.addEventListener("pointerdown", unlock);
    window.addEventListener("keydown", unlock);
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, []);

  // Spot website orders this terminal hasn't seen before.
  useEffect(() => {
    if (!currentStaff || lastSyncedAt == null) return;
    if (!ackedRef.current) {
      ackedListRef.current = loadAcked();
      ackedRef.current = new Set(ackedListRef.current);
    }
    const acked = ackedRef.current;
    const online = orders.filter((o) => o.channel === "online");
    const fresh: string[] = [];

    if (!seenRef.current) {
      // First sync after start-up: ring only for recent orders nobody here has acknowledged.
      const now = Date.now();
      seenRef.current = new Set(online.map((o) => o.id));
      for (const o of online) {
        if (isLiveWebsiteOrder(o) && !acked.has(o.id) && now - o.createdAt < RECENT_MS && o.status !== "served")
          fresh.push(o.id);
      }
    } else {
      for (const o of online) {
        if (seenRef.current.has(o.id)) continue;
        seenRef.current.add(o.id);
        if (isLiveWebsiteOrder(o) && !acked.has(o.id)) fresh.push(o.id);
      }
    }
    if (fresh.length) setAlerting((prev) => [...prev, ...fresh.filter((id) => !prev.includes(id))]);
  }, [orders, currentStaff, lastSyncedAt]);

  // Stop alerting for an order that was cancelled or voided meanwhile.
  const byId = useMemo(() => new Map(orders.map((o) => [o.id, o])), [orders]);
  const shown = alerting
    .map((id) => byId.get(id))
    .filter((o): o is Order => !!o && isLiveWebsiteOrder(o));

  const ring = useCallback(() => {
    if (!orderSoundEnabled()) return;
    playOrderChime();
    setAudioReady(orderAlertAudioReady());
  }, []);

  // Ring as soon as a new order appears, then every 15 seconds until acknowledged.
  const count = shown.length;
  const lastCount = useRef(0);
  useEffect(() => {
    if (count > lastCount.current) ring();
    lastCount.current = count;
    if (count === 0) return;
    const t = setInterval(ring, REPEAT_MS);
    return () => clearInterval(t);
  }, [count, ring]);

  // Show the count in the browser tab, so it's visible from another window too.
  useEffect(() => {
    if (count === 0) return;
    const original = document.title.replace(/^\(\d+\) New web order[s]? · /, "");
    document.title = `(${count}) New web order${count === 1 ? "" : "s"} · ${original}`;
    return () => {
      document.title = original;
    };
  }, [count]);

  const acknowledge = (ids: string[]) => {
    if (!ackedRef.current) return;
    for (const id of ids) {
      if (ackedRef.current.has(id)) continue;
      ackedRef.current.add(id);
      ackedListRef.current.push(id);
    }
    saveAcked(ackedListRef.current);
    setAlerting((prev) => prev.filter((id) => !ids.includes(id)));
  };

  if (!currentStaff || shown.length === 0) return null;

  return (
    <div className="fixed inset-x-0 top-16 z-[70] flex justify-center px-3 pointer-events-none" role="alert" aria-live="assertive">
      <div className="pointer-events-auto w-full max-w-md rounded-2xl bg-onyx text-ivory shadow-2xl ring-4 ring-gold/70">
        <div className="flex items-center gap-2 px-4 pt-3 pb-2 border-b border-white/10">
          <BellRing size={18} className="text-gold-light animate-bounce" />
          <p className="font-semibold">
            {shown.length === 1 ? "New website order" : `${shown.length} new website orders`}
          </p>
          {shown.length > 1 && (
            <button
              onClick={() => acknowledge(shown.map((o) => o.id))}
              className="ml-auto text-xs font-semibold text-gold-light hover:underline"
            >
              OK to all
            </button>
          )}
        </div>
        <ul className="max-h-[60vh] overflow-y-auto divide-y divide-white/10">
          {shown.map((o) => {
            const items = o.items.reduce((n, i) => n + i.quantity, 0);
            return (
              <li key={o.id} className="px-4 py-3 flex items-center gap-3">
                <div className="flex-1 min-w-0">
                  <p className="flex items-center gap-2">
                    <span className="font-mono text-2xl font-bold">#{o.orderNumber}</span>
                    <span className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-gold-light">
                      <Globe size={11} /> {o.orderType === "delivery" ? "Delivery" : "Collection"}
                    </span>
                  </p>
                  <p className="text-sm text-white/70 truncate">
                    {o.deliveryDetails?.name ?? "Website customer"} · {items} item{items === 1 ? "" : "s"}
                  </p>
                  <p className={`text-sm font-semibold ${o.paymentStatus === "paid" ? "text-white/60" : "text-chili-light"}`}>
                    {paymentLine(o)}
                  </p>
                </div>
                <div className="flex flex-col gap-1.5 shrink-0">
                  <button
                    onClick={() => acknowledge([o.id])}
                    className="rounded-lg bg-gold text-onyx font-bold px-5 py-2 hover:bg-gold-light"
                  >
                    OK
                  </button>
                  <button
                    onClick={() => {
                      printKitchenTicket(o.id, { reprint: false });
                      acknowledge([o.id]);
                    }}
                    className="rounded-lg border border-white/20 text-xs font-semibold px-3 py-1.5 flex items-center justify-center gap-1 hover:bg-white/10"
                  >
                    <Printer size={12} /> Print ticket
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
        {orderSoundEnabled() && !audioReady && (
          <button
            onClick={() => {
              unlockOrderAlertAudio();
              setTimeout(ring, 50);
            }}
            className="w-full flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-onyx bg-gold-light rounded-b-2xl"
          >
            <Volume2 size={14} /> Tap here to turn on the order sound
          </button>
        )}
      </div>
    </div>
  );
}
