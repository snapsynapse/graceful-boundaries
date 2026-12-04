/**
 * Graceful Boundaries middleware for Express.
 *
 * Drop-in Level 2 conformance (Level 4 with proactiveHeaders: true):
 *   - structured refusals on 429 (error, detail, limit, retryAfterSeconds, why)
 *   - limits discovery endpoint at /api/limits
 *   - optional RateLimit / RateLimit-Policy headers on success
 *
 * No dependencies. In-memory fixed-window counters — suitable for a single
 * process. For multi-instance deployments back the counter with your shared
 * store (Redis, etc.); only `take()` needs to change.
 *
 * Spec: https://gracefulboundaries.dev/spec.md
 * Schemas: https://gracefulboundaries.dev/schema/
 *
 * Usage:
 *   const { gracefulBoundaries } = require("./graceful-boundaries");
 *   const gb = gracefulBoundaries({
 *     service: "My API",
 *     description: "What this service does.",
 *     conformance: "level-2",
 *     limits: {
 *       search: {
 *         endpoint: "/api/search",
 *         method: "GET",
 *         limits: [{
 *           type: "ip-rate",
 *           maxRequests: 60,
 *           windowSeconds: 3600,
 *           description: "60 searches per IP per hour.",
 *         }],
 *         why: "Rate limits keep this free service available for everyone.",
 *       },
 *     },
 *   });
 *   app.get("/api/limits", gb.limitsEndpoint);
 *   app.get("/api/search", gb.protect("search"), searchHandler);
 */

const SWEEP_INTERVAL_MS = 60000;

function gracefulBoundaries(config) {
  const { service, description, conformance, limits, proactiveHeaders = false, maxTrackedKeys = 10000 } = config;
  const windows = new Map(); // key -> { count, resetAt }, oldest first
  let lastSweep = 0;

  if (!Number.isInteger(maxTrackedKeys) || maxTrackedKeys < 1) {
    throw new Error("maxTrackedKeys must be a positive integer.");
  }

  // Keep the counter map bounded. Expired entries are swept at most once a
  // minute, and at capacity the oldest entry is dropped. Without this every
  // new caller address adds an entry that is never removed, and the rate
  // limiter becomes a way to exhaust memory. Dropping the oldest entry means
  // a caller who can mint unlimited addresses can reset counters: enforce
  // real limits in a shared store, keyed on a network prefix.
  function makeRoom(now) {
    if (now - lastSweep >= SWEEP_INTERVAL_MS) {
      lastSweep = now;
      for (const [key, entry] of windows) {
        if (now >= entry.resetAt) windows.delete(key);
      }
    }
    while (windows.size >= maxTrackedKeys) {
      windows.delete(windows.keys().next().value);
    }
  }

  function take(bucketKey, maxRequests, windowSeconds, now) {
    const entry = windows.get(bucketKey);
    if (!entry || now >= entry.resetAt) {
      windows.delete(bucketKey);
      makeRoom(now);
      windows.set(bucketKey, { count: 1, resetAt: now + windowSeconds * 1000 });
      return { allowed: true, remaining: maxRequests - 1, resetSeconds: windowSeconds };
    }
    const resetSeconds = Math.ceil((entry.resetAt - now) / 1000);
    if (entry.count >= maxRequests) {
      return { allowed: false, remaining: 0, resetSeconds };
    }
    entry.count++;
    return { allowed: true, remaining: maxRequests - entry.count, resetSeconds };
  }

  // Every rule in entry.limits is published by the limits endpoint, so every
  // rule is enforced: each as a per-caller request count over its window.
  function entryFor(limitKey) {
    const entry = limits[limitKey];
    if (!entry) throw new Error(`Unknown limit key: ${limitKey}`);
    if (!Array.isArray(entry.limits) || entry.limits.length === 0) {
      throw new Error(`Limit "${limitKey}" declares no rules.`);
    }
    for (const rule of entry.limits) {
      if (!(rule.maxRequests > 0) || !(rule.windowSeconds > 0)) {
        throw new Error(`Limit "${limitKey}" has a rule without positive maxRequests and windowSeconds.`);
      }
    }
    return entry;
  }

  // The rule that decides the response: on refusal the one with the longest
  // wait, otherwise the one with the least remaining.
  function governs(candidate, current) {
    if (!current) return true;
    if (!candidate.allowed) return current.allowed || candidate.resetSeconds > current.resetSeconds;
    return current.allowed && candidate.remaining < current.remaining;
  }

  // Count the request against every rule. A request refused by one rule
  // still counts against the others.
  function takeAll(limitKey, rules, caller, now) {
    let governing = null;
    rules.forEach((rule, index) => {
      const result = take(`${limitKey}:${index}:${caller}`, rule.maxRequests, rule.windowSeconds, now);
      const candidate = { rule, ...result };
      if (governs(candidate, governing)) governing = candidate;
    });
    return governing;
  }

  function limitsEndpoint(req, res) {
    const body = { service, description, limits: {} };
    if (conformance) body.conformance = conformance;
    for (const [key, entry] of Object.entries(limits)) {
      body.limits[key] = {
        endpoint: entry.endpoint,
        method: entry.method,
        limits: entry.limits,
      };
      if (entry.note) body.limits[key].note = entry.note;
    }
    res.set("Cache-Control", "public, s-maxage=300");
    res.json(body);
  }

  function protect(limitKey) {
    const entry = entryFor(limitKey);

    return (req, res, next) => {
      const result = takeAll(limitKey, entry.limits, req.ip || "unknown", Date.now());
      const rule = result.rule;

      if (proactiveHeaders) {
        res.set("RateLimit", `limit=${rule.maxRequests}, remaining=${result.remaining}, reset=${result.resetSeconds}`);
        res.set("RateLimit-Policy", `${rule.maxRequests};w=${rule.windowSeconds}`);
      }

      if (result.allowed) return next();

      res.set("Retry-After", String(result.resetSeconds));
      const refusal = {
        error: "rate_limit_exceeded",
        detail: `${rule.description} Try again in ${result.resetSeconds} seconds.`,
        limit: rule.description.replace(/\.$/, ""),
        retryAfterSeconds: result.resetSeconds,
        why: entry.why || "Rate limits keep the service available for everyone and prevent abuse.",
      };
      if (entry.alternativeEndpoint) refusal.alternativeEndpoint = entry.alternativeEndpoint;
      if (entry.upgradeUrl) refusal.upgradeUrl = entry.upgradeUrl;
      if (entry.humanUrl) refusal.humanUrl = entry.humanUrl;
      res.status(429).json(refusal);
    };
  }

  /**
   * Structured non-429 refusal helper. Use for 400/401/403/404/500 bodies:
   *   return refuse(res, 404, {
   *     error: "result_not_found",
   *     detail: "No result exists for that id.",
   *     why: "Results expire 30 days after creation.",
   *   });
   */
  function refuse(res, status, body) {
    if (!body.error || !body.detail || !body.why) {
      throw new Error("Graceful Boundaries refusals require error, detail, and why.");
    }
    return res.status(status).json(body);
  }

  return { limitsEndpoint, protect, refuse };
}

module.exports = { gracefulBoundaries };
