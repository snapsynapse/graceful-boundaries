"""Graceful Boundaries middleware for FastAPI / Starlette.

Drop-in Level 2 conformance (Level 4 with proactive_headers=True):
  - structured refusals on 429 (error, detail, limit, retryAfterSeconds, why)
  - limits discovery endpoint at /api/limits
  - optional RateLimit / RateLimit-Policy headers on success

No dependencies beyond FastAPI itself. In-memory fixed-window counters --
for demonstration, and for a single process only. For real enforcement and
for multi-instance deployments back ``_take`` with a shared store (Redis,
etc.).

Every rule in a limit's ``limits`` list is published, so every rule is
enforced: each as a per-caller request count over its window.

Spec: https://gracefulboundaries.dev/spec.md
Schemas: https://gracefulboundaries.dev/schema/

Usage:

    from fastapi import FastAPI, Request
    from graceful_boundaries import GracefulBoundaries

    app = FastAPI()
    gb = GracefulBoundaries(
        service="My API",
        description="What this service does.",
        conformance="level-2",
        limits={
            "search": {
                "endpoint": "/api/search",
                "method": "GET",
                "limits": [{
                    "type": "ip-rate",
                    "maxRequests": 60,
                    "windowSeconds": 3600,
                    "description": "60 searches per IP per hour.",
                }],
                "why": "Rate limits keep this free service available for everyone.",
            },
        },
    )

    @app.get("/api/limits")
    def limits():
        return gb.limits_response()

    @app.get("/api/search")
    def search(request: Request):
        refusal = gb.check("search", request)
        if refusal:
            return refusal
        return {"results": []}
"""

import threading
import time

from fastapi.responses import JSONResponse

SWEEP_INTERVAL_SECONDS = 60


class GracefulBoundaries:
    def __init__(
        self,
        service,
        description,
        limits,
        conformance=None,
        proactive_headers=False,
        max_tracked_keys=10000,
    ):
        if not isinstance(max_tracked_keys, int) or max_tracked_keys < 1:
            raise ValueError("max_tracked_keys must be a positive integer.")
        self.service = service
        self.description = description
        self.limits = limits
        self.conformance = conformance
        self.proactive_headers = proactive_headers
        self.max_tracked_keys = max_tracked_keys
        self._windows = {}  # bucket key -> (count, reset_at), oldest first
        self._lock = threading.Lock()
        self._last_sweep = None

    def _make_room(self, now):
        """Keep the counter map bounded. Call with the lock held.

        Expired entries are swept at most once a minute, and at capacity the
        oldest entry is dropped. Without this every new caller address adds
        an entry that is never removed, and the rate limiter becomes a way to
        exhaust memory. Dropping the oldest entry means a caller who can mint
        unlimited addresses can reset counters: enforce real limits in a
        shared store, keyed on a network prefix.
        """
        if self._last_sweep is None or now - self._last_sweep >= SWEEP_INTERVAL_SECONDS:
            self._last_sweep = now
            expired = [key for key, (_, reset_at) in self._windows.items() if now >= reset_at]
            for key in expired:
                del self._windows[key]
        while len(self._windows) >= self.max_tracked_keys:
            del self._windows[next(iter(self._windows))]

    def _take(self, bucket_key, max_requests, window_seconds):
        now = time.monotonic()
        # Sync endpoints run on a thread pool; the lock keeps the
        # read-modify-write below from losing counts.
        with self._lock:
            entry = self._windows.get(bucket_key)
            if entry is None or now >= entry[1]:
                self._windows.pop(bucket_key, None)
                self._make_room(now)
                self._windows[bucket_key] = (1, now + window_seconds)
                return True, max_requests - 1, window_seconds
            count, reset_at = entry
            reset_seconds = max(1, int(reset_at - now))
            if count >= max_requests:
                return False, 0, reset_seconds
            self._windows[bucket_key] = (count + 1, reset_at)
            return True, max_requests - count - 1, reset_seconds

    def _entry_for(self, limit_key):
        entry = self.limits[limit_key]
        rules = entry.get("limits") or []
        if not rules:
            raise ValueError(f'Limit "{limit_key}" declares no rules.')
        for rule in rules:
            if not rule.get("maxRequests", 0) > 0 or not rule.get("windowSeconds", 0) > 0:
                raise ValueError(
                    f'Limit "{limit_key}" has a rule without positive maxRequests and windowSeconds.'
                )
        return entry

    def _take_all(self, limit_key, rules, caller):
        """Count the request against every rule and return the governing one.

        On refusal that is the rule with the longest wait, otherwise the rule
        with the least remaining. A request refused by one rule still counts
        against the others.
        """
        governing = None
        for index, rule in enumerate(rules):
            allowed, remaining, reset_seconds = self._take(
                f"{limit_key}:{index}:{caller}", rule["maxRequests"], rule["windowSeconds"]
            )
            candidate = (allowed, remaining, reset_seconds, rule)
            if governing is None:
                governing = candidate
            elif not allowed:
                if governing[0] or reset_seconds > governing[2]:
                    governing = candidate
            elif governing[0] and remaining < governing[1]:
                governing = candidate
        return governing

    def limits_response(self):
        body = {"service": self.service, "description": self.description, "limits": {}}
        if self.conformance:
            body["conformance"] = self.conformance
        for key, entry in self.limits.items():
            body["limits"][key] = {
                "endpoint": entry["endpoint"],
                "method": entry["method"],
                "limits": entry["limits"],
            }
            if entry.get("note"):
                body["limits"][key]["note"] = entry["note"]
        return JSONResponse(body, headers={"Cache-Control": "public, s-maxage=300"})

    def check(self, limit_key, request):
        """Returns None when allowed, or a JSONResponse refusal when limited.

        When proactive_headers is on, also stamps RateLimit headers onto
        request.state.gb_headers; merge them into your success response.
        """
        entry = self._entry_for(limit_key)
        client_ip = request.client.host if request.client else "unknown"
        allowed, remaining, reset_seconds, rule = self._take_all(limit_key, entry["limits"], client_ip)

        if self.proactive_headers:
            request.state.gb_headers = {
                "RateLimit": f"limit={rule['maxRequests']}, remaining={remaining}, reset={reset_seconds}",
                "RateLimit-Policy": f"{rule['maxRequests']};w={rule['windowSeconds']}",
            }

        if allowed:
            return None

        refusal = {
            "error": "rate_limit_exceeded",
            "detail": f"{rule['description']} Try again in {reset_seconds} seconds.",
            "limit": rule["description"].rstrip("."),
            "retryAfterSeconds": reset_seconds,
            "why": entry.get("why", "Rate limits keep the service available for everyone and prevent abuse."),
        }
        for field in ("alternativeEndpoint", "upgradeUrl", "humanUrl"):
            if entry.get(field):
                refusal[field] = entry[field]
        headers = {"Retry-After": str(reset_seconds)}
        if self.proactive_headers:
            headers.update(request.state.gb_headers)
        return JSONResponse(refusal, status_code=429, headers=headers)

    @staticmethod
    def refuse(status_code, body):
        """Structured non-429 refusal. Requires error, detail, and why."""
        missing = [f for f in ("error", "detail", "why") if not body.get(f)]
        if missing:
            raise ValueError(f"Graceful Boundaries refusals require: {', '.join(missing)}")
        return JSONResponse(body, status_code=status_code)
