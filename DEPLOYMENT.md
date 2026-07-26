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
