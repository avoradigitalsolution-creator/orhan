/* Public settings for the Orhan site. These values are safe to publish:
   the publishable (anon) key only allows what the database rules (supabase/schema.sql) permit.
   Never put the secret (service_role) key or Cashfree secret here — those go in Netlify environment variables. */
window.ORHAN_CONFIG = {
  supabaseUrl: "https://fufgldqwyenpjdilqinn.supabase.co",
  supabaseAnonKey: "sb_publishable_iI0KXe1_wMTWDiw8YkWnRA_i5vwsDxX",
  /* Printed under the logo on every invoice */
  invoiceLine: "Orhan Fragrance Moment · GSTIN to be added"
};
