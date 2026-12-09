import "server-only";
import { SESClient, SendEmailCommand } from "@aws-sdk/client-ses";

/**
 * The website's reservation confirmation email, sent when a booking is confirmed from
 * the POS. Kept identical to the website's lib/email.ts (shell, wording, subject) so the
 * guest gets the same message whichever side confirms it — update both together.
 *
 * Uses the same settings as the website:
 *   SES_REGION              region where the SES sender identity is verified (eu-west-2)
 *   SES_ACCESS_KEY_ID       IAM user with ses:SendEmail
 *   SES_SECRET_ACCESS_KEY
 *   SES_FROM_EMAIL          sender (default hello@jkcurryhouse.co.uk)
 *   NEXT_PUBLIC_SITE_URL    used for the logo in the email header
 * With no keys set, the AWS SDK uses the server's own IAM role.
 */
const SES_REGION = process.env.SES_REGION ?? "eu-west-2";
const SES_KEY_ID = process.env.SES_ACCESS_KEY_ID ?? process.env.AWS_ACCESS_KEY_ID;
const SES_SECRET = process.env.SES_SECRET_ACCESS_KEY ?? process.env.AWS_SECRET_ACCESS_KEY;

const ses = new SESClient({
  region: SES_REGION,
  ...(SES_KEY_ID && SES_SECRET
    ? { credentials: { accessKeyId: SES_KEY_ID, secretAccessKey: SES_SECRET } }
    : {}),
});

const FROM = process.env.SES_FROM_EMAIL ?? "hello@jkcurryhouse.co.uk";
const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.jkcurryhouse.co.uk";
const RESTAURANT_NAME = "JK Curryhouse";

async function sendEmail(to: string, subject: string, html: string, text: string) {
  const cmd = new SendEmailCommand({
    Source: `${RESTAURANT_NAME} <${FROM}>`,
    Destination: { ToAddresses: [to] },
    Message: {
      Subject: { Data: subject, Charset: "UTF-8" },
      Body: {
        Html: { Data: html, Charset: "UTF-8" },
        Text: { Data: text, Charset: "UTF-8" },
      },
    },
  });
  try {
    await ses.send(cmd);
    return { ok: true as const };
  } catch (err) {
    const e = err as { name?: string; message?: string };
    console.error(`[SES] Reservation email NOT sent to ${to} from ${FROM} in ${SES_REGION}: ${e.name ?? "Error"} — ${e.message ?? err}`);
    return { ok: false as const, error: err };
  }
}

// ── Shared HTML shell ────────────────────────────────────────────────────────
function emailShell(body: string) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${RESTAURANT_NAME}</title>
</head>
<body style="margin:0;padding:0;background:#f5f0eb;font-family:'Georgia',serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f5f0eb;padding:40px 20px;">
    <tr><td align="center">
      <table width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#ffffff;border:1px solid #e5ddd4;">

        <!-- Header -->
        <tr>
          <td style="background:#0b0b0b;padding:32px 40px;text-align:center;">
            <img src="${SITE_URL}/brand/jk-monogram-192.png" width="72" height="72" alt="JK Curryhouse" style="display:block;margin:0 auto 12px;border:0;" />
            <p style="margin:0;font-family:'Georgia',serif;font-size:30px;font-weight:bold;color:#d4a437;letter-spacing:2px;">JK Curryhouse</p>
            <p style="margin:6px 0 0;font-size:11px;color:#d4a437;letter-spacing:3px;text-transform:uppercase;">The Real Indian Kitchen</p>
          </td>
        </tr>

        <!-- Gold divider -->
        <tr><td style="height:3px;background:linear-gradient(90deg,#9c6f1e,#f2d27a,#9c6f1e);"></td></tr>

        <!-- Body -->
        <tr>
          <td style="padding:40px;">
            ${body}
          </td>
        </tr>

        <!-- Footer -->
        <tr>
          <td style="background:#f9f6f2;border-top:1px solid #e5ddd4;padding:24px 40px;text-align:center;">
            <p style="margin:0;font-size:12px;color:#9b8679;font-family:Arial,sans-serif;">
              12 Market Place, Chippenham, Wiltshire, SN15 1HA<br/>
              <a href="tel:01249123456" style="color:#8a6416;text-decoration:none;">01249 123456</a>
              &nbsp;·&nbsp;
              <a href="mailto:hello@jkcurryhouse.co.uk" style="color:#8a6416;text-decoration:none;">hello@jkcurryhouse.co.uk</a>
            </p>
            <p style="margin:12px 0 0;font-size:11px;color:#c4b5a8;font-family:Arial,sans-serif;">
              © ${new Date().getFullYear()} JK Curryhouse. All rights reserved.
            </p>
          </td>
        </tr>

      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

// Guest-typed text going into an HTML email must be escaped.
function esc(s: string) {
  return s
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

function row(label: string, value: string) {
  return `<tr>
    <td style="padding:6px 0;font-size:13px;color:#9b8679;font-family:Arial,sans-serif;width:140px;vertical-align:top;">${label}</td>
    <td style="padding:6px 0;font-size:14px;color:#0b0b0b;font-family:Arial,sans-serif;font-weight:500;">${value}</td>
  </tr>`;
}

export async function sendReservationConfirmation({
  to, name, date, time, partySize, reservationId, specialRequest,
}: {
  to: string; name: string; date: string; time: string;
  partySize: number; reservationId: string; specialRequest?: string;
}) {
  const subject = `Your table is booked — ${date} at ${time} | JK Curryhouse`;

  const body = `
    <h2 style="margin:0 0 8px;font-family:'Georgia',serif;font-size:24px;color:#0b0b0b;">Booking Confirmed ✓</h2>
    <p style="margin:0 0 24px;font-size:15px;color:#5c4033;font-family:Arial,sans-serif;">
      Thank you, ${esc(name)}. We look forward to welcoming you.
    </p>

    <table width="100%" cellpadding="0" cellspacing="0" style="background:#faf6f0;border:1px solid #e5ddd4;margin-bottom:24px;">
      <tr><td style="padding:20px 24px;">
        <table width="100%" cellpadding="0" cellspacing="0">
          ${row("Date",          date)}
          ${row("Time",          time)}
          ${row("Party size",    `${partySize} ${partySize === 1 ? "guest" : "guests"}`)}
          ${row("Booking ref",   `<strong>#${reservationId.slice(-8).toUpperCase()}</strong>`)}
          ${specialRequest ? row("Special request", esc(specialRequest)) : ""}
        </table>
      </td></tr>
    </table>

    <p style="font-size:14px;color:#5c4033;font-family:Arial,sans-serif;line-height:1.6;">
      If you need to change or cancel your booking, please call us on
      <a href="tel:01249123456" style="color:#8a6416;text-decoration:none;font-weight:bold;">01249 123456</a>
      at least 2 hours before your reservation.
    </p>

    <p style="margin:24px 0 0;font-size:13px;color:#9b8679;font-family:Arial,sans-serif;">
      Booking reference: ${reservationId}
    </p>
  `;

  const text = `Booking Confirmed!\n\nThank you, ${name}.\n\nDate: ${date}\nTime: ${time}\nParty: ${partySize}\nRef: ${reservationId}\n\nTo change or cancel: 01249 123456`;

  return sendEmail(to, subject, emailShell(body), text);
}
