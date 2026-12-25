# Busline on Vercel

The web client uses `https://busline-colombo.vercel.app/api/transit`. The production project is `busline-colombo`. It is deployed separately from GitHub, Expo and Netlify. The default local build still uses the Socket.IO server.

## Rebuild from the repository root

Use Node 24 or newer. In PowerShell run the following commands in a fresh shell.

```powershell
npm.cmd ci --prefix mobile
npm.cmd ci --prefix cloud
node cloud/prepare.cjs
npm.cmd test --prefix cloud
npm.cmd test --prefix mobile
Set-Location mobile
$env:EXPO_PUBLIC_TRANSPORT = 'vercel'
$env:EXPO_NO_DOTENV = '1'
Remove-Item Env:EXPO_PUBLIC_SERVER_URL -ErrorAction SilentlyContinue
.\node_modules\.bin\expo.cmd export --platform web --output-dir ../cloud/public
node ../cloud/prepare-fonts.cjs
```

Deploy from the `cloud` directory only. Link the existing Vercel project, select the Other preset, use `npm ci --ignore-scripts`, leave the build command empty and set the output directory to `public`. The deployment includes `api/`, `lib/`, `generated/`, the package files, `vercel.json`, and the exported HTML, scripts, fonts, map and favicon in `public/`. Include `public/fonts/` so the asset rewrite can serve Expo fonts even when the uploader ignores dependencies. Exclude the Netlify files `_headers` and `_redirects`. Never upload the repository root, local database, credential files or development environment.

The Vercel web build derives the server origin from the browser. For a separate native build set `EXPO_PUBLIC_TRANSPORT=vercel` and `EXPO_PUBLIC_SERVER_URL=https://busline-colombo.vercel.app` at build time. Retain the existing native map configuration.

## Operations

- Keep `BUSLINE_ADMIN_HASH` in the production environment only. The administrator ID is `dispatcher`. To rotate the password, generate a new random password locally, use `hashPassword` from `lib/service.js` to derive the replacement value, update the sensitive environment variable and redeploy. Existing admin sessions expire after 30 minutes.
- A private Vercel Blob store supplies `BLOB_READ_WRITE_TOKEN`. Route edits, password hashes and hashed session IDs share a versioned object. The initial 24 directions are seeded on first write. A later deploy preserves the saved catalog. Make further changes in the admin panel. Add online drivers there and give each driver their individual password privately.
- Active bus coordinates are public to passengers. Only the most recent fix goes into regional Runtime Cache. A fix expires after 45 seconds or on cache eviction. No GPS history is written to Blob. The web client polls roughly every four seconds, and sharing requires the driver to keep the page active. Driver sessions expire after 12 hours.
- This setup targets a small pilot. Monitor Vercel usage, including Blob reads and function invocations. Concurrent edits can require a retry. Before scaling, move session coordination and rate limiting to transactional storage. Keep location updates and readers in the same region.
- If writes keep reporting a conflict after an interrupted function, pause writes and check the current revision in private `busline/state.json` (zero if absent). Once no function is running, remove only an abandoned `busline/write-<revision>.json` claim for that revision, then resume writes. Preserve the state file.
