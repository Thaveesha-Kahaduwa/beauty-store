# Maison Belle

Static luxury beauty storefront for Sri Lanka, built with HTML, CSS and JavaScript. Supabase provides the product catalogue, administrator authentication, image storage and server-validated order submission. No Supabase secret key belongs in this site's browser code.

## Local setup

1. Install Node.js, then run `npm install`.
2. Copy `.env.example` to `.env.local` and add the public `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` values from your Supabase project's API settings. These are public client values; never add a secret/service-role key.
3. Generate the browser configuration and serve the project root using a local static server:

   ```sh
   set -a
   . ./.env.local
   set +a
   npm run build
   python3 -m http.server 8000
   ```

4. Open `http://localhost:8000`. The product catalogue and admin sign-in require the database migration and an administrator account to have been set up first.

Run `npm run check` for JavaScript syntax checks. The generated `supabase-config.js` is ignored by Git and must be regenerated for each build.

## Supabase database

The pending migration is `supabase/migrations/20261229173239_beauty_store_commerce.sql`. It creates:

- Products, categories, brands, orders, order items, admin users, inventory history and store settings, with decimal monetary fields, constraints, indexes and product/order relationships.
- Row Level Security policies for the public catalogue, administrators, order records, settings and product image storage. Public users cannot read customer orders or assign themselves administrator access.
- An app-owned `maison_belle_private` schema for the administrator helper and rate-limit state; it does not revoke or alter privileges on an unrelated `private` schema.
- A stock-safe `submit_order` database function. It rejects null/empty/malformed item arrays, validates prices and stock from locked database rows, reserves stock transactionally, and uses an idempotency key to prevent duplicate reservations when a client retries.
- A cancellation trigger that restores reserved stock once, records the inventory movement, and makes cancellation terminal so later status edits cannot restore stock twice.
- A database-backed limit of 10 successful order submissions per source IP per 15-minute window, plus request idempotency. The Edge Function HMACs the trusted `cf-connecting-ip` value; raw IP addresses are not stored. Add a private `ORDER_RATE_LIMIT_SECRET` to the Supabase Edge Function secrets before deployment. Generate it locally (for example `openssl rand -hex 32`) and enter it directly in the Supabase Dashboard under Edge Function secrets; never commit or share it. Local function tests must supply a `cf-connecting-ip` header and the secret through a local ignored env file.
- A `product-images` bucket created public for public image URLs, with administrator-only writes. The migration fails closed if an existing bucket does not have the reviewed public, 10 MB, JPG/PNG/WebP/AVIF configuration. It does not change existing bucket settings or delete policies. Restrictive write guards ensure other existing permissive policies cannot authorize non-admin writes to this bucket.
- Starter categories and configurable delivery defaults: LKR 500 delivery and free delivery from LKR 25,000. Confirm these values in the admin Settings page before launch.

Before any hosted migration is applied, review the complete SQL file above. Preview its effects against the linked project with:

```sh
npx supabase db push --dry-run --remote
```

Do not run the applying command until you have reviewed the SQL and explicitly approved the hosted database change:

```sh
npx supabase db push --yes --remote
```

The migration has not been applied by this project setup. Confirm the linked project, migration history, and existing objects before applying it. The migration uses plain `CREATE` statements for its app-owned schema/tables/functions/policies, so an existing conflicting name causes the transaction to fail rather than overwrite existing objects. It intentionally does not touch an existing `private` schema.

Before deployment, run these read-only checks in Supabase SQL Editor and review the results. The storage policy query is intentionally scoped to the shared `storage.objects` table; keep any existing policies and verify that none are broader than intended:

```sql
select id, name, public, file_size_limit, allowed_mime_types
from storage.buckets
where id = 'product-images';

select policyname, permissive, roles, cmd, qual, with_check
from pg_policies
where schemaname = 'storage' and tablename = 'objects'
order by policyname;

select table_schema, table_name
from information_schema.tables
where table_schema in ('public', 'maison_belle_private')
  and table_name in (
    'categories', 'brands', 'products', 'orders', 'order_items',
    'admin_users', 'inventory_movements', 'store_settings', 'order_rate_limits'
  )
order by table_schema, table_name;

select n.nspname as schema_name, p.proname as function_name,
       pg_get_function_identity_arguments(p.oid) as arguments
from pg_proc as p
join pg_namespace as n on n.oid = p.pronamespace
where n.nspname in ('public', 'maison_belle_private')
  and p.proname in (
    'is_admin', 'consume_order_rate_limit', 'restore_cancelled_order_stock',
    'submit_order', 'adjust_product_stock'
  )
order by schema_name, function_name;

select event_object_schema, event_object_table, trigger_name
from information_schema.triggers
where trigger_name in (
  'products_set_updated_at', 'products_record_inventory_change',
  'store_settings_touch', 'orders_restore_cancelled_stock'
)
order by event_object_schema, event_object_table, trigger_name;

select schemaname, tablename, policyname, permissive, roles, cmd, qual, with_check
from pg_policies
where policyname like 'maison_belle_%'
order by schemaname, tablename, policyname;
```

If the migration history says this version is already applied, do not edit and re-push it; create a new forward migration instead. Do not use `db pull` without separately approving its migration-history changes.

### First administrator

After the migration is applied, create an account in Supabase Dashboard → Authentication → Users. Then, in SQL Editor, replace the email below with that account's email and run:

```sql
insert into public.admin_users (user_id, role)
select id, 'admin'
from auth.users
where lower(email) = lower('admin@example.com')
on conflict (user_id) do nothing;
```

This grants the selected Auth account administrator access. Public sign-ups are disabled in `supabase/config.jsonc`; for the hosted project, also disable sign-ups in Authentication settings (or explicitly approve/push the config separately). Create/invite the administrator from the Supabase Dashboard, then grant its role with SQL. Do not expose an admin-registration form or grant the role to an unverified account. Admins sign in at `/admin/login.html`.

## Order submission function

The `submit-order` Edge Function checks customer details, UUID product IDs and item quantities, then calls the database transaction that calculates authoritative prices, delivery and stock. Repeated submissions with the same browser-generated idempotency key return the existing order instead of reserving stock again. New orders remain pending; a submitted order is not a payment confirmation. Requests without the trusted client-IP header or rate-limit secret fail closed. Cancellation restores stock exactly once and is terminal; the admin UI requires confirmation before cancelling.

After the database migration is approved and applied, deploy this function only after reviewing its source and approving that hosted function change:

```sh
npx supabase functions deploy submit-order --no-verify-jwt
```

The function uses Supabase's server-side `SUPABASE_SERVICE_ROLE_KEY` and the private `ORDER_RATE_LIMIT_SECRET` environment values. Never put either key into `.env.local`, Vercel's browser build variables, or any committed file. If local Edge Function testing is needed, use a private `supabase/functions/.env` file and keep it out of Git.

## Vercel deployment

1. Import the repository into Vercel and set the project root to the repository root.
2. Add `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` under Project Settings → Environment Variables for the deployment environments you use. The publishable key is intentionally delivered to the browser; database safety depends on the migration's RLS policies.
3. Set the build command to `npm run build` and the output directory to `.`. Do not set an install command that omits `npm install`/`npm ci`.
4. Redeploy after changing environment variables. The build writes the ignored `supabase-config.js` file consumed by the static pages.
5. In Supabase Auth URL Configuration, set the deployed site URL and add the exact production and preview redirect URLs if using redirect-based Auth flows. Email/password login in this site does not use a redirect callback.

No Supabase secret/service-role key is needed in Vercel's static site environment.

## Current features and limitations

- The storefront loads active products, brands, categories and delivery settings from Supabase; it includes catalogue search/filtering, a local-storage cart, and checkout through the order function.
- `/admin/login.html` provides email/password sign-in. `/admin/index.html` checks the session and administrator role before showing the dashboard.
- The admin dashboard manages products, categories, brands, inventory, orders and settings, with product image uploads to `product-images`.
- Keep customer order details private. Configure payment collection separately; orders are pending until an administrator confirms payment/order status.
- The per-IP limit and idempotency key reduce accidental repeats and basic automated abuse, but are not identity verification and can be evaded through IP rotation. Consider adding a CAPTCHA provider before a high-traffic public launch; the current checkout intentionally does not collect CAPTCHA credentials.

Hosted database schema, Edge Function deployment, and Supabase project settings are not changed automatically by `npm run build`.
