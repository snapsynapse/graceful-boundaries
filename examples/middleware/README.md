# Middleware examples

Each example provides discovery and structured rate-limit refusals in one file. Cover other error paths in your application, add guidance where applicable and verify that proactive headers reflect actual counters before declaring a level.

| Framework | File | Runtime |
|---|---|---|
| Express | [express/](express/) | Node.js |
| FastAPI | [fastapi/](fastapi/) | Python |
| Cloudflare Workers | [workers/](workers/) | Workers |
| Hono | [hono/](hono/) | Workers, Node, Deno, Bun |

## What they share

- Config object mirrors the [limits discovery schema](https://gracefulboundaries.dev/schema/limits.schema.json): define limits once, serve them at `/api/limits`, enforce them on routes.
- 429 refusals carry all five Level 1 fields: `error`, `detail`, `limit`, `retryAfterSeconds`, `why`.
- A `refuse()` helper enforces the three core fields (`error`, `detail`, `why`) on every other error class.
- In-memory fixed-window counters by default, for demonstration; one function to swap for Redis or another shared store in production. The in-memory store is bounded, so it cannot grow without limit, but at capacity it drops the oldest counters.
- Every rule declared for a limit is enforced, not only the first, so the limits endpoint never advertises a rule the middleware ignores.
- Caller identity comes from the connection or from a proxy you have declared trusted, never from a request header a caller can set freely.

## What they deliberately leave out

- Authentication, key management, persistence — your stack decides those.
- Level 3 constructive guidance beyond the optional `alternativeEndpoint` / `upgradeUrl` / `humanUrl` pass-through fields, because cached-result URLs are application-specific.

## Verify your integration

Replace: https://your-service.example -> the deployed service origin you are authorized to check
Customize
```bash
npx graceful-boundaries check https://your-service.example
```

Use controlled refusal responses to verify Level 1 and Level 3. The passive check cannot establish either. See [CONFORMANCE.md](../../CONFORMANCE.md).
