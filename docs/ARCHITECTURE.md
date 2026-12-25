# VeloxRide: Architecture

## 1. Summary

VeloxRide is a ride-booking web application for Dehradun. Riders see the fare for an auto, a bike or a car before booking. Captains (drivers) receive requests live. A trip starts with a 6-digit code and can be followed on a map.

It is built as **one Node.js process** (HTTP API, Socket.IO and a dispatch loop) in front of **one PostgreSQL database**, with a React website. All required services have free plans.

| Goal | How the design meets it |
|---|---|
| Correct when people act at once | Rules live in the database as constraints, locks and conditional updates |
| Free to run | Open map services, web push, free hosting plans |
| Survives restarts | No ride state is kept only in memory |
| Runs on a small laptop | An embedded PostgreSQL, one command to start |
| Easy to understand | A modular monolith with thin routes and one place per rule |

**Not goals:** many servers at once, driver verification, commission or payouts.

## 2. System context

```mermaid
flowchart LR
  R([Rider]) --> V
  C([Captain]) --> V
  F([Family member]) --> V
  AD([Admin]) --> V
  V["<b>VeloxRide</b>"]
  V --> PH["Photon<br/>place search"]
  V --> OS["OSRM<br/>routes"]
  V --> TI["OpenStreetMap<br/>map pictures"]
  V --> PU["Browser push services"]
  V -.-> G["Google login"]
  V -.-> B["Brevo email"]
  V -.-> RZ["Razorpay cards"]
```

*Figure 1. People and outside systems*

Dotted lines are optional. Without their keys, the feature is switched off and the rest works.

## 3. Building blocks

```mermaid
flowchart LR
  R["Rider's browser<br/>React"] & C["Captain's browser<br/>React"] & F["Family<br/>trip link"] --> API
  subgraph S["One Node.js process"]
    API["Express routes<br/>check token and input"] --> SV["Services<br/>the rules of the app"]
    IO["Socket.IO<br/>private rooms"]
    DP["Dispatch loop<br/>every 4 s while needed"] --> SV
    SV --> IO
  end
  R <-. live .-> IO
  C <-. live .-> IO
  SV --> DB[("PostgreSQL<br/>Supabase")]
  SV --> M["Photon and OSRM<br/>places and routes"]
  SV --> P["Push services<br/>notifications"]
  SV -. optional .-> X["Razorpay, Brevo, Google keys"]
```

*Figure 2. Inside the server*

| Part | Files | Responsibility |
|---|---|---|
| Entry | `Backend/server.js`, `app.js` | Check settings, connect, start, stop cleanly; middleware order |
| Routes | `Backend/routes/` | Login check, input rules, HTTP status |
| Accounts | `account.service.js`, `google.service.js`, `admin.service.js` | Sign-up, tokens, resets, admin |
| Rides | `ride.service.js` | Fares and every change of a ride's status |
| Dispatch | `dispatch.service.js` | Offers, search radius, planned rides |
| Sharing | `pool.service.js` | Two riders in one trip |
| Outside services | `maps`, `payment`, `push`, `mail` services | One file for each provider |
| Live | `socket.js` | Rooms, captain positions, `sendTo` |
| Data | `Backend/db/` | Schema, and one interface over PostgreSQL and PGlite |
| Website | `frontend/src/pages`, `components`, `hooks`, `utils` | Screens, map, socket, language, offline start |

**Dependency rule.** Routes call services, services call the database. Nothing below a route knows about HTTP requests. Every event to a person goes through `sendTo` (`socket.js:13`), which writes to the socket room and sends a push notification.

### The website

| Topic | Approach |
|---|---|
| State | The ride from the server decides the screen; hooks only, no store |
| Live | `useSocket` opens one connection for each page and reloads the state after each reconnect |
| Access | `RequireRole` loads the account; only a 401 logs out |
| Size | Six pages load on demand; 3D models are images made beforehand |
| Language | English text is the key; a lint step finds missing Hindi |
| Offline | The service worker keeps the page and its files, never API answers |

## 4. How it behaves

### 4.1 A ride from start to end

```mermaid
sequenceDiagram
  participant R as Rider
  participant A as API
  participant D as PostgreSQL
  participant C as Captain
  R->>A: POST /rides/fare
  A-->>R: three fares, distance, route
  R->>A: POST /rides
  A->>D: insert ride (pending)
  A-->>R: 201, "finding your captain"
  loop every 4 s, up to 90 s
    A->>D: free captains in 2, 4, 7 km?
    A-->>C: new-ride (socket and push)
  end
  C->>A: POST /rides/:id/accept
  A->>D: UPDATE where status = pending
  A-->>R: ride-confirmed: plate and code
  R->>C: reads the code aloud
  C->>A: POST /rides/:id/start with the code
  A-->>R: ride-started
  loop each GPS fix
    C->>A: update-location (socket)
    A-->>R: captain-location (socket)
  end
  C->>A: POST /rides/:id/end
  A-->>R: ride-ended
  R->>A: POST /rides/:id/rate
```

*Figure 3. A full ride*

```mermaid
stateDiagram-v2
  [*] --> scheduled: planned for later
  [*] --> pending: book now
  scheduled --> pending: 5 minutes before
  scheduled --> cancelled: rider cancels, or over 15 min late
  pending --> accepted: a captain accepts
  pending --> cancelled: rider cancels, or nobody in 90 s
  accepted --> ongoing: correct 6-digit code
  accepted --> cancelled: rider or captain cancels
  ongoing --> completed: captain finishes
  completed --> [*]
  cancelled --> [*]
```

*Figure 4. Statuses of a ride*

### 4.2 Finding a captain

```mermaid
flowchart TD
  T([Every 4 seconds]) --> Q{Any pending<br/>rides?}
  Q -- no --> S([Stop the timer])
  Q -- yes --> P{Shared trip<br/>to join?}
  P -- yes --> J[Join it at<br/>half fare]
  P -- no --> W{Waited over<br/>90 s?}
  W -- yes --> G[Cancel and<br/>tell the rider]
  W -- no --> E{Earlier partner<br/>also searching?}
  E -- yes --> H[Wait for<br/>the partner]
  E -- no --> O[Offer to new<br/>captains in range]
  O -- "demo mode, after 8 s" --> DC[Demo captain<br/>takes it]
```

*Figure 5. One tick of the dispatch loop*

The loop reads pending rides from the database every 4 seconds and stops when there are none. The radius is 2 km, then 4 km after 15 seconds, then 7 km after 40 seconds. A search ends after 90 seconds. Offers are stored, so a captain who opens the app late still sees them.

### 4.3 Two people at the same moment

```mermaid
sequenceDiagram
  participant A as Captain A
  participant S as Server
  participant D as PostgreSQL
  participant B as Captain B
  par same moment
    A->>S: accept ride 7
  and
    B->>S: accept ride 7
  end
  S->>D: A: UPDATE ... WHERE id = 7 AND status = 'pending'
  S->>D: B: UPDATE ... WHERE id = 7 AND status = 'pending'
  D-->>S: A: 1 row changed
  Note over D: B waits for the row lock,<br/>then checks the status again
  D-->>S: B: 0 rows
  S-->>A: 200, the ride is yours
  S-->>B: 409, no longer available
```

*Figure 6. Two captains accept one ride*

| Race | Protection |
|---|---|
| Two captains accept one ride | Conditional update on `status = 'pending'` |
| One captain accepts two rides | Lock on the captain's row and a unique index on (captain, seat) |
| A rider books twice | Unique index on the rider's active rides |
| A promo code's last use, taken twice | Locks on the rider's row and the code's row |
| Many guesses of the code in parallel | The counter goes up before the comparison |
| Joining a trip that is being cancelled | Both lock the same captain first |

### 4.4 Login

```mermaid
sequenceDiagram
  participant B as Browser
  participant S as Server
  participant D as Database
  B->>S: email and password
  S->>D: find account
  S->>S: bcrypt compare
  S-->>B: JWT, valid 24 h, with a unique id (jti)
  B->>S: request with the token
  S->>S: check signature, expiry, role
  S->>D: jti revoked? account blocked? password changed since?
  S-->>B: data
  B->>S: logout
  S->>D: save jti as revoked
  S->>S: close this account's sockets
```

*Figure 7. Login, a request, and logout*

## 5. Data

```mermaid
erDiagram
  users ||--o{ rides : books
  captains |o--o{ rides : drives
  promos |o--o{ rides : discounts
  rides ||--o{ ride_offers : "is offered in"
  captains ||--o{ ride_offers : receives
  rides ||--o{ messages : has
  users {
    uuid id PK
    text email UK
    text password "bcrypt hash"
    text google_sub UK
  }
  captains {
    uuid id PK
    text email UK
    text vehicle_type
    text status "active or inactive"
    bool connected
    float lat
    float lng
    timestamptz located_at
  }
  rides {
    uuid id PK
    uuid user_id FK
    uuid captain_id FK
    text status
    int fare
    int discount
    text otp
    int otp_attempts
    uuid pool_id
    int seat
    text share_token UK
  }
  ride_offers {
    uuid ride_id PK
    uuid captain_id PK
    bool declined
  }
  messages {
    uuid id PK
    uuid ride_id FK
    text sender
    text body
  }
  promos {
    text code PK
    text kind
    int value
    int usage_limit
  }
```

*Figure 8. Main tables*

- Schema `velox`, ten tables, Row Level Security on without policies: only the server's own connection reads them.
- Money is whole rupees. `fare` is what the rider pays, `discount` is what the platform covers.
- `rides` keeps the route as JSON, because it is always read whole.
- `schema.sql` runs at each start and is safe to repeat. Real migrations are the next step.

| Table | Purpose |
|---|---|
| `users`, `captains` | Accounts; captains also hold vehicle, position and rating totals |
| `rides`, `ride_offers`, `messages` | The trip, who was asked, the chat |
| `promos` | Discount codes and limits |
| `password_resets`, `revoked_tokens` | Hashed reset tokens, logged-out sessions |
| `push_subscriptions`, `settings` | Devices, and the notification keys |

## 6. Interfaces

**Place names.** While someone types, the server asks Photon. Photon refuses many cloud hosts, so the server then searches its own list (`Backend/data/places.json`, from OpenStreetMap). "Search all of India" and the name of a tapped point use Nominatim, once for each press and at most once a second for the whole app, as its rules ask. A service that says no is left alone for an hour.

**HTTP.** JSON with a Bearer token. Errors have a readable `message`.

| Group | Paths |
|---|---|
| Accounts | `/users/*`, `/captains/*`: register, login, profile, password, reset, logout; captains also status and stats |
| Rides | `/rides/fare`, `/rides`, `/rides/:id/` cancel, share, rate, accept, decline, start, end, captain-cancel, messages |
| Maps | `/maps/search`, `/maps/search-all`, `/maps/reverse` |
| Payments | `/payments/create-order`, `/payments/verify` |
| Notifications | `/push/key`, `/push/subscribe`, `/push/unsubscribe` |
| Public | `/track/:token`, `/health`, `/config` |
| Admin | `/admin-api/*` |

**Socket events**

| To the server | To the captain | To the rider | To both |
|---|---|---|---|
| `update-location` | `new-ride`, `offer-withdrawn`, `ride-joined` | `ride-confirmed`, `ride-started`, `ride-ended`, `captain-location`, `no-captains`, `ride-activated`, `scheduled-changed` | `ride-cancelled`, `ride-updated`, `message` |

## 7. Security

| Area | Measure |
|---|---|
| Passwords | bcrypt, cost 10 |
| Sessions | JWT for 24 hours with an id; revoke list; a new password ends older sessions |
| Access | Role in the token; every query limited to the owner; 404 for other people's rides |
| Input | Checked on each route, parameters in SQL, constraints in the database |
| Guessing | Limits for each address; 8 tries for the ride code |
| Browser | Content Security Policy and security headers from the Express server |
| Outgoing calls | Fixed hosts, time limits, a list of allowed push hosts |
| Payments | The amount comes from the database; the signature is checked |
| Privacy | The public trip link has a first name only; busy areas hide single bookings |

**Known gaps:** emails are not verified at sign-up. The website on Vercel does not send the security headers yet. The database certificate is verified only when `DB_CA_CERT` is set. There is no log of admin actions.

## 8. Failure behaviour

```mermaid
flowchart LR
  F([Something fails]) --> A[Route service down] --> A1[Estimate from straight line,<br/>marked as estimated]
  F --> B[Photon refuses us] --> B1[Own list of 2,800 places<br/>around Dehradun]
  F --> C[Socket drops] --> C1[Reconnects, then asks the API<br/>for the current state]
  F --> D[Server restarts] --> D1[Rides are in the database.<br/>Dispatch starts again]
  F --> E[Server asleep] --> E1[Waiting screen, retry every 3 s,<br/>nobody is logged out]
  F --> G[Razorpay down] --> G1[Cash and UPI still work]
  F --> H[Push fails] --> H1[Logged. The ride goes on]
```

*Figure 9. What happens when something breaks*

## 9. Deployment

```mermaid
flowchart LR
  U([Visitor]) --> V["Vercel<br/>website files"]
  U --> R["Render, Singapore<br/>Node: API, sockets, dispatch"]
  R --> S[("Supabase, Singapore<br/>PostgreSQL")]
  G([GitHub main]) -. deploys .-> V
  G -. deploys .-> R
  R --> O[Photon, OSRM, push]
```

*Figure 10. Where everything runs*

| Setting | Where | Needed |
|---|---|---|
| `DATABASE_URL` | Render | Yes |
| `JWT_SECRET` | Render, created automatically | Yes |
| `ADMIN_PASSWORD` | Render | For the dashboard |
| `CLIENT_URL` | Render: address of the website | With Vercel |
| `VITE_BASE_URL` | Vercel: address of the server | With Vercel |
| `GOOGLE_CLIENT_ID` | Render | Optional |
| `BREVO_API_KEY`, `MAIL_FROM` | Render | For reset emails |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` | Render | Optional |
| `DEMO_MODE` | Render | `true` shows a demo captain |

The site is live at <https://velox-ride.vercel.app>, with the server at `https://veloxride.onrender.com`.

```mermaid
flowchart LR
  P([git push]) --> W[Website job] & B[Backend job]
  W --> W1[lint] --> W2[every text has Hindi] --> W3[build] --> W4[security audit]
  B --> B1[tests on PGlite] --> B2[tests on PostgreSQL 17] --> B3[security audit]
```

*Figure 11. Checks on every push*

## 10. Decisions

| Decision | Reason | Cost | Look again when |
|---|---|---|---|
| Modular monolith | One deploy, one transaction | Everything scales together | One part needs very different resources |
| PostgreSQL | Relations, constraints, transactions | A fixed schema | Not expected |
| Socket.IO | Rooms and reconnect | One process unless Redis is added | A second server is needed |
| Loop over the database | Survives restarts | Up to 4 s of delay | Many cities or many pending rides |
| Offer to all near captains | Fast pickup | Some lose the offer | Many captains in one area |
| JWT with a revoke list | A real logout | One lookup per request | Traffic is high: cache it |
| Free map services | No cost, no card | No guarantee, no live traffic | Real customers |
| PGlite for local work | No installation | One connection | Not expected |

## 11. Limits and the path to more users

| Step | Trigger | Change |
|---|---|---|
| 1 | Before real users | Migrations, verified emails, payment webhook, browser tests, headers on Vercel |
| 2 | The free server is too slow or sleeps | A paid instance; send fewer GPS updates |
| 3 | A second server is needed | Redis adapter for sockets, shared rate limits, one dispatch leader |
| 4 | Thousands of captains | PostGIS or cells for search, live positions in Redis |
| 5 | Several cities | A location service of its own, a queue for dispatch |

No load test has been done, so the order comes from reading the code, not from measurements.
