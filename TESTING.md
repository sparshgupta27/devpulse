# DevPulse Pre-Deployment Test Checklist

Run through this before every deploy. Items marked **[auto]** can be run as
commands; everything else is manual clicking in the browser. Test in both
light and dark mode (theme toggle, top-right) wherever the UI is involved.

## 0. Build sanity & automated tests **[auto]**

```bash
npm run typecheck
npm run lint
npm test              # unit tests (tests/unit) - no external services needed
npm run build
npm run test:integration   # requires a disposable Postgres+Redis, see below
```

`npm run test:all` runs unit + integration together. CI (`.github/workflows/ci.yml`)
runs this exact sequence against real Postgres/Redis service containers on every
push and PR - a red CI run means don't deploy.

**Unit tests** (`tests/unit/`) cover pure logic with no I/O or mocked I/O:
the codebase dependency graph parser/resolver (`lib/depgraph.ts` - including
regression tests for the tsconfig `@/*` alias-resolution bug and the
comment-stripper-corrupting-JSON bug found this session), webhook signature
verification, session cookie signing, the repo file chunker (against real
temp-directory fixtures), the Redis `cachedFetch` wrapper (hit/miss/failure
paths), and the Groq LLM integration (mocked SDK).

**Integration tests** (`tests/integration/`) boot the actual production build
(`next start`) against a disposable test database and drive it over real HTTP
- this is the only way to exercise `next/headers` session handling correctly,
since importing route handlers directly outside of Next's request context
doesn't work. To run them locally, stand up a throwaway Postgres+pgvector and
Redis first:

```bash
docker run -d --name devpulse-test-pg -e POSTGRES_DB=devpulse_test \
  -e POSTGRES_USER=devpulse -e POSTGRES_PASSWORD=devpulse \
  -p 55434:5432 pgvector/pgvector:pg16
docker run -d --name devpulse-test-redis -p 6381:6379 redis:7-alpine

npx prisma migrate deploy \
  --schema prisma/schema.prisma
# (with DATABASE_URL pointed at the container above, e.g. via a one-off env var:
#  DATABASE_URL="postgresql://devpulse:devpulse@127.0.0.1:55434/devpulse_test?schema=public" npx prisma migrate deploy)

npm run test:integration
```

The test file defaults to exactly those ports (`TEST_DATABASE_URL`/`TEST_REDIS_URL`
env vars override them). Tear the containers down with
`docker rm -f devpulse-test-pg devpulse-test-redis` when done - they're
disposable, not part of your regular dev stack.

## 1. Environment & config

- [ ] `.env` has real values for `DATABASE_URL`, `REDIS_URL`, `NEXTAUTH_SECRET`,
      `NEXTAUTH_URL`, `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`,
      `GITHUB_WEBHOOK_SECRET`, `GEMINI_API_KEY`, `GROQ_API_KEY`
- [ ] `GEMINI_API_KEY` actually authenticates — quick check:
      `curl -s -o /dev/null -w "%{http_code}\n" "https://generativelanguage.googleapis.com/v1beta/models?key=$GEMINI_API_KEY"`
      should return `200`, not `400`/`403`
- [ ] `GROQ_API_KEY` actually authenticates — quick check:
      `curl -s -o /dev/null -w "%{http_code}\n" https://api.groq.com/openai/v1/models -H "Authorization: Bearer $GROQ_API_KEY"`
      should return `200`, not `401`
- [ ] GitHub OAuth App's callback URL matches `NEXTAUTH_URL` exactly
      (`<NEXTAUTH_URL>/api/auth/github/callback`)
- [ ] `npm run prisma:generate` succeeds and `npx prisma migrate deploy`
      applies cleanly against the target database
- [ ] Postgres has the `vector` extension enabled (`CREATE EXTENSION IF NOT
      EXISTS vector;`) — required for `CodeChunk.embedding`
- [ ] `npm run worker` starts without error and logs `GitHub event worker
      started` — **the app is non-functional for repo data without this
      running alongside it**

## 2. Auth (GitHub OAuth)

- [ ] "Sign in with GitHub" redirects to GitHub and back to
      `/?auth=connected`
- [ ] Signed-in identity (avatar, name, `@login`) renders correctly in the
      GitHub Connection card
- [ ] "Sign out" clears the session and reverts the UI to signed-out state
- [ ] Reloading the page after sign-in keeps the session (cookie persists)

## 3. Repo connection & backfill

- [ ] "Load repos" lists the signed-in user's GitHub repos
- [ ] "Connect repo" on a real repo: webhook installs (or shows "webhook
      needs attention" if no public tunnel — expected locally)
- [ ] Import status counter increases (PRs / file changes) and reaches
      `complete` without the worker being restarted
- [ ] Newly connected repo appears in the repo switcher dropdown
- [ ] Demo data still works: `npm run seed:demo` then confirm the three
      `demo-team/*` repos show data with no GitHub connection required

## 4. Insights tool (on the repo workspace page, Insights tab)

- [ ] Selecting a repo auto-loads all four tabs; each tab's badge (if any)
      renders inline in the tab bar without needing to click into it
- [ ] "This week": verdict sentence has real PR/author counts, trend arrow
      (up/down/flat) shows only when a prior-window comparison exists,
      evidence table shows period-by-period opened/merged counts
- [ ] "Stalled PRs": badge is PASS with 0 stalled, WARN/FAIL scale with
      count; verdict cites the repo's own p75 merge time, not a fixed
      number; shows the "not enough merge history" verdict (no badge) for a
      freshly-connected repo with < 3 merged PRs
- [ ] "Review latency": verdict names the slowest author and their ratio to
      the repo median, or the "even across authors" fallback when no author
      exceeds 1.2×; shows the "not enough reviewed PRs" verdict when the
      repo has < 5 reviewed PRs in the window
- [ ] "Single-owner files": verdict percentage and evidence table both scope
      to the selected window; sole-owner files are ranked by commit count
      descending
- [ ] 7d / 30d / 90d window buttons re-fetch all four tabs and change the
      verdicts
- [ ] Switching repos via the repo switcher swaps all four verdicts
- [ ] Switching theme (light ⇄ dark) keeps every tab readable — no leftover
      hardcoded colors that clash with either background

## 5. Repo picker & navigation

- [ ] `/` lists connected repos as cards (plus the three seeded `demo-team/*`
      repos); clicking one navigates to `/repo/<id>`
- [ ] `/repo/<id>` renders the workspace: repo name, three tabs (Code Chat /
      Insights / Structure Graph), Code Chat active by default
- [ ] The repo switcher dropdown (top nav, both pages) lists connected repos
      and navigates directly to `/repo/<id>` on selection
- [ ] Visiting `/repo/<id>` for a repo you don't have access to (and isn't a
      demo repo) returns a 404, not a crash
- [ ] Switching tabs (Code Chat ⇄ Insights ⇄ Structure Graph) preserves each
      tab's state (e.g. a Code Chat answer is still there after visiting
      Insights and coming back) — tabs are kept mounted, not unmounted

## 6. Codebase Q&A

- [ ] Opening a repo's workspace (Code Chat is the default tab) **auto-starts
      indexing** with no button click (status goes Checking → Indexing →
      `Indexed N code chunks`)
- [ ] Switching away and back to an already-indexed repo shows the chunk
      count immediately, without re-indexing
- [ ] "Re-index" button forces a fresh index run
- [ ] "Ask" with a real question returns an answer with cited
      `file:startLine-endLine` sources and similarity percentages
- [ ] Asking with < 3 characters shows the validation message, not a crash
- [ ] If `GEMINI_API_KEY` or `GROQ_API_KEY` is invalid/missing, "Ask" shows a
      clean error message (not a raw stack trace or a JSON-parse crash)

## 7. Codebase Structure Graph

- [ ] Clicking the **Structure Graph** tab **auto-loads** the graph with no
      button click
- [ ] Node/edge count in the header looks plausible for the repo size (a
      near-zero edge count for a repo that uses path aliases like `@/` is a
      red flag — check `tsconfig.json`/`jsconfig.json` `paths` resolution)
- [ ] Clicking a node highlights its direct dependencies/dependents and dims
      everything else; clicking empty canvas clears the selection
- [ ] Pan, zoom, and the minimap all work
- [ ] "Reload graph" forces a fresh fetch (bypasses the 30-minute cache)
- [ ] Large repos: `truncated` flag shows in the status text when the
      300-file cap is hit

## 8. Webhook (only testable with a public URL — ngrok locally, or the real
   deployed domain)

- [ ] Pushing a commit to the connected repo triggers a webhook delivery
      (check GitHub repo Settings → Webhooks → Recent Deliveries for `200`)
- [ ] New commit shows up in Hot Files / PR Timeline without a manual
      reconnect
- [ ] Opening/merging a PR updates PR Velocity and PR Timeline

## 9. Worker / queue **[auto]**

- [ ] Worker log shows jobs completing (`Job <type>-<repoId>-<ts>
      completed`) with no repeated failures
- [ ] Killing and restarting the worker mid-job doesn't corrupt state — the
      job retries (BullMQ: 3 attempts, exponential backoff) rather than
      silently vanishing

## 10. Error & edge cases

- [ ] Visiting the app fully signed out with no demo data shows sensible
      empty states everywhere (no crashes, no "undefined")
- [ ] Disconnecting the network mid-request (e.g. GitHub API fetch) fails
      gracefully with a status message, not an unhandled exception
- [ ] Redis unavailable: `cachedFetch` falls back to computing fresh instead
      of hanging or crashing (check `/api/codebase/search` and
      `/api/codebase/graph` still respond)
- [ ] Postgres unavailable: `/api/health/db` reports the failure instead of
      hanging

## 11. Post-deploy smoke test

Once deployed (Vercel + Azure, or Railway — see `DEPLOYMENT.md`):

- [ ] `<domain>/api/health/db` reports connected
- [ ] Sign in with GitHub works against the **production** OAuth app
      (separate callback URL from local dev)
- [ ] Connect a real repo end-to-end, confirm backfill completes (worker is
      actually running as its own deployed service, not just locally)
- [ ] Codebase Q&A indexes and answers a question in production
- [ ] Codebase Structure Graph loads for a production-connected repo
- [ ] Webhook delivery succeeds against the production URL (GitHub webhook
      settings show `200`, not `timeout`/`connection refused`)
