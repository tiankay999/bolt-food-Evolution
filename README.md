# Bolt Food Evolution

Class project for **DCIT 321 Software Evolution** (University of Ghana). A working food-delivery app that demonstrates six proposed improvements to a real delivery app. Student project, not an official Bolt product.

## Repo layout

```
mobile/     Expo app (React Native, Expo Router, TypeScript)
server/     Express API (TypeScript, MongoDB + Mongoose)
```

## Requirements

- Node.js 20 or newer, and npm
- The **Expo Go** app on your phone (Android or iOS)
- A MongoDB connection string: MongoDB Atlas free tier, or a local MongoDB. The server still starts without one; `/health` then reports `"db": "disconnected"`.

## Run the server

```bash
cd server
npm install
cp .env.example .env     # then edit MONGO_URI and JWT_SECRET (both required)
npm run seed             # wipes the database and loads the demo data
npm run dev
```

The API runs on `http://localhost:4000`. Check it with:

```bash
curl http://localhost:4000/health
# {"status":"ok","uptime":3,"db":"connected"}
```

Other scripts: `npm test` (Jest + Supertest, uses an in-memory MongoDB), `npm run test:coverage`, `npm run typecheck`, `npm run build`, `npm start` (runs the build).

All fee and discount rules live in `server/src/config/pricing.ts`.

### Demo accounts

All use the password `demo1234`. Re-run `npm run seed` any time to reset the demo, but note that it also deletes all orders and complaints.

| Email | Role | Notes |
|---|---|---|
| customer@demo.com | Customer | Peanut allergy, student, 2 saved addresses |
| courier@demo.com | Courier | Kofi, Honda Ace 125 |
| restaurant@demo.com | Restaurant | Golden Wok |
| agent@demo.com | Support agent | |

The seed also creates `courier2@demo.com` to `courier4@demo.com`, plus 6 Accra restaurants with 39 menu items in total.

### API so far

| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET | /health | none | Server and database status |
| POST | /auth/register | none | Create a customer account → `{ token, user }` |
| POST | /auth/login | none | Sign in → `{ token, user }` |
| GET | /me | Bearer token | Current user |
| PATCH | /me | Bearer token | Update `allergies`, `isStudent` and/or `savedAddresses` |
| GET | /restaurants?lat&lng | Bearer token | Restaurants with nearest branch, delivery fee and time |
| GET | /restaurants/:id | Bearer token | Restaurant, branches and menu with allergy warnings |
| GET | /menu-items/:id | Bearer token | One dish with ingredients and allergy warnings |
| POST | /menu-items/:id/price | Bearer token | Live price for a customized dish |
| POST | /orders/quote | Customer | Itemized price breakdown for the cart (nothing saved) |
| POST | /orders | Customer | Place the order; returns the 4-digit delivery PIN once |
| GET | /orders | Customer | The customer's own orders |
| GET | /orders/:id | Customer | Full "Your order" view: courier, live position, lateness, branch change, and which actions are allowed and why |
| POST | /orders/:id/cancel | Customer | Free cancel: only if not picked up and more than 10 min past the promised time (FR-1.3) |
| PATCH | /orders/:id/address | Customer | `{ address }`: only while the courier is more than 1 km away (FR-1.4) |
| POST | /orders/:id/branch-decision | Customer | `{ decision: "accept" \| "cancel" }` within the 3-minute window (FR-1.6) |
| PUT | /orders/:id/live-location | Customer | `{ lat, lng }` or `{ share: false }`: live GPS for the final leg (FR-2.4) |
| GET, POST | /orders/:id/chat/:thread | Order participants | `thread` = `restaurant` (until ready) or `courier` (pick-up to delivery). Agents can read only |
| POST | /orders/:id/verify-pin | Courier on the order | `{ pin }`: delivers the order. Single use; locks after 5 wrong tries (FR-3.2) |
| POST | /orders/:id/proof-photo | Courier on the order | Multipart `photo` (JPEG/PNG/WebP/HEIC, max 8 MB): delivers the order (FR-3.3) |
| GET | /orders/:id/proof-photo | Order participants | The proof photo (never served publicly) |
| POST | /orders/:id/pickup | Courier on the order | Food collected at the restaurant |
| GET | /courier/orders/current | Courier | The courier's assigned order |
| GET | /restaurant/orders | Restaurant | Kitchen queue with customer allergies |
| POST | /orders/:id/accept | Restaurant | Accept and start preparing |
| PATCH | /orders/:id/items/:itemId | Restaurant | `{ checked }`: item checklist |
| POST | /orders/:id/ready | Restaurant | Refused until every item is ticked (FR-3.4) |
| POST | /complaints | Customer | Multipart: `orderId`, `type` (missing_item, wrong_item, late_delivery, cold_food, other), `description`, `wholeOrderMissing?`, up to 3 `photos`. Only within 24 h of delivery (FR-4.1) |
| GET | /complaints, /complaints/:id | Customer (own), agent | Reports with status, photos, the bot/agent conversation and the timeline |
| POST | /complaints/:id/messages | Customer, agent | `{ text }`. The bot replies until the report is escalated |
| PATCH | /complaints/:id/refund-method | Customer | `{ method: "original" \| "credit" }` (original payment method by default) |
| GET | /agent/complaints?status=open\|resolved | Agent | Escalated queue, oldest first |
| POST | /agent/complaints/:id/refund | Agent | `{ amount }` in pesewas, to the customer's chosen method, once per report |
| POST | /agent/complaints/:id/resolve | Agent | `{ note }`: closes the report |
| POST | /demo/orders/:id/make-late | Agent, or customer in demo mode | `{ minutes?, pastGrace? }`: delay the order (real minutes, default 20); `pastGrace` unlocks free cancel |
| POST | /demo/orders/:id/branch-change | Agent, or customer in demo mode | Move the order to another branch; the customer has 3 minutes to answer |
| POST | /demo/orders/:id/assign-courier | Agent, or customer in demo mode | Dispatch a courier now |
| POST | /demo/orders/:id/arrive | Agent, or customer in demo mode | Skip ahead: courier at the door |

Errors always look like `{ "error": { "code": "...", "message": "..." } }`.

**Complaints (FR-4):**
- A rule-based assistant (`server/src/services/chatbot.ts`) answers first.
- After its 3rd reply, the report goes to a support agent.
- A missing order ("I didn't get my order at all", or words like "never arrived") skips the assistant and goes straight to an agent. So does a payment dispute ("charged twice").

**Proof of delivery (FR-3.5):** an order can never be saved as `delivered` unless the PIN was used or a proof photo was uploaded. The Order model enforces this, so no code path can skip it. Photos are stored in `server/uploads/` (or `UPLOAD_DIR`), which git ignores.

### Real time and the simulator

Socket.IO runs on the same port. Connect with `auth: { token }` (the JWT), then emit `order:join` with an order id. You only get rooms for orders you take part in. Events in the room `order:<id>`:

- `order:update` (something changed; re-fetch the order)
- `order:eta` (at least every 60 s)
- `order:courier` (courier position)
- `order:customer-location`
- `chat:message`

Send chat with `chat:send` `{ orderId, thread, text }` (with an ack callback).

A built-in simulator plays the restaurant and the couriers:

1. It accepts and prepares the order.
2. It dispatches the nearest courier so they reach the branch when the food is ready (never more than 5 minutes after).
3. It moves the courier in a straight line to the customer.
4. It stops at the door, because delivery needs the PIN or a photo. Once restaurant staff start an order's checklist, the simulator stops marking that order ready and leaves it to them.

`SIM_SPEED=10` in `.env` runs it ten times faster for a short demo. See `server/.env.example`.

## Run the mobile app

In a second terminal:

```bash
cd mobile
npm install
npx expo start
```

Scan the QR code with Expo Go (Android) or the Camera app (iOS). Your phone and computer must be on the same Wi-Fi. If they can't reach each other, use `npx expo start --tunnel`.

Sign in with one tap using the demo account buttons on the login screen.

**How the app finds the API:** it automatically uses the laptop that runs `expo start`, on port 4000, so a phone on the same Wi-Fi works without setup. The API address is shown at the bottom of the login screen. If you use `--tunnel` or a deployed server, copy `mobile/.env.example` to `mobile/.env` and set `EXPO_PUBLIC_API_URL`, then restart Expo.

If the phone can't connect, check that the server is running and that your laptop's firewall allows port 4000.

Checks: `npm run typecheck` and `npx expo lint`.
