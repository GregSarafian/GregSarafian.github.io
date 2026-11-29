# Units: Cloudflare backend

The frontend is served by GitHub Pages at `https://sarafian.me/units/`. The API runs in Cloudflare Workers, with listings, global guest settings, and hashed login sessions stored in D1. No listing data is committed to Git. `units/config.js` points to the deployed API. The rest of the personal site is unchanged.

## Access

Sign-in offers Greg, Annie, and John, sharing the same listings, likes, notes, and guest settings. Each has a separate code stored in the Cloudflare `ACCESS_CODES` secret (a JSON object keyed by those exact names). Use codes of at least 8 characters; generated codes use 12 random characters.

To set or replace codes, prepare a private JSON file with all three names and codes, then run `npx wrangler secret put ACCESS_CODES < /path/to/private-codes.json`. Never commit this file. Apply D1 migrations before deploying. Sessions now store the signed-in name; sessions created under the old shared password are no longer accepted.

Open `/units/` and choose **Sign in**. Pick your name and enter your code. Login tokens are kept in sessionStorage and expire after 30 days; closing the tab may require signing in again. Sign out revokes the current session. Code changes do not revoke existing sessions; to revoke every session, run:

```sh
npx wrangler d1 execute sarafian-units --remote --command 'DELETE FROM sessions'
```

The public UI contains no personal data. All data endpoints require authentication. `robots.txt` and the page's noindex meta tag discourage indexing; they do not provide access control.

## Deploy changes

Requires Node 24+ and your Cloudflare account:

```sh
npm ci
npx wrangler login
npm test
npm run db:remote
npm run deploy
```

Commit and push frontend changes to `main` to deploy through the existing GitHub Pages branch build. `wrangler.jsonc` records the D1 binding. Never commit `.dev.vars`, passwords, or tokens. The deployed `ALLOWED_ORIGIN` is `https://sarafian.me`.

## Local development

Create an ignored `.dev.vars` file:

```dotenv
ACCESS_CODES='{"Greg":"local-greg-code","Annie":"local-annie-code","John":"local-john-code"}' 
ALLOWED_ORIGIN="http://127.0.0.1:3000,http://localhost:3000"
```

Run these commands (the last two in separate terminals):

```sh
npm run db:local
npm run dev
node server/preview.mjs
```

Visit `http://127.0.0.1:3000/units/`. Local D1 data is separate from production. `npm test` covers validation, metadata extraction, redirect restrictions, login, CORS, CRUD, guest persistence, and rate limiting.

## Import and maps

Auto-fill reads public JSON-LD and title metadata from supported rental domains, including furnishedfinder.com. Furnished Finder also has a scoped fallback for its visible monthly rent, bedroom/bathroom counts, square footage, and city labels. It never bypasses bot protection or login screens. Imported fields always remain editable and require review. Unsupported websites can still be saved as links with manual fields. Square footage is imported only when the metadata identifies square-foot units. Import requests are capped in size and time; redirects must remain on supported HTTPS domains.

Address lookup uses OpenStreetMap's Nominatim service on an explicit button click, with throttling. It sends the entered street address and city to that service. If no result is available, enter latitude and longitude manually. Only units with coordinates appear on the map; the interface reports missing map locations. Map tiles use OpenStreetMap and the pinned Leaflet 1.9.4 library is loaded from unpkg.

Rent share is `monthly rent / guests`. It excludes utilities, fees, deposits, and unequal room allocations. Guest count includes you, defaults to 1, and cannot be less than 1. It is global in D1; appearance preference is per browser. The legacy D1 `roommates` column stores `guests - 1`, preserving existing rent splits and compatibility with already-open older tabs. City/neighborhood grouping applies in card and list views; sorting orders groups by their first matching item and sorts items within each group.

## Backup

Export D1 to a private location outside this public repository:

```sh
npx wrangler d1 export sarafian-units --remote --output /private/tmp/units-backup.sql
```

Treat backups as private: they include listing notes and hashed session records. Cloudflare D1 also offers Time Travel recovery according to your account's retention limits.

## Apple Maps setup

The prepared MapKit JS 6 integration uses Apple Maps for the main map, photo insets, address lookup, and outbound map links. Before publishing the frontend:

1. In Apple Developer → Services → Maps → Tokens, create a **MapKit JS** token restricted to **sarafian.me**. Add localhost only if you need local authenticated map testing.
2. In this repository run `npx wrangler secret put APPLE_MAPS_TOKEN` and enter that token.
3. Deploy the Worker with `npm run deploy`, then publish the frontend and verify map rendering and address lookup on sarafian.me.

The token is supplied to authenticated users through `/api/maps-token`; MapKit JS tokens are browser-visible by design, so restrict the domain. No Apple signing private key is stored in this repository. Keep Apple's logo and attribution visible on every map. The old `/api/geocode` endpoint is retained for already-open pre-migration tabs; the new frontend calls Apple's geocoder directly.
