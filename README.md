# SmartQR Business

SmartQR Business is a React/Vite + Supabase SaaS platform for local business storefronts, QR codes, product and service catalogues, customer enquiries, analytics and contextual advertisements.

## Install

```bash
npm install
cp .env.example .env
npm run dev
```

On Windows PowerShell, copy the environment file with `Copy-Item .env.example .env`.

## Supabase configuration

1. Create a free Supabase project.
2. In the SQL Editor, run migrations in order: `20261220000001_initial.sql`, `20261220000002_bookings.sql`, `20261220000003_store_orders.sql`, `20261221000001_analytics_tracking.sql`, `20261221000002_profile_brand_images.sql`, then `20261221000003_storefront_customization.sql`.
3. In Supabase Auth, enable Email/Password authentication and confirm email settings as required.
4. Add the Vite URL and anon key to `.env`:

```text
VITE_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_ANON_KEY
VITE_SITE_URL=https://yourdomain.com
VITE_ADSENSE_CLIENT_ID=
VITE_ADSENSE_ENABLED=false
```

The anon key is intentionally public. Never place a Supabase service-role key in a `VITE_*` variable.

Configure these Auth redirect URLs:

- `http://localhost:5173/reset-password`
- `https://yourdomain.com/reset-password`
- `https://yourdomain.com`

The migration creates the `business-assets` public storage bucket with a 5 MB limit and JPEG, PNG and WebP MIME restrictions. Upgrade storage or moderation policy as needed for production.

Product and service images are uploaded to this bucket under the authenticated owner's folder. The catalogue form accepts JPEG, PNG and WebP files up to 5 MB. QR codes can include a locally selected center logo (up to 2 MB), color and size customizations, and an aurora, midnight or paper poster theme. Download a fresh QR after changing its appearance; already printed QR codes do not update.

Storefronts render uploaded product and service images in the public catalogue. Customers can submit delivery order requests and service booking requests; owners manage them in the dashboard. Online checkout payments and automatic email/SMS notifications are not configured. Test the public storefront and scan downloaded QR files on both iOS and Android before printing a batch.

## Administrator bootstrap

There are no default admin credentials. After a verified user registers:

1. Open Supabase Table Editor.
2. Update that user's row in `public.profiles` and set `role` to `admin`.
3. Sign out and sign in again.

All administrator access is additionally enforced in database RLS policies through `profiles.role`.

## Advertisements

House advertisements are stored in the `advertisements` table. Administrator UI for full CRUD should be connected using the existing RLS-protected table. `AdSlot` automatically selects an active house advertisement for its placement. AdSense remains disabled unless `VITE_ADSENSE_ENABLED=true` and a client ID is supplied. Obtain approval and follow Google policies before enabling it.

## Build and preview

```bash
npm run build
npm run preview
```

## Vercel

1. Import the repository in Vercel.
2. Set `Build command` to `npm run build`.
3. Set `Output directory` to `dist`.
4. Add the `.env` variables in Project Settings.
5. Use `vercel.json` for SPA routing.

## Netlify

1. Import the repository in Netlify.
2. Build command: `npm run build`
3. Publish directory: `dist`
4. Add environment variables.
5. `netlify.toml` provides the SPA redirect.

For custom domains, enable HTTPS and set `VITE_SITE_URL` to the canonical origin. Update Supabase Auth redirect URLs and replace the placeholder sitemap domain.

## SEO limitation

This Vite SPA uses dynamic client-side metadata. For reliable social crawler previews and dynamic sitemap generation, add a server/prerender adapter or hosting prerender service for `/b/:slug`. The public route itself does not require login and reads only published Supabase records.

## Testing checklist

- Register and verify a user.
- Complete business setup and publish.
- Create, edit and delete products/services.
- Submit a storefront enquiry and confirm the owner sees it.
- Submit a product order with delivery details and confirm the owner can update its status.
- Book a listed service and confirm its selected appointment time appears in the owner dashboard.
- Verify cross-owner records are denied by RLS.
- Confirm an unpublished or deleted storefront is inaccessible.
- Generate PNG/SVG QR values and scan the public URL.
- Verify dashboard metrics against `analytics_events`.
- Sign in with a non-admin and verify `/admin` redirects to the dashboard.
- Test mobile navigation and storefront cart.
- Test AdSlot with inactive, active and external-ad modes.
