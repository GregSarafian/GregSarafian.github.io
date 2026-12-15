# Locket moment portal

The page publishes to `https://sarafian.me/moment-portal/` through the repository's existing GitHub Pages deployment from `main`. The React build uses [rounded-drawer](https://github.com/Skywt2003/rounded-drawer) with its default under-toolbar layout: on supported iPhones the sheet extends beneath Safari’s toolbar and follows the screen corners; elsewhere it stays inside the viewport. Other pages and the Units backend are independent.

With Node 24, rebuild the committed static files:

```sh
cd moment-portal-src
npm ci
npm run build
```

Commit both `moment-portal-src/` and the generated `moment-portal/` directory. No build is required on GitHub Pages.

For local development, run `npm run dev` here and visit `/moment-portal/`. To test the production files, serve the repository root with a static server.

The sheet opens on every page load. Continue, Escape, tapping the backdrop, or swiping down dismisses it. Open in Locket and the entire reply bar link to the Locket App Store page. The initial modal traps keyboard focus; dismissal does not focus the reply link. Reduced-motion preferences are handled by rounded-drawer.

The core photo is also the static Open Graph and Twitter preview image, with the title “Karima sent you a Locket!”. Assets are local; the logo and app icon were supplied by the user. The photo’s iOS-style smooth corners come from [Lisse](https://github.com/JaceThings/Lisse). Reactions use native emoji and the avatar is `karima.jpg`. The page background is the photo, blurred and darkened.
