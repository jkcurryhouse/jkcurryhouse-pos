"use client";

/**
 * Prints an HTML document without opening a popup (popups are blocked on many tablets):
 * the document is written into a hidden iframe, printed, then removed.
 *
 * For silent printing straight to the receipt printer (no dialog), run the till's Chrome
 * with `--kiosk-printing` and set the 80mm printer as the default printer.
 */
export function printHtml(html: string) {
  if (typeof window === "undefined") return;
  (window as unknown as { __jkLastPrint?: string }).__jkLastPrint = html; // handy for support/tests
  const frame = document.createElement("iframe");
  frame.setAttribute("aria-hidden", "true");
  Object.assign(frame.style, { position: "fixed", right: "0", bottom: "0", width: "0", height: "0", border: "0", visibility: "hidden" });
  document.body.appendChild(frame);
  const doc = frame.contentDocument;
  const win = frame.contentWindow;
  if (!doc || !win) {
    frame.remove();
    return;
  }
  doc.open();
  doc.write(html);
  doc.close();
  const cleanup = () => setTimeout(() => frame.remove(), 1000);
  win.addEventListener("afterprint", cleanup, { once: true });
  // give fonts/layout a moment, then print
  setTimeout(() => {
    try {
      win.focus();
      win.print();
    } finally {
      setTimeout(() => frame.isConnected && frame.remove(), 60_000);
    }
  }, 150);
}

export const esc = (s: unknown) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Shared page setup for the 80mm thermal printer: 72mm printable width, black only. */
export const THERMAL_80MM_CSS = `
  @page { size: 80mm auto; margin: 0; }
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; background: #fff; color: #000; }
  body { width: 80mm; padding: 3mm 4mm 6mm; font-family: "Courier New", Courier, ui-monospace, monospace;
         font-size: 12px; line-height: 1.3; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .rule { border-top: 1px dashed #000; margin: 2mm 0; }
  .rule.solid { border-top: 2px solid #000; }
  .c { text-align: center; }
  .b { font-weight: 700; }
`;

/** Per-device switch: does this till print kitchen tickets? (Each terminal decides for itself.) */
const KITCHEN_PRINT_KEY = "jkpos-print-kitchen-tickets";
export function kitchenPrintingEnabled(): boolean {
  try {
    return window.localStorage.getItem(KITCHEN_PRINT_KEY) !== "off";
  } catch {
    return true;
  }
}
export function setKitchenPrintingEnabled(on: boolean) {
  try {
    window.localStorage.setItem(KITCHEN_PRINT_KEY, on ? "on" : "off");
  } catch {}
}
