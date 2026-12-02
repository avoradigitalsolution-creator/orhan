// POST /api/checkout  { customer:{name,phone,email,address,city,state,pin}, items:[{id,qty}], payment:"COD"|"Online" }
// Prices and stock are taken from the database, never from the browser.
import { json, rpc, cf, requireEnv, SITE_URL, CF_MODE, PHONE_RE, PIN_RE, EMAIL_RE } from "../lib/common.mjs";

export default async (req) => {
  if (req.method !== "POST") return json({ error: "Use POST" }, 405);
  try { requireEnv(["SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"]); } catch (e) { return json({ error: e.message }, 500); }
  let body; try { body = await req.json(); } catch { return json({ error: "Bad request" }, 400); }
  const c = body.customer || {}, items = Array.isArray(body.items) ? body.items : [], payment = body.payment === "COD" ? "COD" : "Online";
  const s = v => String(v ?? "").trim();
  const customer = { name: s(c.name), phone: s(c.phone).replace(/\D/g, "").slice(-10), email: s(c.email), address: s(c.address), city: s(c.city), state: s(c.state), pin: s(c.pin) };
  if (!customer.name || !customer.address || !customer.city) return json({ error: "Fill in your name and delivery address." }, 400);
  if (!PHONE_RE.test(customer.phone)) return json({ error: "Enter a 10-digit Indian mobile number." }, 400);
  if (!EMAIL_RE.test(customer.email)) return json({ error: "Enter a valid email address." }, 400);
  if (!PIN_RE.test(customer.pin)) return json({ error: "Enter a 6-digit PIN code." }, 400);
  if (!items.length || items.length > 30) return json({ error: "Your bag is empty." }, 400);
  const clean = items.map(x => ({ id: s(x.id), qty: Math.floor(+x.qty) }));

  try { await rpc("release_stale_orders"); } catch {}
  let order;
  try { order = await rpc("place_order", { p_customer: customer, p_items: clean, p_payment: payment }); }
  catch (e) { return json({ error: e.message || "Could not place the order." }, 409); }

  if (payment === "COD") return json({ id: order.id, total: order.total, status: order.status });

  try { requireEnv(["CASHFREE_APP_ID", "CASHFREE_SECRET_KEY"]); }
  catch (e) { await rpc("cancel_unpaid", { p_id: order.id, p_reason: "Online payment not set up" }).catch(() => {}); return json({ error: "Online payment is not available right now. Choose cash on delivery." }, 503); }

  try {
    const expiry = new Date(Date.now() + 30 * 60 * 1000).toISOString();
    const cfo = await cf("/orders", {
      method: "POST",
      body: {
        order_id: order.id,
        order_amount: order.total,
        order_currency: "INR",
        customer_details: { customer_id: "c" + customer.phone, customer_name: customer.name.slice(0, 100), customer_email: customer.email, customer_phone: customer.phone },
        order_meta: {
          return_url: `${SITE_URL}/?cf_order={order_id}`,
          notify_url: `${SITE_URL}/api/cashfree-webhook`
        },
        order_expiry_time: expiry,
        order_note: order.items.map(x => `${x.name} x${x.qty}`).join(", ").slice(0, 200)
      }
    });
    return json({ id: order.id, total: order.total, status: order.status, payment_session_id: cfo.payment_session_id, mode: CF_MODE });
  } catch (e) {
    await rpc("cancel_unpaid", { p_id: order.id, p_reason: "Payment gateway error" }).catch(() => {});
    return json({ error: "The payment gateway did not respond. Please try again or choose cash on delivery." }, 502);
  }
};

export const config = { path: "/api/checkout" };
