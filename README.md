# FuelFair

FuelFair is a mobile-first, installable Progressive Web App (PWA) designed for carpool groups splitting fixed daily fuel costs (₹250/day).

## Features

- **Automated ₹250/Day Split**: Cost divides strictly among present members (Monday to Friday).
- **Holiday & Absence Handling**: 0 present marks ₹0 (Holiday/No Travel). Absent members owe ₹0.
- **Dynamic Group Management**: Add or remove members dynamically without mutating past logs.
- **Weekly Matrix & Settlement**: Running totals, Monday to Friday breakdown table, and net amount owed to car owner.
- **Supabase Realtime Sync**: Shared database synchronization across multiple phones and computers with offline/local fallback.
- **Progressive Web App**: Offline service worker caching, manifest, and home screen installation support for Android, iOS, and desktop.
- **Dashboard Ink Theme**: Analog dashboard aesthetics with warm paper light mode, charcoal dark mode, and odometer tabular numerals.

## Getting Started

1. Install dependencies:
```bash
npm install
```

2. Run development server:
```bash
npm run dev
```

3. Run tests:
```bash
npm test
```

4. Build production bundle:
```bash
npm run build
```

## Supabase Setup

1. Create a project at https://supabase.com.
2. Open the SQL Editor in Supabase and run `supabase/schema.sql`.
3. Add your environment variables in `.env.local`:
```
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
```

## Deploying to Vercel

1. Push this repository to GitHub or GitLab.
2. Import the repository in Vercel.
3. Add `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` to Vercel Environment Variables.
4. Deploy!
