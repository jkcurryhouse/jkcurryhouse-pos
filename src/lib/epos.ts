/**
 * Builds Epson ePOS-Print XML for TM receipt printers.
 *
 * The printer renders this with its own fonts, at full paper width, and cuts the paper —
 * no browser page, no scaling. On Android it is handed to the free "Epson TM Print
 * Assistant" app via its URL scheme (see printViaTmAssistant in print.ts).
 *
 * Layout maths for an 80mm roll (576 dots): Font A = 48 characters per line at normal
 * width, 24 at double width. 58mm rolls (384 dots) = 32 / 16.
 */

export type Align = "left" | "center" | "right";

export interface TextStyle {
  align?: Align;
  /** Character width/height multipliers (1–8). */
  w?: number;
  h?: number;
  bold?: boolean;
  /** White text on black. */
  reverse?: boolean;
}

const xmlEsc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[c]!);

/** The printer's code page (PC437) has £ and basic accents but not curly quotes, dashes or "·". */
export function printable(s: string): string {
  return String(s ?? "")
    .replace(/[‘’‛′]/g, "'")
    .replace(/[“”″]/g, '"')
    .replace(/[‐-―−]/g, "-")
    .replace(/[·•]/g, "-")
    .replace(/…/g, "...")
    .replace(/[   ]/g, " ")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^\x20-\x7E£\n]/g, "");
}

/** Word-wraps text to `width` characters; continuation lines get `indent` spaces. */
export function wrap(text: string, width: number, indent = 0): string[] {
  const clean = printable(text);
  const lead = clean.match(/^ */)![0]; // keep leading indentation on the first line
  const words = clean.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let cur = "";
  const pad = " ".repeat(indent);
  for (const word of words) {
    const limit = lines.length === 0 ? width : width - indent;
    let w = word;
    while (w.length > limit) {
      // very long word: hard-split
      if (cur) {
        lines.push(cur);
        cur = "";
      }
      lines.push(w.slice(0, limit));
      w = w.slice(limit);
    }
    const lim = lines.length === 0 ? width : width - indent;
    if (!cur) cur = lines.length === 0 ? lead + w : w;
    else if (cur.length + 1 + w.length <= lim) cur += " " + w;
    else {
      lines.push(cur);
      cur = w;
    }
  }
  if (cur || lines.length === 0) lines.push(cur);
  return lines.map((l, i) => (i === 0 ? l : pad + l));
}

/** "Left text ........ right" padded to exactly `width` characters (left side wraps). */
export function leftRight(left: string, right: string, width: number): string[] {
  const r = printable(right);
  const lines = wrap(left, Math.max(8, width - r.length - 1), 3);
  const last = lines[lines.length - 1];
  const gap = width - last.length - r.length;
  if (gap >= 1) lines[lines.length - 1] = last + " ".repeat(gap) + r;
  else lines.push(" ".repeat(Math.max(0, width - r.length)) + r);
  return lines;
}

export class EposBuilder {
  private parts: string[] = [];
  /** Characters per line at normal width. */
  readonly cols: number;

  constructor(paperMm: number) {
    this.cols = paperMm === 58 ? 32 : 48;
  }

  /** Characters per line at a given width multiplier. */
  colsAt(w = 1) {
    return Math.floor(this.cols / w);
  }

  /** Prints one or more lines in a style (each line ends with a line feed). */
  text(lines: string | string[], st: TextStyle = {}) {
    const arr = Array.isArray(lines) ? lines : [lines];
    const attrs = [
      `align="${st.align ?? "left"}"`,
      `width="${st.w ?? 1}"`,
      `height="${st.h ?? 1}"`,
      `em="${st.bold ? "true" : "false"}"`,
      `reverse="${st.reverse ? "true" : "false"}"`,
      `ul="false"`,
      `smooth="true"`,
    ].join(" ");
    const body = arr.map((l) => xmlEsc(printable(l))).join("&#10;") + "&#10;";
    this.parts.push(`<text lang="en" ${attrs}>${body}</text>`);
    return this;
  }

  /** A full-width rule made of a repeated character. */
  rule(ch = "-", bold = false) {
    return this.text(ch.repeat(this.cols), { bold });
  }

  feed(lines = 1) {
    this.parts.push(`<feed line="${lines}"/>`);
    return this;
  }

  /** Text in a black box across the full width (reverse print), centred. */
  banner(label: string, w = 2, h = 2) {
    const cols = this.colsAt(w);
    const t = printable(label).slice(0, cols);
    const left = Math.floor((cols - t.length) / 2);
    return this.text(" ".repeat(left) + t + " ".repeat(cols - t.length - left), { w, h, bold: true, reverse: true });
  }

  build() {
    // reset styles at the end, feed past the cutter and cut
    return (
      `<epos-print xmlns="http://www.epson-pos.com/schemas/2011/03/epos-print">` +
      this.parts.join("") +
      `<text align="left" width="1" height="1" em="false" reverse="false"/>` +
      `<cut type="feed"/></epos-print>`
    );
  }
}
