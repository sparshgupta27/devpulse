# DevPulse Deployment

DevPulse needs five production resources:

- Next.js web service
- BullMQ worker service
- Postgres with pgvector
- Redis
- GitHub OAuth app

Railway is the simplest deployment target for this stack because it supports a web service, Redis, Postgres, and a separate worker in one project.

## Railway Setup

1. Push this repo to GitHub.
2. Create a new Railway project from the GitHub repo.
3. Add a Redis database.
4. Add a Postgres database with pgvector support. Use a pgvector Postgres template, then make sure the database has:

```sql
CREATE EXTENSION IF NOT EXISTS vector;
```

5. Configure the web service:

- Dockerfile: `Dockerfile`
- Health check path: `/api/health/db`
- Public domain: generate one in Railway Networking

6. Configure the worker service from the same GitHub repo:

- Dockerfile: `Dockerfile.worker`
- No public domain required

7. Set these variables on both web and worker:

```env
DATABASE_URL=<pgvector database connection string>
REDIS_URL=<redis connection string>
GITHUB_CLIENT_ID=<github oauth client id>
GITHUB_CLIENT_SECRET=<github oauth client secret>
GITHUB_WEBHOOK_SECRET=<random long secret>
GROQ_API_KEY=<groq api key>
GEMINI_API_KEY=<gemini api key, optional>
```

8. Set these variables on the web service:

```env
NEXTAUTH_SECRET=<random long secret>
NEXTAUTH_URL=https://your-railway-domain.up.railway.app
GITHUB_OAUTH_SCOPES=read:user user:email repo admin:repo_hook
```

9. Update the GitHub OAuth app:

- Homepage URL: `https://your-railway-domain.up.railway.app`
- Authorization callback URL: `https://your-railway-domain.up.railway.app/api/auth/github/callback`

10. Deploy the web service and worker.

## Smoke Test

After deployment:

1. Open `https://your-railway-domain.up.railway.app/api/health/db`.
2. Confirm it returns database connected.
3. Sign in with GitHub.
4. Load repos.
5. Connect a test repo.
6. Confirm historical import completes.
7. Click `Index project`.
8. Ask Codebase Q&A:

```text
How does repo connection work?
Where are webhook events processed?
How does codebase indexing work?
```

## Notes

Nginx is useful for local Docker Compose, but Railway provides the public HTTP routing for production. Only the Next.js web service needs a public URL.

## Vercel + Neon + Upstash + GitHub Actions — $0 forever, no credit card

This is the recommended path if you don't want to give any cloud provider a card at
all. Azure's free Postgres tier only lasts 12 months *and only on a Free Trial
subscription*, which itself expires after 30 days/$200 credit unless you add a payment
method — that's a real risk of an unexpected bill later. Everything below is free with
no time limit and no card on file anywhere:

| Piece | Where | Cost | Card required? |
|---|---|---|---|
| Next.js app + API routes | Vercel (Hobby) | Free forever | No |
| Postgres + pgvector | [Neon](https://neon.tech) | Free forever (0.5 GB, autosuspends when idle) | No |
| Redis | [Upstash](https://upstash.com) | Free forever (10K commands/day) | No |
| BullMQ worker | GitHub Actions (scheduled workflow) | Free forever (2,000 min/mo on a private repo, unlimited on a public one) | No |

**The trade-off**: instead of an always-on worker process, `.github/workflows/worker.yml`
runs the existing worker for up to 4 minutes, then exits. It's triggered two ways:

1. **On demand** — the app itself calls the GitHub API to start the workflow the moment
   a job is actually queued (webhook event, "Index project" click, connecting a repo).
   This is what makes it responsive enough for a live demo, and since this is a
   showcase project rather than something under constant traffic, it means the worker
   almost never runs when nobody's using the app — which keeps Actions minutes usage
   near zero even on a private repo.
2. **A cron fallback** every 6 hours, purely as a safety net in case the on-demand
   dispatch call ever fails (missing token, transient network error) — so a queued job
   never gets permanently stuck.

At this usage pattern the whole stack is genuinely **$0/month**: Vercel/Neon/Upstash
have no usage-based charges within their free tiers, and the worker runs maybe a few
minutes total per demo session instead of 24/7.

### 1. Neon (Postgres + pgvector)

- Go to [neon.tech](https://neon.tech) → sign in with GitHub → **Create a project**
- Name it `devpulse`, pick a region close to you
- Neon supports the `vector` extension out of the box — no allowlist step like Azure.
  It gets installed automatically the first time you run `npx prisma migrate deploy`
  (step 4 below), since the existing migrations already contain
  `CREATE EXTENSION IF NOT EXISTS vector;`.
- From the project dashboard, **Connection Details** gives you two connection strings:
  - The **pooled** one (has `-pooler` in the hostname) — use this as `DATABASE_URL` for
    Vercel, since serverless functions open/close connections constantly and Neon's
    pooler handles that far better than a direct connection would.
  - The **direct** (unpooled) one — use this only for running `prisma migrate deploy`
    locally (step 4) and in the GitHub Actions worker, since migrations and long-lived
    worker connections should bypass the pooler.

### 2. Redis — Upstash

Same as the Azure Portal guide below: [upstash.com](https://upstash.com) → sign in with
GitHub → **Create Database** → Regional → copy the `rediss://` connection string from the
**Details** tab. That's your full `REDIS_URL`.

### 3. GitHub Actions — the worker

- **Repo → Settings → Secrets and variables → Actions → New repository secret**, add:

  | Secret name | Value |
  |---|---|
  | `DATABASE_URL` | Neon **direct** (non-pooled) connection string |
  | `REDIS_URL` | Upstash connection string from step 2 |
  | `GH_OAUTH_CLIENT_ID` | your GitHub OAuth app's client ID |
  | `GH_OAUTH_CLIENT_SECRET` | your GitHub OAuth app's client secret |
  | `GH_WEBHOOK_SECRET` | any long random string, reused below |
  | `GROQ_API_KEY` | your Groq API key |
  | `GEMINI_API_KEY` | your Gemini API key (optional — enables real Code Q&A embeddings) |

  (Names avoid the `GITHUB_` prefix because GitHub reserves it — the workflow file maps
  these to the correctly-named env vars the app actually expects.)

- The workflow file `.github/workflows/worker.yml` is already in this repo — it runs
  on `workflow_dispatch` (triggered automatically by the app, see below) plus a
  `0 */6 * * *` cron fallback. You can also trigger it manually from the **Actions** tab
  any time.
- To let the app trigger it automatically, create a token: **GitHub → Settings →
  Developer settings → Fine-grained tokens → Generate new token**, scoped to only this
  repo, with repository permission **Actions: Read and write**. You'll add this as a
  Vercel env var (not a GitHub secret) in the next step, since it's the app calling
  *out* to GitHub, not GitHub calling the app.
- Pushing this repo to GitHub is enough for the cron fallback to start running even
  before you set up the dispatch token.

### 4. Vercel (the app) — via the web dashboard

Go to [vercel.com](https://vercel.com) → sign in with GitHub → **Add New… → Project** →
import your `devpulse` repo. Before clicking Deploy, expand **Environment Variables**:

```
DATABASE_URL=<Neon pooled connection string>
REDIS_URL=<Upstash connection string>
NEXTAUTH_SECRET=<any long random string>
NEXTAUTH_URL=https://<whatever-vercel-gives-you>.vercel.app
GITHUB_CLIENT_ID=<same as GH_OAUTH_CLIENT_ID above>
GITHUB_CLIENT_SECRET=<same as GH_OAUTH_CLIENT_SECRET above>
GITHUB_WEBHOOK_SECRET=<same as GH_WEBHOOK_SECRET above>
GROQ_API_KEY=<your groq api key>
GEMINI_API_KEY=<your gemini api key, optional>
GH_WORKFLOW_DISPATCH_TOKEN=<the fine-grained token from step 3>
GH_WORKFLOW_DISPATCH_REPO=<your-github-username>/devpulse
GH_WORKFLOW_DISPATCH_REF=master
```

The last three are what let the app trigger the worker immediately when a job is
queued, instead of waiting for the 6-hour cron fallback. If you skip them, everything
still works — jobs just wait for the next fallback run.

`NEXTAUTH_URL` isn't known until after the first deploy — deploy once with a placeholder,
then edit the env var to the real `https://<project>.vercel.app` domain and hit
**Redeploy** from the dashboard. `postinstall: prisma generate` already runs
automatically on Vercel's build.

### 5. Run migrations once

From this project directory, using Neon's **direct** connection string:

```bash
DATABASE_URL="<Neon direct connection string>" npx prisma migrate deploy
```

### 6. GitHub OAuth app

**GitHub → Settings → Developer settings → OAuth Apps** → your app (or a new one for
production) →

- Homepage URL: `https://<project>.vercel.app`
- Authorization callback URL: `https://<project>.vercel.app/api/auth/github/callback`

### 7. Smoke test

Same checklist as below. To confirm the worker is alive, check **Actions** tab → the
`Worker` workflow's latest run logs, or trigger one manually via `workflow_dispatch`
after connecting a repo.

## Vercel + Azure Setup (alternative — needs a credit card, has an expiring trial)

This split hosts the Next.js app (including its `app/api/*` routes, which run as Vercel serverless functions) on Vercel, and the stateful services Vercel can't run — Postgres+pgvector, Redis, and the always-on BullMQ worker loop — on Azure.

### 1. Azure resources

Requires the [Azure CLI](https://learn.microsoft.com/cli/azure/install-azure-cli), logged in (`az login`), with a subscription selected. Run once to create everything:

```bash
RG=devpulse-rg
LOCATION=eastus
PG_NAME=devpulse-pg-$RANDOM
REDIS_NAME=devpulse-redis-$RANDOM
ACR_NAME=devpulseacr$RANDOM
CAPP_ENV=devpulse-env
DB_PASSWORD='Set-A-Strong-Password-1!'

az group create --name $RG --location $LOCATION

# Postgres Flexible Server with pgvector
az postgres flexible-server create \
  --resource-group $RG --name $PG_NAME --location $LOCATION \
  --admin-user devpulse --admin-password "$DB_PASSWORD" \
  --sku-name Standard_B1ms --tier Burstable --version 16 \
  --storage-size 32 --public-access 0.0.0.0-255.255.255.255

az postgres flexible-server parameter set \
  --resource-group $RG --server-name $PG_NAME \
  --name azure.extensions --value vector

az postgres flexible-server db create \
  --resource-group $RG --server-name $PG_NAME --database-name devpulse

# Redis (Basic tier)
az redis create \
  --resource-group $RG --name $REDIS_NAME --location $LOCATION \
  --sku Basic --vm-size c0

# Container registry + Container Apps environment for the worker
az acr create --resource-group $RG --name $ACR_NAME --sku Basic --admin-enabled true
az containerapp env create --resource-group $RG --name $CAPP_ENV --location $LOCATION
```

Then enable the `vector` extension inside the database itself (connect with `psql` using the connection string from the next step):

```sql
CREATE EXTENSION IF NOT EXISTS vector;
```

Build and push the worker image, then deploy it as a Container App with no public ingress:

```bash
az acr build --registry $ACR_NAME --image devpulse-worker:latest --file Dockerfile.worker .

az containerapp create \
  --resource-group $RG --name devpulse-worker --environment $CAPP_ENV \
  --image "$ACR_NAME.azurecr.io/devpulse-worker:latest" \
  --registry-server "$ACR_NAME.azurecr.io" \
  --min-replicas 1 --max-replicas 1 --ingress disabled \
  --env-vars \
    DATABASE_URL="postgresql://devpulse:$DB_PASSWORD@$PG_NAME.postgres.database.azure.com:5432/devpulse?sslmode=require" \
    REDIS_URL="rediss://:$(az redis list-keys -g $RG -n $REDIS_NAME --query primaryKey -o tsv)@$REDIS_NAME.redis.cache.windows.net:6380" \
    GITHUB_CLIENT_ID="<github oauth client id>" \
    GITHUB_CLIENT_SECRET="<github oauth client secret>" \
    GITHUB_WEBHOOK_SECRET="<random long secret>" \
    GROQ_API_KEY="<groq api key>" \
    GEMINI_API_KEY="<gemini api key, optional>"
```

Note the two connection strings printed above (`DATABASE_URL`, `REDIS_URL`) — Vercel needs the same values.

### 2. Vercel (the app)

```bash
vercel login
vercel link
vercel env add DATABASE_URL production
vercel env add REDIS_URL production
vercel env add NEXTAUTH_SECRET production
vercel env add NEXTAUTH_URL production        # https://<your-project>.vercel.app
vercel env add GITHUB_CLIENT_ID production
vercel env add GITHUB_CLIENT_SECRET production
vercel env add GITHUB_WEBHOOK_SECRET production
vercel env add GROQ_API_KEY production
vercel env add GEMINI_API_KEY production   # optional
vercel --prod
```

Vercel builds directly from the repo (it ignores the `Dockerfile`/`Dockerfile.worker`, which are only used for the Azure worker and local Docker Compose). The `postinstall: prisma generate` script in `package.json` runs automatically during Vercel's install step so `next build` has Prisma Client types available.

Run migrations against the Azure database once before first traffic (from your machine, with `DATABASE_URL` pointed at Azure):

```bash
DATABASE_URL="postgresql://devpulse:$DB_PASSWORD@$PG_NAME.postgres.database.azure.com:5432/devpulse?sslmode=require" npx prisma migrate deploy
```

### 3. GitHub OAuth app

Update the callback URLs to the Vercel domain:

- Homepage URL: `https://<your-project>.vercel.app`
- Authorization callback URL: `https://<your-project>.vercel.app/api/auth/github/callback`

Connecting a repo installs a webhook pointed at `https://<your-project>.vercel.app/api/github/webhook` automatically.

### 4. Smoke test

Same checklist as the Railway smoke test above, against the Vercel domain. Additionally confirm the worker is running: `az containerapp logs show --resource-group $RG --name devpulse-worker --follow` should show it picking up jobs after you connect a repo or click "Index project".

## Vercel + Azure Setup — Portal-only (no CLI), free-tier-first

Same architecture as above, but every Azure resource is created by clicking through
[portal.azure.com](https://portal.azure.com) instead of running `az` commands. This
version is also chosen to cost **$0** wherever Azure doesn't offer a genuine free tier:

| Piece | Where | Cost |
|---|---|---|
| Next.js app + API routes | Vercel | Free (Hobby plan) |
| Postgres + pgvector | Azure Postgres Flexible Server, B1ms Burstable | Free for 12 months — **only if your Azure subscription is still on Free Trial**; bills ~$12-15/mo on Pay-As-You-Go |
| Redis | Upstash (not Azure Cache for Redis, which has no free tier) | Free (10K commands/day) |
| Worker container image | Docker Hub (not Azure Container Registry, which has no free tier) | Free (public repo) |
| Worker compute | Azure Container Apps | Free — always-on monthly allowance (180K vCPU-seconds), not just a 12-month trial; running one small worker 24/7 may edge slightly past it, at most a few dollars/month |

Confirm which subscription type you're on (Portal → **Subscriptions**) before relying on
the Postgres line being free.

### 1. Resource group

Portal → **Resource groups** → **Create**. Name: `devpulse-rg`. Region: pick one close to
you (e.g. `East US`) and use the **same region** for every resource below — cross-region
adds latency and, for some services, isn't allowed.

### 2. PostgreSQL Flexible Server (with pgvector)

Portal → **Create a resource** → search **Azure Database for PostgreSQL flexible server** → Create.

- Resource group: `devpulse-rg`
- Server name: anything globally unique, e.g. `devpulse-pg-<yourname>`
- Region: same as the resource group
- PostgreSQL version: **16**
- Workload type: **Development** (gives you the cheap Burstable B1ms tier)
- Authentication: Postgres auth only — admin username `devpulse`, set a strong password (save it)
- Networking tab: **Public access**, then under firewall rules check **"Allow public access from any Azure service"** and also add a rule allowing `0.0.0.0` – `255.255.255.255`. This is required because Vercel serverless functions don't have a fixed outbound IP to allowlist.
- Create, and wait (~5-10 min).

Once it's up:

- Go to the server → **Settings → Server parameters** → search `azure.extensions` → in the value dropdown, check **VECTOR** → Save (this may trigger a brief restart).
- Go to **Settings → Databases** → **Add** → name it `devpulse`.
- Note the connection info from **Overview**: server name (`<name>.postgres.database.azure.com`), admin username, and the password you set. Your `DATABASE_URL` is:
  `postgresql://devpulse:<password>@<name>.postgres.database.azure.com:5432/devpulse?sslmode=require`

The `vector` extension being *allowed* isn't the same as it being *installed* in the
database — that happens automatically the first time you run `npx prisma migrate deploy`
(one of the existing migrations runs `CREATE EXTENSION IF NOT EXISTS vector;`), which you'll
do from your own machine in step 6. No `psql`/pgAdmin needed.

### 3. Redis — Upstash (free tier, not Azure Cache for Redis)

Azure Cache for Redis has no free tier (~$16/mo minimum even on Basic). Upstash's free
tier (10K commands/day) is genuinely free and speaks the normal Redis protocol, so BullMQ
needs zero code changes — it's just a different `REDIS_URL`.

- Go to [upstash.com](https://upstash.com) → sign in with GitHub (fastest) → **Create Database**
- Name: `devpulse`, type **Regional** (not Global — cheaper/simpler, fine for this workload),
  region close to your other resources
- Once created, go to the database's **Details** tab and copy the **`rediss://` connection
  string** shown there (it already includes the password) — that's your full `REDIS_URL`,
  no assembly required.

### 4. Worker image — Docker Hub (free, built locally)

Since Docker Desktop is already on this machine, it's simpler to build and push the image
yourself than to spin up a paid Azure Container Registry.

- Create a free account at [hub.docker.com](https://hub.docker.com) if you don't have one
- **Account Settings → Personal access tokens → Generate new token** (read/write) — copy it,
  you won't see it again
- In a terminal, from this project directory:

```bash
docker login -u <your-dockerhub-username>
# paste the access token when prompted for a password

docker build -f Dockerfile.worker -t <your-dockerhub-username>/devpulse-worker:latest .
docker push <your-dockerhub-username>/devpulse-worker:latest
```

That pushes a public image (Docker Hub free tier = public repos only, which is fine — the
image has no secrets baked in, everything sensitive is injected as environment variables
at container-run time in the next step).

### 5. Container App for the worker

Portal → **Create a resource** → search **Container Apps** → Create.

- Resource group: `devpulse-rg`, same region
- Container app name: `devpulse-worker`
- Container Apps Environment: **Create new** (defaults are fine)
- On the **Container** tab: uncheck "Use quickstart image", then:
  - Image source: **Docker Hub or other registries**
  - Image and tag: `<your-dockerhub-username>/devpulse-worker:latest`
  - Registry login server: leave as the default Docker Hub option, no credentials needed
    since the image is public
- On the **Ingress** tab: **Disable** ingress entirely — this is a background worker with
  no HTTP endpoint.
- After creation, go to the Container App → **Application → Containers → Edit and deploy**
  → **Environment variables**, add:

  | Name | Value |
  |---|---|
  | `DATABASE_URL` | from step 2 |
  | `REDIS_URL` | from step 3 |
  | `GITHUB_CLIENT_ID` | your GitHub OAuth app's client ID |
  | `GITHUB_CLIENT_SECRET` | your GitHub OAuth app's client secret |
  | `GITHUB_WEBHOOK_SECRET` | any long random string, reused below |
  | `GROQ_API_KEY` | your Groq API key |
  | `GEMINI_API_KEY` | your Gemini API key (optional — enables real Code Q&A embeddings) |

- Go to **Application → Scale** and set **Min replicas: 1, Max replicas: 1** — this is a
  single always-on worker, not something that should scale to zero or fan out.
- Save/deploy the revision.

### 6. Vercel (the app) — via the web dashboard, no CLI

Go to [vercel.com](https://vercel.com), sign in (GitHub sign-in is easiest since it's the
same account that owns the repo) → **Add New… → Project** → import `sparshgupta27/devpulse`.

Before clicking Deploy, expand **Environment Variables** and add:

```
DATABASE_URL=<from step 2>
REDIS_URL=<from step 3>
NEXTAUTH_SECRET=<any long random string>
NEXTAUTH_URL=https://<whatever-vercel-gives-you>.vercel.app
GITHUB_CLIENT_ID=<same as the worker's>
GITHUB_CLIENT_SECRET=<same as the worker's>
GITHUB_WEBHOOK_SECRET=<same as the worker's>
GROQ_API_KEY=<your groq api key>
GEMINI_API_KEY=<your gemini api key, optional>
```

`NEXTAUTH_URL` is awkward the first time since you don't know the domain until after the
first deploy — deploy once with a placeholder, then edit the env var to the real
`https://<project>.vercel.app` domain Vercel assigns and redeploy (Vercel's dashboard has
a "Redeploy" button, no CLI needed). The `postinstall: prisma generate` script already in
`package.json` runs automatically on Vercel's build, no extra config needed there.

### 7. Run migrations once

This one step still needs your local terminal — there's no portal equivalent for running
a database migration. From this project directory:

```bash
DATABASE_URL="postgresql://devpulse:<password>@<name>.postgres.database.azure.com:5432/devpulse?sslmode=require" npx prisma migrate deploy
```

### 8. GitHub OAuth app

**GitHub → Settings → Developer settings → OAuth Apps** → your app (or create a new one
for production, separate from your local-dev one) →

- Homepage URL: `https://<project>.vercel.app`
- Authorization callback URL: `https://<project>.vercel.app/api/auth/github/callback`

### 9. Smoke test

Same checklist as the Railway smoke test earlier in this file, against the Vercel domain.
To check the worker is alive: Container App → **Monitoring → Log stream**, connect a repo
or click "Index project" in the app, and confirm job logs appear.
