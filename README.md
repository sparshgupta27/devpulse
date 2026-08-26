# DevPulse

DevPulse answers operational questions about a repo's review process from its GitHub event stream. Connect a repo and pick a time window, and it answers:

1. **This week** — what actually happened: PRs opened, merged, who was active, and how that compares to the prior window.
2. **Stalled PRs** — which open PRs have been sitting longer than this repo's own typical merge time (a self-relative p75, not a fixed number).
3. **Review latency** — whose PRs wait longest for a first review, and by how much versus the repo median.
4. **Single-owner files** — what fraction of the repo has only ever been touched by one person, ranked by how often those files change.

Each answer is a verdict sentence with a number in it, backed by an evidence table and an honest sample size — not a chart you have to interpret yourself. See `docs/insights-contracts.md` for the exact contract behind each question and `docs/insights-data-audit.md` for what GitHub event data backs them.

**Live demo:** [devpulse-tan-two.vercel.app](https://devpulse-tan-two.vercel.app)

## Day 1 Setup

This repository starts with a Next.js + TypeScript application, Prisma data model, local Postgres and Redis services, and CI checks.

## Run Locally

```bash
npm install
npm run prisma:generate
docker compose up -d
npm run dev
```

Open `http://localhost:3000`.

If you do not have a GitHub repo yet, seed demo data:

```bash
npm run seed:demo
```

## GitHub OAuth Setup

Create a GitHub OAuth App and use these local values:

- Homepage URL: `http://localhost:3000`
- Authorization callback URL: `http://localhost:3000/api/auth/github/callback`

Then add the app credentials to `.env`:

```bash
GITHUB_CLIENT_ID=""
GITHUB_CLIENT_SECRET=""
NEXTAUTH_SECRET=""
NEXTAUTH_URL="http://localhost:3000"
GITHUB_WEBHOOK_SECRET=""
GEMINI_API_KEY=""
GROQ_API_KEY=""
```

## Repo workspace

Connecting or picking a repo opens its own page at `/repo/<id>`, with three tabs:

- **Code Chat** (default) — pgvector-backed codebase Q&A with file and line citations. After adding `GEMINI_API_KEY` and `GROQ_API_KEY` to `.env`, ask a question — indexing starts automatically the first time you open the tab. DevPulse uses the Gemini embeddings API for retrieval (Groq has no embeddings API) and Groq for answer generation, caching responses in Redis. A connected repo is re-indexed automatically on every push once it's been indexed at least once. The Docker Postgres service uses `pgvector/pgvector:pg16`, and the migration creates the `CodeChunk` vector table.
- **Insights** — the four verdict questions described above.
- **Structure Graph** — an import-dependency graph of the repo, clustered by folder, with churn and top-contributor signals per file.

## GitHub Webhook Setup

When a repository is connected, DevPulse automatically installs a GitHub webhook using the signed-in token. The OAuth app must request the `admin:repo_hook` scope, and `GITHUB_WEBHOOK_SECRET` must be set in `.env`.

For local development with real GitHub webhooks, expose the app with a tunnel such as ngrok and set `NEXTAUTH_URL` to the public HTTPS URL before connecting a repository:

```bash
ngrok http 3000
```

The installed webhook URL will then be:

```bash
https://your-tunnel.example/api/github/webhook
```

Connection also starts a background backfill of the last 90 days of pull requests and commits. The connector polls import status and shows the imported counts when complete.

The webhook subscribes to:

- Pushes
- Pull requests
- Pull request reviews

## BullMQ Worker

Webhook ingestion, repository backfills, and code indexing are queued in Redis with three attempts and exponential backoff. Run the app and worker in separate terminals:

```bash
npm run dev
npm run worker
```

The webhook endpoint acknowledges valid events after storing and queueing them; the worker performs the database and indexing work asynchronously.

## Deploy With Docker

Build the production image:

```bash
docker build -t devpulse .
```

Run it with your environment file:

```bash
docker run -p 3000:3000 --env-file .env devpulse
```

For production, make sure these are set:

- `DATABASE_URL`
- `REDIS_URL`
- `NEXTAUTH_SECRET`
- `NEXTAUTH_URL`
- `GITHUB_CLIENT_ID`
- `GITHUB_CLIENT_SECRET`
- `GITHUB_WEBHOOK_SECRET`

The container runs Prisma migrations on startup, then serves the app on port `3000`.

## Architecture

GitHub webhooks (`push`, `pull_request`, `pull_request_review`) land on `/api/github/webhook`, get verified and queued in Redis via BullMQ, and are ingested by `workers/github.worker.ts` into normalized `PullRequest` and `FileChange` tables. The four insight endpoints under `/api/insights/:repoId/:question` read those tables directly — percentiles run in Postgres via `PERCENTILE_CONT`, verdicts are computed server-side, and each response is cached in Redis for 10 minutes. See `docs/insights-contracts.md` for the response contract.

## Stack

Next.js (App Router) + TypeScript, Prisma/Postgres (pgvector for code embeddings), Redis + BullMQ for the ingestion queue, Groq/Gemini for the optional Codebase Q&A panel.

## Planned Features

- Backfilled review-latency history beyond the 90-day webhook window
- Slack/email delivery of a repo's weekly verdict digest
