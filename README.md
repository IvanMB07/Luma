# Luma

A personal journaling and self-reflection Progressive Web App (PWA) designed to make daily reflection simple, consistent, and useful over time.

Luma brings daily check-ins, personal history, progress statistics, AI-assisted reflections, and reminders together in a calm, focused interface.

![Luma](public/assets/brand/luma-orb-static.webp)

## Features

- **Daily reflection:** a guided questionnaire for recording how your day went, including account-level custom emotions.
- **Personal history:** revisit previous entries and reflect on your progress.
- **Statistics:** explore trends across recorded check-ins.
- **AI-assisted summaries:** generate daily and weekly reflections from information recorded in the app.
- **Push reminders:** receive scheduled reminders and send a test notification to check a browser/device subscription.
- **Progressive Web App:** installable experience with app icons and a web app manifest.

## Technology

| Layer | Technologies |
| --- | --- |
| Frontend | Angular 21, TypeScript, SCSS |
| Backend | Cloudflare Workers |
| Database | Cloudflare D1 |
| AI | Cloudflare Workers AI |
| Push notifications | Web Push |
| Backend testing | Vitest |
| Deployment | Cloudflare Wrangler |

## Project structure

```text
.
├── backend/
│   ├── migrations/       # D1 database migrations
│   ├── src/
│   │   └── modules/      # Auth, analysis, notifications and health
│   ├── test/             # Backend tests
│   ├── package.json
│   └── wrangler.jsonc    # Worker, bindings, assets and Cron configuration
├── public/
│   ├── assets/           # Brand and PWA assets
│   ├── icons/
│   ├── manifest.webmanifest
│   └── sw.js
├── src/
│   └── app/              # Angular application
├── package.json
└── README.md
```

## Requirements

- Node.js 24 (the project has been validated with this major version).
- npm 11.19.0 (declared in the root `package.json`).
- A Cloudflare account with the Worker, D1 database and Workers AI access configured for deployment.

## Getting started

### 1. Install frontend dependencies

From the repository root:

```bash
npm ci
```

### 2. Start the Angular development server

```bash
npm start
```

Open [http://localhost:4200](http://localhost:4200).

### 3. Run the backend locally

In a separate terminal, from the repository root:

```bash
cd backend
npm ci
npm run dev
```

The Worker configuration is defined in `backend/wrangler.jsonc`. Configure the local environment variables and bindings required by the features you want to exercise. Wrangler local secrets can be provided through a local `.dev.vars` file; do not commit that file or any credentials.

## Build and tests

### Frontend production build

Run from the repository root:

```bash
npm run build
```

The build output is written to `dist/luma/browser`. Wrangler uses this directory as the Worker static-assets source.

### Backend tests

Run from the `backend/` directory:

```bash
npm ci
npm test -- --run
```

To generate the V8 coverage report:

```bash
npm run test:coverage
```

## Backend overview

The Cloudflare Worker routes API requests to the backend modules:

- `/api/health`: database-backed health endpoint.
- `/api/auth/*`: authentication and session operations.
- `/api/reviews`, `/api/reviews/*` and `/api/analyses/*`: daily reviews and AI-assisted analysis.
- `/api/notifications/*`: push subscription and test-notification operations.
- `/api/settings/custom-emotions`: read and update the authenticated user's custom questionnaire emotions.

Requests outside the `/api/*` paths are served through the configured static-assets binding. The scheduled Worker handler checks for due reminders; its Cron trigger is configured to run every minute.

## Database migrations

D1 schema changes are versioned in `backend/migrations/`. The current migration sequence is:

1. `0001_initial_schema.sql`: users, sessions, settings, questions, daily reviews, answers and analysis data.
2. `0002_weekly_summaries.sql`: persisted weekly summaries.
3. `0003_push_notifications.sql`: push subscriptions and successful reminder deliveries.
4. `0004_notification_delivery_attempts.sql`: reminder delivery claims and retry state.
5. `0005_user_custom_emotions.sql`: account-level persistence for custom questionnaire emotions.

From the `backend/` directory, inspect the migration state for the remote database with:

```bash
npx wrangler d1 migrations list luma-db --remote
```

Apply pending migrations only after checking the target database and reviewing the migration list:

```bash
npx wrangler d1 migrations apply luma-db --remote
```

For local development, omit `--remote` to target the local D1 database.

## Deployment

The Worker configuration in `backend/wrangler.jsonc` defines the D1 database binding, Workers AI binding, static-assets directory and scheduled reminder trigger.

Build the frontend first from the repository root:

```bash
npm run build
```

Then, from the `backend/` directory, deploy the Worker:

```bash
npm run deploy
```

Before deploying schema-dependent changes, inspect and apply the required D1 migrations for the intended environment. Configure the Cloudflare account and required secrets/bindings before deployment. The deploy command publishes the Worker and the frontend assets found in `dist/luma/browser`.

## Automated deployment (GitHub Actions)

Pull requests against `develop` (and pushes to `develop`) run the CI workflow
(`.github/workflows/ci.yml`): frontend tests and production build, and backend
tests, in parallel. Documentation-only changes skip CI.

When `develop` is merged into `main`, the deploy workflow
(`.github/workflows/deploy.yml`) runs the same CI as a gate and, only if it
passes, builds the frontend, applies pending D1 migrations, deploys the Worker
with Wrangler and checks `/api/health` in production. It can also be triggered
manually from the Actions tab, only from `main`. Documentation-only changes
do not deploy.

### Required GitHub Secrets

Configure these in **Settings → Secrets and variables → Actions → New repository secret**:

| Secret | Description | How to obtain |
|--------|-------------|---------------|
| `CLOUDFLARE_API_TOKEN` | API token with Workers Scripts:Edit, D1:Edit and Account:Read permissions | See below |
| `CLOUDFLARE_ACCOUNT_ID` | Your Cloudflare account ID (string) | Dashboard → Workers & Pages → Overview |

#### Creating the Cloudflare API Token

1. Go to **My Profile → API Tokens → Create Token**.
2. Choose **Custom token**.
3. Name it (e.g., "GitHub Actions Luma Deploy").
4. Set permissions:
   - **Account** → **Workers Scripts** → **Edit**
   - **Account** → **D1** → **Edit** (to apply migrations during deployment)
   - **Account** → **Account Settings** → **Read**
5. Account Resources: **Include → Specific account** → select the Cloudflare account used by Luma.
6. Continue to summary, create token, **copy it immediately**.

### Manual execution

Go to **Actions → Deploy to Cloudflare Workers → Run workflow** and select `main`.

### Viewing results

Open the **Actions** tab in GitHub to see workflow runs, logs, and deployment status.

---

Luma is a personal project focused on reflection, continuity, and learning from everyday experiences.
