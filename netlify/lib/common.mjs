// Shared helpers for the Netlify functions. Secrets come from Netlify environment variables only.
const env = (k, d) => process.env[k] ?? d;

export const SUPABASE_URL = (env("SUPABASE_URL", "") || "").replace(/\/$/, "");
const SERVICE_KEY = env("SUPABASE_SERVICE_ROLE_KEY", "");
// New-format secret keys (sb_secret_...) are not JWTs: send them in the apikey header only.
// Legacy service_role JWTs also go in Authorization.
const SB_HEAD = () => SERVICE_KEY.startsWith("sb_") ? { apikey: SERVICE_KEY } : { apikey: SERVICE_KEY, authorization: `Bearer ${SERVICE_KEY}` };
const CF_ENV = env("CASHFREE_ENV", "sandbox") === "production" ? "production" : "sandbox";
export const CF_MODE = CF_ENV;
const CF_BASE = CF_ENV === "production" ? "https://api.cashfree.com/pg" : "https://sandbox.cashfree.com/pg";
const CF_ID = env("CASHFREE_APP_ID", "");
const CF_SECRET = env("CASHFREE_SECRET_KEY", "");
export const SITE_URL = (env("SITE_URL", "") || env("URL", "")).replace(/\/$/, "");

export const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

export function requireEnv(keys) {
  const missing = keys.filter(k => !process.env[k]);
  if (missing.length) throw new Error("Server is missing settings: " + missing.join(", "));
}

// ---- Supabase (service role: bypasses RLS, server side only) ----
export async function rpc(fn, args) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers: { ...SB_HEAD(), "content-type": "application/json" },
    body: JSON.stringify(args || {})
  });
  const text = await r.text();
  const data = text ? JSON.parse(text) : null;
  if (!r.ok) { const e = new Error(data?.message || `Database error ${r.status}`); e.status = r.status; throw e; }
  return data;
}

export async function rest(path, { method = "GET", body, prefer } = {}) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    method,
    headers: { ...SB_HEAD(), "content-type": "application/json", ...(prefer ? { prefer } : {}) },
    body: body ? JSON.stringify(body) : undefined
  });
  const text = await r.text();
  const data = text ? JSON.parse(text) : null;
  if (!r.ok) throw new Error(data?.message || `Database error ${r.status}`);
  return data;
}

export async function authAdmin(path, { method = "GET", body } = {}) {
  const r = await fetch(`${SUPABASE_URL}/auth/v1/admin/${path}`, {
    method,
    headers: { ...SB_HEAD(), "content-type": "application/json" },
    body: body ? JSON.stringify(body) : undefined
  });
  const text = await r.text();
  const data = text ? JSON.parse(text) : null;
  if (!r.ok) throw new Error(data?.msg || data?.message || data?.error_description || `Auth error ${r.status}`);
  return data;
}

// Who is calling? Validates the user's Supabase access token.
export async function caller(req) {
  const tok = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (!tok) return null;
  const r = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: { apikey: SERVICE_KEY, authorization: `Bearer ${tok}` } });
  if (!r.ok) return null;
  const u = await r.json();
  const rows = await rest(`staff?user_id=eq.${encodeURIComponent(u.id)}&select=*`);
  return rows[0] ? { ...rows[0], email: u.email } : null;
}

// ---- Cashfree Payment Gateway ----
const cfHeaders = () => ({ "x-client-id": CF_ID, "x-client-secret": CF_SECRET, "x-api-version": "2023-08-01", "content-type": "application/json", accept: "application/json" });

export async function cf(path, { method = "GET", body } = {}) {
  const r = await fetch(`${CF_BASE}${path}`, { method, headers: cfHeaders(), body: body ? JSON.stringify(body) : undefined });
  const text = await r.text();
  let data = null; try { data = text ? JSON.parse(text) : null; } catch { data = { message: text }; }
  if (!r.ok) { const e = new Error(data?.message || `Cashfree error ${r.status}`); e.status = r.status; e.cf = data; throw e; }
  return data;
}

export function methodName(group) {
  const g = String(group || "").toLowerCase();
  if (g.includes("upi")) return "UPI";
  if (g.includes("card")) return "Card";
  if (g.includes("net_banking") || g.includes("netbanking")) return "Netbanking";
  if (g.includes("wallet")) return "Wallet";
  return "Online";
}

// Ask Cashfree about an order; if paid, record it. Returns Cashfree's order object.
export async function syncPayment(orderId) {
  const o = await cf(`/orders/${encodeURIComponent(orderId)}`);
  if (o.order_status === "PAID") {
    let pay = null;
    try { const list = await cf(`/orders/${encodeURIComponent(orderId)}/payments`); pay = (list || []).find(p => p.payment_status === "SUCCESS") || null; } catch {}
    await rpc("confirm_payment", {
      p_id: orderId,
      p_method: methodName(pay?.payment_group),
      p_cf: { cf_order_id: o.cf_order_id, cf_payment_id: pay?.cf_payment_id || null, group: pay?.payment_group || null, amount: o.order_amount, paid_at: pay?.payment_completion_time || null }
    });
  }
  return o;
}

export const PHONE_RE = /^[6-9][0-9]{9}$/;
export const PIN_RE = /^[1-9][0-9]{5}$/;
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
