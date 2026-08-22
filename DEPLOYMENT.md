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

## Vercel + Azure Setup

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
    GROQ_API_KEY="<groq api key>"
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
