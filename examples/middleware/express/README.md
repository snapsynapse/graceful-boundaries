# Graceful Boundaries for Express

This example serves discovery, structured rate-limit refusals and proactive headers. Verify your service’s other error paths and guidance before declaring Level 4.

## Install

Copy [graceful-boundaries.js](graceful-boundaries.js) into your project. No dependencies.

## Wire it up

```js
const express = require("express");
const { gracefulBoundaries } = require("./graceful-boundaries");

const app = express();

const gb = gracefulBoundaries({
  service: "My API",
  description: "What this service does.",
  conformance: "level-4",
  proactiveHeaders: true,
  limits: {
    search: {
      endpoint: "/api/search",
      method: "GET",
      limits: [{
        type: "ip-rate",
        maxRequests: 60,
        windowSeconds: 3600,
        description: "60 searches per IP per hour.",
      }],
      why: "Rate limits keep this free service available for everyone.",
      humanUrl: "https://example.com/contact",
    },
  },
});

app.get("/api/limits", gb.limitsEndpoint);
app.get("/api/search", gb.protect("search"), (req, res) => {
  res.json({ results: [] });
});
```

## Structured non-429 refusals

```js
app.get("/api/result", (req, res) => {
  const result = store.get(req.query.id);
  if (!result) {
    return gb.refuse(res, 404, {
      error: "result_not_found",
      detail: `No result exists for ${req.query.id}. It may have expired.`,
      why: "Results are kept for 30 days after creation.",
      scanAvailable: true,
      scanUrl: `/api/search?q=${encodeURIComponent(req.query.id)}`,
    });
  }
  res.json(result);
});
```

## Verify

Replace: https://your-service.example -> the authorized service origin
Customize
```bash
npx graceful-boundaries check https://your-service.example
```

## Production notes

- Counters are in-memory and per-process. Behind a load balancer, back `take()` with a shared store (Redis `INCR` with `EXPIRE` is the usual swap).
- Configure Express `trust proxy` for only the proxy addresses or exact hop topology you control, so `req.ip` reflects the caller. Do not enable blanket trust when callers can reach the app directly or traverse fewer proxies: forwarding headers may then be caller-controlled. Without proxy handling every caller shares the proxy's address and one bucket.
- The in-memory store is for demonstration. It is bounded: expired counters are swept once a minute and at most `maxTrackedKeys` (default 10,000) are kept, with the oldest dropped first. A caller who can rotate through many addresses can therefore reset counters; enforce real limits in a shared store keyed on a network prefix.
- Every rule in a limit's `limits` array is enforced, each as a per-caller request count over its window. On refusal the response describes the rule with the longest wait. Rule types that mean something other than a request count (cost, concurrency, dedup) need their own enforcement before you publish them.
- Check [discovery](https://gracefulboundaries.dev/schema/limits.schema.json), [refusal](https://gracefulboundaries.dev/schema/refusal.schema.json) and [429](https://gracefulboundaries.dev/schema/refusal-429.schema.json) bodies against the published schemas.
