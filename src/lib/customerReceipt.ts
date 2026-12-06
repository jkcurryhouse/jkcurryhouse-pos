import { BRAND } from "./brand";
import type { RestaurantSettings } from "./store";
import { esc, THERMAL_80MM_CSS } from "./print";
import { EposBuilder, leftRight, wrap } from "./epos";

export interface ReceiptLine {
  qty: number;
  name: string;
  amount: number;
  details?: string[];
}
export interface ReceiptRow {
  label: string;
  amount: number;
  negative?: boolean;
}
export interface ReceiptInput {
  settings: RestaurantSettings | null;
  /** "BILL", "RECEIPT", "SEAT 2 OF 4 — RECEIPT" … */
  title: string;
  /** Label/value pairs shown under the title (order no., table, date, server…). */
  meta: [string, string][];
  /** Delivery/collection customer block, already plain text lines. */
  customer?: string[];
  lines: ReceiptLine[];
  /** Rows between the items and the grand total (subtotal, discount, service charge, tip). */
  rows: ReceiptRow[];
  grand: { label: string; amount: number };
  /** VAT included in the grand total. */
  vat: { ratePercent: number; amount: number };
  /** Payment lines shown after the total (Card £x, Cash tendered, Change). */
  payments?: ReceiptRow[];
}

const money = (n: number) => `£${Math.abs(n).toFixed(2)}`;

export const londonDateTime = (ms = Date.now()) =>
  new Date(ms).toLocaleString("en-GB", {
    timeZone: "Europe/London",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

/** Customer bill / receipt for thermal printers (58/80/100mm), UK VAT receipt compliant. */
export function customerReceiptHtml(r: ReceiptInput) {
  const s = r.settings;
  const name = s?.name || BRAND.shortName;
  const tagline = s?.tagline ?? BRAND.tagline;
  const address = [...(s?.addressLines ?? []), s?.phone ? `Tel ${s.phone}` : ""].filter(Boolean);

  const row = (label: string, value: string, cls = "") =>
    `<div class="row ${cls}"><span>${label}</span><span class="amt">${value}</span></div>`;

  const items = r.lines
    .map(
      (l) => `
      <div class="item">
        <div class="row"><span class="qn"><span class="q">${l.qty}</span><span>${esc(l.name)}</span></span><span class="amt">${l.amount
          .toFixed(2)}</span></div>
        ${(l.details ?? []).map((d) => `<div class="det">${esc(d)}</div>`).join("")}
      </div>`
    )
    .join("");

  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(r.title)}</title>
<style>
  ${THERMAL_80MM_CSS}
  .brand { text-align: center; font-size: 1.75rem; font-weight: 900; letter-spacing: 0.08em; text-transform: uppercase; line-height: 1.1; }
  .tag { text-align: center; font-size: 1rem; font-style: italic; margin-top: 0.6mm; }
  .addr { text-align: center; font-size: 0.9rem; font-weight: 700; margin-top: 1.5mm; line-height: 1.35; }
  .title { text-align: center; font-size: 1.25rem; font-weight: 900; letter-spacing: 0.3em; margin: 0.5mm 0; }
  .row { display: flex; justify-content: space-between; align-items: baseline; gap: 3mm; }
  .amt { white-space: nowrap; text-align: right; font-variant-numeric: tabular-nums; }
  .meta .row { font-size: 1rem; font-weight: 700; padding: 0.3mm 0; }
  .meta .row span:first-child { font-weight: 700; }
  .meta .row .amt { font-weight: 900; }
  .cust { font-size: 1rem; margin-top: 1.5mm; }
  .colh { font-size: 0.85rem; letter-spacing: 0.15em; font-weight: 900; }
  .item { margin: 1.6mm 0; font-size: 1.1rem; }
  .qn { display: flex; gap: 2.5mm; }
  .q { min-width: 1.4rem; font-weight: 900; }
  .det { font-size: 0.9rem; font-weight: 700; padding-left: calc(1.4rem + 2.5mm); }
  .sums .row { font-size: 1.05rem; padding: 0.5mm 0; }
  .grand { font-size: 1.6rem; font-weight: 900; padding: 1.5mm 0; }
  .vat { font-size: 0.95rem; }
  .pay .row { font-size: 1rem; padding: 0.4mm 0; }
  .thanks { text-align: center; font-size: 1.1rem; font-weight: 900; margin-top: 3mm; }
  .legal { text-align: center; font-size: 0.85rem; margin-top: 1.5mm; line-height: 1.35; }
  .stars { text-align: center; letter-spacing: 0.6em; font-size: 0.9rem; margin-top: 2mm; }
</style></head><body>
  <div class="brand">${esc(name)}</div>
  ${tagline ? `<div class="tag">${esc(tagline)}</div>` : ""}
  ${address.length ? `<div class="addr">${address.map(esc).join("<br/>")}</div>` : ""}

  <div class="rule double"></div>
  <div class="title">${esc(r.title)}</div>
  <div class="rule"></div>

  <div class="meta">${r.meta.map(([k, v]) => row(esc(k), esc(v))).join("")}</div>
  ${r.customer?.length ? `<div class="cust">${r.customer.map(esc).join("<br/>")}</div>` : ""}

  <div class="rule"></div>
  <div class="row colh"><span>QTY&nbsp;&nbsp;ITEM</span><span>£</span></div>
  ${items}

  <div class="rule"></div>
  <div class="sums">${r.rows
    .map((x) => row(esc(x.label), `${x.negative ? "−" : ""}${money(x.amount)}`))
    .join("")}</div>

  <div class="rule thick"></div>
  ${row(esc(r.grand.label), money(r.grand.amount), "grand")}
  <div class="rule thick"></div>
  ${r.vat.ratePercent > 0 ? row(`Includes VAT @ ${+r.vat.ratePercent.toFixed(2)}%`, money(r.vat.amount), "vat") : ""}

  ${
    r.payments?.length
      ? `<div class="rule"></div><div class="pay">${r.payments
          .map((x) => row(esc(x.label), money(x.amount)))
          .join("")}</div>`
      : ""
  }

  <div class="rule double"></div>
  <div class="thanks">${esc(s?.receiptFooter || "Thank you for dining with us!")}</div>
  <div class="legal">${[
    s?.vatNumber ? `VAT Reg. No. ${s.vatNumber}` : "",
    s?.legalName && s.legalName !== name ? s.legalName : "",
    s?.companyNumber ? `Company No. ${s.companyNumber}` : "",
  ]
    .filter(Boolean)
    .map(esc)
    .join("<br/>")}</div>
  <div class="stars">* * *</div>
</body></html>`;
}

/** Same bill/receipt as ePOS-Print XML, for Epson TM printers (used on Android). */
export function customerReceiptEpos(r: ReceiptInput, paperMm: number) {
  const s = r.settings;
  const b = new EposBuilder(paperMm);
  const cols = b.cols;
  const name = s?.name || BRAND.shortName;
  const tagline = s?.tagline ?? BRAND.tagline;
  const address = [...(s?.addressLines ?? []), s?.phone ? `Tel ${s.phone}` : ""].filter(Boolean);
  const m = (n: number) => `£${Math.abs(n).toFixed(2)}`;

  b.text(wrap(name.toUpperCase(), b.colsAt(2)), { align: "center", w: 2, h: 2, bold: true });
  if (tagline) b.text(wrap(tagline, cols), { align: "center" });
  if (address.length) b.text(address.flatMap((a) => wrap(a, cols)), { align: "center" });
  b.rule("=", true);
  b.text(r.title, { align: "center", w: 2, h: 1, bold: true });
  b.rule("-");
  for (const [k, v] of r.meta) b.text(leftRight(k, v, cols));
  if (r.customer?.length) b.text(r.customer.flatMap((c) => wrap(c, cols)));
  b.rule("-");
  b.text(leftRight("QTY  ITEM", "£", cols), { bold: true });
  for (const l of r.lines) {
    const q = String(l.qty).padEnd(5);
    b.text(leftRight(q + l.name, l.amount.toFixed(2), cols), { bold: true });
    for (const d of l.details ?? []) b.text(wrap("     " + d, cols, 5));
  }
  b.rule("-");
  for (const x of r.rows) b.text(leftRight(x.label, `${x.negative ? "-" : ""}${m(x.amount)}`, cols));
  b.rule("=", true);
  b.text(leftRight(r.grand.label, m(r.grand.amount), b.colsAt(2)), { w: 2, h: 2, bold: true });
  b.rule("=", true);
  if (r.vat.ratePercent > 0) b.text(leftRight(`Includes VAT @ ${+r.vat.ratePercent.toFixed(2)}%`, m(r.vat.amount), cols));
  if (r.payments?.length) {
    b.rule("-");
    for (const x of r.payments) b.text(leftRight(x.label, m(x.amount), cols));
  }
  b.rule("=", true);
  b.feed(1);
  b.text(wrap(s?.receiptFooter || "Thank you for dining with us!", cols), { align: "center", bold: true });
  const legal = [
    s?.vatNumber ? `VAT Reg. No. ${s.vatNumber}` : "",
    s?.legalName && s.legalName !== name ? s.legalName : "",
    s?.companyNumber ? `Company No. ${s.companyNumber}` : "",
  ].filter(Boolean);
  if (legal.length) b.text(legal, { align: "center" });
  return b.build();
}
