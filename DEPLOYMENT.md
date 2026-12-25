# Busline deployment

## Existing projects

- Source: https://github.com/madhusanka77/bus-transit-tracker
- Netlify: https://app.netlify.com/projects/route177-bus-tracker
- Website: https://route177-bus-tracker.netlify.app
- Expo: https://expo.dev/accounts/prathums-team/projects/bus-transit-tracker
- Android package and iOS bundle ID: `com.transittracker.app`

## Transition from the Route 177 prototype

The original snapshot is retained in Git at `2281c6a`. The old Netlify Functions API used unauthenticated writes and public history. Busline now uses the Node Socket.IO backend for authentication, live GPS and route management. There is no data migration from Netlify Blobs. The old APK uses the old REST API and must be replaced when you switch the site. Review existing deployments and stored location history separately. Pushing source does not erase historical data.

## Deploy the backend first

1. Follow the [network and secrets instructions](README.md#network-and-secrets) with Node 24. Include the website's exact origin in `ALLOWED_ORIGINS`, for example `https://route177-bus-tracker.netlify.app`. Use a persistent disk for the SQLite database and a single backend instance.
2. Build the web export from the repository root with `npm ci --prefix mobile` and `npm run build:web --prefix mobile`. For Docker, run `docker build -f backend/Dockerfile -t busline .` from that same directory. Mount a writable persistent volume at `/data`. Mount certificates read-only and pass TLS paths and allowed origins at runtime. The container listens on port 5000. Keep keys and accounts out of the image.
3. Provision an admin on the server using the CLI in the README. In Docker, run `node drivers.js add-admin dispatcher` inside the container. The CLI and server must use the same database directory.
4. Check the backend's `/health` endpoint and verify that the deployed site can open a secure Socket.IO connection. The Node backend can serve the website directly without Netlify.

## Netlify frontend

The base is `mobile`, the output is `dist`, and Expo copies the admin rewrite and security headers from `public`. Configure `EXPO_PUBLIC_SERVER_URL` in Netlify as the separate backend HTTPS origin without a path or trailing slash. The previous Netlify website URL is not a Socket.IO backend.

The Git build ignore rule skips builds when the URL is unset. The release check also rejects an absent or malformed URL and the former REST host. Once configured, trigger a fresh deploy and check the route picker, admin login and live trip on two devices. A skipped build leaves any previous deployment in place.

## Android releases

Keep the existing Expo project and signing key. Use the EAS dashboard with directory `mobile` and profile `preview` for an APK or `production` for an AAB. Configure `EXPO_PUBLIC_SERVER_URL` and an Android Maps SDK key in `ANDROID_MAPS_API_KEY` for that environment. Restrict the key to the app package and signing certificate. The native map now uses react-native-maps. Never commit the keystore or credentials. Confirm that versionCode exceeds the last distributed build before publishing.

From `mobile`, the CLI alternative is `npm ci`, `npx eas-cli@latest login`, then `npm run build:apk`. The driver must keep the app open. Test both directions, stop sharing, and verify the 45-second GPS expiry.
