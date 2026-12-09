"use client";

import { useEffect, useMemo, useState } from "react";
import { api } from "./api";
import { useStore } from "./store";
import type { AuditLogEntry, Order } from "./types";

/** How often the report re-reads the database while it's open. */
const REFRESH_MS = 10_000;

/** True if the order was created, paid or refunded at or after `from`. */
function touchesRange(o: Order, from: number) {
  return o.createdAt >= from || o.payments.some((p) => p.takenAt >= from);
}

/** Orders + audit entries since `from` (epoch ms), fetched from the database.
 *
 * Payments this terminal has taken but not yet saved (still queued, or saved after the
 * last fetch) are merged in from the local store, so a payment taken moments before
 * closing is never missing from the day's report. Falls back to the terminal's cached
 * data entirely when the server can't be reached. */
export function useReportData(from: number) {
  const store = useStore();
  const [data, setData] = useState<{ orders: Order[]; auditLog: AuditLogEntry[] } | null>(null);
  const [loading, setLoading] = useState(true);
  const [offline, setOffline] = useState(false);
  const [tick, setTick] = useState(0);

  // Re-read on a timer, and straight away whenever this terminal's queue of unsaved
  // changes drains (e.g. a just-taken payment has reached the server).
  useEffect(() => {
    const t = setInterval(() => setTick((n) => n + 1), REFRESH_MS);
    return () => clearInterval(t);
  }, []);
  const outboxEmpty = store.outboxCount === 0;

  useEffect(() => {
    let cancelled = false;
    setLoading((l) => l && data === null);
    api<{ orders: Order[]; auditLog: AuditLogEntry[] }>(`/api/reports/data?from=${from}`)
      .then((d) => {
        if (cancelled) return;
        setData(d);
        setOffline(false);
      })
      .catch(() => !cancelled && setOffline(true))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [from, tick, outboxEmpty]);

  const local = useMemo(() => store.orders.filter((o) => touchesRange(o, from)), [store.orders, from]);

  const orders = useMemo(() => {
    if (offline || !data) return local;
    const byId = new Map(data.orders.map((o) => [o.id, o]));
    for (const o of local) {
      const server = byId.get(o.id);
      // Prefer the local copy when it hasn't reached the server yet, or knows about
      // payments the last fetch didn't include.
      if (!server || o.syncStatus === "queued" || o.payments.length > server.payments.length) byId.set(o.id, o);
    }
    return Array.from(byId.values());
  }, [data, local, offline]);

  const auditLog = useMemo(() => {
    const localAudit = store.auditLog.filter((a) => a.at >= from);
    if (offline || !data) return localAudit;
    const ids = new Set(data.auditLog.map((a) => a.id));
    return [...data.auditLog, ...localAudit.filter((a) => !ids.has(a.id))];
  }, [data, store.auditLog, from, offline]);

  return { orders, auditLog, loading: loading && !data, offline };
}
