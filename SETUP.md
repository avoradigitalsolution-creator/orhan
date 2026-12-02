# Orhan — store + back office: going live

Built from the approved prototype. Same design and screens; data now lives in a real database.

| Part | Service (free tier) | What it does |
|---|---|---|
| Website + back office | Netlify | Serves `index.html`, runs the 4 server functions in `netlify/functions` |
| Database + staff login | Supabase | Products, orders, invoices, expenses, messages, staff accounts |
| Online payments | Cashfree Payments | UPI / cards at checkout (cash on delivery needs no gateway) |

## 1. Supabase (database)
1. supabase.com → New project (region: Mumbai). Save the database password somewhere safe.
2. **SQL Editor → New query** → paste all of `supabase/schema.sql` → **Run**.
3. **Authentication → Sign In / Providers → Email**: turn **off** "Allow new users to sign up" (staff are added from the back office only).
4. **Authentication → Users → Add user**: the owner's email + password, tick *Auto confirm*.
5. SQL Editor, make that user the admin (change the email):
   ```sql
   insert into public.staff (user_id, name, email, role)
   select id, 'Owner', email, 'admin' from auth.users where email = 'owner@example.com';
   ```
6. **Project Settings → API**: copy the *Project URL*, the *anon public* key and the *service_role* key.

## 2. config.js (public settings)
Put the Project URL and **anon** key in `config.js`. Set `invoiceLine` to the business name + GSTIN.
The anon key is safe to publish. The service_role key must never go in this file.

## 3. Cashfree
1. merchant.cashfree.com → sign up, finish KYC (needed for live payments; test mode works before).
2. **Developers → API Keys**: copy App ID + Secret Key (test keys first).
3. **Developers → Webhooks**: add `https://YOUR-DOMAIN/api/cashfree-webhook` (Payment events).
4. Whitelist your domain in Cashfree (Developers → Whitelisting) before going live.

## 4. Netlify
Import the GitHub repo (no build command, publish directory `.`). Then **Site configuration → Environment variables**:

| Key | Value |
|---|---|
| `SUPABASE_URL` | Supabase Project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase service_role key (secret) |
| `CASHFREE_APP_ID` | Cashfree App ID |
| `CASHFREE_SECRET_KEY` | Cashfree Secret Key (secret) |
| `CASHFREE_ENV` | `sandbox` while testing, `production` when live |
| `SITE_URL` | `https://your-domain` (no trailing slash) |

Redeploy after adding them (Deploys → Trigger deploy).

## 5. Before launch
- Back office: `https://your-domain/#/erp` → sign in as owner → **Products**: enter real stock (starts at 0) and check prices/costs.
- **Staff**: add staff accounts (Staff role = billing, orders, stock, messages; Admin = also costs, expenses, reports, staff).
- Place a test order with Cashfree **sandbox** keys (test UPI/cards), check it appears in Orders, then switch to production keys and `CASHFREE_ENV=production`.

## How it works
- Prices and stock are always read from the database on the server; the browser can't change what a customer pays.
- Online order → stock is held for 45 min while the customer pays. Paid → invoice created, order goes to *New*. Not paid → order cancelled, stock returned.
- Cancelling a paid order marks it *refund due*: refund from the Cashfree dashboard.
- Customers track orders with order number + mobile number.
- Editing: change files in `src/`, run `python build.py`, commit `index.html`.
