# Luma

A personal journaling and self-reflection PWA designed to make daily reflection simple, consistent, and useful over time.

Luma brings daily check-ins, personal history, progress statistics, AI-assisted summaries, and reminders together in a calm, focused interface.

![Luma](public/assets/brand/luma-orb-static.webp)

## Features

- **Daily reflection:** a guided questionnaire for recording how your day went.
- **Personal history:** revisit previous entries and reflect on your progress.
- **Statistics:** explore trends across your recorded check-ins.
- **AI-assisted summaries:** generate reflections from the information recorded in the app.
- **Push reminders:** receive scheduled reminders and send a test notification to verify your subscription.
- **Progressive Web App:** installable experience with app icons and a web app manifest.

## Technology

| Layer | Technologies |
| --- | --- |
| Frontend | Angular 21, TypeScript, SCSS |
| Backend | Cloudflare Workers |
| Database | Cloudflare D1 |
| AI | Cloudflare Workers AI |
| Push notifications | Web Push |
| Testing | Vitest |
| Deployment | Cloudflare Wrangler |

## Project structure

```text
.
├── backend/
│   ├── migrations/       # D1 database migrations
│   ├── src/               # Worker API and application modules
│   ├── test/              # Backend tests
│   └── wrangler.jsonc     # Cloudflare Worker configuration
├── public/
│   ├── assets/            # Brand and PWA assets
│   ├── icons/
│   ├── manifest.webmanifest
│   └── sw.js
└── src/
    └── app/               # Angular application
```

## Requirements

- Node.js compatible with the project toolchain (the project was validated with Node.js 24).
- npm.
- A Cloudflare account and configured Worker/D1 resources for backend deployment.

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

In a separate terminal:

```bash
cd backend
npm ci
npm run dev
```

The Worker uses the configuration in `backend/wrangler.jsonc`. Configure the required local environment variables and Cloudflare bindings for your development environment before exercising API features. Do not commit secrets or local `.dev.vars` files.

## Build and tests

### Frontend production build

From the repository root:

```bash
npm run build
```

### Backend tests

From the `backend/` directory:

```bash
npx vitest run
```

## Deployment

The backend is deployed with Cloudflare Wrangler. The Worker configuration also serves the Angular build output through its assets binding and defines the scheduled reminder trigger.

From the `backend/` directory, after configuring the Cloudflare account, D1 database, AI binding, and required secrets:

```bash
npm run deploy
```

Apply database migrations to the target D1 database using the appropriate Wrangler D1 migration command for the target environment before deploying schema-dependent changes.

## Release

The current stable release is **[v1.1.0](https://github.com/IvanMB07/Luma/releases/tag/v1.1.0)**.

## Development workflow

- `main` contains release-ready versions.
- `develop` is the integration branch for ongoing work.
- Feature and release branches are used to organize changes before integration.

---

Luma is a personal project focused on reflection, continuity, and learning from everyday experiences.
