# Architecture

One codebase, one database, one deployment to start.

```mermaid
flowchart LR
  U[Phone or desktop<br/>React PWA] --> A[API<br/>Node, Fastify]
  A --> D[(Supabase<br/>PostgreSQL and Auth)]
  U -- signed upload --> R[(Cloudflare R2<br/>private media)]
  D -- pg-boss queue --> W[Worker<br/>same codebase]
  W --> R
  W --> G[AI gateway] --> P[Gemini / OpenAI]
  W --> I[Instagram API]
  I -- webhooks --> A
  W --> E[Email and push]
```

## Choices

| Part | Choice | Reason |
|---|---|---|
| Web app | React, Vite, TypeScript, Tailwind, PWA | As specified. Phase 1 uses a few small components of our own; shadcn/ui parts are added when a screen needs a complex control |
| Phone apps later | Wrap the web app first (for example with Capacitor) | Same screens and server, so little is rebuilt |
| API and worker | Node.js, Fastify, TypeScript, Zod validation | One language everywhere |
| Database, sign-in | Supabase, Mumbai region if available on the plan | Same platform as Export Media. Use a **separate project** so the two products' data never mix |
| Queue | pg-boss | Queue inside PostgreSQL; no Redis |
| Media | Cloudflare R2, private | No download fees |
| Pictures | Satori-style HTML templates to image, plus Sharp | Text always sharp and correctly spelled; near-zero cost. Hindi rendering must be tested |
| Video | FFmpeg | Free; measured on our workload |
| Hosting | Render Standard, 2 GB | The 512 MB size cannot render Reels |
| Email | Resend or equal | Checked at Phase 1 |

## Code layout

```text
apps/web        customer app, admin area, landing page
apps/server     API today; worker added in Phase 2 (START_MODE=all | api | worker)
packages/core   business rules, shared types; brand config today
packages/platforms/instagram   (Phase 2)
supabase/       migrations and database tests
```

`packages/core` knows nothing about Instagram. A new platform implements the same interface: connect, check, publish, reconcile, metrics, capabilities.

## Rules that keep it reliable

1. **Two database identities.** Customer requests run as the signed-in user, so row security applies. Only the worker and the admin area use the service identity.
2. **State lives in the database.** Restarting loses nothing.
3. **Every job can run twice safely.** Unique keys on usage, attempts, weekly cycles and webhooks.
4. **The publish call is sent once** (see `INSTAGRAM_INTEGRATION.md`).
5. **Reserve, call, settle** for every paid operation.
6. **One Reel renders at a time per server** until measurements allow more.

## When to spend more

| Sign | Action |
|---|---|
| Publishing delayed by rendering, or memory above 80% | Second server with `START_MODE=worker` |
| Database consistently busy | Larger Supabase compute |
| Queue regularly over 15 minutes behind | More workers |

Not planned: Kubernetes, microservices, Redis, vector database, canvas editor.
