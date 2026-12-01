import type { Order } from "./types";
import { allergenLabels } from "./mock-data";
import { esc, THERMAL_80MM_CSS } from "./print";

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
  .kitchen { font-size: 16px; font-weight: 900; letter-spacing: 3px; }
  .reprint { font-size: 16px; font-weight: 900; border: 3px solid #000; padding: 0 5px; }
  .num { font-size: 56px; font-weight: 900; line-height: 1; margin: 1mm 0 2mm; }
  .num small { font-size: 14px; font-weight: 700; display: block; letter-spacing: 0; }
  .type { border: 4px solid #000; font-size: 24px; font-weight: 900; text-align: center; padding: 1mm 0; letter-spacing: 1px; }
  .where { font-size: 22px; font-weight: 900; text-align: center; margin-top: 1.5mm; }
  .meta { font-size: 15px; text-align: center; margin-top: 1mm; }
  .sched { border: 4px solid #000; font-size: 22px; font-weight: 900; text-align: center; padding: 1mm 0; margin-top: 2mm; }
  .item { margin: 0 0 3mm; }
  .line { display: flex; gap: 2mm; font-size: 22px; font-weight: 900; line-height: 1.15; }
  .qty { flex: 0 0 auto; min-width: 11mm; }
  .name { flex: 1; word-break: break-word; }
  .detail { font-size: 17px; font-weight: 700; padding-left: 13mm; margin-top: 0.5mm; }
  .allergen { font-size: 15px; text-transform: uppercase; }
  .note { border: 3px solid #000; padding: 1.5mm; font-size: 18px; font-weight: 900; margin-top: 2mm; }
  .foot { display: flex; justify-content: space-between; font-size: 14px; margin-top: 2mm; }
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
  <div class="rule solid"></div>
  ${items}
  ${order.customerNote ? `<div class="note">NOTE: ${esc(order.customerNote)}</div>` : ""}
  <div class="rule"></div>
  <div class="foot"><span>${count} item${count === 1 ? "" : "s"}</span><span>Printed ${londonTime(Date.now(), { hour: "2-digit", minute: "2-digit" })}</span></div>
</body></html>`;
}
