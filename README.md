# DevPulse

DevPulse is a dashboard for software teams that turns GitHub activity into signals about team flow, code health, and sustainable work patterns.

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
GROQ_API_KEY=""
GEMINI_API_KEY=""
```

## RAG Codebase Q&A

The dashboard Codebase Q&A panel uses pgvector-backed embeddings and Groq answers with file and line citations. The Docker Postgres service uses `pgvector/pgvector:pg16`, and the migration creates the `CodeChunk` vector table.

After adding `GROQ_API_KEY` to `.env`, open the dashboard, click **Index project**, wait for indexing to complete, and ask a codebase question. DevPulse embeds chunks with the Gemini embeddings API (`GEMINI_API_KEY`) for real semantic retrieval, or falls back to local feature-hashed embeddings if that key isn't set, and answers with Groq, caching responses in Redis. A connected repo is re-indexed automatically on every push once it's been indexed at least once.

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

## Planned Features

- GitHub OAuth and repository connection
- GitHub webhook ingestion
- Team activity heatmaps
- Pull request lifecycle analytics
- Code churn and hot file detection
- Burnout risk signals
- Codebase Q&A with grounded file references
- Slack and email smart alerts
