import type { Order } from "./types";
import { allergenLabels } from "./mock-data";
import { esc, THERMAL_80MM_CSS } from "./print";
import { EposBuilder, leftRight, wrap } from "./epos";

const TYPE_LABEL: Record<Order["orderType"], string> = {
  "dine-in": "DINE IN",
  takeaway: "TAKEAWAY",
  delivery: "DELIVERY",
};

const londonTime = (ms: number, opts: Intl.DateTimeFormatOptions) =>
  new Date(ms).toLocaleString("en-GB", { timeZone: "Europe/London", ...opts });

/**
 * Kitchen ticket for an 80mm thermal printer. No prices — just what the kitchen needs:
 * big ticket number, order type / table, every item with options, spice level, notes and
 * allergens, plus any customer note and the ready-by time for scheduled orders.
 */
export function kitchenTicketHtml(
  order: Order,
  opts: { reprint?: boolean; provisionalNumber?: boolean; staffName?: string } = {}
) {
  const where =
    order.orderType === "dine-in"
      ? [
          order.tableNumbers?.length ? `TABLE ${order.tableNumbers.join(" + ")}` : "",
          order.guestCount ? `${order.guestCount} GUEST${order.guestCount === 1 ? "" : "S"}` : "",
        ]
          .filter(Boolean)
          .join(" · ")
      : order.deliveryDetails?.name
      ? esc(order.deliveryDetails.name)
      : "";

  const items = order.items
    .map((i) => {
      const details: string[] = [];
      for (const m of i.modifiers ?? []) details.push(`+ ${esc(m.optionLabel)}`);
      if (i.spiceLevel) details.push(`<span class="b">SPICE: ${esc(i.spiceLevel.replace("-", " ").toUpperCase())}</span>`);
      if (i.notes) details.push(`<span class="b">&gt;&gt; ${esc(i.notes)}</span>`);
      const allergens = (i.allergens ?? []).map((a) => allergenLabels[a] ?? a);
      if (allergens.length) details.push(`<span class="allergen">Allergens: ${esc(allergens.join(", "))}</span>`);
      return `
        <div class="item">
          <div class="line"><span class="qty">${i.quantity} x</span><span class="name">${esc(i.name)}</span></div>
          ${details.map((d) => `<div class="detail">${d}</div>`).join("")}
        </div>`;
    })
    .join("");

  const count = order.items.reduce((s, i) => s + i.quantity, 0);
  const created = order.createdAt || Date.now();

  return `<!doctype html><html><head><meta charset="utf-8"><title>Kitchen #${order.orderNumber}</title>
<style>
  ${THERMAL_80MM_CSS}
  .head { display: flex; justify-content: space-between; align-items: center; }
  .kitchen { font-size: 1.1rem; font-weight: 900; letter-spacing: 0.25em; }
  .reprint { font-size: 1.1rem; font-weight: 900; border: 3px solid #000; padding: 0 0.35rem; }
  .num { font-size: 4rem; font-weight: 900; line-height: 1; margin: 1mm 0 2mm; }
  .num small { font-size: 1rem; font-weight: 700; display: block; }
  .type { border: 4px solid #000; font-size: 1.7rem; font-weight: 900; text-align: center; padding: 1mm 0; letter-spacing: 0.06em; }
  .where { font-size: 1.55rem; font-weight: 900; text-align: center; margin-top: 1.5mm; }
  .meta { font-size: 1.05rem; text-align: center; margin-top: 1mm; }
  .sched { border: 4px solid #000; font-size: 1.55rem; font-weight: 900; text-align: center; padding: 1mm 0; margin-top: 2mm; }
  .item { margin: 0 0 3mm; }
  .line { display: flex; gap: 2mm; font-size: 1.55rem; font-weight: 900; line-height: 1.15; }
  .qty { flex: 0 0 auto; min-width: 2.4rem; }
  .name { flex: 1; word-break: break-word; }
  .detail { font-size: 1.2rem; font-weight: 700; padding-left: calc(2.4rem + 2mm); margin-top: 0.5mm; }
  .allergen { font-size: 1.05rem; text-transform: uppercase; }
  .note { border: 3px solid #000; padding: 1.5mm; font-size: 1.3rem; font-weight: 900; margin-top: 2mm; }
  .foot { display: flex; justify-content: space-between; font-size: 1rem; margin-top: 2mm; }
</style></head><body>
  <div class="head"><span class="kitchen">KITCHEN</span>${opts.reprint ? '<span class="reprint">REPRINT</span>' : ""}</div>
  <div class="num">#${order.orderNumber}${opts.provisionalNumber ? "<small>(temporary no. — till offline)</small>" : ""}</div>
  <div class="type">${TYPE_LABEL[order.orderType]}${order.channel === "online" ? " · WEBSITE" : ""}</div>
  ${where ? `<div class="where">${where}</div>` : ""}
  <div class="meta">${londonTime(created, { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}${
    opts.staffName || order.staffName ? ` · ${esc(opts.staffName ?? order.staffName)}` : ""
  }</div>
  ${
    order.scheduledFor
      ? `<div class="sched">READY FOR ${londonTime(order.scheduledFor, { hour: "2-digit", minute: "2-digit" })}</div>`
      : ""
  }
  <div class="rule thick"></div>
  ${items}
  ${order.customerNote ? `<div class="note">NOTE: ${esc(order.customerNote)}</div>` : ""}
  <div class="rule"></div>
  <div class="foot"><span>${count} item${count === 1 ? "" : "s"}</span><span>Printed ${londonTime(Date.now(), { hour: "2-digit", minute: "2-digit" })}</span></div>
</body></html>`;
}

/** Same kitchen ticket as ePOS-Print XML, for Epson TM printers (used on Android). */
export function kitchenTicketEpos(
  order: Order,
  paperMm: number,
  opts: { reprint?: boolean; provisionalNumber?: boolean; staffName?: string } = {}
) {
  const b = new EposBuilder(paperMm);
  const cols = b.cols;

  b.text(leftRight("KITCHEN", opts.reprint ? "*** REPRINT ***" : "", cols), { bold: true });
  b.text(`#${order.orderNumber}`, { w: 3, h: 3, bold: true });
  if (opts.provisionalNumber) b.text("(temporary no. - till offline)", { bold: true });
  b.feed(1);
  b.banner(`${TYPE_LABEL[order.orderType]}${order.channel === "online" ? " - WEB" : ""}`);

  const where =
    order.orderType === "dine-in"
      ? [
          order.tableNumbers?.length ? `TABLE ${order.tableNumbers.join(" + ")}` : "",
          order.guestCount ? `${order.guestCount} GUEST${order.guestCount === 1 ? "" : "S"}` : "",
        ]
          .filter(Boolean)
          .join(" - ")
      : order.deliveryDetails?.name ?? "";
  if (where) b.text(wrap(where, b.colsAt(2)), { align: "center", w: 2, h: 2, bold: true });

  const created = order.createdAt || Date.now();
  const staff = opts.staffName ?? order.staffName;
  b.text(
    `${londonTime(created, { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}${staff ? ` - ${staff}` : ""}`,
    { align: "center" }
  );
  if (order.scheduledFor) {
    b.feed(1);
    b.banner(`READY FOR ${londonTime(order.scheduledFor, { hour: "2-digit", minute: "2-digit" })}`);
  }
  b.rule("=", true);

  for (const i of order.items) {
    // quantity + name: normal width, double height, bold — tall and easy to read
    const qty = `${i.quantity} x `;
    b.text(wrap(qty + i.name, cols, qty.length), { h: 2, bold: true });
    const indent = " ".repeat(qty.length);
    for (const m of i.modifiers ?? []) b.text(wrap(`${indent}+ ${m.optionLabel}`, cols, qty.length + 2));
    if (i.spiceLevel) b.text(`${indent}SPICE: ${i.spiceLevel.replace("-", " ").toUpperCase()}`, { bold: true });
    if (i.notes) b.text(wrap(`${indent}>> ${i.notes}`, cols, qty.length + 3), { bold: true });
    const allergens = (i.allergens ?? []).map((a) => allergenLabels[a] ?? a);
    if (allergens.length) b.text(wrap(`${indent}ALLERGENS: ${allergens.join(", ").toUpperCase()}`, cols, qty.length));
    b.feed(1);
  }

  if (order.customerNote) {
    b.text(wrap(`NOTE: ${order.customerNote}`, cols), { h: 2, bold: true, reverse: true });
  }
  b.rule("-");
  const count = order.items.reduce((s, i) => s + i.quantity, 0);
  b.text(
    leftRight(`${count} item${count === 1 ? "" : "s"}`, `Printed ${londonTime(Date.now(), { hour: "2-digit", minute: "2-digit" })}`, cols)
  );
  return b.build();
}
