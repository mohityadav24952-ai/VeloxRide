# VeloxRide

[![Tests](https://github.com/mohityadav24952-ai/VeloxRide/actions/workflows/test.yml/badge.svg)](https://github.com/mohityadav24952-ai/VeloxRide/actions/workflows/test.yml)

A real-time ride-hailing web app. Riders see the fare first, book an auto, bike or car, and follow their captain on the map. Captains go online, accept nearby requests and track their earnings.

It runs entirely on free services: no Google Maps key, no paid payment gateway, no credit card details in the code.

![The first page at night: Dehradun's streets lit up under the hills](docs/screenshots/home-night.webp)

**Stack:** React 18, Vite, Tailwind CSS, Leaflet, Node.js, Express, Socket.IO, PostgreSQL (Supabase)

## A look inside

Every picture is the running app, with sample accounts.

| See the fare first | Meet your captain |
|---|---|
| ![Booking screen with fares for auto, bike and car](docs/screenshots/booking-night.webp) | ![Captain on the way, with number plate and start code](docs/screenshots/captain-coming.webp) |
| **Follow the trip live** | **Take rides as a captain** |
| ![Live trip on the map](docs/screenshots/live-trip.webp) | ![A ride request on the captain's screen](docs/screenshots/ride-request.webp) |
| **See where riders are** | **Learn to drive with VeloxRide** |
| ![Busy areas glowing on the captain's map](docs/screenshots/captain-online.webp) | ![The guide for captains with a 3D auto](docs/screenshots/drive-with-us.webp) |

**On a phone:** fares, the captain's arrival, the trip, and the link a family member opens without logging in.

![Four phone screens](docs/screenshots/phone.webp)

<details>
<summary><b>Day mode, Hindi, the 3D showroom and the dashboard</b></summary>
<br>

| Day | Hindi |
|---|---|
| ![First page in day mode](docs/screenshots/home-day.webp) | ![First page in Hindi](docs/screenshots/home-hindi.webp) |
| **Booking by day** | **3D showroom with a fare meter** |
| ![Booking screen in day mode](docs/screenshots/booking-day.webp) | ![3D auto beside a fare meter](docs/screenshots/showroom.webp) |

![Admin dashboard](docs/screenshots/dashboard.webp)

</details>

## Features

**Riders**
- Place search, "use my location", or a tap on the map
- Fare for all three vehicles before booking, with the route drawn on the map
- Live captain tracking and a 6-digit code that starts the trip
- Recent places, a progress line for every trip, and a search timer that shows how far away captains are being asked
- **Shared rides** in an auto or car: two riders going the same way each pay half
- Rides for now, or planned up to 7 days ahead
- Promo codes, chat with the captain, and a live trip link for family (no login needed)
- Pay by UPI QR code, cash, or card (Razorpay, optional)
- Ratings, ride history, **PDF receipts**, profile editing and password reset by email
- Sign in with email or **Google**

**Captains**
- Online/offline switch, sound alert and a queue of nearby requests
- Accept or decline, directions, trip start by code
- Chat with the rider
- **Busy-areas map** of where rides were requested lately
- Earnings for today and in total
- **Step-by-step guide** at `/drive`, with an earnings calculator, and a checklist until the first ride is done

**Admin** (`/admin`)
- Totals and a chart of finished rides, the latest rides, block or unblock a captain, create promo codes

**Everywhere**
- **English and Hindi**, including receipts and notifications
- **Day and night mode**: follows the device until you choose; the city on the first page changes from evening lights to a clear morning
- **Works anywhere in India**: search, routes and fares follow the places you pick and the map opens at your location; only the first page is about Dehradun
- **Installable app** (PWA) with an offline page, and **push notifications** for new requests, a captain on the way and chat
- **3D showroom**: turn the auto, bike and car around with a finger or the mouse; all three are the project's own models

**Demo mode**: if no real captain accepts within a few seconds, a clearly labelled demo captain does the trip, so one person can see the whole flow.

## Run it on your computer

Needs [Node.js](https://nodejs.org) 20.19 or newer. No database to install: without a `DATABASE_URL` the app uses PGlite, a small embedded PostgreSQL that keeps its data in `Backend/.data`.

```bash
git clone https://github.com/mohityadav24952-ai/VeloxRide.git
cd VeloxRide
npm run setup
cp Backend/.env.example Backend/.env
npm run dev
```

Open http://localhost:5180. To try both sides, open the rider in one tab and the captain (`/captain-signup`) in another; one browser can hold both sessions. If the computer has no GPS, tap the map to place the captain near the pickup, and choose the same vehicle type.

| Command | What it does |
|---|---|
| `npm run dev` | API on 3000 and website on 5180, both reload on changes |
| `npm test` | Backend tests against a real server and an in-memory database |
| `npm run lint` | Lints the website and checks that every text has a Hindi translation |
| `npm run build`, then `npm start` | Production build, served from one port |

## Deploy for free (Supabase + Render + Vercel)

1. **Supabase**: create a project, open **Connect**, and copy the **Session pooler** connection string (port 5432). Replace `[YOUR-PASSWORD]` with the database password. If the password has symbols such as `@` or `#`, URL-encode them or choose one with only letters and digits. The direct connection does not work from Render, because it needs IPv6.
2. **Render**: **New > Blueprint**, pick this repository, and paste the string as `DATABASE_URL`. Choose an `ADMIN_PASSWORD` of 10 or more characters. The other values can stay empty. `render.yaml` sets up everything else.
3. **Vercel**: import the repository, set **Root Directory** to `frontend`, and add `VITE_BASE_URL` with the Render address, such as `https://veloxride.onrender.com`.
4. **Back in Render**: set `CLIENT_URL` to the Vercel address. Without it the browser refuses the connection.

The tables are created on the first start. Vercel is optional, because Render also serves the website. It is worth it: while the free Render server sleeps, visitors would see Render's own loading page. From Vercel the site opens at once and shows that the server is starting.

Free plan limits: Render sleeps after 15 minutes without traffic, and the next visit takes about a minute (the app says so, and an icon in the top bar shows if the server is up). Supabase pauses free projects after about a week without activity; resume it from its dashboard.

### Environment variables

| Name | Needed | Purpose |
|---|---|---|
| `DATABASE_URL` | In production | Supabase session pooler string |
| `JWT_SECRET` | In production | Signs logins. Render generates it |
| `DEMO_MODE` | No | `true` turns the demo captain on |
| `ADMIN_PASSWORD` | No | Opens `/admin`. Without it the dashboard is off |
| `BREVO_API_KEY`, `MAIL_FROM` | No | Password-reset emails. `MAIL_FROM` is a sender verified in Brevo. Locally the email is printed in the terminal instead |
| `SITE_URL` | No | Address used in those emails. Empty: the first `CLIENT_URL`, or Render's own address |
| `GOOGLE_CLIENT_ID` | No | Google sign-in for riders. A free OAuth client ID of type *Web application*, with your site, `http://localhost` and `http://localhost:5180` as authorised JavaScript origins. No secret |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` | No | Card payments. Test keys are free |
| `CLIENT_URL` | With Vercel | Address of the website when another host serves it |
| `DB_CA_CERT` | No | Supabase CA certificate, to verify the database's identity as well as encrypt |
| `PHOTON_URL`, `OSRM_URL`, `MAPS_COUNTRY` | No | Use your own map servers or another country |
| `NOMINATIM_URL` | No | Place search for all of India and names of tapped points. `off` stops using it |

Push notifications need no key: the server creates its own pair on the first start and keeps it in the database.

## How a ride works

The full design, with diagrams, is in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

```mermaid
sequenceDiagram
    participant R as Rider
    participant S as Server
    participant C as Captain
    C->>S: Go online, send location every 10 s
    R->>S: Fare, then book
    loop every 4 s, radius 2 to 7 km
        S->>C: new-ride
    end
    C->>S: Accept
    S->>R: ride-confirmed, with the start code
    S->>R: captain-location
    C->>S: Start, with the rider's code
    C->>S: Finish, cash or UPI
    S->>R: ride-ended, then rating
```

A ride goes `pending`, `accepted`, `ongoing`, `completed`, or ends as `cancelled`. If nobody accepts within 90 seconds the server closes it and tells the rider.

### Design decisions

- **The database prevents double booking.** Partial unique indexes allow one active ride per rider and per captain, so two simultaneous requests cannot both succeed.
- **The start code never reaches the captain's app.** It is sent only to the rider, and guessing stops after 8 attempts.
- **Socket.IO rooms per account**, so several tabs or devices stay in sync, and clients re-read their state after every reconnect.
- **Sharing cannot overbook or overcharge.** Joining a shared ride locks the captain's row in a transaction, and each rider's fare is halved from the price they were shown. If the other rider leaves before the start, the fare goes back to that price, never above it.
- **Google sign-in without a secret.** The server checks the token's signature against Google's public keys, its audience and its expiry.
- **3D without the weight.** The vehicles are three.js models, rendered to pictures once (`frontend/tools/vehicles`), so visitors do not download a 3D library. The mountains and clouds are made the same way: `frontend/tools/landscape/mountains.py` grows ridges from noise, lets simulated rain cut valleys, then lights and photographs them. They are not a map of the real range.
- **Same SQL everywhere.** PGlite locally and Supabase in production are both PostgreSQL. Tables live in their own `velox` schema, which Supabase does not expose through its public API.
- **Maps fail softly.** Answers are cached, and if the route server is down the fare comes from an estimate, marked as such.

```
Backend/   routes -> services -> db (schema.sql), socket.js, test/
frontend/  src/pages, src/components, src/hooks, src/utils, src/data (Hindi, city map), tools (3D vehicles, mountains)
.github/   tests on every push
```

## Known limits

- Photon, OSRM and the OpenStreetMap tiles are shared public servers for light use. A busy app needs its own or a paid provider.
- A UPI QR payment goes straight to the captain's bank, so the app cannot confirm it. The captain does.
- Notifications on iPhone work only after adding the site to the home screen.
- No document checks for captains.
- Planned rides start only while the server is awake. If Render was asleep and the ride is more than 15 minutes late, it is cancelled.

## Acknowledgements

 Map data © OpenStreetMap contributors; the glowing Dehradun map on the first page is drawn from the same data (ODbL), fetched once through the Overpass API.

Made by [Mohit Kumar Yadav](https://github.com/mohityadav24952-ai)
