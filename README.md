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
| GET | /orders, /orders/:id | Customer | The customer's own orders |

Errors always look like `{ "error": { "code": "...", "message": "..." } }`.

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
