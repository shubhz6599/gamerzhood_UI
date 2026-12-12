# Gamerzhood Frontend

Angular 21 (CLI 21.2.22) booking site for the Gamerzhood gaming parlour. Signals + `@ngrx/signals` stores, zoneless, standalone components, `@if`/`@for` control flow, Socket.IO realtime, gaming theme.

Works with the `gamerzhood-backend` API (Node + Express + MongoDB + Socket.IO).

## Run

```bash
npm install
# 1. start the backend first (http://localhost:4000)
npm start                # http://localhost:4200  (uses src/environments/environment.development.ts)
```

In the **backend** `.env` make sure `CORS_ORIGINS=http://localhost:4200`.

## Configure before deploying

Edit `src/environments/environment.ts` (production values):

| Key | What to put |
|---|---|
| `apiUrl` | `https://your-api.com/api/v1` |
| `socketUrl` | `https://your-api.com` (same host, no path) |
| `business.*` | your WhatsApp number (country code, no `+`), phone, address, Google Maps link |

Also edit the same `business` block in `environment.development.ts` for local testing.

Then `npm run build` and deploy `dist/gamerzhood-frontend/browser` (Firebase Hosting: public directory = that folder, single-page app rewrite = yes).

Backend `.env` in production: `CORS_ORIGINS=https://your-site.com`. If the site and API are on different domains also set `COOKIE_SAMESITE=none` (needs HTTPS) so the admin login cookie works.

## Pages

| URL | Page |
|---|---|
| `/` | Home: hero, live slots for today, setups, how it works, FAQ |
| `/book` | 5-step booking: setup, date and slots, details, hold + countdown, confirmation ticket |
| `/my-bookings` | Phone + OTP, upcoming/past bookings, cancel |
| `/admin/login` | Staff login |
| `/admin` | Live board per unit: walk-ins, blocks, complete/no-show, cancel |
| `/admin/bookings` | Search, filter, paginate, act on bookings |
| `/admin/settings` | Admin only: prices, unit counts, opening hours, rules |
| `/admin/reports` | Admin only: revenue and occupancy |

## Folder map

```
src/app/
  core/      api.service, socket.service, http.interceptor (loader, errors, token refresh),
             toast.service, loader.service, guards, models, time (IST helpers)
  state/     booking.store (ngrx signalStore), auth.store
  shared/    toast-host, loaders (boot, XP bar, rev/pad), countdown-ring, directives (reveal, tilt), status-badge
  layout/    site-layout (header, bottom nav, footer, offline banner)
  features/  home, booking, my-bookings, admin/*
src/styles.scss   design system (tokens, neon buttons, HUD panels, glitch text, animations)
```

## How realtime works

- On open, the store loads a snapshot and joins the date room over Socket.IO.
- `slot:updated` events patch single slots instantly (flash animation). If someone takes a slot you selected, it is deselected with a toast.
- After a reconnect the app re-subscribes and reloads a fresh snapshot, because events may have been missed.
- A hold is created on the server (5 min). The countdown uses the server clock offset, so a wrong phone clock cannot cheat it. Refreshing the page restores the running hold from the server.
- Confirm is disabled while the socket is offline.

## Notes

- The Google Fonts `<link>` in `index.html` loads at runtime. Font inlining at build time is turned off in `angular.json` so builds work offline.
- No official PlayStation/racing brand logos or artwork are used. Add your own photos under `public/` and reference them in the pages.
- Payment is "pay at venue". Razorpay is not wired in.
