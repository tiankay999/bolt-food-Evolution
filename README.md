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
cp .env.example .env     # then edit MONGO_URI and JWT_SECRET
npm run dev
```

The API runs on `http://localhost:4000`. Check it with:

```bash
curl http://localhost:4000/health
# {"status":"ok","uptime":3,"db":"connected"}
```

Other scripts: `npm run typecheck`, `npm run build`, `npm start` (runs the build).

## Run the mobile app

In a second terminal:

```bash
cd mobile
npm install
npx expo start
```

Scan the QR code with Expo Go (Android) or the Camera app (iOS). Your phone and computer must be on the same Wi-Fi. If they can't reach each other, use `npx expo start --tunnel`.

Typecheck with `npm run typecheck`.

> When the app starts calling the API, a phone can't use `localhost`. It needs your computer's LAN IP, e.g. `http://192.168.1.20:4000`. That is set up in a later phase.
