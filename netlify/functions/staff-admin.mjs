// POST /api/staff-admin  (owner/admin only; send the signed-in user's access token as Bearer)
//   { action:"create", name, email, password, role }
//   { action:"update", user_id, name?, role?, active? }
//   { action:"password", user_id, password }
import { json, caller, authAdmin, rest, requireEnv } from "../lib/common.mjs";

export default async (req) => {
  if (req.method !== "POST") return json({ error: "Use POST" }, 405);
  try { requireEnv(["SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"]); } catch (e) { return json({ error: e.message }, 500); }
  const me = await caller(req);
  if (!me || !me.active || me.role !== "admin") return json({ error: "Only an admin can manage staff." }, 403);
  let b; try { b = await req.json(); } catch { return json({ error: "Bad request" }, 400); }
  const role = b.role === "admin" ? "admin" : "staff";
  try {
    if (b.action === "create") {
      const email = String(b.email || "").trim().toLowerCase(), name = String(b.name || "").trim();
      if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: "Enter a name and a valid email." }, 400);
      if (String(b.password || "").length < 8) return json({ error: "Password must be at least 8 characters." }, 400);
      const u = await authAdmin("users", { method: "POST", body: { email, password: b.password, email_confirm: true, user_metadata: { name } } });
      await rest("staff", { method: "POST", body: { user_id: u.id, name, email, role, active: true }, prefer: "return=minimal" });
      return json({ ok: true, user_id: u.id });
    }
    if (b.action === "update") {
      if (!b.user_id) return json({ error: "Missing user" }, 400);
      if (b.user_id === me.user_id && (b.active === false || b.role === "staff")) return json({ error: "You can't remove your own admin access." }, 400);
      const patch = {};
      if (typeof b.name === "string" && b.name.trim()) patch.name = b.name.trim();
      if (b.role) patch.role = role;
      if (typeof b.active === "boolean") patch.active = b.active;
      await rest(`staff?user_id=eq.${encodeURIComponent(b.user_id)}`, { method: "PATCH", body: patch, prefer: "return=minimal" });
      if (typeof b.active === "boolean") await authAdmin(`users/${b.user_id}`, { method: "PUT", body: { ban_duration: b.active ? "none" : "876000h" } });
      return json({ ok: true });
    }
    if (b.action === "password") {
      if (String(b.password || "").length < 8) return json({ error: "Password must be at least 8 characters." }, 400);
      await authAdmin(`users/${b.user_id}`, { method: "PUT", body: { password: b.password } });
      return json({ ok: true });
    }
    return json({ error: "Unknown action" }, 400);
  } catch (e) { return json({ error: e.message }, 400); }
};

export const config = { path: "/api/staff-admin" };
