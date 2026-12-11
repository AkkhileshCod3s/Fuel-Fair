# FuelFair

FuelFair is a mobile-first, installable Progressive Web App (PWA) designed for carpool groups splitting daily fuel costs calculated dynamically from trip distance, vehicle mileage, and petrol price.

## Features

- **Dynamic Daily Fuel Split**: Computes daily fuel cost from `(Distance ÷ Mileage) × Petrol Price` and divides it equally among present members.
- **Holiday & Absence Handling**: 0 present marks ₹0 (Holiday/No Travel). Absent members owe ₹0.
- **Authenticated Multi-Group Isolation**: Sign in with Google or email/password. Each carpool group has isolated members, daily logs, invite codes, and Row Level Security (RLS).
- **Dynamic Group Management**: Owners and admins can add, rename, or archive members without mutating past logs; members can claim their roster entry with "This is me".
- **Weekly Matrix & Settlement**: Running totals, weekly breakdown, and paid/unpaid tracking per group.
- **Supabase Realtime Sync**: Group-filtered realtime synchronization across phones and computers with per-group offline/local fallback.
- **Progressive Web App**: Offline service worker caching, manifest, and home screen installation support for Android, iOS, and desktop.
- **Dashboard Ink Theme**: Charcoal dark dashboard aesthetics with odometer tabular numerals.

## Getting Started

1. Install dependencies:
```bash
npm install
```

2. Copy `.env.local.example` to `.env.local` and fill in your Supabase credentials:
```bash
cp .env.local.example .env.local
```

3. Run development server:
```bash
npm run dev
```

4. Run tests:
```bash
npm test
```

5. Build production bundle:
```bash
npm run build
```

## Supabase & Authentication Setup

1. Create a project at https://supabase.com.
2. Open the **SQL Editor** in Supabase and run:
   - `supabase/schema.sql` (base tables & realtime publication)
   - `supabase/migrations/001_auth_groups.sql` (profiles, groups, invite codes, member linking, and group-isolated RLS policies)
3. Configure **Authentication → URL Configuration** in the Supabase Dashboard:
   - **Site URL**: `http://localhost:3000` (or your production domain)
   - **Redirect URLs**: add:
     - `http://localhost:3000/auth/callback`
     - `https://your-production-domain.com/auth/callback`
4. Configure **Email Provider** (Authentication → Providers → Email):
   - Enable Email/Password sign-in.
   - If **Confirm email** is enabled, Supabase sends confirmation emails pointing to `/auth/callback` to exchange the code for a session.
   - Password reset emails redirect to `/auth/callback?next=/reset-password`.
5. Configure **Google OAuth** (Authentication → Providers → Google):
   - Create an OAuth 2.0 Client ID (Web application) in Google Cloud Console.
   - Add Supabase's callback URL (`https://<your-project-ref>.supabase.co/auth/v1/callback`) to **Authorized redirect URIs** in Google Cloud Console.
   - Paste the Google **Client ID** and **Client Secret** into Supabase's Google provider settings and save.
6. Add your environment variables in `.env.local` (never commit `.env.local`):
```
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
```

## Deploying to Vercel

1. Push this repository to GitHub or GitLab.
2. Import the repository in Vercel.
3. Add `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` to Vercel Environment Variables.
4. Add your Vercel domain's `/auth/callback` URL to Supabase **Redirect URLs**.
5. Deploy!
