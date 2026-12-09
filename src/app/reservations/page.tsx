"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { TopBar } from "@/components/TopBar";
import { OfflineBanner } from "@/components/OfflineBanner";
import { RequireAuth } from "@/components/RequireAuth";
import { useStore } from "@/lib/store";
import { useConnectivity } from "@/lib/connectivity";
import type { Reservation, ReservationStatus } from "@/lib/types";
import { londonDateKey, reservationDayLabel, slotLabel } from "@/lib/reservations";
import {
  CalendarDays,
  Check,
  X,
  Phone,
  Mail,
  Users,
  MessageSquareText,
  Armchair,
  RotateCcw,
  Globe,
  CheckCircle2,
  AlertTriangle,
} from "lucide-react";

type View = "today" | "tomorrow" | "upcoming" | "pending";

const VIEW_LABELS: Record<View, string> = {
  today: "Today",
  tomorrow: "Tomorrow",
  upcoming: "Next 14 days",
  pending: "Needs confirming",
};

const STATUS_STYLE: Record<ReservationStatus, string> = {
  PENDING: "bg-gold/15 text-gold-dark",
  CONFIRMED: "bg-jade/15 text-jade-dark",
  CANCELLED: "bg-cardamom/10 text-cardamom/50",
};

const STATUS_LABEL: Record<ReservationStatus, string> = {
  PENDING: "Pending",
  CONFIRMED: "Confirmed",
  CANCELLED: "Cancelled",
};

function addDays(dateKey: string, n: number) {
  const [y, m, d] = dateKey.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

type Notice = { tone: "good" | "warn" | "bad"; text: string } | null;

function ReservationsScreen() {
  const { reservations, setReservationStatus, settings, draftLines, setOrderType, setGuestCount } = useStore();
  const { isOnline } = useConnectivity();
  const router = useRouter();
  const [view, setView] = useState<View>("today");
  const [showCancelled, setShowCancelled] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice>(null);

  // Re-read "today" every minute so the screen rolls over at midnight on its own.
  const [today, setToday] = useState(() => londonDateKey());
  useEffect(() => {
    const t = setInterval(() => setToday(londonDateKey()), 60_000);
    return () => clearInterval(t);
  }, []);
  const tomorrow = addDays(today, 1);
  const horizon = addDays(today, 14);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), notice.tone === "good" ? 4000 : 9000);
    return () => clearTimeout(t);
  }, [notice]);

  const largeParty = settings?.serviceChargeMinGuests || 6;

  const pendingUpcoming = useMemo(
    () => reservations.filter((r) => r.status === "PENDING" && r.dateKey >= today),
    [reservations, today]
  );

  const visible = useMemo(() => {
    const inView = reservations.filter((r) => {
      if (view === "today") return r.dateKey === today;
      if (view === "tomorrow") return r.dateKey === tomorrow;
      if (view === "upcoming") return r.dateKey >= today && r.dateKey <= horizon;
      return r.status === "PENDING" && r.dateKey >= today;
    });
    return inView
      .filter((r) => showCancelled || r.status !== "CANCELLED")
      .sort((a, b) => a.dateKey.localeCompare(b.dateKey) || a.time.localeCompare(b.time) || a.createdAt - b.createdAt);
  }, [reservations, view, today, tomorrow, horizon, showCancelled]);

  const active = visible.filter((r) => r.status !== "CANCELLED");
  const covers = active.reduce((s, r) => s + r.partySize, 0);
  const cancelledCount = reservations.filter((r) => {
    if (r.status !== "CANCELLED") return false;
    if (view === "today") return r.dateKey === today;
    if (view === "tomorrow") return r.dateKey === tomorrow;
    if (view === "upcoming") return r.dateKey >= today && r.dateKey <= horizon;
    return false;
  }).length;

  // Group by day for the multi-day views
  const groups = useMemo(() => {
    const map = new Map<string, Reservation[]>();
    for (const r of visible) {
      if (!map.has(r.dateKey)) map.set(r.dateKey, []);
      map.get(r.dateKey)!.push(r);
    }
    return Array.from(map.entries());
  }, [visible]);

  async function change(r: Reservation, status: ReservationStatus) {
    if (status === "CANCELLED" && !window.confirm(`Cancel the booking for ${r.name} (${r.partySize}) at ${slotLabel(r.time)}?`))
      return;
    setBusyId(r.id);
    const res = await setReservationStatus(r.id, status);
    setBusyId(null);
    if (!res.ok) {
      setNotice({ tone: "bad", text: `Couldn't update ${r.name}'s booking — ${res.error}` });
      return;
    }
    if (status === "CONFIRMED")
      setNotice(
        res.emailSent
          ? { tone: "good", text: `Confirmed — ${r.name} has been emailed their confirmation.` }
          : { tone: "warn", text: `Confirmed, but the confirmation email didn't send. Please call ${r.name} on ${r.phone}.` }
      );
    else if (status === "CANCELLED")
      setNotice({ tone: "good", text: `Cancelled ${r.name}'s booking. No email is sent — let the guest know if needed.` });
    else setNotice({ tone: "good", text: `${r.name}'s booking is back to pending.` });
  }

  function seat(r: Reservation) {
    if (draftLines.length > 0 && !window.confirm("There's an order in progress on this till. Seat this booking on it anyway?")) return;
    setOrderType("dine-in");
    setGuestCount(r.partySize);
    router.push("/order");
  }

  return (
    <div className="h-screen flex flex-col">
      <TopBar />
      <OfflineBanner />
      <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-6 max-w-3xl mx-auto w-full">
        <div className="flex items-start justify-between flex-wrap gap-3 mb-1">
          <div>
            <h1 className="font-display text-2xl">Reservations</h1>
            <p className="text-sm text-cardamom/50 flex items-center gap-1.5">
              <Globe size={13} /> Table bookings from the website, updated live
            </p>
          </div>
          {pendingUpcoming.length > 0 && view !== "pending" && (
            <button
              onClick={() => setView("pending")}
              className="text-xs font-semibold text-gold-dark bg-gold/15 rounded-full px-3 py-1.5 hover:bg-gold/25"
            >
              {pendingUpcoming.length} need{pendingUpcoming.length === 1 ? "s" : ""} confirming
            </button>
          )}
        </div>

        <div className="flex items-center justify-between flex-wrap gap-2 mt-4 mb-4">
          <div className="flex gap-1.5 flex-wrap">
            {(Object.keys(VIEW_LABELS) as View[]).map((v) => (
              <button
                key={v}
                onClick={() => setView(v)}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold border ${
                  view === v ? "bg-onyx text-ivory border-onyx" : "bg-white border-cardamom/15 text-cardamom/70"
                }`}
              >
                {VIEW_LABELS[v]}
                {v === "pending" && pendingUpcoming.length > 0 && (
                  <span className="ml-1.5 bg-chili text-ivory rounded-full px-1.5 text-[10px]">{pendingUpcoming.length}</span>
                )}
              </button>
            ))}
          </div>
          {view !== "pending" && cancelledCount > 0 && (
            <label className="flex items-center gap-1.5 text-xs text-cardamom/60">
              <input
                type="checkbox"
                checked={showCancelled}
                onChange={(e) => setShowCancelled(e.target.checked)}
                className="w-3.5 h-3.5 accent-chili"
              />
              Show {cancelledCount} cancelled
            </label>
          )}
        </div>

        <p className="text-sm text-cardamom/60 mb-4">
          {active.length} booking{active.length === 1 ? "" : "s"} · {covers} cover{covers === 1 ? "" : "s"}
          {!isOnline && " · Offline: showing the last bookings received"}
        </p>

        {notice && (
          <div
            role="status"
            className={`flex items-start gap-2 rounded-xl px-3.5 py-2.5 mb-4 text-sm ${
              notice.tone === "good"
                ? "bg-jade/10 text-jade-dark"
                : notice.tone === "warn"
                ? "bg-gold/15 text-gold-dark"
                : "bg-chili/10 text-chili-dark"
            }`}
          >
            {notice.tone === "good" ? <CheckCircle2 size={16} className="mt-0.5 shrink-0" /> : <AlertTriangle size={16} className="mt-0.5 shrink-0" />}
            <span className="flex-1">{notice.text}</span>
            <button onClick={() => setNotice(null)} className="p-0.5 rounded hover:bg-black/5" aria-label="Dismiss">
              <X size={14} />
            </button>
          </div>
        )}

        {visible.length === 0 ? (
          <div className="text-center py-12 text-cardamom/35 border border-dashed border-cardamom/15 rounded-xl">
            <CalendarDays size={26} className="mx-auto mb-2" />
            {view === "pending" ? "Every upcoming booking is confirmed" : "No bookings"}
          </div>
        ) : (
          <div className="space-y-6">
            {groups.map(([dateKey, list]) => (
              <section key={dateKey}>
                {(view === "upcoming" || view === "pending") && (
                  <h2 className="text-xs font-semibold uppercase tracking-wide text-cardamom/50 mb-2">
                    {reservationDayLabel(dateKey, today)}
                  </h2>
                )}
                <div className="space-y-2">
                  {list.map((r) => {
                    const busy = busyId === r.id;
                    const isToday = r.dateKey === today;
                    return (
                      <div
                        key={r.id}
                        className={`rounded-xl border bg-white px-4 py-3.5 ${
                          r.status === "CANCELLED" ? "border-cardamom/10 opacity-60" : "border-cardamom/10"
                        }`}
                      >
                        <div className="flex items-start gap-4">
                          <div className="w-16 shrink-0">
                            <p className="font-display text-xl tabular-nums leading-none">{slotLabel(r.time)}</p>
                            <p className="flex items-center gap-1 text-xs text-cardamom/55 mt-1.5">
                              <Users size={12} /> {r.partySize}
                            </p>
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="font-medium flex items-center flex-wrap gap-1.5">
                              <span className={r.status === "CANCELLED" ? "line-through" : ""}>{r.name}</span>
                              <span className={`text-[10px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded ${STATUS_STYLE[r.status]}`}>
                                {STATUS_LABEL[r.status]}
                              </span>
                              {r.partySize >= largeParty && r.status !== "CANCELLED" && (
                                <span className="text-[10px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded bg-onyx/10 text-onyx-dark">
                                  Large party
                                </span>
                              )}
                            </p>
                            <p className="text-xs text-cardamom/55 mt-1 flex flex-wrap gap-x-3 gap-y-0.5">
                              <a href={`tel:${r.phone.replace(/\s+/g, "")}`} className="inline-flex items-center gap-1 hover:text-cardamom">
                                <Phone size={11} /> {r.phone}
                              </a>
                              <a href={`mailto:${r.email}`} className="inline-flex items-center gap-1 hover:text-cardamom truncate max-w-[220px]">
                                <Mail size={11} /> {r.email}
                              </a>
                            </p>
                            {r.specialRequest && (
                              <p className="text-xs text-cardamom/75 bg-gold/10 rounded-lg px-2.5 py-1.5 mt-2 flex items-start gap-1.5">
                                <MessageSquareText size={12} className="mt-0.5 shrink-0 text-gold-dark" />
                                {r.specialRequest}
                              </p>
                            )}
                            <p className="text-[11px] text-cardamom/35 mt-1.5">
                              Booked {new Date(r.createdAt).toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}
                              {" · Ref #"}
                              {r.id.slice(-8).toUpperCase()}
                            </p>
                          </div>
                        </div>

                        <div className="flex gap-2 mt-3 pt-3 border-t border-cardamom/10 flex-wrap">
                          {r.status === "PENDING" && (
                            <button
                              disabled={busy || !isOnline}
                              onClick={() => change(r, "CONFIRMED")}
                              title={!isOnline ? "Needs a connection — confirming emails the guest" : undefined}
                              className="flex items-center gap-1.5 text-xs font-semibold text-ivory bg-jade-dark rounded-full px-3.5 py-1.5 hover:bg-jade disabled:opacity-40"
                            >
                              <Check size={13} /> Confirm &amp; email guest
                            </button>
                          )}
                          {r.status === "CONFIRMED" && isToday && (
                            <button
                              onClick={() => seat(r)}
                              className="flex items-center gap-1.5 text-xs font-semibold text-ivory bg-onyx rounded-full px-3.5 py-1.5 hover:bg-onyx-dark"
                            >
                              <Armchair size={13} /> Seat &amp; start order
                            </button>
                          )}
                          {r.status === "CANCELLED" ? (
                            <button
                              disabled={busy || !isOnline}
                              onClick={() => change(r, "PENDING")}
                              className="flex items-center gap-1.5 text-xs font-medium text-cardamom/70 border border-cardamom/20 rounded-full px-3 py-1.5 hover:bg-cardamom/5 disabled:opacity-40"
                            >
                              <RotateCcw size={13} /> Reopen
                            </button>
                          ) : (
                            <button
                              disabled={busy || !isOnline}
                              onClick={() => change(r, "CANCELLED")}
                              className="flex items-center gap-1.5 text-xs font-medium text-chili border border-chili/25 rounded-full px-3 py-1.5 hover:bg-chili/5 ml-auto disabled:opacity-40"
                            >
                              <X size={13} /> Cancel booking
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default function ReservationsPage() {
  return (
    <RequireAuth>
      <ReservationsScreen />
    </RequireAuth>
  );
}
