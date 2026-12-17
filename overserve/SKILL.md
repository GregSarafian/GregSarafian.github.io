---
name: overserve
description: Use OverServe to extend backgrounds, carousels, marquees, maps, menus and sheets behind Safari’s side toolbar on iPhone Duo. Use for a blank strip beside the controls, clipped rows or overlays, loading screens that leave a stripe, or sideways jitter on the cover display.
license: MIT
---

# OverServe

**Only launch or use a simulator if the user explicitly requests simulator testing.** A request to implement, test or verify a layout on iPhone Duo alone is not permission to start a simulator. Use available browser checks and project tests by default. Proceed without Xcode or a physical device and report any visual behavior you could not verify.

On iPhone Duo's outer display, Safari puts the clock and its controls in a strip down one side. The page is laid out beside that strip, not under it, so full-width backgrounds stop short and leave a hard edge.

Safari does draw page content in the strip, but only content that overflows the page in a particular way. Normal tools don't help: in testing, `env(safe-area-inset-right)` was `0px`, `100vw` was the narrow width, and `viewport-fit=cover` made no difference to the strip.

| Outer display | Physical screen | Page width | Strip |
| --- | --- | --- | --- |
| Portrait | 466 x 678 | 382 | 84px, right |
| Landscape | 678 x 466 | 594 | 84px, left or right depending on rotation |

## The approach

1. Detect the strip with JavaScript and publish its size as CSS variables.
2. Make **only the decorative layer** as wide as the physical screen, using `position: absolute`.
3. Remove anything that clips that layer.
4. Leave text and controls at the normal page width, so Safari's buttons never cover them.
5. Stop sideways dragging with CSS, or the page jitters.
6. Widen every edge-to-edge row inside the page too: carousels, marquees, maps. Each clips itself at the page edge, so widening the page background doesn't fix them.
7. Give every menu, modal and sheet the same treatment. A single `fixed` overlay can undo the background work, even after it closes.

If the background is one solid color, stop here: set `background-color` on `html` and Safari fills the strip with it. No JavaScript is needed. This does not work for gradients or images.

## 1. Detect the strip

Save as `duo-rail.js` and call `watchDuoRail()` once on page load. It has no dependencies. On every other device it sets neutral values, so the layout doesn't change.

```js
// Publishes the size of iPhone Duo Safari's side toolbar as CSS variables on
// <html>. Everywhere else the variables are 0px / 100% and nothing changes.
const COVER_SHORT = 466;
const COVER_LONG = 678;
const near = (a, b) => Math.abs(a - b) <= 1;

export function measureDuoRail() {
  const none = { rail: 0, side: null, screenWidth: null, screenHeight: null };
  const ua = navigator.userAgent;
  const safari = /\biPhone\b/.test(ua) && /\bVersion\/\d+/.test(ua) && /\bSafari\//.test(ua) &&
    !/\b(?:CriOS|FxiOS|EdgiOS|OPiOS|DuckDuckGo|GSA|YaBrowser)\//i.test(ua);
  const standalone = navigator.standalone === true || !matchMedia('(display-mode: browser)').matches;
  if (!safari || standalone || devicePixelRatio !== 3 || (visualViewport?.scale ?? 1) !== 1) return none;

  const panel = [Math.min(screen.width, screen.height), Math.max(screen.width, screen.height)];
  const duo = (panel[0] === COVER_SHORT && panel[1] === COVER_LONG) || (panel[0] === 669 && panel[1] === 951);
  if (!duo) return none;

  // Use the page width, not screen.width: Safari can keep reporting the
  // previous panel's size after the phone is folded or unfolded.
  // In a fresh tab Safari can report the full panel width (466 or 678) for the
  // first ~400ms. Count that as a 0px strip, not as "no strip", so overlays and
  // loaders are never painted as fixed layers in the meantime.
  if (near(innerWidth, 382) || near(innerWidth, COVER_SHORT)) {
    return { rail: COVER_SHORT - innerWidth, side: 'right', screenWidth: COVER_SHORT, screenHeight: COVER_LONG };
  }
  if (near(innerWidth, 594) || near(innerWidth, COVER_LONG)) {
    const type = screen.orientation?.type;
    if (type !== 'landscape-primary' && type !== 'landscape-secondary') return none;
    return { rail: COVER_LONG - innerWidth, side: type === 'landscape-primary' ? 'left' : 'right', screenWidth: COVER_LONG, screenHeight: COVER_SHORT };
  }
  return none;
}

export function watchDuoRail(root = document.documentElement) {
  let applied;
  const update = () => {
    const { rail, side, screenWidth, screenHeight } = measureDuoRail();
    // A fallback only: the touch-action rule in step 4 is what prevents sideways jitter.
    if (side && Math.abs(scrollX) > 0.5) scrollTo({ left: 0, top: scrollY, behavior: 'instant' });
    // Runs on every scroll, so only restyle the page when something changed.
    if (applied === side + rail) return;
    applied = side + rail;
    const set = (name, value) => root.style.setProperty(name, value);
    set('--duo-rail-left', (side === 'left' ? rail : 0) + 'px');
    set('--duo-rail-right', (side === 'right' ? rail : 0) + 'px');
    set('--duo-screen-width', screenWidth ? screenWidth + 'px' : '100%');
    set('--duo-screen-height', screenHeight ? screenHeight + 'px' : '100lvh');
    if (side) root.dataset.duoRail = side;
    else delete root.dataset.duoRail;
  };
  // Where overlays go. Capture phase, so it is set before the tap's own handler opens one.
  const pin = () => pinDuoOverlays(root);
  addEventListener('click', pin, { capture: true, passive: true });
  const targets = [[window, ['resize', 'pageshow', 'scroll']], [visualViewport, ['resize', 'scroll']], [screen.orientation, ['change']]];
  for (const [target, types] of targets) for (const type of types) target?.addEventListener(type, update, { passive: true });
  update();
  return () => {
    removeEventListener('click', pin, { capture: true });
    for (const [target, types] of targets) for (const type of types) target?.removeEventListener(type, update);
  };
}

// Taps call this automatically. Call it yourself just before opening an overlay
// any other way (a timer, a page-load dialog, a scroll trigger).
export function pinDuoOverlays(root = document.documentElement) {
  if (root.dataset.duoRail) root.style.setProperty('--duo-top', scrollY + 'px');
}
```

Call it as early as possible: before the first render, or inline in `<head>` on a static page that has a loading screen. Any `fixed` layer painted before `data-duo-rail` is set leaves its color in the strip, and it shows up as a bug that only happens on some loads. If you shorten the script, keep re-running it on `resize` and `pageshow`, and compare the side **and** the width when deciding whether anything changed.

In React, call it in one top-level layout effect, or before `createRoot().render()`. It returns its own cleanup function:

```jsx
useLayoutEffect(() => watchDuoRail(), []);
```

## 2. Widen the background layer

Put the layer directly inside `body`, before the content:

```html
<body>
  <div class="page-backdrop" aria-hidden="true"></div>
  <main class="page-scroll">...</main>
</body>
```

```css
.page-backdrop {
  position: absolute; /* not fixed or sticky: Safari cuts those off at the page edge */
  top: 0;
  left: calc(-1 * var(--duo-rail-left, 0px));
  right: auto;
  width: var(--duo-screen-width, 100%);
  height: var(--duo-screen-height, 100lvh);
  overflow: hidden; /* fine here: this box is already full width */
  pointer-events: none;
}

/* When the strip is on the left, the page's scroll origin has to be mirrored,
   because Safari clips overflow to the left of a left-to-right page. */
:root[data-duo-rail='left'] { direction: rtl; }
:root[data-duo-rail='left'] body { direction: ltr; }
```

The height also carries the layer under Safari's bottom address bar. Put images, gradients or blurs inside the layer. Extend a blurred image past the layer's edges (for example `inset: -100px` for a 50px blur) so its soft border isn't visible.

## 3. Set up the page so nothing clips it

Choose one.

**A. Background stays still while content scrolls.** Prefer this for app-like pages. Scroll an inner container instead of the document:

```css
html, body { margin: 0; height: 100%; }
body { position: relative; overflow: hidden; } /* body only, never html */
.page-scroll { position: relative; height: 100dvh; overflow: auto; }
```

**B. The document scrolls normally.** The background scrolls with the page, so stretch it over the full page height:

```css
body { position: relative; margin: 0; } /* no overflow on body */
.page-backdrop { height: auto; min-height: var(--duo-screen-height, 100lvh); bottom: 0; }
.page-scroll { position: relative; display: flow-root; } /* stops a child's top margin pushing the backdrop down */
```

A background that stays still isn't possible with B, because `fixed` and `sticky` both get cut off; use A.

A sticky header also stops at the strip. If it has its own background or blur, that ends in a hard line over the wider backdrop. Fade it out toward the strip with a mask instead:

```css
:root[data-duo-rail] .sticky-header-background {
  --edge: linear-gradient(to right,
    transparent, #000 calc(var(--duo-rail-left) * 0.3),
    #000 calc(100% - var(--duo-rail-right) * 0.3), transparent);
  -webkit-mask-image: var(--edge);
  mask-image: var(--edge);
}
```

## 4. Stop sideways jitter

The wider layer makes the document 84px wider than the page, so a finger can drag it sideways, even with `overflow-x: clip`. Resetting `scrollX` in a scroll handler is not enough: Safari moves the page, the script moves it back, and that repeats through the whole drag. That is the jitter. Stop the drag from starting:

```css
:root[data-duo-rail],
:root[data-duo-rail] body { touch-action: pan-y; overscroll-behavior-x: none; }
```

Keep the `scrollX` reset as a fallback for scrolling that isn't a drag. Carousels that are their own horizontal scroll containers still swipe. Anything that handles sideways drags itself in JavaScript needs a check. Because the rule is scoped to `data-duo-rail`, other devices are unaffected, but it also turns off pinch zoom on the outer display. Use `touch-action: pan-y pinch-zoom` if the page needs it, and test the drag again.

## 5. Carousels, marquees, maps and other edge-to-edge rows

A row that scrolls or crops its own content (`overflow: auto`, `hidden` or `clip`) stops at the page edge even when everything around it is widened. It looks like cards or logos sliced in a straight line at the strip. Widen the element **that clips**, not just its parent, and keep its content lined up with the page:

```css
/* The row itself. Does nothing on other devices. */
.duo-bleed {
  margin-left: calc(-1 * var(--duo-rail-left, 0px));
  margin-right: calc(-1 * var(--duo-rail-right, 0px));
}
/* Add when its content should start where it did before. */
.duo-gutters { padding-left: var(--duo-rail-left, 0px); padding-right: var(--duo-rail-right, 0px); }
/* Add to snapping carousels. */
.duo-snap { scroll-padding-left: var(--duo-rail-left, 0px); scroll-padding-right: var(--duo-rail-right, 0px); }
```

If the row already has side margins or padding, add the rail to them instead of replacing them: `margin-right: calc(-24px - var(--duo-rail-right, 0px))`.

- **Snap carousel.** Use all three. Without `scroll-padding`, slides snap to the middle of the wider row and sit 42px off-center. Any script that computes a slide from `scrollLeft` keeps working, because the padding and the scroll padding cancel out. If it uses the scroller's `clientWidth` as the slide width, measure a slide instead.
- **Marquee or ticker.** `duo-bleed` on the clipping wrapper. If the wrapper has a set width (`100%`, `100vw`), negative margins alone don't widen it: use `calc(100vw + var(--duo-rail-left, 0px) + var(--duo-rail-right, 0px))` with the margins. A fade mask on the wrapper then moves out to the real screen edge by itself.
- **Map, video or image with an `aspect-ratio`.** Widening it would also make it taller. Keep the ratio on the outer box and put the clip on a layer inside: `position: absolute; inset: 0; overflow: hidden` plus `duo-bleed`.
- **Repeating or `cover` page background that was `fixed`.** Make it `absolute` over the full page. `cover` would then zoom it to the page's height, so give it a fixed size and `background-repeat: no-repeat round; background-position: 50% 0`.

Controls, captions and the active slide stay on the page side of the strip. Neighboring slides passing under Safari's buttons is fine.

**Look for clips that don't say `overflow`.** `clip-path` (rounded-corner and "squircle" libraries set it from JavaScript), `mask-image` and `contain: paint` cut at the box edge just the same, and can be on a parent. If a widened row is still cut off, check each ancestor and widen the one that clips.

Check for clipped rows below the fold. When a browser is available, use the finder in "Check it" on the affected pages.

## What works and what doesn't

All of these were tested in Safari on a simulated iPhone Duo, outer display, in portrait:

| Setup | Reaches the strip? |
| --- | --- |
| `absolute` layer, `overflow: hidden` on `body` only | Yes |
| `absolute` layer, document scrolls, no overflow rules | Yes |
| `absolute` layer inside a parent with `transform` | Yes |
| `filter` or `opacity` on the layer | Yes |
| Solid `background-color` on `html` | Yes |
| `position: fixed` or `sticky` layer | No |
| `overflow: hidden` on `html` as well as `body` | No |
| `overflow-x: clip` on both `html` and a positioned `body` | No |
| `absolute` overlay at `--duo-top`, with shade and `backdrop-filter` blur | Yes |
| `overflow: hidden` on `html` only | Yes |
| Carousel, marquee or map whose own clipping box is widened | Yes |
| Same row with only its parent widened | No |
| Widened row inside a parent with `clip-path` at the page edge | No |
| Any wrapper around the layer with `overflow: hidden` | No |
| Layer inside the scrolling container | No |
| `width: 100vw` | No |
| Gradient or image on `html` | No |

With a `fixed` layer, Safari may fill the strip with a single color taken from the page. That can look nearly right, so test with a pattern rather than a plain background.

## Menus, modals, sheets and scrims

Find every full-screen overlay before you start (search for `fixed`, `inset-0`, `dialog`, `drawer`, `modal`, `backdrop-filter`), including third-party popups. Each one has three problems here:

- **It stops at the strip.** A `fixed` scrim or blur leaves the strip undimmed.
- **It leaves a stain.** When a painted `fixed` layer touches the page edge beside the strip, Safari fills the whole strip with one color sampled from it and **keeps that color after the layer is gone**. This is the cause when the background is right on load but cropped again after opening and closing a menu. The DOM and the variables all look correct, so don't look for the bug there.
- **It stops above the bottom address bar**, because `100dvh` ends there. In portrait `100lvh` fell short too, so extend past it by a fixed amount.

The fix is to place the overlay in the document at the current scroll position (`--duo-top`) instead of fixing it to the viewport. Scrolling is locked while it's open, so it looks the same.

```html
<!-- directly in body (a portal, in React) -->
<div class="duo-overlay" role="dialog" aria-modal="true">
  <div class="scrim" data-scrim></div>
  <div class="dialog">...</div>
</div>
```

```css
/* Your normal overlay styles stay as they are for every other device. */
.duo-overlay { position: fixed; inset: 0; z-index: 100; }
.duo-overlay > [data-scrim] { position: absolute; inset: 0; background: rgb(0 0 0 / 0.3); backdrop-filter: blur(6px); }

/* iPhone Duo only. Load this after the styles above and after any utility classes. */
:root[data-duo-rail] body { position: relative; } /* the overlay's containing block */
:root[data-duo-rail] .duo-overlay {
  position: absolute !important;
  top: var(--duo-top, 0px) !important;
  right: calc(-1 * var(--duo-rail-right)) !important;
  bottom: auto !important;
  left: calc(-1 * var(--duo-rail-left)) !important;
  width: auto !important;
  height: 100dvh !important;
  box-sizing: border-box;
  /* Keeps the dialog beside the strip. --duo-pad is the overlay's own side padding. */
  padding-right: calc(var(--duo-pad, 0px) + var(--duo-rail-right));
  padding-left: calc(var(--duo-pad, 0px) + var(--duo-rail-left));
}
/* On under the bottom address bar. */
:root[data-duo-rail] .duo-overlay > [data-scrim] { bottom: -160px; }
```

Lock scrolling with `overflow: hidden` on `html` **or** `body`, never both: both together clip the strip. Pick the one that doesn't break the site's sticky header. In setup A `body` is already locked, so don't add a lock on `html` when an overlay opens (check any modal library for this). `--duo-top` is always 0 there and the same rules apply.

Then handle the cases that apply:

**The overlay itself scrolls** (a long letter or form in a scrolling overlay). It would clip the extended scrim, so make the overlay taller and let the scrim stick inside it:

```css
:root[data-duo-rail] .duo-overlay-scroll { height: calc(100dvh + 160px) !important; padding-bottom: 160px; }
:root[data-duo-rail] .duo-overlay-scroll > [data-scrim] {
  position: sticky;
  top: 0;
  height: calc(100dvh + 160px);
  margin: 0 calc(-1 * var(--duo-rail-right)) calc(-100dvh - 160px) calc(-1 * var(--duo-rail-left));
}
```

**A full-width bottom sheet.** Its contents stay beside the strip, but its color should carry on into it. An offset shadow does that without changing the layout:

```css
:root[data-duo-rail] .duo-surface {
  --x: calc(var(--duo-rail-right) - var(--duo-rail-left)); /* negative when the strip is on the left */
  box-shadow: var(--x) 0 0 var(--duo-surface), 0 160px 0 var(--duo-surface), var(--x) 160px 0 var(--duo-surface);
}
```

Set `--duo-surface` to the sheet's background color, and re-add the sheet's own drop shadow at the end of the list. Nothing around the sheet may clip it. This didn't paint in the strip for one full-screen sheet, so check each one.

**A full-screen sheet.** There is nothing left to dim, so make the scrim the sheet's opaque color on iPhone Duo and the strip will match.

**A menu inside a sticky or fixed header.** The header confines the menu. While the menu is open, make the header `position: absolute; top: var(--duo-top)` and give the menu `top: 0`. Keep the header that way **until the menu's exit animation has finished**, not just until it starts closing (in framer-motion, `AnimatePresence`'s `onExitComplete`); otherwise the fading menu is cut off at the strip.

**An overlay inside an element that's already widened.** Set `left` and `right` to `0` so it isn't widened twice.

**A loading screen or intro.** It's an overlay that opens before anyone taps. Give it the same `absolute` treatment with `top: 0`, and make sure `data-duo-rail` is set before it first paints (see step 1).

**A third-party popup.** Add its class to the `.duo-overlay` selectors. If it paints its own shade instead of having a scrim element, give it the taller `.duo-overlay-scroll` height too. For example, Typeform's is `.tf-v1-popup`.

Don't put anything people need to read or tap in the strip.

In React, the [rounded-drawer](https://github.com/Skywt2003/rounded-drawer) package already does this for bottom sheets. If the site uses it, keep its default `underToolbar` setting and use its variables instead of adding `duo-rail.js`: `--rd-left-rail`, `--rd-right-rail` and `--rd-screen-width`, under `:root.drawer-under-toolbar[data-duo-mode^='cover-']`.

## Check it

### Default checks

Run relevant project tests and review the layout at normal desktop and mobile widths. When possible, check that the background extends past the page edge, controls stay within the page, carousels still snap correctly, and menus can open and close without clipping. If browser checks are unavailable, review the code and report that limitation. Do not block completion on device testing.

For a browser geometry check, use Chrome with a 382 × 580 viewport at 3x, a 466 × 678 screen, Safari's iPhone user agent and **mobile emulation off**. Mobile emulation can zoom out to fit the widened content. These measurements can reveal clipping, but cannot confirm how Safari paints behind its controls.

### Find what's cut off

Run this optional finder in the browser console on affected pages. It scrolls through the page and lists elements that end at the strip and either clip their contents or paint a full-width background.

```js
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  for (let y = 0; y < document.body.scrollHeight; y += 400) { scrollTo({ top: y, behavior: 'instant' }); await wait(120); }
  scrollTo({ top: 0, behavior: 'instant' }); await wait(500);
  const left = document.documentElement.dataset.duoRail === 'left', found = [];
  const atEdge = (r) => Math.abs(left ? r.left : r.right - innerWidth) < 1.5;
  const crosses = (r) => left ? r.left < -2 && r.right > -2 : r.right > innerWidth + 2 && r.left < innerWidth + 2;
  for (const el of document.querySelectorAll('body *')) {
    const r = el.getBoundingClientRect(), s = getComputedStyle(el);
    if (r.width < 40 || r.height < 8 || !atEdge(r) || s.display === 'none' || s.visibility === 'hidden') continue;
    const clips = s.overflowX !== 'visible' || s.clipPath !== 'none' || s.maskImage !== 'none' || s.contain.includes('paint');
    const cuts = clips && (el.scrollWidth > el.clientWidth + 2 || [...el.querySelectorAll('*')].some((k) => crosses(k.getBoundingClientRect())));
    const paints = r.width > innerWidth * 0.9 && (s.backgroundImage !== 'none' || !/, 0\)$|transparent/.test(s.backgroundColor) || /^(IMG|VIDEO|CANVAS)$/.test(el.tagName));
    if (cuts || paints) found.push({ problem: cuts ? 'cuts off content' : 'background stops', y: Math.round(r.top), el });
  }
  console.table(found.map(({ problem, y, el }) => ({ problem, y, element: el.outerHTML.slice(0, 120) })));
  return found;
})();
```

Two kinds of result can be ignored: layers inside a sticky header (they can't reach the strip; fade them out instead) and a background that matches the page color behind it. The finder doesn't see `::before` and `::after` layers or anything inside a closed menu, so check those by hand.

### Optional Safari checks

Skip this section by default. Use a physical iPhone Duo for requested device checks if available. **Only use Xcode’s iPhone Duo simulator when the user explicitly asks for simulator testing.** If the requested device is unavailable, finish the available checks and state what remains unverified.

1. Temporarily give the layer an obvious pattern: `background: repeating-linear-gradient(90deg, #c2185b 0 20px, #1565c0 20px 40px)`.
2. Load the page in Safari. The stripes should continue behind the clock and controls with no break.
3. Scroll partway down, then open **and close** every menu, modal and sheet. While open, the shade or blur should cover the strip and the area under the address bar. After closing, the stripes should come back. Look again after the exit animation ends.
4. Swipe every carousel. Slides should run under the strip and still settle in the middle of the page.
5. Open each page in a **new tab** several times, not just with reload. The first-load width problem only shows up there.
6. Drag sideways and diagonally on the page, with a finger or in the simulator window. It shouldn't move. Then check that vertical scrolling and any carousels still work.
7. Check that text and buttons haven't moved.
8. Rotate to landscape both ways, which puts the strip on each side, and repeat.
9. Load it on a regular iPhone and on desktop. Nothing should have changed.

#### Simulator commands for explicitly requested simulator tests only

Get `<udid>` from `xcrun simctl list devices` and use the project's local preview URL.

```bash
xcrun simctl boot <udid>
xcrun simctl openurl <udid> http://localhost:3000
xcrun simctl io <udid> screenshot --display=1 duo.png
```

`--display=1` is the outer screen; without it the screenshot can fail. If `simctl` isn't found, Xcode isn't the selected developer directory: prefix commands with `DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer`. To screenshot a section far down the page without scripting, open it with a text fragment: `http://localhost:3000/#:~:text=Meet%20the%20team`. `simctl` can't rotate, unfold, tap or drag; do those in the simulator window (in Xcode 27 the app is called Device Hub).

If the strip is right on load but turns a flat color later, look for a `fixed` layer that was open in between. If it is blank from the start, check in this order: is `data-duo-rail` set on `html`; is the layer `absolute`; does `html`, `body` or any wrapper clip it.

## Known limits

Tell the user about any of these that matter for their site:

- **Only tested in the simulator**, in portrait and in landscape with the strip on either side. The sizes and the `direction: rtl` rule come from the MIT-licensed rounded-drawer and iphone-geometry packages.
- **Overlays don't follow the page.** They sit at the scroll position from when they opened, so scrolling must stay locked while they're open.
- **Safari's top address bar setting is untested.** The page starts lower on screen there, so the layer's height may overshoot.
- **The inner display and Split View are left alone.** The script reports no strip for them.
- **Sizes are fixed to known values**, matched on iOS 27.2. If a Safari update changes the page width, the script stops matching and the page goes back to the cropped background. Update the numbers in `measureDuoRail()`.
- **Safari only.** Other browsers, in-app browsers and Home Screen web apps get the normal layout.
