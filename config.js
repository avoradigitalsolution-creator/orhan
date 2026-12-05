/* Public settings for the Orhan site. These values are safe to publish:
   the publishable (anon) key only allows what the database rules (supabase/schema.sql) permit.
   Never put the secret (service_role) key or Cashfree secret here — those go in Netlify environment variables. */
window.ORHAN_CONFIG = {
  supabaseUrl: "https://fufgldqwyenpjdilqinn.supabase.co",
  supabaseAnonKey: "sb_publishable_iI0KXe1_wMTWDiw8YkWnRA_i5vwsDxX",
  /* Printed under the logo on every invoice */
  invoiceLine: "Orhan Fragrance Moment",
  /* GST number. Leave empty while the business is not GST registered:
     no GST is then charged or shown anywhere (site, checkout, invoices, reports). */
  gstin: "",
  /* Shown on Contact, the legal pages, the footer and invoices.
     Must match the details given to Cashfree (KYC). */
  business: {
    brand: "Orhan Fragrance Moment",
    legalName: "Mohammed Ansari",
    type: "Sole proprietorship",
    address: "Kottilingal House, Vadakkekad Post, Thrissur, Kerala 679562, India",
    email: "orhanfragrance@gmail.com",
    phone: "",
    hours: "Monday to Saturday, 10 am to 7 pm",
    jurisdiction: "Thrissur, Kerala"
  }
};
