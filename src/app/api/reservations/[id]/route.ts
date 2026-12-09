import { NextRequest } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { requireStaff } from "@/server/auth";
import { clientIp, handler, json, notFound, parseBody } from "@/server/http";
import { serializeReservation } from "@/server/serialize";
import { writeAudit } from "@/server/audit";
import { sendReservationConfirmation } from "@/server/reservationEmail";

export const dynamic = "force-dynamic";

const body = z.object({
  status: z.enum(["PENDING", "CONFIRMED", "CANCELLED"]),
});

const STATUS_WORD = { PENDING: "pending", CONFIRMED: "confirmed", CANCELLED: "cancelled" } as const;

/** "Friday 14 March 2025" — same wording as the website's emails. */
function dateDisplay(dateKey: string) {
  const [y, m, d] = dateKey.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  const weekday = date.toLocaleDateString("en-GB", { weekday: "long", timeZone: "UTC" });
  const rest = date.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  return `${weekday} ${rest}`;
}

/** "7:00 PM" */
function timeDisplay(time: string) {
  const [h, m] = time.split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

/**
 * PATCH /api/reservations/:id  { status }
 * Any signed-in staff member can confirm, cancel or reopen a website booking from the POS.
 * Confirming emails the guest the same confirmation the website admin sends.
 */
export const PATCH = handler(async (req: NextRequest, { params }) => {
  const staff = await requireStaff("staff");
  const { status } = await parseBody(req, body);
  const db = getDb();

  const existing = await db.reservation.findUnique({ where: { id: params.id } });
  if (!existing) throw notFound("Booking not found");
  if (existing.status === status) return json({ reservation: serializeReservation(existing), emailSent: false });

  const updated = await db.reservation.update({ where: { id: existing.id }, data: { status } });
  const reservation = serializeReservation(updated);

  await writeAudit(db, {
    type: "reservation",
    reason: `Booking for ${updated.name} (${updated.partySize}) on ${reservation.dateKey} ${updated.time} marked ${STATUS_WORD[status]}`,
    performedByStaffId: staff.id,
    meta: { reservationId: updated.id, from: existing.status, to: status },
    ip: clientIp(req),
  });

  let emailSent = false;
  if (status === "CONFIRMED") {
    const result = await sendReservationConfirmation({
      to: updated.email,
      name: updated.name,
      date: dateDisplay(reservation.dateKey),
      time: timeDisplay(updated.time),
      partySize: updated.partySize,
      reservationId: updated.id,
      specialRequest: updated.specialRequest ?? undefined,
    });
    emailSent = result.ok;
  }

  return json({ reservation, emailSent });
});
