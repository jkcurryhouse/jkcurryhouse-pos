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
  // Lay out at the printer's *printable* width (80mm roll → 72mm, 58mm roll → 48mm) so the
  // driver never has to shrink the page to fit its printable area.
  const widthMm = printableWidthMm(paperWidthMm());
  const frame = document.createElement("iframe");
  frame.setAttribute("aria-hidden", "true");
  // Lay the ticket out at the real paper width so we can measure its true length.
  Object.assign(frame.style, {
    position: "fixed", left: "-10000px", top: "0", width: `${widthMm}mm`, height: "100px", border: "0", visibility: "hidden",
  });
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
  // Scale all text with the paper: 14px base on 80mm rolls, 11px minimum on 58mm.
  doc.documentElement.style.fontSize = `${Math.max(11, (widthMm / 72) * 14).toFixed(2)}px`;
  const cleanup = () => setTimeout(() => frame.remove(), 1000);
  win.addEventListener("afterprint", cleanup, { once: true });
  const go = () => {
    // Page = exactly paper width × content length, so a roll printer feeds only what it needs
    // and Chrome never scales the ticket to fit A4/Letter.
    const heightPx = Math.ceil(doc.body.getBoundingClientRect().height);
    const heightMm = Math.max(40, Math.ceil((heightPx * 25.4) / 96) + 4);
    const style = doc.createElement("style");
    style.textContent = `@page { size: ${widthMm}mm ${heightMm}mm; margin: 0; }`;
    doc.head.appendChild(style);
    try {
      win.focus();
      win.print();
    } finally {
      setTimeout(() => frame.isConnected && frame.remove(), 60_000);
    }
  };
  // wait for fonts/layout, then print
  const ready = (doc as Document & { fonts?: FontFaceSet }).fonts?.ready ?? Promise.resolve();
  ready.then(() => setTimeout(go, 100), () => setTimeout(go, 100));
}

/** Paper roll width of this till's receipt printer (per device): 58 or 80 mm (default 80). */
const PAPER_KEY = "jkpos-paper-width-mm";
export const PAPER_WIDTHS = [58, 80] as const;
export const printableWidthMm = (paperMm: number) => (paperMm === 58 ? 48 : 72);
export function paperWidthMm(): number {
  try {
    const v = Number(window.localStorage.getItem(PAPER_KEY));
    return (PAPER_WIDTHS as readonly number[]).includes(v) ? v : 80;
  } catch {
    return 80;
  }
}
export function setPaperWidthMm(mm: number) {
  try {
    window.localStorage.setItem(PAPER_KEY, String(mm));
  } catch {}
}

export const esc = (s: unknown) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/**
 * Shared page setup for thermal printers (58/80/100mm). Sizes are in rem so everything
 * scales with the paper width (printHtml sets the root size); the page size itself is set
 * by printHtml to paper width × measured length.
 * Pure black, bold, solid lines only: thermal heads print greys and hairlines faintly.
 */
export const THERMAL_80MM_CSS = `
  * { box-sizing: border-box; color: #000 !important; background: transparent !important; }
  html { font-size: 14px; }
  html, body { margin: 0; padding: 0; }
  body { width: 100%; padding: 1mm 0.5mm 3mm; font-family: Arial, Helvetica, "Liberation Sans", sans-serif;
         font-size: 1rem; font-weight: 700; line-height: 1.3;
         -webkit-font-smoothing: none; text-rendering: geometricPrecision; }
  .rule { border-top: 2px solid #000; margin: 2.5mm 0; }
  .rule.thick { border-top: 4px solid #000; }
  .rule.double { border-top: 6px double #000; }
  .c { text-align: center; }
  .b { font-weight: 900; }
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

// ---- Print method -----------------------------------------------------------
// "browser": the page is printed through the browser's print dialog (Windows/Mac with the
//            Epson driver; supports --kiosk-printing for silent printing).
// "tm-assistant": the ticket is sent as Epson ePOS-Print XML to the free "Epson TM Print
//            Assistant" app, which prints it on the TM printer chosen in that app at full
//            width with an auto-cut. Android's own print service shrinks web pages to fit
//            a sheet of paper, so this is the default on Android.
export type PrintMethod = "browser" | "tm-assistant";
const METHOD_KEY = "jkpos-print-method";

export const isAndroid = () => typeof navigator !== "undefined" && /Android/i.test(navigator.userAgent);

export function printMethod(): PrintMethod {
  try {
    const v = window.localStorage.getItem(METHOD_KEY);
    if (v === "browser" || v === "tm-assistant") return v;
  } catch {}
  return isAndroid() ? "tm-assistant" : "browser";
}
export function setPrintMethod(m: PrintMethod) {
  try {
    window.localStorage.setItem(METHOD_KEY, m);
  } catch {}
}

/** Hands ePOS-Print XML to the Epson TM Print Assistant app (Android/iOS). */
export function printViaTmAssistant(eposXml: string) {
  (window as unknown as { __jkLastEpos?: string }).__jkLastEpos = eposXml; // handy for support/tests
  const url =
    "tmprintassistant://tmprintassistant.epson.com/print?ver=1&data-type=eposprintxml&data=" +
    encodeURIComponent(eposXml);
  window.location.href = url;
}

/**
 * Prints a ticket/receipt with this till's print method. Pass both versions: the HTML page
 * (browser printing) and a builder for the Epson XML (given the paper width in mm).
 */
export function printDocument(doc: { html: string; epos: (paperMm: number) => string }) {
  if (printMethod() === "tm-assistant") printViaTmAssistant(doc.epos(paperWidthMm()));
  else printHtml(doc.html);
}
