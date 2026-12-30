# EM Social AI

Your AI Social Media Manager.

**A web app for computers and phone browsers. Phone apps come later.** Current state: [project status](docs/PROJECT_STATUS.md). What we are building: [master requirements](docs/PRODUCT_REQUIREMENTS.md).

## Run it on your computer

1. Install [Node.js](https://nodejs.org) 22.18 or later.
2. Open a terminal in this folder and run:

```bash
npm install
npm run dev
```

3. Open http://localhost:5173 and create an account with a made-up password.

No other accounts or databases are needed. Data stays in the `.data` folder; delete it to start again.

To see the admin area, stop the app with Ctrl+C, run `npm run bootstrap-admin -- your@email`, and start it again. Full steps: `docs/ADMIN_SETUP.md`.

## Use Supabase

Fill in `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `DATABASE_URL` and `APP_URL` in `.env` (copy `.env.example`). `DATABASE_URL` is the project's owner connection and must stay secret. The database is set up on first start.

## Check

`npm run typecheck`, `npm test`, `npm run test:db` (needs PostgreSQL), `npm run cost`, `node tools/check-docs.mjs`

## Deploy

`Dockerfile` and `render.yaml` are ready but not yet tried. The app refuses to start in production without Supabase.

## Documents

[Roadmap](docs/DEVELOPMENT_ROADMAP.md) · [Costs](docs/COST_OPTIMIZATION.md) · [Architecture](docs/ARCHITECTURE.md) · [Database](docs/DATABASE_SCHEMA.md) · [Instagram](docs/INSTAGRAM_INTEGRATION.md) · [AI](docs/AI_STRATEGY.md) · [Security](docs/SECURITY.md) · [Testing](docs/TESTING.md) · [Brand](docs/BRAND_GUIDELINES.md)
