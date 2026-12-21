#!/usr/bin/env node

/**
 * Graceful Boundaries middleware example tests.
 *
 * Exercises the Express, Hono, and Cloudflare Workers examples in
 * examples/middleware/ with mock request objects and validates their outputs
 * against the shared checker functions, so the published examples cannot
 * drift from the spec. It also holds the properties a rate limiter must not
 * lose: caller identity that the caller cannot forge, a bounded counter
 * store, and enforcement of every published rule. The FastAPI example needs
 * FastAPI to run. This suite checks its structure. Separate Python tests
 * exercise the running application in examples/middleware/fastapi/.
 *
 * Usage: node evals/test-middleware-examples.js
 */

const { gracefulBoundaries } = require("../examples/middleware/express/graceful-boundaries.js");
const { checkRefusalBody, checkLimitsBody } = require("./check.js");

let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
    console.log(`PASS  ${name}`);
    passed++;
  } catch (error) {
    console.log(`FAIL  ${name}: ${error.message}`);
    failed++;
  }
}

function assert(condition, message) {
  if (!condition) throw new Error(message || "Assertion failed");
}

const asyncTests = [];
function testAsync(name, fn) {
  asyncTests.push([name, fn]);
}

function mockRes() {
  const res = {
    headers: {},
    statusCode: 200,
    body: null,
    set(key, value) {
      if (typeof key === "object") Object.assign(this.headers, key);
      else this.headers[key] = value;
      return this;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
  return res;
}

function makeGb(overrides = {}) {
  return gracefulBoundaries({
    service: "Example API",
    description: "Test service.",
    conformance: "level-2",
    limits: {
      search: {
        endpoint: "/api/search",
        method: "GET",
        limits: [
          {
            type: "ip-rate",
            maxRequests: 2,
            windowSeconds: 60,
            description: "2 searches per IP per minute.",
          },
        ],
        why: "Keeps the test service available.",
        humanUrl: "https://example.com/contact",
      },
    },
    ...overrides,
  });
}

// ─── Discovery endpoint ──────────────────────────────────────────

test("Express limitsEndpoint emits a valid discovery body", () => {
  const gb = makeGb();
  const res = mockRes();
  gb.limitsEndpoint({}, res);
  const result = checkLimitsBody(res.body);
  assert(result.isValid, `discovery body invalid: ${JSON.stringify(result.problems || result)}`);
  assert(res.headers["Cache-Control"].includes("s-maxage"), "should set cacheable header");
});

// ─── Rate limiting and refusal shape ─────────────────────────────

test("Express protect allows requests under the limit", () => {
  const gb = makeGb();
  const handler = gb.protect("search");
  let nextCalled = false;
  handler({ ip: "1.2.3.4" }, mockRes(), () => { nextCalled = true; });
  assert(nextCalled, "first request should pass through");
});

test("Express protect returns a conformant 429 refusal over the limit", () => {
  const gb = makeGb();
  const handler = gb.protect("search");
  const req = { ip: "5.6.7.8" };
  handler(req, mockRes(), () => {});
  handler(req, mockRes(), () => {});
  const res = mockRes();
  let nextCalled = false;
  handler(req, res, () => { nextCalled = true; });
  assert(!nextCalled, "third request should be refused");
  assert(res.statusCode === 429, `expected 429, got ${res.statusCode}`);
  assert(res.headers["Retry-After"], "should set Retry-After header");
  const result = checkRefusalBody(res.body);
  assert(result.hasRequiredFields, `refusal missing required fields: ${JSON.stringify(res.body)}`);
  assert(result.hasConstructiveFields, "refusal should include the configured humanUrl");
});

test("Express refusals are isolated per caller", () => {
  const gb = makeGb();
  const handler = gb.protect("search");
  handler({ ip: "9.9.9.9" }, mockRes(), () => {});
  handler({ ip: "9.9.9.9" }, mockRes(), () => {});
  let nextCalled = false;
  handler({ ip: "8.8.8.8" }, mockRes(), () => { nextCalled = true; });
  assert(nextCalled, "different IP should not share the bucket");
});

// ─── Proactive headers (Level 4) ─────────────────────────────────

test("Express proactiveHeaders stamps RateLimit headers on success", () => {
  const gb = makeGb({ proactiveHeaders: true });
  const handler = gb.protect("search");
  const res = mockRes();
  handler({ ip: "2.2.2.2" }, res, () => {});
  assert(/limit=2, remaining=1, reset=\d+/.test(res.headers.RateLimit), `bad RateLimit header: ${res.headers.RateLimit}`);
  assert(res.headers["RateLimit-Policy"] === "2;w=60", `bad RateLimit-Policy: ${res.headers["RateLimit-Policy"]}`);
});

// ─── refuse() helper ─────────────────────────────────────────────

test("Express refuse() enforces core fields", () => {
  const gb = makeGb();
  let threw = false;
  try {
    gb.refuse(mockRes(), 404, { error: "not_found", detail: "Missing why." });
  } catch (e) {
    threw = true;
  }
  assert(threw, "refuse without why should throw");

  const res = mockRes();
  gb.refuse(res, 404, {
    error: "not_found",
    detail: "No such resource.",
    why: "Results expire after 30 days.",
  });
  assert(res.statusCode === 404, "should set status");
  assert(res.body.why, "should pass body through");
});

// ─── Every declared rule is enforced (Express) ───────────────────

const TWO_RULES = {
  search: {
    endpoint: "/api/search",
    method: "GET",
    limits: [
      { type: "ip-rate", maxRequests: 5, windowSeconds: 60, description: "5 searches per IP per minute." },
      { type: "ip-rate", maxRequests: 2, windowSeconds: 3600, description: "2 searches per IP per hour." },
    ],
    why: "Keeps the test service available.",
  },
};

test("Express enforces every rule, and the refusal describes the one that governs", () => {
  const gb = makeGb({ limits: TWO_RULES, proactiveHeaders: true });
  const handler = gb.protect("search");
  const req = { ip: "3.3.3.3" };
  const first = mockRes();
  handler(req, first, () => {});
  assert(/limit=2, remaining=1,/.test(first.headers.RateLimit), `headers should describe the tightest rule: ${first.headers.RateLimit}`);
  handler(req, mockRes(), () => {});
  const res = mockRes();
  let nextCalled = false;
  handler(req, res, () => { nextCalled = true; });
  assert(!nextCalled && res.statusCode === 429, "the second rule (2 per hour) must refuse the third request");
  assert(res.body.limit === "2 searches per IP per hour", `refusal should name the governing rule, got ${res.body.limit}`);
  assert(res.body.retryAfterSeconds > 60, "retryAfterSeconds must be the governing rule's wait");
  assert(checkRefusalBody(res.body).hasRequiredFields, "refusal must stay conformant");
});

test("Express rejects limits it cannot enforce at setup", () => {
  const broken = { search: { endpoint: "/api/search", method: "GET", limits: [{ type: "ip-rate", description: "No numbers." }] } };
  for (const [limits, key] of [[broken, "search"], [{ search: { endpoint: "/s", method: "GET", limits: [] } }, "search"], [TWO_RULES, "missing"]]) {
    let threw = false;
    try {
      makeGb({ limits }).protect(key);
    } catch (e) {
      threw = true;
    }
    assert(threw, `protect(${key}) should throw for an unenforceable limit`);
  }
});

// ─── The counter store is bounded (Express) ──────────────────────

test("Express keeps at most maxTrackedKeys counters, dropping the oldest", () => {
  const gb = makeGb({ maxTrackedKeys: 2 });
  const handler = gb.protect("search");
  const call = (ip) => {
    let allowed = false;
    handler({ ip }, mockRes(), () => { allowed = true; });
    return allowed;
  };
  assert(call("a") && call("a"), "caller a uses its two requests");
  assert(!call("a"), "caller a is now refused");
  // Two new callers fill the two slots; caller a's counter is the oldest and is dropped.
  assert(call("b") && call("c"), "new callers are still served at capacity");
  assert(call("a"), "caller a's counter was evicted, which shows the map did not grow past its cap");

  let threw = false;
  try {
    makeGb({ maxTrackedKeys: 0 });
  } catch (e) {
    threw = true;
  }
  assert(threw, "maxTrackedKeys must be a positive integer");
});

test("Express callers without an address share one bucket instead of going unlimited", () => {
  const handler = makeGb().protect("search");
  let served = 0;
  for (let i = 0; i < 5; i++) handler({}, mockRes(), () => { served++; });
  assert(served === 2, `callers with no address must be limited together, served ${served}`);
});

// ─── Hono ────────────────────────────────────────────────────────

const HONO_PATH = "../examples/middleware/hono/graceful-boundaries.js";
const WORKERS_PATH = "../examples/middleware/workers/graceful-boundaries.js";

function honoContext({ headers = {}, address } = {}) {
  const lower = Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v]));
  return {
    address,
    resHeaders: {},
    status: 200,
    body: null,
    req: { header: (name) => lower[name.toLowerCase()] },
    header(key, value) {
      this.resHeaders[key] = value;
    },
    json(body, status = 200) {
      this.body = body;
      this.status = status;
      return this;
    },
  };
}

function baseConfig(overrides = {}) {
  return {
    service: "Example API",
    description: "Test service.",
    conformance: "level-2",
    limits: {
      search: {
        endpoint: "/api/search",
        method: "GET",
        limits: [{ type: "ip-rate", maxRequests: 2, windowSeconds: 60, description: "2 searches per IP per minute." }],
        why: "Keeps the test service available.",
        humanUrl: "https://example.com/contact",
      },
    },
    ...overrides,
  };
}

// Returns how many of `contexts` were passed through to the route handler.
async function served(handler, contexts) {
  let count = 0;
  for (const c of contexts) await handler(c, async () => { count++; });
  return count;
}

testAsync("Hono refuses to start without a caller identity the caller cannot forge", async () => {
  const { gracefulBoundaries: hono } = await import(HONO_PATH);
  for (const overrides of [{}, { trustProxy: true }, { trustProxy: 0 }, { trustProxy: "nginx" }, { clientAddress: "1.2.3.4" }]) {
    let threw = false;
    try {
      hono(baseConfig(overrides));
    } catch (e) {
      threw = true;
    }
    assert(threw, `config ${JSON.stringify(overrides)} must be rejected`);
  }
  hono(baseConfig({ clientAddress: (c) => c.address }));
  hono(baseConfig({ trustProxy: "cloudflare" }));
  hono(baseConfig({ trustProxy: 2 }));
});

testAsync("Hono ignores forwarded headers unless a proxy is trusted", async () => {
  const { gracefulBoundaries: hono } = await import(HONO_PATH);
  const handler = hono(baseConfig({ clientAddress: (c) => c.address })).protect("search");
  // One connection, a new forged identity on every request.
  const forged = Array.from({ length: 6 }, (_, i) =>
    honoContext({ address: "203.0.113.9", headers: { "X-Forwarded-For": `10.0.0.${i}`, "CF-Connecting-IP": `10.1.0.${i}` } })
  );
  assert((await served(handler, forged)) === 2, "rotating forged headers must not get past the limit");
  const other = honoContext({ address: "203.0.113.10" });
  assert((await served(handler, [other])) === 1, "a different connection is a different caller");
});

testAsync("Hono with trusted proxies uses the entry a trusted hop wrote, not the caller's", async () => {
  const { gracefulBoundaries: hono } = await import(HONO_PATH);
  const handler = hono(baseConfig({ trustProxy: 1 })).protect("search");
  // The caller prepends whatever it likes; the proxy appends the real address.
  const forged = Array.from({ length: 6 }, (_, i) => honoContext({ headers: { "X-Forwarded-For": `10.0.0.${i}, 198.51.100.7` } }));
  assert((await served(handler, forged)) === 2, "leftmost entries are caller-supplied and must be ignored");
  assert((await served(handler, [honoContext({ headers: { "X-Forwarded-For": "10.0.0.1, 198.51.100.8" } })])) === 1, "a different trusted entry is a different caller");

  const twoHops = hono(baseConfig({ trustProxy: 2 })).protect("search");
  const viaTwo = Array.from({ length: 4 }, (_, i) => honoContext({ headers: { "X-Forwarded-For": `10.0.0.${i}, 198.51.100.7, 192.0.2.1` } }));
  assert((await served(twoHops, viaTwo)) === 2, "with two trusted proxies the second entry from the right identifies the caller");
  // Fewer entries than trusted hops: no trustworthy address, so the shared bucket applies.
  const short = Array.from({ length: 4 }, (_, i) => honoContext({ headers: { "X-Forwarded-For": `10.0.0.${i}` } }));
  assert((await served(hono(baseConfig({ trustProxy: 2 })).protect("search"), short)) === 2, "a short header must not yield a caller-chosen identity");

  const cloudflare = hono(baseConfig({ trustProxy: "cloudflare" })).protect("search");
  const viaCf = Array.from({ length: 4 }, (_, i) => honoContext({ headers: { "CF-Connecting-IP": "198.51.100.7", "X-Forwarded-For": `10.0.0.${i}` } }));
  assert((await served(cloudflare, viaCf)) === 2, "cloudflare mode keys on CF-Connecting-IP");
});

testAsync("Hono emits a valid discovery body and a conformant refusal for the governing rule", async () => {
  const { gracefulBoundaries: hono } = await import(HONO_PATH);
  const gb = hono(baseConfig({ clientAddress: (c) => c.address, proactiveHeaders: true, limits: TWO_RULES }));
  const discovery = honoContext();
  gb.limitsHandler(discovery);
  assert(checkLimitsBody(discovery.body).isValid, "discovery body should be valid");
  assert(discovery.body.limits.search.limits.length === 2, "both rules are published");

  const handler = gb.protect("search");
  const make = () => honoContext({ address: "203.0.113.20" });
  const first = make();
  await handler(first, async () => {});
  assert(/limit=2, remaining=1,/.test(first.resHeaders.RateLimit), `headers should describe the tightest rule: ${first.resHeaders.RateLimit}`);
  await handler(make(), async () => {});
  const refused = make();
  let nextCalled = false;
  await handler(refused, async () => { nextCalled = true; });
  assert(!nextCalled && refused.status === 429, "both published rules are enforced");
  assert(refused.body.limit === "2 searches per IP per hour", `refusal should name the governing rule, got ${refused.body.limit}`);
  assert(refused.resHeaders["Retry-After"], "should set Retry-After");
  assert(checkRefusalBody(refused.body).hasRequiredFields, "refusal must be conformant");
});

testAsync("Hono keeps at most maxTrackedKeys counters, dropping the oldest", async () => {
  const { gracefulBoundaries: hono } = await import(HONO_PATH);
  const handler = hono(baseConfig({ clientAddress: (c) => c.address, maxTrackedKeys: 2 })).protect("search");
  const call = (address) => served(handler, [honoContext({ address })]);
  assert((await call("a")) === 1 && (await call("a")) === 1 && (await call("a")) === 0, "caller a is refused after two requests");
  assert((await call("b")) === 1 && (await call("c")) === 1, "new callers are still served at capacity");
  assert((await call("a")) === 1, "caller a's counter was evicted, which shows the map did not grow past its cap");
});

// ─── Cloudflare Workers ──────────────────────────────────────────

function workerRequest(ip, extraHeaders = {}) {
  return new Request("https://worker.example/api/search", { headers: { "CF-Connecting-IP": ip, ...extraHeaders } });
}

testAsync("Workers check refuses over the limit with a conformant body, keyed on CF-Connecting-IP", async () => {
  const { gracefulBoundaries: workers } = await import(WORKERS_PATH);
  const gb = workers(baseConfig({ proactiveHeaders: true }));
  assert(checkLimitsBody(await gb.limitsResponse().json()).isValid, "discovery body should be valid");

  const results = [];
  for (let i = 0; i < 4; i++) {
    results.push(await gb.check("search", workerRequest("198.51.100.7", { "X-Forwarded-For": `10.0.0.${i}` })));
  }
  assert(results[0] === null && results[1] === null, "requests under the limit pass");
  assert(results[2] && results[2].status === 429 && results[3].status === 429, "X-Forwarded-For must not create new callers");
  assert(results[2].headers.get("Retry-After"), "should set Retry-After");
  assert(checkRefusalBody(await results[2].json()).hasRequiredFields, "refusal must be conformant");
  assert((await gb.check("search", workerRequest("198.51.100.8"))) === null, "another address is another caller");

  let threw = false;
  try {
    await gb.check("missing", workerRequest("198.51.100.7"));
  } catch (e) {
    threw = true;
  }
  assert(threw, "an unknown limit key must throw, not pass");
});

testAsync("Workers enforces every rule, through bindings or the fallback counter", async () => {
  const { gracefulBoundaries: workers } = await import(WORKERS_PATH);
  const fallback = workers(baseConfig({ limits: TWO_RULES }));
  assert((await fallback.check("search", workerRequest("a"))) === null, "first request passes");
  assert((await fallback.check("search", workerRequest("a"))) === null, "second request passes");
  const refused = await fallback.check("search", workerRequest("a"));
  assert(refused && refused.status === 429, "the second rule (2 per hour) must refuse the third request");
  assert((await refused.json()).limit === "2 searches per IP per hour", "refusal should name the governing rule");

  // A binding per rule, in rule order. Only the second one refuses.
  const keys = [];
  const allow = { limit: async ({ key }) => { keys.push(key); return { success: true }; } };
  const deny = { limit: async ({ key }) => { keys.push(key); return { success: false }; } };
  const bound = workers(baseConfig({ limits: TWO_RULES }));
  const viaBindings = await bound.check("search", workerRequest("b"), [allow, deny]);
  assert(viaBindings && viaBindings.status === 429, "a refusal from any rule's binding refuses the request");
  assert((await viaBindings.json()).limit === "2 searches per IP per hour", "refusal should name the rule whose binding refused");
  assert(keys.length === 2 && keys[0] !== keys[1], "each rule is counted under its own key");
});

testAsync("Workers fallback keeps at most maxTrackedKeys counters, dropping the oldest", async () => {
  const { gracefulBoundaries: workers } = await import(WORKERS_PATH);
  const gb = workers(baseConfig({ maxTrackedKeys: 2 }));
  const allowed = async (ip) => (await gb.check("search", workerRequest(ip))) === null;
  assert((await allowed("a")) && (await allowed("a")) && !(await allowed("a")), "caller a is refused after two requests");
  assert((await allowed("b")) && (await allowed("c")), "new callers are still served at capacity");
  assert(await allowed("a"), "caller a's counter was evicted, which shows the map did not grow past its cap");
});

// ─── Static guards for what cannot run here ──────────────────────

test("no example enforces only the first rule or reflects the request path", () => {
  const fs = require("node:fs");
  const path = require("node:path");
  const read = (relative) => fs.readFileSync(path.join(__dirname, "..", "examples", "middleware", relative), "utf8");

  // The FastAPI example needs FastAPI to run, so its hardening is checked by shape.
  const fastapi = read("fastapi/graceful_boundaries.py");
  assert(!fastapi.includes('["limits"][0]'), "FastAPI example must enforce every rule, not limits[0]");
  for (const required of ["threading.Lock()", "def _make_room", "max_tracked_keys", "def _take_all"]) {
    assert(fastapi.includes(required), `FastAPI example must keep ${required}`);
  }

  for (const file of ["express/graceful-boundaries.js", "hono/graceful-boundaries.js"]) {
    assert(!/\.limits\[0\]/.test(read(file)), `${file} must enforce every rule, not limits[0]`);
  }
  assert(!read("hono/graceful-boundaries.js").includes('split(",")[0]'), "Hono example must not take the first X-Forwarded-For entry");

  // A refusal that repeats the requested path lets whoever chose the URL
  // write text into a field agents read (SC-16).
  for (const file of ["workers/graceful-boundaries.js", "workers/README.md", "hono/README.md", "express/README.md", "fastapi/README.md"]) {
    assert(!/detail:.*\$\{[^}]*(pathname|path|url)\b/i.test(read(file)), `${file} must not interpolate the request path into detail`);
  }
});

// ─── Summary ─────────────────────────────────────────────────────

// A run that stops before the summary must not pass.
let finished = false;
process.on("exit", (code) => {
  if (!finished && code === 0) {
    console.log("FAIL  the test run ended before its summary");
    process.exitCode = 1;
  }
});

(async () => {
  for (const [name, fn] of asyncTests) {
    try {
      await fn();
      console.log(`PASS  ${name}`);
      passed++;
    } catch (error) {
      console.log(`FAIL  ${name}: ${error.message}`);
      failed++;
    }
  }

  console.log("");
  console.log(`${passed + failed} tests: ${passed} passed, ${failed} failed`);
  finished = true;
  process.exit(failed > 0 ? 1 : 0);
})();
