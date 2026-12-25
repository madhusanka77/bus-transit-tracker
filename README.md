# Busline

The [live Vercel site](https://busline-colombo.vercel.app) and [admin panel](https://busline-colombo.vercel.app/admin) use the same HTTPS origin. See [cloud deployment](cloud/README.md) for the production build, backend and operator notes.

See [DEPLOYMENT.md](DEPLOYMENT.md) for the existing Netlify and Expo projects, release settings and migration from the Route 177 prototype.

An Expo app and Socket.IO server. Tap the route number to select a trip. Drivers must stop sharing before switching. Each direction supports a separate simultaneous live bus. Authorized drivers can select any available route. Demo mode runs locally at a simulated 32 km/h and never sends simulated locations to the server.

## Manage routes

Sign in to the admin panel and choose **Routes → Add route**. Enter a number, then select 2–40 stops in travel order. Search existing stops by name or select **New stop with GPS coordinates** to add a stop in the Colombo map area. Use decimal latitude and longitude. Select **Add stop** before saving. Each direction gets a unique bus ID.

**Include return trip** creates both directions together. Turn it off to add just one direction. When a stop pair matches an existing built-in road segment, the app reuses that segment. For other pairs it draws a straight line, so add intermediate stops near bends to improve distance and ETA estimates.

**Remove** requires confirmation and immediately ends any live trip on that direction. The other direction remains available. The catalog is stored in the server's SQLite database and sent to connected clients on connection and after every change. A fresh offline launch can only show the bundled demo routes below until it connects.

## Initial routes

| Route | Bus | Direction | Main stops |
|---|---|---|---|
| 177 | BUS-01 | Kaduwela → Kollupitiya | 6 |
| 177 | BUS-06 | Kollupitiya → Kaduwela | 6 |
| 138 | BUS-02 | Homagama → Pettah | 11 |
| 138 | BUS-04 | Pettah → Homagama | 11 |
| 100 | BUS-03 | Moratuwa → Pettah | 9 |
| 100 | BUS-05 | Pettah → Moratuwa | 9 |
| 120 | BUS-07 | Piliyandala → Pettah | 8 |
| 120 | BUS-08 | Pettah → Piliyandala | 8 |
| 154 | BUS-09 | Angulana → Kiribathgoda | 12 |
| 154 | BUS-10 | Kiribathgoda → Angulana | 12 |
| 170 | BUS-11 | Athurugiriya → Pettah | 8 |
| 170 | BUS-12 | Pettah → Athurugiriya | 8 |
| 190 | BUS-13 | Meegoda → Pettah | 10 |
| 190 | BUS-14 | Pettah → Meegoda | 10 |
| [135](https://routemaster.lk/bus/135/) | BUS-15 | Kohuwala → Kelaniya | 8 |
| 135 | BUS-16 | Kelaniya → Kohuwala | 8 |
| [155](https://routemaster.lk/bus/155/) | BUS-17 | Mattakkuliya → Soysapura | 11 |
| 155 | BUS-18 | Soysapura → Mattakkuliya | 11 |
| [163](https://routemaster.lk/bus/163/) | BUS-19 | Dehiwala → Battaramulla | 7 |
| 163 | BUS-20 | Battaramulla → Dehiwala | 7 |
| [176](https://routemaster.lk/bus/176/) | BUS-21 | Kotahena → Dehiwala | 8 |
| 176 | BUS-22 | Dehiwala → Kotahena | 8 |
| [178](https://routemaster.lk/bus/178/) | BUS-23 | Narahenpita → Mattakkuliya | 6 |
| 178 | BUS-24 | Mattakkuliya → Narahenpita | 6 |

Select the direction by its origin and destination. Each direction has its own live feed, distance and ETA. Return trips use separate estimated road paths in `<number>-return.json`. Existing installations preserve custom IDs and may assign different IDs to new services. See the Routes tab for current assignments.

## Run on a computer

Use Node.js 24 with npm. From the project root, run the following in PowerShell.

```powershell
npm ci --prefix backend
npm ci --prefix mobile
npm run build --prefix mobile
npm start --prefix backend
```

Open [Busline](http://127.0.0.1:5000). The server serves the web export in `mobile/dist`. After frontend changes, rebuild or use `npm run web --prefix mobile` in a second terminal for hot reload. The default Expo web ports 8081 and 8082 connect to the same host on port 5000.

## Network and secrets

Local development binds to 127.0.0.1. For other devices or production, copy `backend/.env.example` to `backend/.env`. Set `NODE_ENV=production`, the listening `HOST`, and the paths to a trusted certificate chain and private key using `TLS_CERT_FILE` and `TLS_KEY_FILE`. Keep both files outside the checkout. Set `ALLOWED_ORIGINS` to the exact comma-separated HTTPS site origins including nonstandard ports, without paths, wildcards or trailing slashes. Restart the backend. Production and non-loopback listeners require TLS. The HTTPS server handles WebSocket upgrades over WSS.

For native releases and physical phones set `EXPO_PUBLIC_SERVER_URL` in `mobile/.env.local` to the public HTTPS origin before building. Expo bundles public variables into the app. Never put secrets in them. Web builds normally use the origin serving the app. Browser origin checks apply to polling and WebSockets. Native clients can omit Origin. Server-side authentication and role checks protect all publishing and management actions.

Keep `backend/drivers.sqlite` private and backed up separately. It holds account hashes and the route catalog. A fresh clone starts with the bundled routes and no accounts. Provision an admin locally as described below. Never commit generated passwords, environment files, certificates, database exports or GPS logs.

## Authorize drivers

### Admin panel

Create your own administrator once, from the project root on the server. The generated password appears in your terminal once. Store it privately.

```powershell
node backend/drivers.js add-admin dispatcher
```

Open [Admin panel](http://localhost:5000/admin) or choose **Driver → Admin panel** in the app. Sign in with the admin ID and generated password. Admin sessions last 30 minutes and end on disconnect. Use HTTPS outside localhost.

- Enter a driver ID and select **Add driver**. Save the one-time password before selecting **Done**. If lost, remove and recreate the driver.
- Select **Remove** beside a driver and confirm. The driver loses access and any active trip ends immediately.
- Refresh to see changes from other administrators. The list contains IDs only.
- To disable the administrator, run `node backend/drivers.js revoke-admin dispatcher`. Admin credentials cannot publish GPS. Driver credentials cannot manage accounts.

### Command line alternative

Use Node.js 24. From the project root, the server operator can provision an individual driver ID. There are no default accounts or public sign-ups.

```powershell
node backend/drivers.js add driver01
```

The terminal displays a generated password once. Give it privately to the assigned driver. Use a different ID for each driver. To disable access, run `node backend/drivers.js revoke driver01`. Revoke and add again to replace a lost password. The server checks access on every GPS update and clears revoked sessions within two seconds. Keep the SQLite file in `backend` private.

Login lasts up to 12 hours on one connection. Switching to Passenger, signing out or losing the socket ends the session. Stop sharing ends the trip while keeping the driver signed in.

## Try live tracking

1. Start the backend. For mobile development run `npm start --prefix mobile` and open the project with an Expo SDK 57 compatible client.
2. Configure HTTPS as described above for physical devices. The local Android emulator uses 10.0.2.2 and the iOS simulator uses localhost on port 5000 during development. Configure a restricted Maps SDK key before a standalone Android release.
3. Open Passenger on a second device or browser. In Driver, sign in with the assigned ID and password, tap **Start sharing location** and allow foreground location. Keep the app open. Browser GPS requires localhost or HTTPS.
4. Live GPS replaces the demo. Stop sharing or switch back to Passenger to end the live feed. If no fresh GPS fix arrives for 45 seconds, the feed expires. After a disconnect, restart sharing manually. Passenger mode offers a demo again after the live trip ends.

## Scope and data

- All passengers can receive live GPS. Only authorized drivers can publish. The development server uses HTTP. Use localhost for testing and configure HTTPS with secure WebSockets before sending real credentials or locations over a network.
- Only the latest fix for each active bus is held in memory. Stops, disconnects and expiry clear it. No new location history is written. Older installations may have a local `backend/location_history.json`. Review and retire legacy data separately under your retention policy.
- Distance is measured along an estimated road path from OSRM through the selected main junctions. ETA uses current speed without traffic or dwell time. GPS more than 750 m from the path hides route estimates. The web map covers the Colombo area only. Native maps support a wider area.
- The web basemap uses [OpenFreeMap](https://openfreemap.org/) and [© OpenMapTiles](https://openmaptiles.org/). Map and route data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) under ODbL. The route geometry in `mobile/src/*.json` uses [OSRM](https://project-osrm.org/) estimates between selected main stops. Stop references include RouteMaster [120](https://routemaster.lk/bus/120/), [154](https://routemaster.lk/bus/154/), [170](https://routemaster.lk/bus/170/) and [190](https://routemaster.lk/bus/190/).

## Verify

```powershell
npm test --prefix mobile
```

Tests use both projects' dependencies. They cover trip progress, ETA, invalid input, late joins, competing drivers, expiry, origin filtering and TLS settings. Integration tests use ephemeral local ports and temporary databases.

Run `npm audit --prefix backend` and `npm audit --prefix mobile` after dependency changes. The mobile manifest pins patched transitive versions for Expo fingerprinting, ngrok and SVG CSS selection. Recheck these overrides when updating Expo and rerun the tests and platform exports.
