// POST /api/cashfree-webhook — Cashfree calls this when a payment succeeds/fails.
// The signature is checked, then the order is re-read from Cashfree's API before anything is recorded.
import crypto from "node:crypto";
import { json, syncPayment, rpc } from "../lib/common.mjs";

export default async (req) => {
  if (req.method !== "POST") return json({ ok: true });
  const raw = await req.text();
  const ts = req.headers.get("x-webhook-timestamp") || "";
  const sig = req.headers.get("x-webhook-signature") || "";
  const secret = process.env.CASHFREE_SECRET_KEY || "";
  const expect = crypto.createHmac("sha256", secret).update(ts + raw).digest("base64");
  const good = sig && secret && sig.length === expect.length && crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expect));
  if (!good) return json({ error: "bad signature" }, 401);

  let evt; try { evt = JSON.parse(raw); } catch { return json({ error: "bad body" }, 400); }
  const orderId = evt?.data?.order?.order_id;
  if (!orderId) return json({ ok: true });
  try {
    const o = await syncPayment(orderId);
    if (o.order_status === "EXPIRED" || o.order_status === "TERMINATED") await rpc("cancel_unpaid", { p_id: orderId, p_reason: "Payment window expired" });
  } catch (e) {
    return json({ error: e.message }, 500); // Cashfree retries on non-2xx
  }
  return json({ ok: true });
};

export const config = { path: "/api/cashfree-webhook" };
