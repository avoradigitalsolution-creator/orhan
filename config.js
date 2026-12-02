/* Public settings for the Orhan site. These values are safe to publish:
   the anon key only allows what the database rules (supabase/schema.sql) permit.
   Never put the service_role key or Cashfree secret here — those go in Netlify environment variables. */
window.ORHAN_CONFIG = {
  supabaseUrl: "https://YOUR-PROJECT.supabase.co",
  supabaseAnonKey: "YOUR-ANON-KEY",
  /* Printed under the logo on every invoice */
  invoiceLine: "Orhan Fragrance Moment · GSTIN to be added"
};
