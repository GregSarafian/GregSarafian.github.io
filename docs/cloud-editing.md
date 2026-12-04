# Edit Units while your Mac is offline

## Create the Codex environment
1. In Codex desktop or web, choose Work in > Cloud > Select environment > Create environment. Alternatively open Settings > Codex Cloud > Environments.
2. Connect GitHub and select GregSarafian/GregSarafian.github.io. Name the environment Units.
3. Ask the setup conversation to use Node 24, run npm ci, read AGENTS.md, and run npm test plus npm run deploy -- --dry-run. No production secrets are needed for editing/tests.
4. Publish the environment. Start future tasks with Work in > Cloud and select Units. Save code changes to GitHub; another new task does not inherit uncommitted files.

## Enable backend deployment
GitHub Pages already publishes the frontend from main. The Units checks and deployment workflow handles the backend.

1. Create a Cloudflare API token for the account b6c02663ad930a684cdcbf4d6c1ba890 using the Edit Cloudflare Workers template. Ensure it can deploy the sarafian-units Worker, manage its Workflows and apply D1 migrations (D1 Edit). Scope it to this account. Do not use a Global API key.
2. In GitHub repository Settings > Secrets and variables > Actions > New repository secret, save the token as CLOUDFLARE_API_TOKEN. The account ID is already configured in the workflow.
3. Open Actions > Units checks and deployment > Run workflow, select main, then Run workflow.
4. Confirm tests, migrations and Deploy Units backend all succeed. A credential-missing warning means deployment was skipped and setup is not finished.

Existing OpenAI, Apple Maps, access-code and notification secrets remain in Cloudflare; they do not need copying to Codex or GitHub.

## Everyday use
Start a cloud task in Units, request your change, review its results, and merge the branch/pull request to main. GitHub Pages publishes the frontend; GitHub Actions deploys the backend after checks. No Mac needs to remain online.

For a first end-to-end check, ask for a small reversible UI change, merge it, and confirm it on sarafian.me/units from your phone while your Mac is asleep.
