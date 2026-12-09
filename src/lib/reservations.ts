/** Today's date in the restaurant's calendar (Europe/London), "YYYY-MM-DD". */
export function londonDateKey(ms = Date.now()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/London",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(ms));
}

/** "19:30" -> "7:30pm" */
export function slotLabel(time: string): string {
  const [h, m] = time.split(":").map(Number);
  if (!Number.isFinite(h)) return time;
  return `${h % 12 || 12}:${String(m || 0).padStart(2, "0")}${h < 12 ? "am" : "pm"}`;
}

/** "Today", "Tomorrow" or "Fri 12 Dec" for a booking day. */
export function reservationDayLabel(dateKey: string, todayKey: string): string {
  if (dateKey === todayKey) return "Today";
  const [y, m, d] = dateKey.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  const [ty, tm, td] = todayKey.split("-").map(Number);
  const diff = Math.round((date.getTime() - Date.UTC(ty, tm - 1, td)) / 86_400_000);
  if (diff === 1) return "Tomorrow";
  return date.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
}

/** Bookings from today onward still waiting to be confirmed. */
export function pendingBookingCount(list: { status: string; dateKey: string }[], todayKey = londonDateKey()): number {
  return list.filter((r) => r.status === "PENDING" && r.dateKey >= todayKey).length;
}
