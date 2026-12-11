<div align="center">

# ⛽ FuelFair

**Split carpool fuel costs fairly. Log each day, see who owes what, settle up.**

[![Next.js](https://img.shields.io/badge/Next.js-16-black?logo=next.js)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind-4-06B6D4?logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![Supabase](https://img.shields.io/badge/Supabase-Auth%20%2B%20Postgres-3ECF8E?logo=supabase&logoColor=white)](https://supabase.com/)
[![PWA](https://img.shields.io/badge/PWA-installable-5A0FC8)](https://web.dev/progressive-web-apps/)

[Live Demo](https://your-app.vercel.app) · [Report a Bug](../../issues) · [Request a Feature](../../issues)

</div>

---

## About

FuelFair is a mobile-first, installable web app for carpool groups. Instead of arguing over who paid for petrol, the group logs each day's trip, marks who rode along, and FuelFair works out each person's share automatically.

It is built for the everyday case: one person owns the car, a few friends or colleagues ride with them, and the fuel bill is split between whoever was actually in the car that day.

<!-- Add screenshots here, for example:
<p align="center">
  <img src="docs/screenshots/home.png" width="240" alt="Daily log" />
  <img src="docs/screenshots/weekly.png" width="240" alt="Weekly summary" />
  <img src="docs/screenshots/members.png" width="240" alt="Members" />
</p>
-->

## Features

**Fair cost splitting**
- Daily fuel cost is calculated from **distance ÷ mileage × petrol price**
- The cost is divided only among the members who were **present** that day
- Absent members owe nothing for that day
- A day with nobody present is treated as a holiday, with a cost of ₹0

**Tracking and settlement**
- Daily log with quick present/absent toggles for every member
- Weekly summary showing each member's day-by-day share and total owed
- Net amount each rider owes the car owner
- Full history of past days

**Groups and members**
- Create a carpool group, or join one with an **invite code**
- Switch between multiple groups
- Add or remove members without changing past records
- Owners and admins manage the group; members can view and log attendance
- Link your account to your name in the group ("This is me")

**Accounts and security**
- Sign in with **Google** or **email and password**
- Email confirmation and password reset
- **Row Level Security**: each user can only read and write data for groups they belong to

**Experience**
- Installable **PWA** for Android, iOS and desktop, with offline caching
- Realtime sync across everyone's devices
- Light and dark themes

## Tech Stack

| Layer | Technology |
|---|---|
| Framework | [Next.js 16](https://nextjs.org/) (App Router) |
| UI | React 19, Tailwind CSS 4, Motion, Lucide icons |
| Language | TypeScript |
| Backend | [Supabase](https://supabase.com/) (Postgres, Auth, Realtime) |
| Testing | Node test runner with `tsx` |
| Hosting | Vercel |

## Getting Started

### Prerequisites

- Node.js 20 or newer
- A free [Supabase](https://supabase.com/) project

### 1. Clone and install

```bash
git clone https://github.com/<your-username>/FuelFair.git
cd FuelFair
npm install
```

### 2. Configure environment variables

Copy the example file and fill in your Supabase project values (**Project Settings → API**):

```bash
cp .env.local.example .env.local
```

```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
```

> Only use the public **anon** (or publishable) key. Never put the `service_role` key in this file or in client code.

### 3. Set up the database

In the Supabase **SQL Editor**, run the migration files in order:

1. `supabase/schema.sql` (base tables)
2. `supabase/migrations/001_auth_groups.sql` (profiles, groups, invite codes and Row Level Security)

### 4. Set up authentication

**Email and password**
- In Supabase go to **Authentication → Sign In / Providers → Email** and keep **Confirm email** enabled.

**Google sign-in**
1. In [Google Cloud Console](https://console.cloud.google.com/), create a project and configure the **OAuth consent screen** (add yourself as a test user while in testing mode).
2. Create an **OAuth client ID** of type *Web application* and add your Supabase callback URL as an authorized redirect URI:
   `https://<your-project>.supabase.co/auth/v1/callback`
3. In Supabase go to **Authentication → Sign In / Providers → Google**, enable it, and paste the Client ID and Client Secret.

**Redirect URLs**
In **Authentication → URL Configuration**, add:
- `http://localhost:3000/auth/callback`
- `https://<your-domain>/auth/callback`

### 5. Run it

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Start the development server |
| `npm run build` | Create a production build |
| `npm start` | Run the production build |
| `npm run lint` | Lint the code with ESLint |
| `npm test` | Run the unit tests |

## Project Structure

```
FuelFair/
├── public/              # PWA manifest, service worker, icons
├── src/
│   ├── app/             # Pages (home, weekly, history, members, login, onboarding)
│   ├── components/      # Shared UI components
│   ├── lib/             # Cost calculations, date helpers, data store, Supabase clients
│   └── proxy.ts         # Session refresh and route protection
├── supabase/
│   ├── schema.sql       # Base schema
│   └── migrations/      # Auth, groups and Row Level Security
└── tests/               # Unit tests for calculations and auth helpers
```

## How the Cost Is Calculated

```
litres        = distance (km) ÷ mileage (km/L)
daily cost    = litres × petrol price (₹/L)
your share    = daily cost ÷ number of members present that day
```

For example: a 40 km trip at 16 km/L with petrol at ₹100/L costs ₹250. If four people were in the car, each owes ₹62.50. If only two were, each owes ₹125.

## Deployment

1. Push the repository to GitHub.
2. Import it in [Vercel](https://vercel.com/).
3. Add `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` under **Settings → Environment Variables**.
4. Deploy.
5. In Supabase, set the **Site URL** to your Vercel domain and add `https://<your-domain>/auth/callback` to the redirect URLs.

## Roadmap

- [ ] Record payments and mark settlements as paid
- [ ] Monthly summaries and CSV/PDF export
- [ ] Rotating drivers and multiple vehicles
- [ ] Extra expenses (tolls, parking)
- [ ] Push notifications and reminders
- [ ] Find nearby carpoolers and ride matching

## Contributing

Contributions are welcome.

1. Fork the repository
2. Create a branch: `git checkout -b feature/your-feature`
3. Commit your changes: `git commit -m "Add your feature"`
4. Push the branch: `git push origin feature/your-feature`
5. Open a pull request

Please run `npm run lint` and `npm test` before opening a pull request.

## License

Distributed under the MIT License. See `LICENSE` for details.

## Author

**Akhilesh**, [GitHub](https://github.com/AkkhileshCod3s)

---

<div align="center">

If FuelFair helps your carpool, consider giving it a ⭐

</div>