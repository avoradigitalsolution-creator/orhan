// GET /api/order-status?id=OFM-10231&phone=9876543210
// Customer-facing: returns the order (only with the matching mobile number). For orders waiting on
// online payment it first asks Cashfree, records the payment if done, and returns a session to retry.
import { json, rpc, cf, syncPayment, requireEnv, CF_MODE } from "../lib/common.mjs";

export default async (req) => {
  try { requireEnv(["SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"]); } catch (e) { return json({ error: e.message }, 500); }
  const u = new URL(req.url);
  const id = (u.searchParams.get("id") || "").trim().toUpperCase();
  const phone = (u.searchParams.get("phone") || "").replace(/\D/g, "").slice(-10);
  if (!/^OFM-\d+$/.test(id) || phone.length !== 10) return json({ error: "Enter your order number and mobile number." }, 400);

  let o = await rpc("track_order", { p_id: id, p_phone: phone });
  if (!o) return json({ error: "not_found" }, 404);

  let retry = null;
  if (o.status === "Pending payment" && process.env.CASHFREE_APP_ID) {
    try {
      const cfo = await syncPayment(id);
      if (cfo.order_status === "ACTIVE") retry = { payment_session_id: cfo.payment_session_id, mode: CF_MODE };
      else if (cfo.order_status === "EXPIRED" || cfo.order_status === "TERMINATED") await rpc("cancel_unpaid", { p_id: id, p_reason: "Payment window expired" });
      o = await rpc("track_order", { p_id: id, p_phone: phone });
    } catch { /* gateway unreachable: show what we have */ }
  }
  return json({ order: o, retry });
};

export const config = { path: "/api/order-status" };
