# DevPulse

DevPulse is a dashboard for software teams that turns GitHub activity into signals about team flow, code health, and sustainable work patterns.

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
GITHUB_CLIENT_ID="your-client-id"
GITHUB_CLIENT_SECRET="your-client-secret"
NEXTAUTH_SECRET="replace-with-a-long-random-string"
NEXTAUTH_URL="http://localhost:3000"
```

## GitHub Webhook Setup

After a repo is connected, configure a GitHub webhook that points to:

```bash
http://localhost:3000/api/github/webhook
```

For local development with real GitHub webhooks, expose your app with a tunnel such as ngrok and use the public tunnel URL plus `/api/github/webhook`.

Recommended webhook events:

- Pushes
- Pull requests
- Pull request reviews

## Planned Features

- GitHub OAuth and repository connection
- GitHub webhook ingestion
- Team activity heatmaps
- Pull request lifecycle analytics
- Code churn and hot file detection
- Burnout risk signals
- Codebase Q&A with grounded file references
- Slack and email smart alerts
