# Units project context

This repository also serves Greg's personal website. Keep unrelated pages intact.
Units lives in `units/` at https://sarafian.me/units/.

## Architecture and working environment
- Plain HTML, CSS and JavaScript frontend in `units/`; no frontend build step.
- Cloudflare Worker entry: `server/cloud-worker.mjs`, configured by `wrangler.jsonc`.
- Cloudflare D1 holds private listing data. Cloudflare Workflows run imports and daily scans independently of any local computer.
- Use Node 24 and `npm ci`. Run `npm test` for backend changes and `npm run deploy -- --dry-run` to check the Worker bundle.
- Frontend preview: `node server/preview.mjs` on port 3000, with local Worker via `npm run dev` on port 8787. Initialize local D1 with `npm run db:local`. Use local-only credentials in ignored `.dev.vars`; never copy production data for ordinary UI development.
- Read the actual code when older README descriptions conflict with implementation.

## Deployment
- GitHub Pages publishes the frontend from `main`, repository root.
- `.github/workflows/units.yml` tests pull requests and main pushes. Main deploys the backend after tests and migrations when the repository's CLOUDFLARE_API_TOKEN secret is configured.
- Cloud editing needs GitHub access, not production Cloudflare or OpenAI keys. Deployment credentials belong in GitHub Actions secrets; runtime keys remain in Cloudflare.
- Preserve existing Worker bindings, secrets, schedules and D1 data. Do not reset production databases or overwrite users' likes/notes during imports.
- Commit important work and push it to a branch so another device or task can continue. Use `codex/` for new branches. Do not claim deployment succeeded until the relevant GitHub workflow/Pages build succeeds.

## Product conventions
- Inter for interface text; Kalam regular for notes. Rounded SF Symbols-style UI SVGs; colorful icons only for cities and selected feature illustrations.
- Preserve light/dark themes, mobile layouts, keyboard accessibility and reduced-motion behavior.
- Listing cards show availability, bedrooms, bathrooms and ft². Full listings show complete attributes, galleries and per-user notes.
- `beds` represents bedrooms, not Airbnb's count of individual beds. Unknown imported facts stay unknown. Date-specific Airbnb prices require clear date/fee context.
- Notes and likes are per-user; archive is distinct from delete. Preserve hidden accounts' existing data.
- Rent division supports Auto (bedrooms) and explicit counts. Retain optimistic updates with error rollback.
- Search rules are implemented in the server and documented in `docs/daily-search.md`; inspect current rules before altering criteria. Manual additions may be saved with warnings even when they fail Auto Scan criteria.
- Never commit `.units-data/`, `.env`, `.dev.vars`, `.wrangler/`, authentication codes, API keys or private exports. Local Mac paths and browser sessions are not available in cloud tasks.
