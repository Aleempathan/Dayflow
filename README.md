# DayFlow — installable task tracker

A mobile-first React + TypeScript PWA designed for iPhone Home Screen installation. Includes task creation/editing/completion, categories, priorities, due dates, repeat metadata, search, Today/Upcoming/Completed views, progress, dark/light theme, local persistence, optional Supabase email magic-link auth and private cloud task sync.

## Run locally

1. Install Node.js 20+.
2. `npm install`
3. `npm run dev`

## Enable cloud sync

1. Create a project at https://supabase.com.
2. In Supabase SQL Editor, run `supabase-schema.sql`.
3. Copy `.env.example` to `.env` and fill in the project URL and anon key.
4. Restart the dev server. Enter your email in the Cloud & reminders panel and use the magic link sent to your inbox.

Without Supabase keys, DayFlow runs in local-only mode and stores tasks in this browser on this device.

## Build and deploy

- `npm run build` creates `dist/`.
- Deploy `dist/` to a static HTTPS host such as Vercel or Netlify. Configure SPA fallback to `/index.html`.
- For Vercel, import this project and use build command `npm run build`, output directory `dist`.
- PWA installation requires HTTPS (localhost is also allowed for development).

## Install on iPhone

1. Open the deployed HTTPS URL in Safari (not an in-app browser).
2. Tap Share → Add to Home Screen → Add.
3. Launch DayFlow from the Home Screen. Choose the theme and allow notifications if prompted.

## Notifications — current implementation boundary

The UI requests browser notification permission, but this starter does **not** yet schedule reliable notifications while the app is closed. iOS web push requires a deployed push service, VAPID keys, a service worker push handler, and a server-side scheduler (for example Supabase Edge Functions + cron). A web page cannot reliably wake itself at an arbitrary reminder time. Do not rely on this starter for critical reminders until push delivery is implemented and tested on the target iPhone/iOS version.

## Notes

- Local tasks persist in localStorage. Cloud sync activates after Supabase auth is configured and the user signs in.
- The repeat field is stored as task metadata; automatic recurring-task generation is a follow-on feature.
- Use a dedicated production Supabase project and configure allowed redirect URLs before sharing the app.
