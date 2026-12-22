# Tolo

**Delivery for Addis Ababa: documents by bicycle, parcels by motorbike, bulky items by car, home moves by truck.**

![Tolo: book a bicycle, motorbike, car or moving truck anywhere in Addis Ababa](docs/images/hero.webp)

Tolo (ቶሎ, "quickly") is an open-source, end-to-end delivery platform built for how a city like Addis actually works: landmark-based addresses, Ethiopian mobile numbers, birr pricing, telebirr / CBE Birr / Chapa / cash payments, SMS rather than app-only notifications, and customer screens in both Amharic and English.

It is one Next.js app with three products:

| Surface | Who | What it does |
| --- | --- | --- |
| **Customer site** (`/`) | Senders | Get a price, book, pay, and track the rider live. Amharic and English. |
| **Rider app** (`/rider`) | Riders and drivers | Go online, share GPS, accept jobs, navigate, confirm delivery with the recipient's code, collect cash. Mobile first. |
| **Ops console** (`/ops`) | Dispatchers and admins | Live dispatch map, auto- and manual assignment, order management, fleet, pricing, SMS log, analytics. |

## Screens

**Android app**: book in two taps, choose a ride, track it live; riders get jobs and see their day.

![Tolo Android app screens](docs/images/app-screens.webp)

![Tolo rider app](docs/images/rider-app.webp)

**Ops console**: auto-dispatch, live fleet map and the day's numbers.

![Tolo ops console](docs/images/ops-console.webp)

<table>
  <tr>
    <td width="50%"><img src="docs/images/web-home.webp" alt="Tolo website home" /><br /><sub><b>Website</b>: price and book from the browser</sub></td>
    <td width="50%"><img src="docs/images/web-track.webp" alt="Tolo live tracking page" /><br /><sub><b>Live tracking</b>: rider, ETA and delivery code</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/images/ops-overview.webp" alt="Tolo ops overview" /><br /><sub><b>Ops overview</b>: orders, bookings, delivery times</sub></td>
    <td width="50%"><img src="docs/images/ops-dispatch.webp" alt="Tolo dispatch board" /><br /><sub><b>Dispatch</b>: nearest riders, one-click assign</sub></td>
  </tr>
</table>

---

## Features

### Customer
- **Four vehicle classes, one flow.** Bicycle, motorbike, car/van and moving truck. Package size limits which vehicles are offered; distance caps per class (a bicycle won't be offered for a 12 km trip).
- **Upfront pricing in birr**: base + per-km + minimum fare, loading crew and stairs-without-lift for moves, a peak-hour traffic surcharge (07–09, 17–19). Every quote shows its line-by-line breakdown.
- **Ride-hailing style addressing.** Search a building, street or landmark (OpenStreetMap via Photon, limited to Addis), use GPS, or move the map under a fixed centre pin. The map can't be panned outside the service area. Then describe the spot the way people do here ("behind Dashen Bank, blue gate, 2nd floor").
- **Accounts without passwords.** Customers sign in with their phone number and a one-time SMS code. The account shows everything they sent or are receiving, totals, and saved places (home, work, shop) that appear as one-tap shortcuts when booking.
- **Payments**: telebirr, CBE Birr, Chapa, or cash on delivery. Chapa is integrated against its real hosted-checkout API when a key is set, with server-side verification of every callback.
- **Live tracking page** with the rider's position, ETA, timeline, the rider's name/plate/phone, and a **4-digit delivery code** that the recipient gives the rider on handover.
- **SMS at every step** to sender, recipient and rider (via AfroMessage, or a local outbox in development).
- Scheduling, cancellation (with automatic refund flagging for prepaid orders) and ratings.

### Android app (`mobile/`)
One Expo / React Native app for both sides:
- **Customers**: map home that starts from your GPS position, "Where to?" search, saved places, vehicle tiles, live quotes per vehicle, telebirr / CBE Birr / Chapa / cash, live tracking with the rider on the map, call-the-rider, delivery code, cancel and rate.
- **Riders**: online switch, GPS sharing while online, new-job cards, accept/decline, Google Maps navigation and call buttons per leg, delivery with the recipient's code and cash confirmation, today's fares.

It talks to the same server over a small JSON API (`/api/v1`, bearer tokens). Maps are Leaflet + OpenStreetMap in a WebView, so no Google Maps key is needed.

### Rider (web)
- Online/offline toggle; going offline is blocked while carrying a job.
- Background GPS reporting every ~10 s while online. Pings outside the service area are ignored.
- Job cards that highlight what matters on the road: distance, fragile, cash to collect, stairs, crew.
- One-tap call to sender and recipient, and Google Maps navigation to the current leg.
- Delivery only completes with the recipient's code, and cash orders require confirming collection.
- "Cash to hand in" for the day, so end-of-shift reconciliation is simple.

### Operations
- **Dispatch board**: live map of every online rider, colour-coded by state, with the waiting queue and in-progress jobs beside it. For each waiting order you get the nearest eligible riders, ranked by estimated time to pickup, with their current load.
- **Auto-dispatch** (toggle) assigns the best idle rider within a configurable radius when an order is paid, when a rider comes online, and when a rider finishes a job. Riders who decline go back into the pool.
- **Overview analytics**: orders and gross bookings vs the same time yesterday, average delivery time, on-time rate vs quoted ETA, orders by hour vs 7-day average, **where time goes** (waiting for dispatch → rider to pickup → in transit) to locate bottlenecks, vehicle and payment mix, busiest pickup areas, rider leaderboard.
- **Orders**: filter by status/vehicle, search by code/name/phone/item, full order timeline, SMS history, reassign, return to queue, cancel with reason.
- **Fleet**: riders and drivers per vehicle class, online counts, deliveries, ratings, last GPS ping. Add riders, edit, deactivate (blocked while they hold jobs), reset passwords.
- **Pricing**: edit every fare component per vehicle class with a live price preview; enable or disable classes; set the dispatch radius.
- Roles: `admin` (everything) and `dispatcher` (operations, read-only pricing/fleet).

---

## Getting started

Requirements: **Node.js 22.13+** (uses the built-in `node:sqlite`, so there is no database server to install).

```bash
npm install
npm run dev
```

Open http://localhost:3000. On first start the database is created in `./data/tolo.db` and seeded with pricing, staff, an 18-vehicle fleet and ~30 days of order history, so the dashboards have something to show.

### Demo accounts

| Role | Login | Password |
| --- | --- | --- |
| Admin | `admin@tolo.et` | `tolo-admin` |
| Dispatcher | `dispatch@tolo.et` | `tolo-dispatch` |
| Motorbike rider | `0911000101` | `rider123` |
| Truck driver | `0911000116` | `rider123` |

All seeded riders use `rider123`. Phones `0911000101` to `0711000118` are listed under Ops → Fleet.

### Watching it run

In a second terminal:

```bash
npm run simulate
```

This drives demo traffic: simulated riders accept jobs, ride to pickup, deliver, and new orders arrive every so often. Open **/ops/dispatch** and watch the board move. A rider you are signed in as on a real phone is left alone once their phone starts reporting GPS from inside Addis.

### Customer sign-in in development

Customers sign in with any Ethiopian mobile number. Outside production (or with `TOLO_DEMO=1`) the code is shown on screen as well as written to the SMS log, so you don't need a real SMS gateway. `0920781757` has a month of seeded history.

### Android app

```bash
cd mobile
npm install
npm run android:apk        # builds android/app/build/outputs/apk/release/app-release.apk
adb install -r android/app/build/outputs/apk/release/app-release.apk
adb reverse tcp:3000 tcp:3000
```

The app talks to `http://localhost:3000` by default, which `adb reverse` forwards to your laptop. Point it at another server from **Server** on the welcome screen or **Account → Server settings**. For day-to-day development, `npx expo run:android` gives you hot reload.

The web rider app works on a phone too: open `http://localhost:3000/login` in the phone's browser after `adb reverse`.

### Useful scripts

| Script | |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build && npm start` | Production build and server |
| `npm run typecheck` | Generate route types and run `tsc` |
| `npm run lint` | ESLint |
| `npm run simulate` | Demo traffic generator (`INTERVAL`, `SPAWN`, `APP_URL` env vars) |
| `npm run db:reset` | Delete the database. It is re-seeded on next start. |

---

## Configuration

Copy `.env.example` to `.env.local`. Everything is optional; with no configuration the app runs fully offline-capable, except map tiles.

| Variable | Purpose |
| --- | --- |
| `APP_URL` | Public URL, used in SMS links and payment callbacks |
| `TOLO_DB_PATH` | SQLite file location |
| `CHAPA_SECRET_KEY` | Enables real Chapa checkout (test keys work) |
| `AFROMESSAGE_TOKEN`, `AFROMESSAGE_SENDER_ID`, `AFROMESSAGE_SENDER_NAME` | Sends real SMS through AfroMessage |
| `NEXT_PUBLIC_MAP_TILE_URL`, `NEXT_PUBLIC_MAP_ATTRIBUTION` | Tile provider for production traffic |
| `PLACES_API_URL` | Photon geocoder for place search (defaults to the public komoot instance; self-host it for production) |
| `TOLO_DEMO=1` | Shows demo logins and enables the simulator in production |

---

## Architecture

```
src/
  app/
    (site)/          customer site: landing, /send, /track, /account, /pay (sandbox checkout)
    rider/           rider app
    ops/             ops console
    login/           shared staff/rider sign-in
    actions/         server actions, one file per audience (customer, rider, ops, auth)
    api/             quote, places, rider GPS, Chapa callback/return, dev simulator
    api/v1/          JSON API for the Android app (bearer tokens)
  components/        UI kit, Leaflet maps, per-surface client components
  lib/
    db.ts            SQLite connection, schema, settings
    seed.ts          deterministic demo data
    orders.ts        order lifecycle state machine, events, notifications
    dispatch.ts      candidate ranking and auto-assignment
    pricing.ts       fares, peak hours, ETAs, size → vehicle rules
    payments.ts      Chapa + sandbox providers
    notify.ts        SMS (AfroMessage / outbox)
    analytics.ts     ops metrics
    fleet.ts         riders, vehicles, availability, GPS
    geo.ts           Addis neighbourhoods, distances, service area
    auth.ts          scrypt passwords, cookie sessions, role guards, app tokens
    customers.ts     phone + SMS-code sign-in, saved places, order history
    places.ts        place search and reverse geocoding, limited to Addis
    i18n.ts          English / Amharic strings
mobile/              Expo / React Native app (customers and riders)
```

**Order lifecycle**

```
pending_payment ──paid──▶ placed ──assign──▶ assigned ──accept──▶ en_route_pickup ──▶ picked_up ──code──▶ delivered
       │                    ▲                    │ decline/return       │
       └────────────────────┴──── cancelled ◀────┴──────────────────────┘
```

Every transition is validated server-side, writes an `order_events` row (the audit trail shown to customers and ops) and sends the relevant SMS. Cash orders skip `pending_payment`.

**Dispatch scoring.** Candidates are online riders on the order's vehicle class. Score = estimated minutes to pickup (road distance ≈ straight line × 1.35 for Addis' radial roads, divided by class speed) + 25 per job already carried + 10 if their GPS is older than 15 minutes. Auto-dispatch only takes idle riders inside the radius; dispatchers can override with anyone online.

**Why SQLite.** A single-file database with WAL mode comfortably handles a city launch's order volume, needs no ops work, and makes the project trivial to run. The data access layer is plain SQL in `src/lib`, so moving to PostgreSQL is a contained change when volume calls for it.

**Rendering.** Next.js 16 App Router with Cache Components: every page ships a static shell and streams its live data. Live views poll with `router.refresh()` while the tab is visible, which is cheap and works well on low-bandwidth connections.

---

## Production notes and roadmap

Honest status of what a production launch still needs:

- **Direct telebirr and CBE Birr.** Both require merchant onboarding and signed requests. They are modelled as providers with the same redirect → verify flow and currently run in sandbox mode. Chapa can route to telebirr and CBE Birr in the meantime.
- **Routing.** Distances use a road-factor estimate. Swapping in a routing engine (OSRM self-hosted on Ethiopia's OSM extract, or a commercial API) is a change to `roadDistanceKm`.
- **Real-time transport.** Polling is deliberate for v1. WebSockets/SSE for the dispatch board are the next step at higher volume.
- **Background GPS and push.** The Android app shares GPS while it is open and polls for new jobs. Screen-off tracking (a foreground service) and push notifications for new jobs need FCM credentials and a signed release build.
- **App store release.** The APK is signed with the debug key. Play Store needs an upload key and an EAS or Gradle release config.
- **Business accounts** with invoicing and bulk bookings.
- **Rider payouts and cash reconciliation** reports.
- **PostgreSQL** and a job queue once multiple app instances are needed.

---

## License

MIT
