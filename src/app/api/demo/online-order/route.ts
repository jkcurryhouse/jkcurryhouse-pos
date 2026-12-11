import { getDb } from "@/db";
import { requireStaff } from "@/server/auth";
import { forbidden, handler, json } from "@/server/http";

export const dynamic = "force-dynamic";

/**
 * Demo only (ENABLE_DEMO_TOOLS=true): writes a website order exactly the way the website
 * does (POST /api/orders): confirmed, sent to the kitchen and unpaid — the customer pays
 * the driver or pays on collection. Shows the incoming-order alert and KDS flow.
 */
export const POST = handler(async () => {
  if (process.env.ENABLE_DEMO_TOOLS !== "true") throw forbidden("Demo tools are disabled");
  await requireStaff();
  const db = getDb();
  const menu = await db.menuItem.findMany({ where: { active: true, availableOnline: true, isAvailable: true }, take: 40 });
  if (menu.length === 0) return json({ ok: false });
  const picks = menu.sort(() => Math.random() - 0.5).slice(0, 2 + Math.floor(Math.random() * 2));
  const lines = picks.map((m, position) => ({ quantity: 1 + Math.floor(Math.random() * 2), m, position }));
  const subtotal = lines.reduce((s, l) => s + l.m.price * l.quantity, 0);
  const deliveryFee = subtotal < 25 ? 2.99 : 0;
  const total = +(subtotal + deliveryFee).toFixed(2);
  const order = await db.order.create({
    data: {
      type: "DELIVERY",
      status: "CONFIRMED",
      total,
      guestEmail: "demo.customer@example.com",
      address: "12 Market Place, Chippenham SN15 3HL",
      channel: "online",
      paymentStatus: "unpaid",
      sentToKitchen: true,
      deliveryFee,
      deliveryDetails: { name: "Demo Customer", phone: "07700 900456", postcode: "SN15 3HL", addressLine1: "12", street: "Market Place, Chippenham" },
      items: {
        create: lines.map((l) => ({ menuItemId: l.m.id, name: l.m.name, quantity: l.quantity, price: l.m.price, allergens: l.m.allergens, position: l.position })),
      },
    },
  });
  return json({ ok: true, orderId: order.id });
});
